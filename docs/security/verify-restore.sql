-- Read only, after Dashboard bucket creation. All checks must return true.
-- This catalog inspection does NOT replace ordinary-user API tests.
begin read only;
with wanted(name) as (values ('dwear_images'),('dwear_garments'),('dwear_favorites'),
  ('dwear_journal'),('dwear_preferences'))
select w.name, coalesce(c.relrowsecurity and c.relforcerowsecurity,false) as forced_rls,
  (select count(*)=5 from pg_policies p where p.schemaname='public' and p.tablename=w.name
    and p.policyname in ('owner_boundary','owner_read','owner_create','owner_edit','no_hard_delete')) as policies,
  exists(select 1 from pg_trigger g where g.tgrelid=c.oid and g.tgname='dwear_stamp' and g.tgenabled='O') as stamp,
  not has_table_privilege('anon',c.oid,'select,insert,update,delete')
    and not has_any_column_privilege('anon',c.oid,'select,insert,update') as anon_denied,
  not has_table_privilege('authenticated',c.oid,'delete,truncate')
    and not has_column_privilege('authenticated',c.oid,'owner_id','update')
    and has_column_privilege('authenticated',c.oid,'expected_version','update') as controlled_writes
from wanted w left join pg_class c on c.relnamespace='public'::regnamespace and c.relname=w.name;

select exists(select 1 from dwear_internal.applied where version='20261220000100') as recorded,
  (select count(*)=14 from pg_constraint k join pg_class c on c.oid=k.conrelid
    where c.relnamespace='public'::regnamespace and c.relname in ('dwear_garments','dwear_favorites','dwear_journal')
      and k.contype='f' and cardinality(k.conkey)=2 and k.convalidated) as owner_foreign_keys,
  (select count(*)=4 from pg_policies where schemaname='storage' and
    ((tablename='objects' and policyname in ('dwear_object_guard','dwear_immutable','dwear_objects'))
      or (tablename='buckets' and policyname='dwear_bucket_guard'))) as storage_policies,
  exists(select 1 from storage.buckets where id='dwear-private' and name=id and public is false
    and file_size_limit=26214400
    and allowed_mime_types @> array['image/jpeg','image/png','image/webp','image/heic','image/heif']::text[]
    and cardinality(allowed_mime_types)=5) as private_bucket;

-- Inspect existing policies, especially broad PERMISSIVE policies and any owner bypass.
select schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
from pg_policies where (schemaname='storage' and tablename in ('buckets','objects'))
or (schemaname='public' and tablename like 'dwear\_%') order by 1,2,3;
-- Expect true. Catalog checks do not authenticate a user or execute a recovery.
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
as b3_structure_ok from review;
commit;
