-- The Bridge: database, permissions and file storage for family search requests.
-- Run this whole file once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
-- It is safe to run again.

-- 1. Admins -------------------------------------------------------------------
-- Anyone listed here can see and manage every request. Add an admin (after they
-- have created an account on the site) with:
--   insert into public.admins (user_id)
--   select id from auth.users where email = 'admin@example.com';

create table if not exists public.admins (
  user_id uuid primary key references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
-- No policies: the table can't be read or changed from the website, only here.

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- 2. Search requests ------------------------------------------------------------

create table if not exists public.search_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  status text not null default 'new'
    check (status in ('new', 'in_review', 'searching', 'found', 'closed')),
  requester_name text not null check (char_length(requester_name) between 1 and 200),
  contact_email text not null check (char_length(contact_email) <= 320),
  contact_phone text check (char_length(contact_phone) <= 50),
  sought_name text check (char_length(sought_name) <= 200),
  relationship text check (char_length(relationship) <= 100),
  birth_date text check (char_length(birth_date) <= 100),
  birth_place text check (char_length(birth_place) <= 300),
  last_known_location text check (char_length(last_known_location) <= 300),
  orphanage text check (char_length(orphanage) <= 300),
  adoptive_parents text check (char_length(adoptive_parents) <= 300),
  details text check (char_length(details) <= 10000),
  files jsonb not null default '[]'::jsonb,
  -- Set by the alert function once admins have been told about the request.
  notified_at timestamptz
);

create index if not exists search_requests_user_id_idx on public.search_requests (user_id);
create index if not exists search_requests_created_at_idx on public.search_requests (created_at desc);

alter table public.search_requests enable row level security;

drop policy if exists "Requesters see their own requests, admins see all" on public.search_requests;
create policy "Requesters see their own requests, admins see all"
  on public.search_requests for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "Signed-in people can send a new request" on public.search_requests;
create policy "Signed-in people can send a new request"
  on public.search_requests for insert
  to authenticated
  with check (user_id = auth.uid() and status = 'new' and notified_at is null);

drop policy if exists "Admins can update requests" on public.search_requests;
create policy "Admins can update requests"
  on public.search_requests for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete requests" on public.search_requests;
create policy "Admins can delete requests"
  on public.search_requests for delete
  to authenticated
  using (public.is_admin());

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists search_requests_touch on public.search_requests;
create trigger search_requests_touch
  before update on public.search_requests
  for each row execute function public.touch_updated_at();

-- 3. Internal notes (admins only; the requester never sees these) --------------

create table if not exists public.request_notes (
  request_id uuid primary key references public.search_requests on delete cascade,
  notes text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users on delete set null default auth.uid()
);
alter table public.request_notes enable row level security;

drop policy if exists "Admins manage notes" on public.request_notes;
create policy "Admins manage notes"
  on public.request_notes for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 4. Private file storage ---------------------------------------------------------
-- Files are stored as <user id>/<request id>/<file name>. Each person can upload
-- into their own folder and read their own files; admins can read and delete all.
-- Nothing in this bucket is public.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'request-files',
  'request-files',
  false,
  10485760, -- 10 MB per file
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Upload into own folder" on storage.objects;
create policy "Upload into own folder"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'request-files' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Read own files, admins read all" on storage.objects;
create policy "Read own files, admins read all"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'request-files'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

drop policy if exists "Admins delete files" on storage.objects;
create policy "Admins delete files"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'request-files' and public.is_admin());
