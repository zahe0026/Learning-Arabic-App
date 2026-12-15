-- =====================================================================
--  Fusha – Arabisk bog 1: database til Supabase
--
--  Sådan bruges filen:
--   1. Ret brugernavn, navn og startkode for dig selv (læreren) HELT NEDERST.
--   2. Supabase → SQL Editor → New query → indsæt HELE filen → Run.
--
--  Filen kan køres igen senere (fx efter en opdatering) uden at slette data.
--
--  Sikkerhed: Alle tabeller ligger i skemaet "fusha", som ikke er synligt
--  udefra. Appen kan KUN kalde funktionerne public.fusha_*, og de tjekker
--  selv, hvem der er logget ind, og om brugeren er lærer. Koder gemmes kun
--  som bcrypt-hash, og efter 8 forkerte forsøg låses brugeren i 10 minutter.
-- =====================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create schema if not exists fusha;
revoke all on schema fusha from public;

-- ---------------------------------------------------------------------
--  Tabeller
-- ---------------------------------------------------------------------
create table if not exists fusha.teams (
  id          bigint generated always as identity primary key,
  name        text not null unique,
  created_at  timestamptz not null default now()
);

create table if not exists fusha.users (
  id             uuid primary key default gen_random_uuid(),
  username       text not null unique,
  display_name   text not null,
  pw_hash        text not null,
  role           text not null default 'member' check (role in ('admin','member')),
  team_id        bigint references fusha.teams(id) on delete set null,
  active         boolean not null default true,
  must_change    boolean not null default true,
  failed_logins  int not null default 0,
  locked_until   timestamptz,
  created_at     timestamptz not null default now(),
  last_seen      timestamptz
);

create table if not exists fusha.sessions (
  token_hash  text primary key,
  user_id     uuid not null references fusha.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);
create index if not exists sessions_user_idx on fusha.sessions(user_id);

-- Elevens samlede fremgang (samme felter som appen gemmer lokalt)
create table if not exists fusha.progress (
  user_id     uuid primary key references fusha.users(id) on delete cascade,
  xp          int  not null default 0,
  streak      int  not null default 0,
  last_day    text not null default '',
  done        jsonb not null default '{}'::jsonb,
  miss        jsonb not null default '[]'::jsonb,
  updated_at  timestamptz not null default now()
);

-- Én række pr. gennemført (eller opgivet) lektion
create table if not exists fusha.lesson_results (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references fusha.users(id) on delete cascade,
  lesson_id   text not null,
  dars        int,
  correct     int not null default 0,
  wrong       int not null default 0,
  xp          int not null default 0,
  completed   boolean not null,
  created_at  timestamptz not null default now()
);
create index if not exists lesson_results_user_idx on fusha.lesson_results(user_id, created_at desc);

-- Én række pr. besvaret opgave (bruges til "svære opgaver" og præcision)
create table if not exists fusha.answers (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references fusha.users(id) on delete cascade,
  lesson_id   text not null,
  item_key    text not null,
  item_label  text not null,
  correct     boolean not null,
  created_at  timestamptz not null default now()
);
create index if not exists answers_item_idx on fusha.answers(item_key);
create index if not exists answers_user_idx on fusha.answers(user_id);

alter table fusha.teams          enable row level security;
alter table fusha.users          enable row level security;
alter table fusha.sessions       enable row level security;
alter table fusha.progress       enable row level security;
alter table fusha.lesson_results enable row level security;
alter table fusha.answers        enable row level security;
revoke all on all tables in schema fusha from public, anon, authenticated;

