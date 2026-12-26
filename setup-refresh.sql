-- "לשאול את Claude" ו"לעדכן עכשיו" בעמוד "מה Claude חושב"
-- 1) מדביקים את המפתח במקום המילים המפתח_שלך בשורה המסומנת  2) לוחצים Run
-- המפתח נשמר רק כאן, במסד הנתונים. הוא לא מגיע לאתר ולא לטלפונים.

create extension if not exists pg_net;

create table if not exists public.trip_fire (
  id int primary key default 1 check (id = 1),
  url text not null,
  token text not null,
  last_at timestamptz,
  last_req bigint
);
alter table public.trip_fire enable row level security;
revoke all on public.trip_fire from anon, authenticated;

-- מפעיל את Claude, לכל היותר פעם ב-45 שניות
create or replace function public.trip_refresh(p text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f trip_fire; r bigint;
begin
  if not _trip_ok(p) then raise exception 'bad password'; end if;
  select * into f from trip_fire where id = 1 for update;
  if not found then return '{"state":"off"}'::jsonb; end if;
  if f.last_at > now() - interval '45 seconds' then
    return jsonb_build_object('state', 'wait', 'sec', ceil(extract(epoch from f.last_at + interval '45 seconds' - now())));
  end if;
  r := net.http_post(url := f.url, body := '{}'::jsonb, timeout_milliseconds := 15000,
    headers := jsonb_build_object('Authorization', 'Bearer ' || f.token, 'anthropic-version', '2023-06-01', 'Content-Type', 'application/json'));
  update trip_fire set last_at = now(), last_req = r where id = 1;
  return '{"state":"started"}'::jsonb;
end $$;

-- האם הבקשה האחרונה התקבלה. אם לא, אפשר לנסות שוב מיד
create or replace function public.trip_refresh_status(p text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c int;
begin
  if not _trip_ok(p) then raise exception 'bad password'; end if;
  select status_code into c from net._http_response where id = (select last_req from trip_fire where id = 1);
  if c >= 400 then update trip_fire set last_at = null where id = 1; end if;
  return jsonb_build_object('code', c);
end $$;

revoke all on function public.trip_refresh(text), public.trip_refresh_status(text) from public;
grant execute on function public.trip_refresh(text), public.trip_refresh_status(text) to anon;

-- ⬇⬇ כאן מדביקים את המפתח במקום המפתח_שלך ⬇⬇
insert into public.trip_fire(id, url, token) values (1,
  'https://api.anthropic.com/v1/claude_code/routines/trig_016xv8b2r449QQRHvKFnkGq2/fire',
  'המפתח_שלך')
on conflict (id) do update set url = excluded.url, token = trim(excluded.token), last_at = null;
