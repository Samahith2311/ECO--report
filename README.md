# EcoReport

Citizens of Mysuru report environmental problems (air and water pollution, illegal dumping, noise, deforestation), follow each complaint with a tracking ID, and see public statistics. Authorities manage complaints from an admin area.

Built with Next.js 16 (App Router), React 19, Tailwind CSS 4, PostgreSQL on [Neon](https://neon.tech) (through the `pg` package), Recharts and Leaflet. Admin sign-in uses bcrypt password hashes and a signed session cookie (`jose`).

**Live site:** [eco-report-1f3l.onrender.com](https://eco-report-1f3l.onrender.com/) (hosted on Render, database on Neon). Admins sign in at [/admin/login](https://eco-report-1f3l.onrender.com/admin/login).

The project first ran on Supabase and was migrated to Neon; the database design is unchanged.

## Features

- **Report** a problem in three short steps (the problem, place and time, your details) with inline checks and an optional map pin from the device's current location. The success screen shows a tracking ID with a copy button.
- **Track** a complaint by its ID: current status in plain words, a timeline of every status change (with the steps still to come), and the actions the authorities recorded.
- **Public dashboard**: total, resolved, in progress and rejected counts (they add up to the total, and the percentages to 100), complaints by status and by type, a monthly trend, average time to resolve, the most reported places and a map.
- **Admin area**: complaint list with status and type filters and a quick search, and a detail page to change the status, record actions (interventions) and give a reason when a complaint is rejected.
- **Accessible design**: WCAG AA colour contrast, 44px touch targets, keyboard focus rings, a skip link, screen-reader labels, loading skeletons, friendly error states and reduced motion when the device asks for it.

## Pages

| Route | Who | What it does |
|---|---|---|
| `/` | everyone | Intro, the two main actions and live counters |
| `/report` | everyone | Three-step complaint form (optional location pin). Shows the tracking ID on success |
| `/track?id=ECO-2026-0001` | everyone | Status, timeline and interventions for one complaint |
| `/dashboard` | everyone | Complaints by type and status, monthly trend, average time to resolve, top locations, map |
| `/admin/login` | admins | Email and password sign-in |
| `/admin` | admins | All complaints, filter by status and type, search |
| `/admin/ECO-2026-0001` | admins | Reporter details, status change, rejection reason, record interventions |

## How to use

### Citizen

1. Open the home page and choose **Report a problem**.
2. **Step 1, The problem:** pick the type (air, water, dumping, noise, deforestation, other) and describe what you see.
3. **Step 2, Place and time:** type the place (street, area or landmark). Optionally tap **Use my current location** to pin it on the map, and pick the date you noticed it (not in the future; empty means today).
4. **Step 3, Your details:** enter your name and a phone number or email. Only the authorities see these. Check the summary and press **Send report**.
5. Save the **tracking ID** shown on screen (for example `ECO-2026-0022`) with **Copy tracking ID**.
6. Any time later, open **Track**, enter the ID and see the current status, the timeline and every action the authorities recorded.
7. The **Dashboard** shows the public numbers and the map for all complaints (without names or contacts).

### Admin (authorities)

1. Sign in at `/admin/login` with an admin account (see Setup, step 5). After 5 wrong tries from the same network, sign-in is paused for 15 minutes.
2. The **Complaints** list shows the newest complaints first. Filter by status with the chips, by type with the drop-down, or search by tracking ID, place or reporter name.
3. Open a complaint to see its details, map link and the reporter's private contact.
4. **Change status**: pick the new status and press **Save status**. Every change is written to the history automatically, and the citizen sees it on the track page.
   - When you pick **Rejected**, you must give a reason and the department. The reason is saved as an action ("Complaint rejected. Reason: ..."), so the citizen can see why.
5. **Record a new action**: what was done, the department, the date (not in the future; empty means today) and optional remarks. It appears on the citizen's track page straight away.
6. Use **Sign out** when you are done. A session ends by itself after 8 hours.

## How access works

- The browser never talks to the database. Only the Next.js server does, with one connection string (`DATABASE_URL`) and one shared pool (`src/lib/db.ts`, marked `server-only`). Every query is parameterised.
- Public pages read and write only through three database functions: `submit_complaint`, `get_complaint_by_tracking_id` and `get_public_complaints`. None of them returns the reporter's name or contact. The report form sends its answers to a server action (`src/app/report/actions.ts`) that calls `submit_complaint`.
- Admins sign in at `/admin/login`. The server checks the email and the bcrypt password hash in the `admins` table, then sets a session cookie: a JWT signed with `SESSION_SECRET` (HS256), `httpOnly`, `sameSite=lax`, `secure` in production, valid for 8 hours. Wrong details always get the same "Invalid email or password." message.
- `src/proxy.ts` checks the cookie's signature and expiry and sends anyone without a valid one from `/admin` and `/admin/*` to the login page. Every admin page and server action checks the cookie again (`requireAdmin()` in `src/lib/auth.ts`), because a server action is a plain POST request that could skip the page.
- Only those admin-checked server actions change a status or add an intervention. Their checks (valid status, rejection reason required, no future dates, length limits) run on the server, and the table `CHECK` constraints back them up.
- Status changes are logged to `status_history` by a database trigger, which is what the timeline shows.

## Database schema

Everything (tables, triggers and functions) is in `db/schema.sql`. Sample data is in `db/seed.sql`.

```mermaid
erDiagram
    complaints ||--o{ interventions : "has actions"
    complaints ||--o{ status_history : "has status changes"
```

One complaint has many interventions and many status history rows. Both child tables point to `complaints.id` with `on delete cascade`, so deleting a complaint also deletes its actions and history. The `admins` table stands on its own.

### `complaints`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | Primary key |
| `tracking_id` | text, unique | Set by a trigger, e.g. `ECO-2026-0001` |
| `complaint_type` | enum `complaint_type_enum` | `air_pollution`, `water_pollution`, `illegal_dumping`, `noise`, `deforestation`, `other` |
| `description` | text | 10 to 2000 characters |
| `location_text` | text | 3 to 300 characters |
| `latitude`, `longitude` | double precision, optional | Valid ranges; both set or both empty |
| `complaint_date` | date | Defaults to today; `submit_complaint` rejects future dates |
| `status` | enum `complaint_status_enum` | `submitted` (default), `under_review`, `action_taken`, `resolved`, `rejected` |
| `reporter_name` | text | 2 to 100 characters, **private** (admins only) |
| `reporter_contact` | text | Phone or email, 3 to 100 characters, **private** |
| `photo_url` | text, optional | Not used yet (see Future scope) |
| `created_at`, `updated_at` | timestamptz | `updated_at` is refreshed by a trigger |

### `interventions` (actions taken by the authorities)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | Primary key |
| `complaint_id` | uuid | Foreign key to `complaints.id` |
| `action_taken` | text | 3 to 1000 characters |
| `department` | text | 2 to 200 characters |
| `intervention_date` | date | Defaults to today; the admin action rejects future dates |
| `remarks` | text, optional | |
| `created_at` | timestamptz | |

### `status_history` (written only by a trigger)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | Primary key |
| `complaint_id` | uuid | Foreign key to `complaints.id` |
| `old_status` | status enum, optional | Empty for the first entry |
| `new_status` | status enum | |
| `changed_at` | timestamptz | When the change happened |

### `admins`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | Primary key |
| `email` | text, unique | Stored in lower case |
| `password_hash` | text | bcrypt hash; the password itself is never stored |
| `created_at` | timestamptz | |

### Functions and triggers

- `submit_complaint(...)`: the only way the public creates a complaint; returns the new tracking ID. Raises error `22023` for a date in the future.
- `get_complaint_by_tracking_id(id)`: one complaint with its interventions and history, without reporter details.
- `get_public_complaints()`: anonymised rows for the dashboard and the home page counters.
- Triggers: `set_tracking_id` (builds the ID), `touch_updated_at`, and `log_status_change` (writes `status_history` for every new complaint and status change).

## Setup

You need Node.js 22 (22.18 or newer) and a free [Neon](https://neon.tech) account.

1. Install dependencies: `npm install`
2. In the Neon console, create a project (or use an existing one) and open **Connect**. Copy the **pooled** connection string (its host contains `-pooler`).
3. Copy the example environment file and fill in your own values:

   ```bash
   cp .env.local.example .env.local
   ```

   - `DATABASE_URL`: the pooled connection string from step 2. The app always connects with `sslmode=verify-full`.
   - `SESSION_SECRET`: at least 32 random characters. Generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.

   `.env.local` is ignored by git; only the example file with placeholders is committed.
4. Create the tables and load the sample data (20 complaints around Mysuru). Run each once, on an empty database:

   ```bash
   npm run db:schema
   npm run db:seed
   ```

5. Create an admin. The script asks for the email and the password (12 to 72 characters) in the terminal. The password is hidden while you type and only its bcrypt hash is saved:

   ```bash
   npm run db:create-admin
   ```

   Run it in a normal terminal (PowerShell, cmd, macOS or Linux terminal). Running it again with the same email sets a new password.
6. Start the app: `npm run dev` while developing, or `npm run build` and then `npm start` for a production run. Open the address printed in the terminal.

## Scripts

- `npm run dev`: development server
- `npm run build` and `npm start`: production build and server
- `npm run lint`: ESLint
- `npm run check:stats`: checks the landing and dashboard maths in `src/lib/stats.ts` (resolved + in progress + rejected equals the total, percentages add up to 100)
- `npm run db:schema`: creates the tables, triggers and functions from `db/schema.sql`
- `npm run db:seed`: loads the sample data from `db/seed.sql`
- `npm run db:create-admin`: creates an admin, or sets a new password for one
- `npm run db:reset-admin-password`: sets a new password for an existing admin only (asks for the email and the new password, hidden)

The `db:*` scripts read `DATABASE_URL` from `.env.local` (or from the environment).

## Deploying to Render

The app runs as a normal, long-running Node.js server. The live copy is at **https://eco-report-1f3l.onrender.com/**, deployed with the steps below.

1. Push the repository to GitHub, then in Render choose **New > Web Service** and connect the repository.
2. Settings:
   - **Runtime:** Node
   - **Build command:** `npm install && npm run build`
   - **Start command:** `npm run start`
   - **Node version:** 22. `package.json` sets `"engines": { "node": "22.x" }`, which Render uses.
3. Environment variables:
   - `DATABASE_URL`: the Neon pooled connection string
   - `SESSION_SECRET`: a long random secret (a different one from your local `.env.local`)
4. Deploy. Run `npm run db:schema`, `npm run db:seed` and `npm run db:create-admin` once from your own computer against the same database; Render does not need to run them.

### Keeping the site awake

On Render's free plan the web service sleeps when idle, so the first visit after a quiet period can take up to about a minute. Two small pieces keep it awake during the day:

- `src/app/api/health/route.ts`: `GET /api/health` returns plain `ok` (status 200, `Cache-Control: no-store`). It does not touch the database, so the pings do not keep Neon's compute running or use up its free monthly quota. Neon still sleeps when idle and wakes on the next real request (the first one can take a moment longer).
- `.github/workflows/keep-awake.yml`: a GitHub Actions workflow that calls `/api/health` every 10 minutes from 04:00 to 17:50 UTC (about 09:30 to 23:30 IST). It can also be run by hand from the Actions tab.

The schedule is limited to waking hours on purpose, so the service stays within Render's free monthly instance hours. Outside those hours the site sleeps as before. GitHub may delay scheduled runs a little when it is busy.

To turn it off, open the repository on GitHub, go to the **Actions** tab, select **Keep Render awake** and choose **Disable workflow**. Enable it again from the same place.

After a deploy, check that `/`, `/report`, `/track` and `/dashboard` load, and that `/admin` sends you to `/admin/login`. Delete any test complaint afterwards with SQL, for example `delete from complaints where tracking_id = 'ECO-2026-0021';` (its history and actions go with it).

## Known limits

This is a course prototype. The shortcuts that matter:

- No spam protection on the report form. Anyone can submit complaints, so add rate limiting or a CAPTCHA before real use.
- The admin login rate limit is kept in server memory: it resets when the server restarts and is not shared between several instances. It trusts the first `X-Forwarded-For` address.
- A session cookie stays valid until it expires (8 hours), even if the admin account is deleted in the meantime.
- The location is pinned with the browser's "current location" button, not by clicking on a map.
- Tracking IDs come from one global counter, so the number does not restart each year.
- The dashboard reads at most the newest 5000 complaints and totals them in the app. The admin table shows the newest 500 with no paging.

See `docs/requirements-check.md` for the full requirements check and a longer list of limitations.

## Future scope

- **Photo upload**: attach a photo to a complaint. The `photo_url` column is already in the database but is not used yet; it needs file storage (for example an S3-compatible bucket) before the form can offer it again.

## Documentation

The `docs/` folder holds the project documents (Word and PowerPoint files):

- `EcoReport_Project_Documentation.docx`: full project report (objectives, architecture, database design, security, testing, deployment guide, limitations).
- `EcoReport_User_Guide.docx`: step-by-step guide for citizens and admins, with screenshots and common questions.
- `EcoReport_Presentation.pptx`: slides for the project presentation, with speaker notes.
- `requirements-check.md`: every assignment requirement with its status and evidence.
