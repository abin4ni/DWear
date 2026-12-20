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
commit;
