-- RFA shared database schema (run in Supabase SQL Editor)
create extension if not exists pgcrypto;

create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 discord_user_id text unique,
 discord_username text,
 avatar_url text,
 is_admin boolean not null default false,
 created_at timestamptz not null default now()
);
create table if not exists public.leagues (
 id uuid primary key default gen_random_uuid(),
 name text not null unique,
 description text,
 logo_url text,
 created_at timestamptz not null default now()
);
create table if not exists public.clubs (
 id uuid primary key default gen_random_uuid(),
 league_id uuid not null references public.leagues(id) on delete cascade,
 name text not null,
 logo_url text,
 created_at timestamptz not null default now(),
 unique(league_id,name)
);
create table if not exists public.tournaments (
 id uuid primary key default gen_random_uuid(),
 league_id uuid not null references public.leagues(id) on delete cascade,
 name text not null,
 description text,
 created_at timestamptz not null default now()
);
create table if not exists public.players (
 id uuid primary key default gen_random_uuid(),
 auth_user_id uuid not null unique references public.profiles(id) on delete cascade,
 discord_user_id text not null unique,
 discord_username text,
 display_name text not null,
 club_id uuid references public.clubs(id) on delete set null,
 position text check(position in ('GK','DEF','MID','FWD')),
 rating integer not null default 1 check(rating between 1 and 99),
 created_at timestamptz not null default now()
);

create table if not exists public.rating_applications (
 id uuid primary key default gen_random_uuid(),
 auth_user_id uuid not null references public.profiles(id) on delete cascade,
 discord_user_id text not null,
 roblox_user text not null,
 position text not null check(position in ('GK','DEF','MID','FWD')),
 clubs text not null,
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 reviewed_by uuid references public.profiles(id) on delete set null,
 reviewed_at timestamptz,
 created_at timestamptz not null default now()
);

create table if not exists public.matches (
 id uuid primary key default gen_random_uuid(),
 league_id uuid references public.leagues(id) on delete cascade,
 tournament_id uuid references public.tournaments(id) on delete cascade,
 home_club_id uuid not null references public.clubs(id) on delete cascade,
 away_club_id uuid not null references public.clubs(id) on delete cascade,
 home_score integer not null default 0 check(home_score>=0),
 away_score integer not null default 0 check(away_score>=0),
 status text not null default 'scheduled' check(status in ('scheduled','played')),
 match_date date,
 created_at timestamptz not null default now(),
 check(home_club_id <> away_club_id),
 check((league_id is not null and tournament_id is null) or (league_id is null and tournament_id is not null))
);

-- Keep Discord identity data synchronized into the profile row on first login.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public as $$
declare raw jsonb;
begin
 raw := coalesce(new.raw_user_meta_data,'{}'::jsonb);
 insert into public.profiles(id,discord_user_id,discord_username,avatar_url)
 values(
  new.id,
  coalesce(raw->>'provider_id',raw->>'sub'),
  coalesce(raw->>'full_name',raw->>'name',raw->>'preferred_username',raw->>'user_name'),
  coalesce(raw->>'avatar_url',raw->>'picture')
 )
 on conflict(id) do update set
 discord_user_id=coalesce(excluded.discord_user_id,profiles.discord_user_id),
 discord_username=coalesce(excluded.discord_username,profiles.discord_username),
 avatar_url=coalesce(excluded.avatar_url,profiles.avatar_url);
 return new;
end; $$;
drop trigger if exists on_auth_user_created_rfa on auth.users;
create trigger on_auth_user_created_rfa after insert on auth.users for each row execute procedure public.handle_new_user();

create or replace function public.is_rfa_admin()
returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.profiles where id=auth.uid() and is_admin=true);
$$;

alter table public.profiles enable row level security;
alter table public.leagues enable row level security;
alter table public.clubs enable row level security;
alter table public.tournaments enable row level security;
alter table public.players enable row level security;
alter table public.matches enable row level security;
alter table public.rating_applications enable row level security;

-- Public league data is readable by visitors; writes are admin-only.
create policy "profiles read own or admin" on public.profiles for select using (id=auth.uid() or public.is_rfa_admin());
create policy "profiles admin update" on public.profiles for update using (public.is_rfa_admin()) with check (public.is_rfa_admin());
create policy "public read leagues" on public.leagues for select using (true);
create policy "admin manage leagues" on public.leagues for all using (public.is_rfa_admin()) with check (public.is_rfa_admin());
create policy "public read clubs" on public.clubs for select using (true);
create policy "admin manage clubs" on public.clubs for all using (public.is_rfa_admin()) with check (public.is_rfa_admin());
create policy "public read tournaments" on public.tournaments for select using (true);
create policy "admin manage tournaments" on public.tournaments for all using (public.is_rfa_admin()) with check (public.is_rfa_admin());
create policy "public read players" on public.players for select using (true);
create policy "admin manage players" on public.players for all using (public.is_rfa_admin()) with check (public.is_rfa_admin());
create policy "public read matches" on public.matches for select using (true);
create policy "admin manage matches" on public.matches for all using (public.is_rfa_admin()) with check (public.is_rfa_admin());


create policy "applicants read own applications or admin" on public.rating_applications for select using (auth_user_id=auth.uid() or public.is_rfa_admin());
create policy "authenticated users submit own applications" on public.rating_applications for insert with check (auth_user_id=auth.uid());
create policy "admin review applications" on public.rating_applications for update using (public.is_rfa_admin()) with check (public.is_rfa_admin());
grant select, insert, update on table public.rating_applications to authenticated;

-- Public bucket for team and league crest images.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('rfa-logos','rfa-logos',true,5242880,array['image/png','image/jpeg','image/webp','image/svg+xml'])
on conflict(id) do nothing;
create policy "public read RFA logos" on storage.objects for select using (bucket_id='rfa-logos');
create policy "admin upload RFA logos" on storage.objects for insert with check (bucket_id='rfa-logos' and public.is_rfa_admin());
create policy "admin update RFA logos" on storage.objects for update using (bucket_id='rfa-logos' and public.is_rfa_admin()) with check (bucket_id='rfa-logos' and public.is_rfa_admin());
create policy "admin delete RFA logos" on storage.objects for delete using (bucket_id='rfa-logos' and public.is_rfa_admin());

-- After your first Discord login, replace the UUID below with your profile id:
-- update public.profiles set is_admin=true where id='YOUR-AUTH-USER-UUID';


-- Existing installations: run supabase/migrations/2026-11-29-ratings-and-applications.sql once.
