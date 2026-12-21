-- REVIEW ONLY. DWear-Test after explicit approval. Never edit the B.1 file.
begin;
select pg_advisory_xact_lock(hashtext('dwear.explicit_restore.1'));
do $checks$
declare t text;
begin
  if not exists(select from dwear_internal.applied where version='20261220000100') then
    raise exception 'Review and verify B.1 first';
  end if;
  if exists(select from dwear_internal.applied where version='20261221000200') then
    raise exception 'Already applied. Verify drift separately.';
  end if;
  foreach t in array array['dwear_garments','dwear_favorites','dwear_journal'] loop
    execute format('alter table public.%I add column restore_version bigint check (restore_version is null)',t);
    execute format('grant update (restore_version) on public.%I to authenticated',t);
  end loop;
end $checks$;

-- Same invoker trigger as B.1. No changes to RLS, owners, FKs or Storage.
create or replace function dwear_internal.stamp() returns trigger
language plpgsql security invoker set search_path = pg_catalog as $fn$
declare requested bigint;
begin
  if tg_table_schema='public' and tg_table_name in ('dwear_garments','dwear_favorites','dwear_journal') then
    requested := new.restore_version;
    new.restore_version := null;
  end if;
  if tg_op='INSERT' then
    if requested is not null then raise exception 'Unexpected recovery' using errcode='PT409'; end if;
    new.version := 1;
    new.deleted_at := null;
  else
    if new.owner_id is distinct from old.owner_id or new.record_key is distinct from old.record_key then
      raise exception 'Immutable DWear key' using errcode='42501';
    end if;
    if new.expected_version is distinct from old.version then
      raise exception 'Compare again' using errcode='PT409';
    end if;
    if old.deleted_at is not null then
      if requested is distinct from old.version or new.request_delete
        or auth.uid() is distinct from old.owner_id
        or coalesce(auth.jwt()->>'is_anonymous','false') <> 'false'
        or new.payload->>'format' is distinct from '1'
        or jsonb_typeof(new.payload->'data') is distinct from 'object'
        or nullif(new.payload->>'op','') is null then
        raise exception 'Explicit versioned recovery required' using errcode='PT409';
      end if;
      new.deleted_at := null;
    elsif requested is not null then
      raise exception 'Not deleted' using errcode='PT409';
    elsif new.request_delete then
      new.deleted_at := clock_timestamp();
      new.payload := '{}'::jsonb;
    end if;
    new.version := old.version + 1;
  end if;
  new.updated_at := clock_timestamp();
  new.expected_version := null;
  new.request_delete := false;
  return new;
end $fn$;
revoke all on function dwear_internal.stamp() from public, anon, authenticated;
insert into dwear_internal.applied(version) values ('20261221000200');
commit;
