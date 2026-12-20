-- SUPERSEDED. DO NOT APPLY. See supabase/migrations/20261220000100_dwear_foundation.sql.
-- Apply only after reviewing existing grants, policies, table design and bucket names.
begin;
do $draft$
declare
  t text;
begin
  foreach t in array array['dwear_garments','dwear_images','dwear_favorites','dwear_journal','dwear_preferences']
  loop
    execute format('create table public.%I (
      owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
      record_key text not null,
      payload jsonb not null check (jsonb_typeof(payload) = ''object''),
      updated_at timestamptz not null default now(),
      primary key(owner_id, record_key)
    )', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy own_rows on public.%I for all to authenticated
      using ((select auth.uid()) = owner_id)
      with check ((select auth.uid()) = owner_id)', t);
  end loop;
end $draft$;

-- Private object keys use <owner UUID>/<image ID>. No signed URLs or public read.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('dwear-private','dwear-private',false,26214400,
        array['image/jpeg','image/png','image/webp','image/heic','image/heif']);

-- Restrict any broader existing policies. Guests cannot access this bucket.
create policy dwear_guard on storage.objects as restrictive for all to public
using (bucket_id <> 'dwear-private' or (
  owner_id = (select auth.uid())::text and (storage.foldername(name))[1] = (select auth.uid())::text))
with check (bucket_id <> 'dwear-private' or (
  owner_id = (select auth.uid())::text and (storage.foldername(name))[1] = (select auth.uid())::text));

create policy dwear_own_files on storage.objects for all to authenticated
using (bucket_id = 'dwear-private' and owner_id = (select auth.uid())::text
  and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'dwear-private' and owner_id = (select auth.uid())::text
  and (storage.foldername(name))[1] = (select auth.uid())::text);
commit;
