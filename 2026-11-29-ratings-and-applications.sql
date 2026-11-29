-- RFA upgrade: 1–99 player ratings and player rating applications.
-- Run once in the Supabase SQL Editor. Existing ratings are clamped into the new range.
begin;

alter table public.players drop constraint if exists players_rating_check;
update public.players set rating = greatest(1, least(99, rating));
alter table public.players alter column rating set default 1;
alter table public.players add constraint players_rating_check check (rating between 1 and 99);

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

alter table public.rating_applications enable row level security;

drop policy if exists "applicants read own applications or admin" on public.rating_applications;
create policy "applicants read own applications or admin"
 on public.rating_applications for select
 using (auth_user_id = auth.uid() or public.is_rfa_admin());

drop policy if exists "authenticated users submit own applications" on public.rating_applications;
create policy "authenticated users submit own applications"
 on public.rating_applications for insert
 with check (auth_user_id = auth.uid());

drop policy if exists "admin review applications" on public.rating_applications;
create policy "admin review applications"
 on public.rating_applications for update
 using (public.is_rfa_admin())
 with check (public.is_rfa_admin());

grant select, insert, update on table public.rating_applications to authenticated;

commit;
