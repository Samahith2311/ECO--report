# EcoReport: assignment requirements check

**Assignment:** Create a prototype for reporting environmental complaints and tracking response status.
**Inputs:** complaint type, location, date, response status, intervention data.
**Tools:** basic web app, database. **Output:** complaint/response prototype.

Re-checked on 1 Dec 2026 on branch `neon-migration`, after the move to a Neon PostgreSQL database
with the `pg` package and the app's own admin sign-in. Checked against the production build
(`npm run build`, `npm start`) and the live Neon database, as a public visitor and as a signed-in admin.
Evidence types: file and line, database column, live test in the browser, or a direct database recount.

**Deployed:** https://eco-report-1f3l.onrender.com/ (Render web service, same Neon database). After the
deploy, `/`, `/report`, `/track`, `/dashboard` and `/admin/login` answered 200, `/admin` redirected to
`/admin/login`, and the dashboard showed the seeded numbers (20 total, 7 resolved, 11 in progress, 2 rejected, 13.0 days).

Status key: **PASS** = met and verified. **PARTIAL** = some of it is missing or not verified. **FAIL** = not met.

## Results

| # | Requirement | Status | Evidence | Fix needed |
|---|---|---|---|---|
| A1 | **Complaint type** stored, selectable on /report, shown in admin table, /track and dashboard | PASS | Enum `complaint_type_enum` (6 values) `db/schema.sql:18` and column `complaints.complaint_type` `:34`. Report tiles in `src/app/report/report-form.tsx`. Live: test complaint ECO-2026-0021 (type Other) appeared in the admin list, on /track and in the dashboard counts. | None |
| A2 | **Location**: text + optional coordinates captured, stored, shown on /track, admin pages and dashboard map | PASS | Columns `location_text` (3-300 chars), `latitude`, `longitude` with range checks and the both-or-neither constraint `db/schema.sql:51`. The dashboard map shows 20 pins for the 20 seeded complaints at 390, 768 and 1280 px. Admin detail shows the place and an "Open in map" link when pinned. | None required. Note: /track shows the place as text only (no map, by choice). |
| A3 | **Date** captured, no future dates, shown where relevant | PASS | **Complaint date:** client check in `report-form.tsx`; server check in `submit_complaint`, which raises `22023` for a future date (`db/schema.sql:156`). Live: the test complaint left the date empty and was stored with today's date. **Intervention date:** `addIntervention` refuses a date after today in Indian time (`src/app/admin/actions.ts:79`). Live: with the date picker's limit removed and 2030-01-01 entered, the page showed "The action date can't be in the future. Pick today or an earlier date.", nothing was saved and the typed text was kept. | None |
| A4 | **Response status**: 5-step workflow, admin-only changes, visible on /track with timeline, logged in `status_history` with timestamps | PASS | Enum `complaint_status_enum` `db/schema.sql:23`. Trigger `log_status_change` writes `status_history` `:117-132`. Admin-only at 2 levels in server code: `src/proxy.ts:8-11` checks the signed session cookie for `/admin` and `/admin/*`, and `requireAdmin()` runs first in every admin page and server action (`actions.ts:21, 43, 76`, `admin/page.tsx:27`, `admin/[trackingId]/page.tsx:40`). **Live admin test:** ECO-2026-0021 went Submitted (6:50 pm) to Under review (7:13 pm) to Rejected (7:14 pm); each change showed a toast and appeared in the admin history and the citizen /track timeline. A direct database recount showed the same 3 history rows. | None. Note: any status can follow any other (no enforced order). |
| A5 | **Intervention data**: admin logs action, department, date, remarks; visible on /track and admin detail | PASS | Table `interventions(action_taken, department, intervention_date, remarks)` `db/schema.sql:54`, server action `addIntervention`. **Live admin test:** recorded "TEST action: site visit..." with a department and a remark; the count went from 0 to 1 and it appeared on /track. **Rejection reason:** a blank reason (browser checks removed) was refused by the server with "Please give a short reason for rejecting."; a filled reason was saved as "Complaint rejected. Reason: ..." and shown on /track. Rejecting saves the status and the reason in one SQL statement (`actions.ts:52`). | None |
| B6 | **Basic web app**: report, track, admin and dashboard load and work on mobile and desktop | PASS | Browser at 390, 768 and 1280 px, no horizontal scrolling on `/`, `/report`, `/track`, `/dashboard`, `/admin/login`, `/admin` and `/admin/ECO-2026-0021`. The report form's photo step was removed (see limitations); the three steps still work end to end. | None |
| B7 | **Database**: schema and constraints; the public cannot read private data or modify records; only admins update status/add interventions | PASS | 4 tables with CHECK constraints and foreign keys `ON DELETE CASCADE` (`db/schema.sql:34-79`). The browser never reaches the database: one server-only pool (`src/lib/db.ts:3`, `sslmode=verify-full` `:17`) and parameterised queries only. Public pages use the 3 functions, which return no `reporter_*` fields; /track for the test complaint did not show the test reporter's name or email. **Live tests:** `/admin` and `/admin/ECO-2026-0021` redirect to `/admin/login` with no cookie, a JWT signed with the wrong secret, an `alg: none` token and a junk value. An `updateStatus` server action call with no session changed nothing. | None |
| B8 | **Admin sign-in** (added with the move to Neon) | PASS | `/admin/login` checks the email and bcrypt hash in `admins`, then sets an `httpOnly`, `sameSite=lax` cookie (secure in production) holding an HS256 JWT signed with `SESSION_SECRET`, valid 8 hours (`src/app/admin/login/actions.ts:50-56`). **Live:** an admin made with `npm run db:create-admin` signed in; wrong details gave "Invalid email or password." 5 times, then the 6th try got "Too many failed attempts. Please wait 15 minutes and try again." (`:31`). Sign out removed the cookie and `/admin` went back to the login page. | None |
| C8 | **End-to-end flow**: submit, tracking ID, look up, admin updates status + adds intervention, citizen sees it, dashboard updates | PASS | Live, in the browser: submitted **ECO-2026-0021**, got the ID, looked it up (Submitted). Dashboard and home page went from 20 to 21. As admin: Under review, recorded an action, then rejected it with a reason. As a citizen, /track then showed Rejected, the reason and the action. Dashboard: 21 total, 7 resolved, 11 in progress, 3 rejected, matching a direct database recount. | None (the test complaint was deleted, see below) |
| C9 | **Dashboard analytics**: counts by type and status, trend, average resolution time, map; numbers add up | PASS | Stat cards, 3 charts, average (`src/lib/stats.ts`) and map. With the 20 seeded complaints: 20 total, 7 resolved, 11 in progress, 2 rejected, average 13.0 days, the same as before the move. `npm run check:stats` prints "stats ok". `/` and `/dashboard` render on every request, so new complaints show at once. | None. Note: "time to resolve" runs from submission to the latest change to Resolved; rejected complaints are not counted. |
| D10 | **Lint, typecheck, build** | PASS | `npm run lint` exit 0, `tsc --noEmit` exit 0, `npm run build` exit 0. | None |
| D11 | **README**: setup, features, schema, user/admin flows, deployment | PASS | `README.md` has Features, Pages, How to use, How access works, Database schema (4 tables, ER diagram, functions and triggers), Setup for Neon with `db:schema`, `db:seed`, `db:create-admin` and `db:reset-admin-password`, Deploying to Render (Web Service, build and start commands, `DATABASE_URL`, `SESSION_SECRET`, Node 22), Known limits and Future scope. | None |
| D12 | **Sample data** realistic, covers every type and status | PASS | `db/seed.sql`: 20 complaints in real Mysuru localities with coordinates and fictional reporters, all 6 types and all 5 statuses, 58 status history rows and 14 interventions. Loaded on Neon and recounted: 20 / 14 / 58. | None required. Note: the 2 seeded rejected complaints have no recorded reason (new rejections always have one). |
| D13 | **Security**: no keys committed, .env ignored, secrets only on the server | PASS | `.env.local` is ignored; only `.env.local.example` (placeholders for `DATABASE_URL` and `SESSION_SECRET`) is tracked. A scan of every commit for connection strings, Neon hosts and passwords, bcrypt hashes, JWTs, session secrets and env files found only the placeholder line in `.env.local.example`. Passwords are stored as bcrypt hashes; the `db:*` scripts never print them. | None |
| D14 | **Known limitations** listed honestly | PASS | See the list below, and "Known limits" in the README. | None |