-- ---------------------------------------------------------------------
--  Interne hjælpefunktioner (kan ikke kaldes udefra)
-- ---------------------------------------------------------------------
create or replace function fusha.th(p_token text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
$$;

-- Hvem er logget ind? Fejler med kode 28000, hvis sessionen er ugyldig.
create or replace function fusha.uid(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  select s.user_id into v
    from fusha.sessions s join fusha.users u on u.id = s.user_id
   where s.token_hash = fusha.th(p_token) and s.expires_at > now() and u.active;
  if v is null then
    raise exception 'Du er ikke logget ind' using errcode = '28000';
  end if;
  update fusha.users set last_seen = now()
   where id = v and (last_seen is null or last_seen < now() - interval '1 minute');
  return v;
end $$;

create or replace function fusha.admin_uid(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid := fusha.uid(p_token);
begin
  if not exists (select 1 from fusha.users where id = v and role = 'admin') then
    raise exception 'Kun lærere har adgang til dette' using errcode = '42501';
  end if;
  return v;
end $$;

create or replace function fusha.hash(p text) returns text
language sql volatile set search_path = '' as $$
  select extensions.crypt(p, extensions.gen_salt('bf', 10))
$$;

create or replace function fusha.valid_code(p text) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if p is null or length(p) < 6 then
    raise exception 'Koden skal være mindst 6 tegn' using errcode = '22023';
  end if;
  if length(p) > 72 then
    raise exception 'Koden må højst være 72 tegn' using errcode = '22023';
  end if;
end $$;

create or replace function fusha.clean_username(p text) returns text
language plpgsql immutable set search_path = '' as $$
declare v text := lower(trim(coalesce(p, '')));
begin
  if v !~ '^[a-z0-9._-]{2,32}$' then
    raise exception 'Brugernavnet må kun indeholde a-z, 0-9, punktum, bindestreg og understreg (2-32 tegn)'
      using errcode = '22023';
  end if;
  return v;
end $$;

create or replace function fusha.user_json(p uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', u.id, 'username', u.username, 'name', u.display_name,
           'role', u.role, 'must_change', u.must_change, 'team_id', u.team_id, 'team', t.name)
    from fusha.users u left join fusha.teams t on t.id = u.team_id
   where u.id = p
$$;

create or replace function fusha.create_user(p_username text, p_name text, p_code text,
                                             p_role text, p_team bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; un text := fusha.clean_username(p_username);
begin
  perform fusha.valid_code(p_code);
  if coalesce(trim(p_name), '') = '' then
    raise exception 'Skriv et navn' using errcode = '22023';
  end if;
  if p_role not in ('admin', 'member') then
    raise exception 'Ukendt rolle' using errcode = '22023';
  end if;
  if exists (select 1 from fusha.users where username = un) then
    raise exception 'Brugernavnet "%" er allerede taget', un using errcode = '23505';
  end if;
  insert into fusha.users (username, display_name, pw_hash, role, team_id, must_change)
  values (un, trim(p_name), fusha.hash(p_code), p_role, p_team, true)
  returning id into v;
  return v;
end $$;

create or replace function fusha.create_first_admin(p_username text, p_name text, p_code text)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from fusha.users where username = lower(trim(p_username))) then
    return 'Brugeren findes allerede – intet ændret';
  end if;
  perform fusha.create_user(p_username, p_name, p_code, 'admin', null);
  return 'Lærer oprettet: ' || lower(trim(p_username));
end $$;

-- ---------------------------------------------------------------------
--  Login og egen konto
-- ---------------------------------------------------------------------
create or replace function public.fusha_login(p_username text, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u fusha.users%rowtype; tok text;
begin
  select * into u from fusha.users where username = lower(trim(coalesce(p_username, '')));
  if not found then
    perform pg_sleep(0.4);
    return jsonb_build_object('ok', false, 'error', 'Forkert brugernavn eller kode');
  end if;
  if u.locked_until is not null and u.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'For mange forkerte forsøg. Vent 10 minutter og prøv igen.');
  end if;
  if u.pw_hash <> extensions.crypt(coalesce(p_code, ''), u.pw_hash) then
    update fusha.users
       set failed_logins = case when failed_logins + 1 >= 8 then 0 else failed_logins + 1 end,
           locked_until  = case when failed_logins + 1 >= 8 then now() + interval '10 minutes' else null end
     where id = u.id;
    return jsonb_build_object('ok', false, 'error', 'Forkert brugernavn eller kode');
  end if;
  if not u.active then
    return jsonb_build_object('ok', false, 'error', 'Din bruger er slået fra. Kontakt din lærer.');
  end if;
  delete from fusha.sessions where expires_at < now();
  tok := encode(extensions.gen_random_bytes(32), 'hex');
  insert into fusha.sessions (token_hash, user_id, expires_at)
  values (fusha.th(tok), u.id, now() + interval '60 days');
  update fusha.users set failed_logins = 0, locked_until = null, last_seen = now() where id = u.id;
  return jsonb_build_object('ok', true, 'token', tok, 'user', fusha.user_json(u.id));
end $$;

create or replace function public.fusha_me(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return fusha.user_json(fusha.uid(p_token));
end $$;

create or replace function public.fusha_logout(p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from fusha.sessions where token_hash = fusha.th(p_token);
  return true;
end $$;

create or replace function public.fusha_change_code(p_token text, p_old text, p_new text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := fusha.uid(p_token); h text;
begin
  select pw_hash into h from fusha.users where id = v;
  if h <> extensions.crypt(coalesce(p_old, ''), h) then
    raise exception 'Den nuværende kode er forkert' using errcode = '28P01';
  end if;
  perform fusha.valid_code(p_new);
  if p_new = p_old then
    raise exception 'Den nye kode skal være forskellig fra den gamle' using errcode = '22023';
  end if;
  update fusha.users set pw_hash = fusha.hash(p_new), must_change = false where id = v;
  -- log andre enheder ud
  delete from fusha.sessions where user_id = v and token_hash <> fusha.th(p_token);
  return fusha.user_json(v);
end $$;

-- ---------------------------------------------------------------------
--  Fremgang
-- ---------------------------------------------------------------------
create or replace function public.fusha_get_progress(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := fusha.uid(p_token); r jsonb;
begin
  select jsonb_build_object('xp', xp, 'streak', streak, 'last', last_day, 'done', done, 'miss', miss)
    into r from fusha.progress where user_id = v;
  return r;
end $$;

-- Gemmer fremgang og fletter med det, der allerede ligger på serveren
-- (så to enheder ikke overskriver hinanden). Returnerer den flettede fremgang.
create or replace function public.fusha_save_progress(p_token text, p_state jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := fusha.uid(p_token); r jsonb;
begin
  if jsonb_typeof(p_state) is distinct from 'object' or octet_length(p_state::text) > 300000 then
    raise exception 'Ugyldige data' using errcode = '22023';
  end if;
  insert into fusha.progress as p (user_id, xp, streak, last_day, done, miss, updated_at)
  values (v,
          greatest(0, coalesce((p_state->>'xp')::int, 0)),
          greatest(0, coalesce((p_state->>'streak')::int, 0)),
          left(coalesce(p_state->>'last', ''), 10),
          case when jsonb_typeof(p_state->'done') = 'object' then p_state->'done' else '{}'::jsonb end,
          case when jsonb_typeof(p_state->'miss') = 'array'  then p_state->'miss' else '[]'::jsonb end,
          now())
  on conflict (user_id) do update set
    xp         = greatest(p.xp, excluded.xp),
    done       = p.done || excluded.done,
    streak     = case when excluded.last_day >= p.last_day then excluded.streak else p.streak end,
    last_day   = greatest(p.last_day, excluded.last_day),
    miss       = excluded.miss,
    updated_at = now();
  select jsonb_build_object('xp', xp, 'streak', streak, 'last', last_day, 'done', done, 'miss', miss)
    into r from fusha.progress where user_id = v;
  return r;
end $$;

-- Gemmer resultatet af én lektion + de enkelte svar
create or replace function public.fusha_record_lesson(p_token text, p_lesson jsonb, p_answers jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v uuid := fusha.uid(p_token); v_at timestamptz;
begin
  v_at := least(coalesce((p_lesson->>'at')::timestamptz, now()), now());
  insert into fusha.lesson_results (user_id, lesson_id, dars, correct, wrong, xp, completed, created_at)
  values (v,
          left(coalesce(p_lesson->>'lesson', '?'), 40),
          nullif(p_lesson->>'dars', '')::int,
          greatest(0, coalesce((p_lesson->>'correct')::int, 0)),
          greatest(0, coalesce((p_lesson->>'wrong')::int, 0)),
          least(greatest(0, coalesce((p_lesson->>'xp')::int, 0)), 50),
          coalesce((p_lesson->>'completed')::boolean, false),
          v_at);
  if jsonb_typeof(p_answers) = 'array' then
    insert into fusha.answers (user_id, lesson_id, item_key, item_label, correct, created_at)
    select v, left(coalesce(a->>'lesson', '?'), 40), left(coalesce(a->>'key', '?'), 64),
           left(coalesce(a->>'label', ''), 300), coalesce((a->>'ok')::boolean, false), v_at
      from jsonb_array_elements(p_answers) with ordinality as x(a, i)
     where i <= 300;
  end if;
  return true;
end $$;

-- ---------------------------------------------------------------------
--  Lærer: overblik og statistik
-- ---------------------------------------------------------------------
create or replace function public.fusha_admin_overview(p_token text, p_team bigint default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform fusha.admin_uid(p_token);
  select coalesce(jsonb_agg(x order by x.name), '[]'::jsonb) into r from (
    select u.id, u.username, u.display_name as name, u.active, u.team_id, t.name as team,
           u.last_seen, u.created_at, u.must_change,
           coalesce(p.xp, 0) as xp, coalesce(p.streak, 0) as streak, p.last_day,
           coalesce(p.done, '{}'::jsonb) as done,
           coalesce(a.correct, 0) as correct, coalesce(a.wrong, 0) as wrong,
           coalesce(l.week_lessons, 0) as week_lessons, coalesce(l.week_xp, 0) as week_xp,
           l.last_lesson
      from fusha.users u
      left join fusha.teams t on t.id = u.team_id
      left join fusha.progress p on p.user_id = u.id
      left join (select user_id, count(*) filter (where correct) as correct,
                        count(*) filter (where not correct) as wrong
                   from fusha.answers group by user_id) a on a.user_id = u.id
      left join (select user_id,
                        count(*) filter (where completed and created_at > now() - interval '7 days') as week_lessons,
                        coalesce(sum(xp) filter (where created_at > now() - interval '7 days'), 0) as week_xp,
                        max(created_at) as last_lesson
                   from fusha.lesson_results group by user_id) l on l.user_id = u.id
     where u.role = 'member' and (p_team is null or u.team_id = p_team)
  ) x;
  return r;
end $$;

create or replace function public.fusha_admin_student(p_token text, p_user uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform fusha.admin_uid(p_token);
  return jsonb_build_object(
    'user', (select jsonb_build_object('id', u.id, 'username', u.username, 'name', u.display_name,
                     'role', u.role, 'active', u.active, 'team_id', u.team_id, 'team', t.name,
                     'last_seen', u.last_seen, 'created_at', u.created_at, 'must_change', u.must_change)
               from fusha.users u left join fusha.teams t on t.id = u.team_id where u.id = p_user),
    'progress', (select jsonb_build_object('xp', xp, 'streak', streak, 'last', last_day, 'done', done)
                   from fusha.progress where user_id = p_user),
    'totals', (select jsonb_build_object('correct', count(*) filter (where correct),
                                         'wrong', count(*) filter (where not correct))
                 from fusha.answers where user_id = p_user),
    'lessons', coalesce((select jsonb_agg(x order by x.created_at desc) from (
                   select lesson_id, dars, correct, wrong, xp, completed, created_at
                     from fusha.lesson_results where user_id = p_user
                    order by created_at desc limit 40) x), '[]'::jsonb),
    'weak', coalesce((select jsonb_agg(x order by x.wrong desc, x.attempts desc) from (
                   select item_key as key, max(item_label) as label, max(lesson_id) as lesson,
                          count(*) as attempts, count(*) filter (where not correct) as wrong
                     from fusha.answers where user_id = p_user
                    group by item_key having count(*) filter (where not correct) > 0
                    order by 5 desc, 4 desc limit 12) x), '[]'::jsonb),
    'days', coalesce((select jsonb_agg(x order by x.day) from (
                   select to_char(created_at at time zone 'Europe/Copenhagen', 'YYYY-MM-DD') as day,
                          sum(xp) as xp, count(*) filter (where completed) as lessons
                     from fusha.lesson_results
                    where user_id = p_user and created_at > now() - interval '28 days'
                    group by 1) x), '[]'::jsonb)
  );
end $$;

create or replace function public.fusha_admin_hard(p_token text, p_team bigint default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform fusha.admin_uid(p_token);
  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(x order by x.pct desc, x.wrong desc) from (
        select a.item_key as key, max(a.item_label) as label, max(a.lesson_id) as lesson,
               count(*) as attempts, count(*) filter (where not a.correct) as wrong,
               count(distinct a.user_id) filter (where not a.correct) as students,
               round(100.0 * count(*) filter (where not a.correct) / count(*)) as pct
          from fusha.answers a join fusha.users u on u.id = a.user_id
         where u.role = 'member' and (p_team is null or u.team_id = p_team)
         group by a.item_key
        having count(*) >= 3 and count(*) filter (where not a.correct) > 0
         order by 7 desc, 5 desc limit 40) x), '[]'::jsonb),
    'lessons', coalesce((select jsonb_agg(x order by x.pct desc) from (
        select a.lesson_id as lesson, count(*) as attempts,
               count(*) filter (where not a.correct) as wrong,
               count(distinct a.user_id) as students,
               round(100.0 * count(*) filter (where not a.correct) / count(*)) as pct
          from fusha.answers a join fusha.users u on u.id = a.user_id
         where u.role = 'member' and (p_team is null or u.team_id = p_team)
         group by a.lesson_id having count(*) >= 5) x), '[]'::jsonb)
  );
end $$;

-- ---------------------------------------------------------------------
--  Lærer: brugere og hold
-- ---------------------------------------------------------------------
create or replace function public.fusha_admin_users(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform fusha.admin_uid(p_token);
  return jsonb_build_object(
    'users', coalesce((select jsonb_agg(x order by x.role, x.name) from (
        select u.id, u.username, u.display_name as name, u.role, u.active, u.team_id, t.name as team,
               u.last_seen, u.must_change, u.created_at
          from fusha.users u left join fusha.teams t on t.id = u.team_id) x), '[]'::jsonb),
    'teams', coalesce((select jsonb_agg(x order by x.name) from (
        select t.id, t.name,
               (select count(*) from fusha.users u where u.team_id = t.id and u.role = 'member') as members
          from fusha.teams t) x), '[]'::jsonb)
  );
end $$;

create or replace function public.fusha_admin_create_user(p_token text, p_username text, p_name text,
                                                          p_code text, p_team bigint default null,
                                                          p_role text default 'member')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  perform fusha.admin_uid(p_token);
  v := fusha.create_user(p_username, p_name, p_code, coalesce(p_role, 'member'), p_team);
  return fusha.user_json(v);
end $$;

create or replace function public.fusha_admin_update_user(p_token text, p_user uuid,
                                                          p_name text default null,
                                                          p_team bigint default null,
                                                          p_clear_team boolean default false,
                                                          p_role text default null,
                                                          p_active boolean default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := fusha.admin_uid(p_token);
begin
  if p_user = me and (p_active = false or p_role = 'member') then
    raise exception 'Du kan ikke slå dig selv fra eller fjerne din egen lærer-rolle' using errcode = '22023';
  end if;
  if p_role is not null and p_role not in ('admin', 'member') then
    raise exception 'Ukendt rolle' using errcode = '22023';
  end if;
  update fusha.users set
    display_name = coalesce(nullif(trim(p_name), ''), display_name),
    team_id      = case when p_clear_team then null else coalesce(p_team, team_id) end,
    role         = coalesce(p_role, role),
    active       = coalesce(p_active, active)
  where id = p_user;
  if not found then
    raise exception 'Brugeren findes ikke' using errcode = '22023';
  end if;
  if p_active = false then
    delete from fusha.sessions where user_id = p_user;
  end if;
  return fusha.user_json(p_user);
end $$;

create or replace function public.fusha_admin_reset_code(p_token text, p_user uuid, p_code text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform fusha.admin_uid(p_token);
  perform fusha.valid_code(p_code);
  update fusha.users
     set pw_hash = fusha.hash(p_code), must_change = true, failed_logins = 0, locked_until = null
   where id = p_user;
  if not found then
    raise exception 'Brugeren findes ikke' using errcode = '22023';
  end if;
  delete from fusha.sessions where user_id = p_user and token_hash <> fusha.th(p_token);
  return true;
end $$;

create or replace function public.fusha_admin_delete_user(p_token text, p_user uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := fusha.admin_uid(p_token);
begin
  if p_user = me then
    raise exception 'Du kan ikke slette dig selv' using errcode = '22023';
  end if;
  delete from fusha.users where id = p_user;
  return found;
end $$;

create or replace function public.fusha_admin_save_team(p_token text, p_name text, p_id bigint default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare n text := trim(coalesce(p_name, '')); v bigint;
begin
  perform fusha.admin_uid(p_token);
  if n = '' then
    raise exception 'Skriv et navn til holdet' using errcode = '22023';
  end if;
  if exists (select 1 from fusha.teams where lower(name) = lower(n) and id is distinct from p_id) then
    raise exception 'Der findes allerede et hold med det navn' using errcode = '23505';
  end if;
  if p_id is null then
    insert into fusha.teams (name) values (n) returning id into v;
  else
    update fusha.teams set name = n where id = p_id returning id into v;
  end if;
  return jsonb_build_object('id', v, 'name', n);
end $$;

create or replace function public.fusha_admin_delete_team(p_token text, p_id bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform fusha.admin_uid(p_token);
  delete from fusha.teams where id = p_id;   -- elever beholdes, de mister bare holdet
  return found;
end $$;

-- ---------------------------------------------------------------------
--  Rettigheder: kun public.fusha_* kan kaldes af appen
-- ---------------------------------------------------------------------
revoke execute on all functions in schema fusha from public;
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'fusha\_%'
  loop
    execute format('revoke execute on function %s from public', f.sig);
    execute format('grant execute on function %s to anon, authenticated', f.sig);
  end loop;
end $$;

notify pgrst, 'reload schema';

-- =====================================================================
--  DIN LÆRER-BRUGER  –  ret de tre værdier herunder, før du kører filen
--  (brugernavn, dit navn, startkode på mindst 6 tegn).
--  Du bliver bedt om at vælge en ny kode første gang, du logger ind.
-- =====================================================================
select fusha.create_first_admin('laerer', 'Lærer', 'skift-mig-123');
