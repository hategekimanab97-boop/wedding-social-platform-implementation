# Supabase setup

The app's public Supabase URL and anon key only connect the frontend to Supabase. Applying database migrations also requires a PostgreSQL connection string; do not use the service-role key for this.

## Configure local credentials

Add these values to the ignored `.env.local` file in the repository root:

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
POSTGRES_URL_NON_POOLING=
```

Get the complete PostgreSQL connection string from your Supabase project's **Connect** panel and replace any password placeholder with your database password. URL-encode reserved password characters before inserting the URI. Keep it private and do not commit `.env.local` or share its contents. `.env.example` lists the variable names without credentials.

## Apply database migrations

From the repository root, run:

```sh
pnpm db:migrate
```

The runner applies numbered files from `supabase/migrations` in order, records successful migrations in the private `_dj_migrations` schema, and skips files already applied. Each migration and its tracking record are committed together.

The application cannot complete authentication, storage, messaging, or gallery operations until the migrations are applied to the Supabase project.

## Create Bride and Groom invitations

The couple signup page accepts only valid invitation tokens; it does not let people choose a privileged role themselves. To create the initial Bride and Groom links, set `POSTGRES_URL_NON_POOLING` in `.env.local` and run:

```sh
pnpm db:create-couple-invitations -- --base-url https://your-site.example --bride-email bride@example.com --groom-email groom@example.com
```

Use the actual site origin for `--base-url` (for local preview, `http://localhost:3001` is allowed). The command creates both invitations in one transaction, prints each private link once, and uses the schema's 14-day expiration. Send each link only to its intended recipient. The role slots must be empty and the email addresses must not already have accounts; the command refuses to overwrite demo or existing accounts. Use `--check-only` with the same arguments to validate availability without creating links.

The links contain bearer tokens. Do not commit them, include them in screenshots, or post them publicly. Once an invitation is accepted, the token is marked used and cannot be reused.

## Create demo accounts

To provision test logins for the default wedding, add the Supabase `service_role` secret as `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`. Keep it server-only; never add a `NEXT_PUBLIC_` prefix or commit/share it.

The shared Profile page also uses this server-only key for account deletion. Deletion requires the account password, removes the login, profile and stories, and preserves shared conversations with the deleted participant anonymized. The last BRIDE/GROOM manager cannot delete their account until another couple manager is added.

Run:

```sh
pnpm db:seed-demo
```

The script creates one BRIDE, one GROOM, and one GUEST test account using confirmed emails and randomly generated passwords. It refuses to overwrite existing demo emails or replace an already-assigned couple role. Save the displayed passwords and change them after signing in.

## Story expiration

Stories are only readable by authenticated GUEST members of the same wedding and expire exactly 24 hours after the database records their creation time. Signed image URLs cannot outlive the story. Expired stories disappear from active guest views immediately; a Vercel Cron job removes expired image objects and rows every 15 minutes.

Set a strong random `CRON_SECRET` in the Vercel project environment. Keep `SUPABASE_SERVICE_ROLE_KEY` server-only as well. The cron endpoint rejects requests without `Authorization: Bearer <CRON_SECRET>`.

## Voice messages

Voice recordings are captured as mono 16 kHz WAV in the browser so preview and sent-message playback do not depend on WebM/Opus decoder support. The sender can replay a recording before sending and replay it from the conversation afterward. The 5-minute recording limit produces WAV files within the voice bucket's 10 MiB size limit.

Guests can optionally enable browser noise suppression before recording. It is off by default and only requested when the browser reports support; it reduces some background noise but cannot replace selecting and positioning the correct microphone.

Guests can unsend their own text, image, and voice messages at any time. Recipients see a “Message unsent” placeholder, and attached media is removed from private storage. This uses migration `005_guest_message_unsend.sql`.

Existing voice notes keep their original format. A previously saved WebM note that a device cannot decode must be recorded and sent again for normalized playback.
