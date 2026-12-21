-- DWear-Test ONLY. Run as a single transaction over verified B.1, never after the old draft.
begin;
set local lock_timeout = '8s';
select pg_advisory_xact_lock(512030, 1);
do $checks$
declare t text;
begin
  if not exists(select from dwear_internal.applied where version='20261220000100') then
    raise exception 'Review and verify B.1 first';
  end if;
  if exists(select from dwear_internal.applied where version in ('20261221000200','20261221000300')) then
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
declare
  requested bigint;
  part text;
  item jsonb;
  cols jsonb;
begin
  if tg_table_schema <> 'public' or tg_table_name not in
      ('dwear_garments','dwear_favorites','dwear_journal','dwear_images','dwear_preferences')
      or tg_op not in ('INSERT','UPDATE') or new.request_delete is null then
    raise exception 'Invalid operation' using errcode='PT409';
  end if;
  -- Never access a missing NEW field on the other two tables.
  if tg_table_name in ('dwear_garments','dwear_favorites','dwear_journal') then
    requested := new.restore_version;
    new.restore_version := null;
  end if;
  if tg_op='INSERT' then
    if requested is not null or new.expected_version is not null or new.request_delete then raise exception 'Unexpected recovery' using errcode='PT409'; end if;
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
      item := new.payload->'data';
      cols := to_jsonb(new);
      if tg_table_name in ('dwear_images','dwear_preferences')
        or requested is distinct from old.version or new.request_delete is distinct from false
        or auth.uid() is distinct from old.owner_id
        or coalesce(auth.jwt()->>'is_anonymous','false') <> 'false'
        or new.payload->'format' is distinct from '1'::jsonb
        or jsonb_typeof(item) is distinct from 'object'
        or jsonb_typeof(new.payload->'op') is distinct from 'string'
        or (new.payload->>'op') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
        raise exception 'Explicit versioned recovery required' using errcode='PT409';
      end if;
      if tg_table_name='dwear_garments' then
        if item->'id' is distinct from to_jsonb(old.record_key)
          or item->'originalRef' is distinct from cols->'original_image'
          or item->'processedRef' is distinct from cols->'processed_image' then
          raise exception 'Invalid garment identity' using errcode='PT409';
        end if;
      else
        if item->>'source' is distinct from 'personal' or
          (tg_table_name='dwear_journal' and item->'date' is distinct from to_jsonb(old.record_key)) or
          (tg_table_name='dwear_favorites' and old.record_key is distinct from
            concat_ws('.',cols->>'top_key',cols->>'bottom_key',coalesce(cols->>'outerwear_key',''),coalesce(cols->>'shoes_key',''))) then
          raise exception 'Invalid outfit identity' using errcode='PT409';
        end if;
        foreach part in array array['top','bottom','outerwear','shoes'] loop
          if tg_table_name='dwear_favorites' then
            if coalesce(item->'ref'->part,'null'::jsonb) is distinct from cols->(part||'_key') then
              raise exception 'Invalid favorite reference' using errcode='PT409';
            end if;
          elsif coalesce(item->'outfit'->part->'id','null'::jsonb) is distinct from cols->(part||'_key')
             or coalesce(item->'outfit'->part->'processedRef','null'::jsonb) is distinct from cols->(part||'_image') then
            raise exception 'Invalid journal reference' using errcode='PT409';
          end if;
        end loop;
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
insert into dwear_internal.applied(version) values ('20261221000300');

-- Fail closed before commit, including when a catalog value is NULL.
do $guard$
begin
  if (
with wanted(name,allowed) as (values ('dwear_garments',true),('dwear_favorites',true),
  ('dwear_journal',true),('dwear_images',false),('dwear_preferences',false)),
review as (
  select w.name, c.relrowsecurity and c.relforcerowsecurity
    and exists(select from pg_constraint where conrelid=c.oid and contype='p'
      and pg_get_constraintdef(oid)='PRIMARY KEY (owner_id, record_key)')
    and exists(select from pg_trigger where tgrelid=c.oid and tgenabled='O' and tgtype=23
      and tgname='dwear_stamp' and tgfoid='dwear_internal.stamp()'::regprocedure)
    and (select count(*)=5 from pg_policies p where p.schemaname='public' and p.tablename=w.name
      and ((p.policyname in ('owner_boundary','no_hard_delete') and p.permissive='RESTRICTIVE')
      or p.policyname in ('owner_read','owner_create','owner_edit')))
    and not has_any_column_privilege('anon',c.oid,'select,insert,update')
    and not has_table_privilege('authenticated',c.oid,'delete,truncate')
    and not has_column_privilege('authenticated',c.oid,'version','update')
    and not has_column_privilege('authenticated',c.oid,'owner_id','update')
    and not has_column_privilege('authenticated',c.oid,'record_key','update')
    and not has_column_privilege('authenticated',c.oid,'deleted_at','update')
    and has_column_privilege('authenticated',c.oid,'expected_version','update')
    and case when w.allowed then
      a.atttypid='bigint'::regtype and not a.attnotnull and not a.atthasdef
      and has_column_privilege('authenticated',c.oid,a.attnum,'update')
      and exists(select from pg_constraint k where k.conrelid=c.oid and k.contype='c'
        and k.convalidated and pg_get_expr(k.conbin,c.oid) like '%restore_version IS NULL%')
      else a.attnum is null end as ok
  from wanted w left join pg_class c on c.relnamespace='public'::regnamespace and c.relname=w.name
  left join pg_attribute a on a.attrelid=c.oid and a.attname='restore_version' and not a.attisdropped
)
select count(*) filter(where ok)=5
  and exists(select from pg_proc where oid='dwear_internal.stamp()'::regprocedure and not prosecdef
    and proconfig @> array['search_path=pg_catalog'] and position('new.restore_version := null' in prosrc)>0
    and not has_function_privilege('authenticated',oid,'execute')
    and not has_function_privilege('anon',oid,'execute'))
  and exists(select from dwear_internal.applied where version='20261221000300')
  and (select count(*)=14 from pg_constraint k join pg_class c on c.oid=k.conrelid
    where c.relnamespace='public'::regnamespace and c.relname in ('dwear_garments','dwear_favorites','dwear_journal')
      and k.contype='f' and cardinality(k.conkey)=2 and k.conkey[1]=1 and k.confkey=array[1,2]::smallint[]
      and k.confrelid in ('public.dwear_images'::regclass,'public.dwear_garments'::regclass) and k.convalidated) and
  (select count(*)=4 from pg_policies where schemaname='storage' and
    ((tablename='objects' and policyname in ('dwear_object_guard','dwear_immutable','dwear_objects'))
      or (tablename='buckets' and policyname='dwear_bucket_guard'))) and
  exists(select 1 from storage.buckets where id='dwear-private' and name=id and public is false
    and file_size_limit=26214400
    and allowed_mime_types @> array['image/jpeg','image/png','image/webp','image/heic','image/heif']::text[]
    and cardinality(allowed_mime_types)=5)
from review
  ) is not true then raise exception 'DWear structural checks failed. Rolled back.'; end if;
end $guard$;
notify pgrst, 'reload schema';
commit;
select 'B.3 restore 20261221000300 applied' as result;