## Test data written during this check

All of it belonged to **one** complaint, **ECO-2026-0021** ("TEST COMPLAINT created by the Neon migration
check…", reporter "TEST Verification"): the complaint, 3 status history rows and 2 interventions.

It was deleted afterwards with SQL (its history and interventions went with it through `ON DELETE CASCADE`),
and the tracking-ID counter was set back to 20:

```sql
delete from complaints where tracking_id = 'ECO-2026-0021';
select setval('complaint_seq', 20);
```

Recount after the delete: 20 complaints, 14 interventions, 58 status history rows, no rows containing "TEST".

## Known limitations and future scope (for the report)

- **No spam protection on reports:** anyone can submit complaints. There is no CAPTCHA, no rate limit and
  no check of the reporter's phone or email.
- **Admin login rate limit:** kept in server memory, so it resets when the server restarts and is not shared
  between several server instances. It trusts the first `X-Forwarded-For` address.
- **Sessions:** a session cookie stays valid until it expires (8 hours), even if the admin account is deleted.
- **Photo upload:** removed for now; the `photo_url` column is kept but unused. Future scope: file storage
  (for example an S3-compatible bucket) and an upload step on /report.
- **Public complaint details:** tracking IDs are sequential and listed on the public dashboard, so anyone
  can open any complaint's description and place. Reporter name and contact are never public, but
  reporters could type personal details into the description.
- **Location:** a pin comes only from the device's current location. There is no map picker.
- **Status workflow is not enforced:** an admin can move a complaint to any status, including backwards.
  There is no record of which admin made a change.
- **One admin role:** no departments, case assignment, deadlines or escalation.
- **No notifications:** the reporter is not told by SMS or email when the status changes.
- **No duplicate detection:** the same problem reported twice shows up as two complaints.
- **Scale shortcuts:** the dashboard totals at most 5000 complaints in the app, and the admin list shows
  the newest 500 with no paging.
- **Dates:** the database accepts a complaint date up to one day ahead, to allow for time zones.
- **Rejection reason:** saved as an intervention, not in its own column.
- **Testing:** only the dashboard maths has an automated check. There are no automated end-to-end tests.
- **Language and region:** English only (no Kannada), and set up for a single city (Mysuru).
