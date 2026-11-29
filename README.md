# RFA Platform

Discord-linked player accounts, one overall player rating out of 100, leagues, tournaments, club logos, match results, shared Supabase database and admin management. See `SETUP.md` for setup and migration instructions.


## Latest update
- Player ratings now use whole numbers from 1–99.
- Admins can create multiple leagues (the existing league manager supports multiple independent leagues).
- Signed-in players can submit rating applications with Discord ID, Roblox User, Position, and Clubs.
- Admins can approve or reject applications. Approving adds the applicant to the player list with an initial rating of 1; admins can then set their rating.
- For an existing Supabase project, run `supabase/migrations/2026-11-29-ratings-and-applications.sql` once in the Supabase SQL Editor.
