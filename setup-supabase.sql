-- הטיול שלנו: הקמת מסד הנתונים
-- 1) החליפי את הסיסמה בשורה האחרונה  2) לחצי Run

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.trip_docs (
  path text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.trip_files (
  id text primary key,
  name text,
  type text,
  b64 text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.trip_secret (
  id int primary key default 1 check (id = 1),
  hash text not null
);

-- אף אחד לא ניגש לטבלאות ישירות, רק דרך הפונקציות עם הסיסמה
alter table public.trip_docs enable row level security;
alter table public.trip_files enable row level security;
alter table public.trip_secret enable row level security;
revoke all on public.trip_docs, public.trip_files, public.trip_secret from anon, authenticated;

create or replace function public._trip_ok(p text) returns boolean
language sql security definer set search_path = public, extensions as $$
  select exists(select 1 from trip_secret where hash = extensions.crypt(p, hash));
$$;
revoke all on function public._trip_ok(text) from public, anon, authenticated;

create or replace function public.trip_all(p text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not _trip_ok(p) then raise exception 'bad password'; end if;
  return coalesce((select jsonb_object_agg(path, data) from trip_docs), '{}'::jsonb);
end $$;

create or replace function public.trip_set(p text, k text, v jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not _trip_ok(p) then raise exception 'bad password'; end if;
  insert into trip_docs(path, data, updated_at) values (k, v, now())
  on conflict (path) do update set data = excluded.data, updated_at = now();
end $$;

create or replace function public.trip_del(p text, k text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not _trip_ok(p) then raise exception 'bad password'; end if;
  delete from trip_docs where path = k;
end $$;

create or replace function public.file_put(p text, fid text, fname text, ftype text, data text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not _trip_ok(p) then raise exception 'bad password'; end if;
  insert into trip_files(id, name, type, b64) values (fid, fname, ftype, data)
  on conflict (id) do update set name = excluded.name, type = excluded.type, b64 = excluded.b64;
end $$;

create or replace function public.file_get(p text, fid text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not _trip_ok(p) then raise exception 'bad password'; end if;
  return (select jsonb_build_object('name', name, 'type', type, 'b64', b64) from trip_files where id = fid);
end $$;

grant execute on function public.trip_all(text), public.trip_set(text, text, jsonb), public.trip_del(text, text),
  public.file_put(text, text, text, text, text), public.file_get(text, text) to anon;

-- ⬇⬇ כאן כותבים את הסיסמה המשותפת במקום הסיסמה_שלכן ⬇⬇
insert into public.trip_secret(id, hash) values (1, extensions.crypt('הסיסמה_שלכן', extensions.gen_salt('bf')))
on conflict (id) do update set hash = excluded.hash;
