-- DWear 0.5.0-alpha.2. Review in an isolated Supabase project first.
-- Immutable migration. Use a new numbered migration for every subsequent change.
begin;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(512030, 1);
create schema if not exists dwear_internal;
revoke all on schema dwear_internal from public, anon, authenticated;
create table if not exists dwear_internal.applied (
  version text primary key, applied_at timestamptz not null default clock_timestamp()
);
revoke all on dwear_internal.applied from public, anon, authenticated;

do $migration$
declare
  t text;
  slot text;
  extra text;
  editable text;
  -- Supabase anonymous sign-ins also receive the authenticated role.
  member constant text := $member$(
    (select auth.uid()) is not null and
    coalesce((select auth.jwt())->>'is_anonymous','false') = 'false'
  )$member$;
  owned text := member || ' and owner_id = (select auth.uid())';
  object_owned text := member || $predicate$ and
    owner_id = (select auth.uid())::text and
    name = (select auth.uid())::text || '/sha256/' || split_part(name,'/',3) and
    split_part(name,'/',3) ~ '^[0-9a-f]{64}$'
  $predicate$;
begin
  if exists(select 1 from dwear_internal.applied where version='20261220000100') then
    raise notice 'DWear foundation already applied. Audit for drift separately.';
    return;
  end if;
  -- Never adopt, overwrite or make public a pre-existing bucket/table/policy.
  if exists(select 1 from storage.buckets where id='dwear-private' or name='dwear-private')
     or not exists(select 1 from pg_class where oid='storage.objects'::regclass and relrowsecurity)
     or not exists(select 1 from pg_class where oid='storage.buckets'::regclass and relrowsecurity) then
    raise exception 'Review existing bucket and Storage RLS before installing DWear';
  end if;

  execute $ddl$
    create function dwear_internal.stamp() returns trigger
    language plpgsql security invoker set search_path = pg_catalog as $fn$
    begin
      if tg_op='INSERT' then
        new.version := 1;
        new.deleted_at := null;
      else
        if new.owner_id is distinct from old.owner_id or new.record_key is distinct from old.record_key then
          raise exception 'Immutable DWear key' using errcode='42501';
        end if;
        -- Row-locked OLD is authoritative. No unconditional upsert or last-writer-wins.
        if new.expected_version is distinct from old.version or old.deleted_at is not null then
          raise exception 'Reload the current record before editing' using errcode='PT409';
        end if;
        new.version := old.version + 1;
        if new.request_delete then
          new.deleted_at := clock_timestamp();
          new.payload := '{}'::jsonb;
        end if;
      end if;
      new.updated_at := clock_timestamp();
      new.expected_version := null;
      new.request_delete := false;
      return new;
    end; $fn$
  $ddl$;
  revoke all on function dwear_internal.stamp() from public, anon, authenticated;

  foreach t in array array['dwear_images','dwear_garments','dwear_favorites','dwear_journal','dwear_preferences']
  loop
    extra := '';
    editable := 'payload,expected_version,request_delete';
    if t='dwear_images' then
      -- Content address is shared when original and processed bytes match.
      extra := $img$, check(record_key ~ '^[0-9a-f]{64}$')$img$;
    elsif t='dwear_garments' then
      foreach slot in array array['original','processed'] loop
        extra := extra || format(', %1$I text not null, foreign key(owner_id,%1$I)
          references public.dwear_images(owner_id,record_key)',slot || '_image');
        editable := editable || ',' || slot || '_image';
      end loop;
    elsif t in ('dwear_favorites','dwear_journal') then
      foreach slot in array array['top','bottom','outerwear','shoes'] loop
        extra := extra || format(', %1$I text %2$s, foreign key(owner_id,%1$I)
          references public.dwear_garments(owner_id,record_key)',slot || '_key',
          case when slot in ('top','bottom') then 'not null' else '' end);
        editable := editable || ',' || slot || '_key';
        if t='dwear_journal' then
          -- Freeze display references independently of future garment changes.
          extra := extra || format(', %1$I text, foreign key(owner_id,%1$I)
            references public.dwear_images(owner_id,record_key),
            check ((%1$I is null) = (%2$I is null))',slot || '_image',slot || '_key');
          editable := editable || ',' || slot || '_image';
        end if;
      end loop;
      if t='dwear_journal' then
        extra := extra || $day$, check(record_key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
          and to_char(record_key::date,'YYYY-MM-DD')=record_key)$day$;
      end if;
    end if;

    execute format($table$
      create table public.%I (
        owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
        record_key text not null check(length(record_key) between 1 and 256),
        payload jsonb not null default '{}'::jsonb check(jsonb_typeof(payload)='object'),
        version bigint not null check(version>0),
        updated_at timestamptz not null,
        deleted_at timestamptz,
        expected_version bigint check(expected_version is null),
        request_delete boolean not null default false check(not request_delete),
        primary key(owner_id,record_key) %s
      )
    $table$,t,extra);
    execute format('create trigger dwear_stamp before insert or update on public.%I
      for each row execute function dwear_internal.stamp()',t);
    execute format('create index on public.%I(owner_id,updated_at,record_key)',t);
    execute format('create index on public.%I(owner_id,deleted_at) where deleted_at is not null',t);
    execute format('alter table public.%I enable row level security',t);
    execute format('alter table public.%I force row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select,insert on public.%I to authenticated',t);
    execute format('grant update (%s) on public.%I to authenticated',editable,t);
    execute format('create policy owner_boundary on public.%I as restrictive for all to public
      using (%s) with check (%s)',t,owned,owned);
    execute format('create policy owner_read on public.%I for select to authenticated using (%s)',t,owned);
    execute format('create policy owner_create on public.%I for insert to authenticated with check (%s)',t,owned);
    execute format('create policy owner_edit on public.%I for update to authenticated using (%s) with check (%s)',t,owned,owned);
    -- DELETE is a versioned UPDATE. Physical deletion is never granted to app roles.
    execute format('create policy no_hard_delete on public.%I as restrictive for delete to public using (false)',t);
    for slot in select column_name from information_schema.columns
        where table_schema='public' and table_name=t and column_name in
          ('original_image','processed_image','top_key','bottom_key','outerwear_key','shoes_key',
           'top_image','bottom_image','outerwear_image','shoes_image')
    loop
      execute format('create index on public.%I(owner_id,%I)',t,slot);
    end loop;
  end loop;

  -- Create the private bucket via Dashboard only AFTER these constraints commit.
  -- See docs/security/SUPABASE_SETUP.md and verify-foundation.sql.

  -- Restrictive policies only narrow this bucket, even in the presence of permissive policies.
  -- Bucket metadata cannot be changed by client roles.
  create policy dwear_bucket_guard on storage.buckets as restrictive for all to anon, authenticated
    using (id <> 'dwear-private') with check (id <> 'dwear-private');
  execute format($guard$
    create policy dwear_object_guard on storage.objects as restrictive for all to public
      using (bucket_id <> 'dwear-private' or (%s))
      with check (bucket_id <> 'dwear-private' or (%s))
  $guard$,object_owned,object_owned);
  create policy dwear_immutable on storage.objects as restrictive for update to public
    using (bucket_id <> 'dwear-private') with check (bucket_id <> 'dwear-private');
  execute format($grant$
    create policy dwear_objects on storage.objects for all to authenticated
      using (bucket_id='dwear-private' and (%s))
      with check (bucket_id='dwear-private' and (%s))
  $grant$,object_owned,object_owned);

  insert into dwear_internal.applied(version) values ('20261220000100');
end;
$migration$;
commit;
