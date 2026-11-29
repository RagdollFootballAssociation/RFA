# RFA Platform — setup guide

This is the upgraded RFA website with Discord OAuth, a shared Supabase database, admin permissions, player-to-Discord linking, league/tournament management, club logos, match results and ratings.

## 1. Create the shared database
1. Create a project at https://supabase.com/.
2. Open **SQL Editor** in the Supabase dashboard.
3. Run the complete contents of `supabase/schema.sql`.
4. Open **Project Settings → API** and copy the Project URL and anon/publishable key.
5. Copy `config.example.js` to `config.js`, then paste those two values into `config.js`.
   - Do not use the `service_role` / secret key in browser code.

## 2. Configure Discord login
1. Open the Discord Developer Portal: https://discord.com/developers/applications
2. Create an application for RFA.
3. Under **OAuth2**, add the Supabase callback URL shown in Supabase → Authentication → Providers → Discord. It looks like:
   `https://YOUR-PROJECT.supabase.co/auth/v1/callback`
4. Copy the Discord Client ID and Client Secret into Supabase → Authentication → Providers → Discord and enable the provider.
5. In Supabase → Authentication → URL Configuration, add your website URL to **Site URL** and **Redirect URLs** (for local testing you can use `http://localhost:8000/**`).

## 3. Make yourself the first admin
1. Run the site and sign in once using your Discord account.
2. In Supabase → Table Editor → `profiles`, find your profile. Copy its `id` (UUID).
3. In SQL Editor run:
   ```sql
   update public.profiles set is_admin = true where id = 'PASTE-YOUR-UUID-HERE';
   ```
4. Refresh the RFA site. The Admin tab should now appear.

## 4. Run the website locally
The browser module imports need a local web server (do not open `index.html` as a `file://` URL).

With Python installed:
```bash
python -m http.server 8000
```
Then open `http://localhost:8000`.

## 5. Publish it
Upload the contents of this folder to a static host such as Netlify, Vercel, or Cloudflare Pages. Add the published URL to Supabase Auth's allowed redirect URLs.

## How player linking works
- A player signs in with Discord once. Supabase creates their authenticated account and the database trigger creates their `profiles` row.
- An admin enters the player's Discord user ID in the Admin panel and assigns their RFA display name, club, position and starting rating.
- The player row stores the authenticated Supabase user UUID and Discord user ID together. Ratings belong to that linked player row.
- Players cannot change ratings or admin permissions. Only a database-approved RFA admin can change league data.

## Included admin actions
- Create and delete leagues.
- Upload league logos and club badges.
- Add and delete clubs.
- Create and delete tournaments.
- Add and delete fixtures/results.
- Register/link players, change their ratings and delete player records.

## Important notes / production hardening
- This is a deployable starter, but it is not connected to your Supabase project until you complete the steps above and add your project keys.
- Admin status is controlled server-side by the `profiles.is_admin` column and RLS policies. Do not expose a service-role key in the website.
- Deleting a league cascades to its clubs, tournaments and matches; a club deletion cascades to its matches and sets its players' club to null. Logo files already uploaded to Storage are not automatically removed by row deletion, so periodically clean unused images from the `rfa-logos` bucket.
- The rating system is one overall RFA rating out of 100 per Discord-linked player. There are no individual match ratings or separate attribute ratings.
- For stronger operations, consider adding audit logs, rate limits, admin MFA and backups before a large public launch.


## Rating scale
RFA uses one overall player rating from **0 to 100**. There are no individual match ratings and no separate pace/shooting/passing/defending attributes.

If you already ran the previous 0–10 database schema, run the migration statements at the bottom of `supabase/schema.sql` (remove the leading `--` from those five SQL lines) once in Supabase SQL Editor. This converts existing ratings to the 0–100 scale.


## Upgrade to ratings 1–99 and player applications
For an existing RFA Supabase project, open **SQL Editor**, create a new query, paste the contents of `supabase/migrations/2026-11-29-ratings-and-applications.sql`, and click **Run** once. This migration changes existing player ratings into the 1–99 range and creates the rating-application table and its access policies.

Keep your existing local `config.js` file with your current Supabase URL and publishable key. It is intentionally not included in this ZIP. Do not replace it with `config.example.js`.
