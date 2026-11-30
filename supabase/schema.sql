-- یوزی: همگام‌سازی ابری (اختیاری) روی Supabase / PostgreSQL
-- این فایل را یک بار در «SQL Editor» پروژه‌ی Supabase اجرا کنید.
-- بعد دستور آخر فایل (ساخت کاربر) را با رمز دلخواه خودتان جداگانه اجرا کنید.
-- رمز را هیچ‌وقت داخل مخزن GitHub ننویسید.

create extension if not exists pgcrypto;

create table if not exists app_users (
  id uuid primary key default gen_random_uuid(),
  username text not null unique,
  pass_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists app_sessions (
  token_hash text primary key,
  user_id uuid not null references app_users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create table if not exists app_state (
  user_id uuid primary key references app_users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists app_login_log (
  id bigint generated always as identity primary key,
  username text not null,
  ok boolean not null,
  at timestamptz not null default now()
);
create index if not exists app_login_log_idx on app_login_log (username, at);

-- هیچ‌کس مستقیم به جدول‌ها دسترسی ندارد؛ فقط از راه تابع‌های زیر.
alter table app_users enable row level security;
alter table app_sessions enable row level security;
alter table app_state enable row level security;
alter table app_login_log enable row level security;
revoke all on app_users, app_sessions, app_state, app_login_log from public;

-- ورود: اگر نام کاربری و رمز درست باشد یک کلید نشست برمی‌گرداند، وگرنه null.
create or replace function app_login(p_username text, p_password text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  u app_users%rowtype;
  fails int;
  tok text;
begin
  p_username := lower(trim(coalesce(p_username, '')));
  select count(*) into fails from app_login_log
    where username = p_username and not ok and at > now() - interval '10 minutes';
  if fails >= 8 then
    raise exception 'too_many_attempts';
  end if;
  select * into u from app_users where username = p_username;
  if u.id is null or u.pass_hash <> crypt(coalesce(p_password, ''), u.pass_hash) then
    insert into app_login_log (username, ok) values (p_username, false);
    return null;
  end if;
  insert into app_login_log (username, ok) values (p_username, true);
  delete from app_sessions where expires_at < now();
  delete from app_login_log where at < now() - interval '7 days';
  tok := encode(gen_random_bytes(32), 'hex');
  insert into app_sessions (token_hash, user_id, expires_at)
    values (encode(digest(tok, 'sha256'), 'hex'), u.id, now() + interval '60 days');
  return tok;
end;
$$;

create or replace function app_user_of(p_token text)
returns uuid
language sql
security definer
set search_path = public, extensions
as $$
  select user_id from app_sessions
  where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex') and expires_at > now();
$$;

-- خواندن داده‌های ذخیره‌شده
create or replace function app_pull(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  uid uuid := app_user_of(p_token);
  d jsonb;
begin
  if uid is null then
    raise exception 'invalid_token';
  end if;
  select data into d from app_state where user_id = uid;
  return coalesce(d, '{}'::jsonb);
end;
$$;

-- نوشتن داده‌ها (برنامه قبل از نوشتن، داده‌های دو طرف را یکی می‌کند)
create or replace function app_push(p_token text, p_data jsonb)
returns timestamptz
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  uid uuid := app_user_of(p_token);
  ts timestamptz := now();
begin
  if uid is null then
    raise exception 'invalid_token';
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 5000000 then
    raise exception 'bad_data';
  end if;
  insert into app_state (user_id, data, updated_at) values (uid, p_data, ts)
    on conflict (user_id) do update set data = excluded.data, updated_at = excluded.updated_at;
  return ts;
end;
$$;

-- ساخت کاربر یا عوض کردن رمز (فقط مدیر پایگاه‌داده می‌تواند اجرا کند)
create or replace function app_set_user(p_username text, p_password text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if length(coalesce(p_password, '')) < 8 then
    raise exception 'password_too_short';
  end if;
  insert into app_users (username, pass_hash)
    values (lower(trim(p_username)), crypt(p_password, gen_salt('bf', 10)))
    on conflict (username) do update set pass_hash = excluded.pass_hash;
  delete from app_sessions where user_id = (select id from app_users where username = lower(trim(p_username)));
end;
$$;

revoke all on function app_login(text, text), app_pull(text), app_push(text, jsonb), app_user_of(text), app_set_user(text, text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    grant execute on function app_login(text, text), app_pull(text), app_push(text, jsonb) to anon, authenticated;
    revoke all on function app_set_user(text, text), app_user_of(text) from anon, authenticated;
  end if;
end;
$$;

-- آخرین قدم: این خط را جداگانه و با رمز واقعی خودتان اجرا کنید (فقط داخل SQL Editor):
-- select app_set_user('mohammadhosein', 'رمز-خودتان-را-اینجا-بنویسید');
