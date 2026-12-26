# Project status

This file is the running record of how Make My Marriage is being built: what is done, how it was done, where things live, and what comes next. Read it first when picking up the project in a new session.

The design docs in this folder (`PRD.md`, `SYSTEM_DESIGN.md`, `DATABASE_DESIGN.md`, `API_DESIGN.md`) are the source of truth, and `DECISIONS.md` resolves the gaps between them. Build one feature per step, and update this file at the end of every step.

## Current state

- **Last completed step:** 8b, vendors and vendor discovery (2026-12-26)
- **Next step:** 2b forgot and reset password (Resend is set up), then 9 wedding website and livestream
- **Branch:** work happens on `dev`, pushed to `origin`. `main` holds only the first commit so far.
- **Checks:** lint, typecheck, 642 tests and the production build all pass.

## How we work

1. Each step starts from the roadmap below and the matching sections of the design docs. Doc sections marked "Implemented 2026-09-…" are requirements for that step, not existing code.
2. When the docs contradict each other or are silent, we stop, ask, and record the answer in `DECISIONS.md`.
3. Every feature ships with tests for its business rules, authorisation (Admin vs Manager) and tenant isolation.
4. Before a step is called done: `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` must pass, and the pages are checked in a browser at 1280 px and 390 px.
5. One commit per step on `dev`, then push. Rules for code live in `/CLAUDE.md`.

### Local setup notes

- Use Node 22 (`nvm use`); the machine's default Node 18 cannot run Next.js 16 or the Stitch CLI.
- Dotfiles (`.gitignore`, `.env.example`, `.nvmrc`, `.prettierrc.json`, `.prettierignore`) are kept locally but deliberately not tracked in git; they are listed in `.git/info/exclude`.
- Port 3000 may be in use by another app; `npx next dev -p 3005` works.
- Designs come from Google Stitch (project `10227418139040257118`). Downloaded screens are kept under `docs/design/`.

## Roadmap

| #   | Step                                                            | Status                     |
| --- | --------------------------------------------------------------- | -------------------------- |
| 1   | Scaffold                                                        | ✅ Done (2026-12-24)       |
| 1a  | Landing page at `/` (from the Stitch design)                    | ✅ Done (2026-12-25)       |
| 2a  | Accounts: signup, login, logout, me, sessions, rate limits      | ✅ Done (2026-12-25)       |
| 2b  | Forgot and reset password (Resend email)                        | Not started (Resend ready) |
| 3a  | Onboarding: wedding creation                                    | ✅ Done (2026-12-25)       |
| 3b  | Wedding details: edit names, date, city, title and note         | ✅ Done (2026-12-25)       |
| 3c  | Wedding dashboard (from a Stitch design)                        | ✅ Done (2026-12-26)       |
| 4a  | Wedding members: list, invite, accept, revoke, remove           | ✅ Done (2026-12-25)       |
| 4b  | Wedding members: change role, last-Admin rule                   | ✅ Done (2026-12-25)       |
| 5a  | Events (from a Stitch design)                                   | ✅ Done (2026-12-26)       |
| 5b  | Tasks (from a Stitch design)                                    | ✅ Done (2026-12-26)       |
| 6   | Guests, public invitation and RSVP, WhatsApp share              | ✅ Done (2026-12-26)       |
| 7   | Email jobs: single and bulk invitations, reminders, cron worker | ✅ Done (2026-12-26)       |
| 8   | Expenses, vendors and vendor discovery                          | Done                       |
| 9   | Wedding website, livestream and cover images                    | Done                       |
| 10  | Gallery, guest uploads and QR code                              | ✅ Done (2026-12-26)       |
| 11  | Production readiness                                            | Not started                |

## Step 1: Scaffold (done)

Delivered:

- **App:** Next.js 16.5.3 (App Router, Turbopack, Cache Components), React 19.3, TypeScript strict, Tailwind CSS v4 and ESLint 10. It runs on Node 22.
- **Dependencies:** everything listed for V1 is installed. Nothing else was added.
- **Configuration:**
  - `src/config/env.ts`: Zod-validated, server-only, and checked at startup by `src/instrumentation.ts`.
  - `src/config/public-env.ts`: browser-safe variables only.
- **Infrastructure in `src/server`:**
  - `db/`: a cached Mongoose connection and an ObjectId helper
  - `http/`: AppError, the status mapping, response helpers, and a `route()` wrapper with JSON, query and param parsers
  - `logging/`: a structured logger that redacts secrets
- **Integration stubs:** interfaces plus adapters for email (Resend), storage (R2) and vendor discovery (Google Places). Nothing calls them yet.
- **Design system:** "Mauve & cocoa" tokens for light and dark, Fraunces and Inter fonts, and the UI components (Button, Input, Card, Badge, StatusChip, Banner, Spinner, EmptyState).
- **App shell:** a desktop sidebar and a mobile drawer, with every PRD §10 item marked "Coming soon".
- **Formatting:** an INR formatter that works from paise.
- **Pages:**
  - `/`: a placeholder
  - `/dev/ui` and `/dev/ui/shell`: development-only (404 in production)
- **Tests (Vitest):** env, AppError and status mapping, the route wrapper and parsers, response helpers, ObjectId validation, log redaction, INR formatting, WCAG contrast of the design tokens, and the UI components and app shell.
- **Docs:** `docs/DECISIONS.md`, this file, `/CLAUDE.md` and `/README.md`.

Verified:

- `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` all pass.
- `/`, `/dev/ui` and `/dev/ui/shell` render at 1280 px and 390 px with no console errors.
- On mobile, the drawer opens and closes with Escape, and focus returns to the menu button.
- Production returns 404 for `/dev/*`.
- An invalid environment stops the server at startup.

Not done in step 1 (by design): every product feature. The Resend, R2 and Places adapters are stubs.

## Step 1a: Landing page (done)

Built `/` from the Google Stitch screen "Make My Marriage — Landing (Desktop)". The downloaded HTML is kept for reference in `docs/design/landing/MakeMyMarriageDesktop.html` (Stitch had no screenshot for this screen).

Delivered:

- `src/components/landing/`: the page sections, a sticky header with a mobile menu, product previews drawn in markup, a `<details>` FAQ, Material Symbols icons (`icons.tsx`) and all copy in `content.ts`.
- The page is always light, because the design is light-only (DECISIONS #16). Responsive from 390 px up, 48 px tap targets.
- The UI-kit link moved to the footer and still shows only outside production.
- Copy changes where the design contradicted the PRD: see DECISIONS #14.
- Tests: headings, CTA links, in-page anchors, INR formatting, FAQ disclosures, the mobile menu (Escape and focus return), and two more contrast pairs.

Verified: lint, typecheck, 186 tests and build pass; `/` is static; compared side by side with the Stitch HTML at 1280 px, and checked at 390 px, with no console errors or horizontal overflow.

Not done: the "Plan your wedding" and "Log in" links go to `/signup` and `/login`, which 404 until step 2.

How it was built: the first version used our own SVG icons and the system theme, and looked too different from the design (the user's Mac was in dark mode). It was rebuilt to follow the Stitch HTML closely: light-only theme, the same Material Symbols icons, the same corner radii and the Stitch wording wherever it does not contradict the PRD.

## Step 2a: Accounts (done)

Delivered:

- **APIs:** `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, per API_DESIGN §10–§14.
- **Server:** argon2id passwords, 256-bit session tokens stored as HMAC-SHA-256 with the pepper, an HttpOnly SameSite=Lax cookie (Secure in production), MongoDB rate limits, and a same-origin check on every mutating route.
- **Collections:** `users`, `sessions` (TTL on `expiresAt`) and `rate_limits`.
- **Pages:** `/login` and `/signup` from the Stitch sign-in design, with every state: field errors, invalid credentials, rate limited, offline, server problem, signing in, signed out and session expired. `/dashboard` is a placeholder with sign out.
- **Mobile:** the auth pages fit the screen without scrolling; the photo band shrinks to make room for the form, and overscroll bounce is off.
- **Decisions:** DECISIONS #17–#21.

Verified:

- 263 tests pass, including the API against an in-memory MongoDB: duplicate emails, a signup race, identical errors for wrong password and unknown email, expired or forged sessions, logout, rate limits and CSRF.
- Checked in Chrome against the Atlas dev database: signup, sign in (email case ignored), wrong password, sign out, the signed-out and expired notices, redirect when signed in, and that JavaScript can't read the cookie.
- Desktop layout checked at 1440 px. Both pages fit without scrolling at 390×844, 414×896, 360×740 and 375×667.
- Tested by the user on their own machine and phone.

Not done: forgot and reset password (step 2b).

## Step 3a: Onboarding (done)

Built from the 17 Stitch "Onboarding — …" screens (references in `docs/design/onboarding/`, with the photo stripped out to keep the repo small).

Delivered:

- **APIs:** `POST /api/wedding` (creates the wedding and the creator's ADMIN membership in one transaction) and `GET /api/wedding`, per API_DESIGN §17–§18.
- **Collections:** `weddings` (unique `website.slug` and `gallery.token`) and `wedding_memberships` (unique `userId`: one wedding per user in V1).
- **Auth:** login's `hasWedding` and `/api/auth/me`'s membership and wedding now come from the membership.
- **Pages:** `/onboarding`: welcome, the couple, date and place, make it yours (optional), creating, ready, with field errors, past-date, server-problem, offline and already-have-a-wedding states. Fits phone screens without scrolling. `/dashboard` now shows the wedding card.
- **Routing:** sign-up → onboarding; sign-in → dashboard or onboarding; signed-out users → sign-in.
- **Decisions:** DECISIONS #22–#25.

Verified:

- 300 tests pass, including: ADMIN membership created with the wedding, one wedding per user (also under a double submit), unique slugs, field errors, past and impossible dates, client-supplied weddingId/role/slug/token rejected, each user sees only their own wedding, the gallery token is never returned, and CSRF.
- Checked in Chrome against Atlas: sign-in → onboarding, empty-name and past-date errors, Groom ❤️ Bride title, create → ready card ("51 days to go"), dashboard card, `/onboarding` redirects once a wedding exists, sign-up → onboarding, desktop at 1440 wide, and no scrolling at 375×667, 360×740 and 390×844 on every step, even with all errors showing. No console or server errors.
- Atlas only accepts listed IP addresses: if sign-in shows "internal server error" locally, add your current IP under Atlas → Security → Network Access.
- Test accounts in the dev database (password `test-password-123`): `claude-test-step2a@example.com` (has a wedding) and `claude-test-step3a@example.com` (no wedding).

## Step 3b: Wedding details (done)

Built from the 18 Stitch "Wedding Details — …" screens (references in `docs/design/wedding-details/`).

Delivered:

- **API:** `PATCH /api/wedding` (API_DESIGN §18): any subset of names, date, location, title and note; Admin and Manager; slug never changes.
- **Page:** `/settings/wedding`: default, edited (unsaved), saving, saved, validation errors, server error and offline (with Try again), discard dialog and loading skeleton, on mobile (sticky action bar) and desktop. Linked from the dashboard.
- **Decisions:** DECISIONS #26.

Verified:

- 332 tests pass, including: partial updates, slug unchanged, clearing title and note, location replaced whole, past dates rejected only when the date changes, the same field messages as onboarding, client-supplied weddingId/slug/gallery/time zone rejected, a MANAGER can edit, each user changes only their own wedding, 404 without a wedding or after deletion, 401 and CSRF.
- Checked in Chrome against Atlas: edit and save (city stored, slug unchanged), past-date error, discard dialog (nothing saved), desktop at 1440 and mobile. Fixed during testing: on phones the "saved" banner appeared off-screen above the form; it now scrolls into view.

## Performance (after step 9)

- The session lookup joins session, user, membership and wedding in one query; the first getCurrentWedding() of a request reuses it (`current-handoff.ts`, used once, weakly keyed by the user object). Session reads and the wedding are cached per render, so the shared frame and the page share them.
- Measured locally (dev server, ~80 ms per database round trip): pages 650 → ~200 ms, lists 480 → ~180 ms, `/api/auth/me` 320 → ~60 ms.
- The app frame preloads every menu page once the screen is idle (production only), so the first tap opens at once on phones, where the menu links are hidden.
- Biggest remaining win is outside the code: run Vercel functions in the same region as MongoDB Atlas (ideally both in Mumbai).

## Mobile polish (after step 9)

- Signed-in pages share one layout (`src/app/(app)/layout.tsx`), so the sidebar and phone top bar stay on screen between pages; only the content shows its loading state (no full-screen flash).
- Text fields are at least 16px on touch screens, so iOS no longer zooms and jumps when one is tapped.
- Fixed on phones: Website settings padding and overflow, Send invitations menu running off-screen (now opens toward the side with room, label always shown), Share photos QR card overflow, edge fade on scrolling chip rows.
- Checked every signed-in page and the public website at 390px: nothing wider than the screen.

## Step 9: Wedding website and live stream (done)

- Stitch designs in `docs/design/website/`; decisions in DECISIONS #42.
- `src/modules/website/` (schemas, repository, service): settings, three themes, cover and up to 12 captioned photos (signed Cloudinary uploads), sections, YouTube live stream, publish and unpublish, public view by slug.
- Routes: `/api/wedding/website` (+ `upload-url`, `images`, `photos/:photoId`), `/api/wedding/livestream`, `/api/public/weddings/:slug`.
- Pages: `/website` (settings with live phone preview, link, QR, WhatsApp share), `/website/preview`, public `/w/[slug]` (garland, countdown, story, celebrations, live stream, photo memories with full-screen viewer).
- Nav: Website and Live stream are live.
- Live stream (DECISIONS #43): themed frame, "starting soon" countdown, player at the top with "Live now" during the ceremony, recording afterwards.
- Tests (655 in total): website routes (drafts hidden, Manager can publish, only public fields, YouTube validation, photo limit/order/captions, forged receipts, tenant isolation, auth) and the YouTube parser.

## Step 8b: Vendors and vendor discovery (done)

Built from the Stitch "Vendors — …" screens (`docs/design/vendors/`), following DECISIONS #40.

- **API:** `GET/POST /api/vendors`, `POST /api/vendors/from-place`, `GET/PATCH/DELETE /api/vendors/:id` (delete archives), `GET /api/vendor-discovery/search`. Expenses accept `vendorId`.
- **Google Places (New)** adapter in `src/server/places`, server-side only, key in a header. Searches near the wedding's place (or a typed city), load more on scroll, rate-limited per member and per wedding.
- **Page:** My vendors (totals, search, category filter, cards with call/email/website, agreed and spent, archive and restore) and Discover nearby (category chips, text search, change location, results with rating, distance, Google Maps link and "Add to my vendors", "Powered by Google"). Add/edit drawer, also pre-filled from a Google result. The expense form gets a vendor picker.
- **Setup needed:** `GOOGLE_PLACES_API_KEY` (Places API (New) enabled) in `.env.local` and on Vercel. Without it, discovery shows "Vendor search isn't available right now".

## Step 8a: Expense tracker (done)

Built from the Stitch "Expenses — …" screens (`docs/design/expenses/`), following DECISIONS #39.

- **API:** `GET/POST /api/expenses`, `GET /api/expenses/summary`, `GET/PATCH/DELETE /api/expenses/:id` (API_DESIGN §53–58), all scoped to the member's wedding.
- **Page:** the total and a clickable category breakdown, search and Category / Event / Date filters with the filtered total, the list (a table on desktop, cards grouped by day on phones) with a pager, the add/edit drawer (₹ amount with live Indian formatting, Today/Yesterday, category chips, optional event and notes), delete confirmation, empty, no-match, loading and error states, and toasts. The sidebar "Expenses" item is live.
- **Dashboard:** "Total expenses" shows the real total once there is an expense.
- **Tests:** rules, validation, filters and totals in paise, version clashes, Admin vs Manager and tenant isolation (API); the form, filters, delete and load error (UI); rupee parsing.

## Step 7: Email invitations and RSVP reminders (done)

Built from the Stitch "Guests — …" and "Email — …" screens (`docs/design/invitations/`), following DECISIONS #38.

- **Single sends:** "Email invitation" / "Resend invitation" and "Send RSVP reminder" in each guest's ⋯ menu send at once, with the sender as Reply-To.
- **Bulk sends:** the "Send invitations" menu, the "Email unsent" shortcut and the selection bar queue one email job per guest; the first batch starts straight away.
- **Worker:** `/api/internal/jobs/email` sends up to 50 per run, stops at 90 a day (Resend free plan), retries 3 times 10 minutes apart and re-claims stuck jobs. GitHub Actions calls it every 10 minutes (`.github/workflows/email-jobs.yml`); Vercel Cron once a day (`vercel.json`).
- **Page:** email status per guest, the "Invitations emailed" strip, progress / sent / partly-failed banners with "Retry failed" and "View guests", a sandboxed email preview, and mobile select mode with a bottom bar. The sidebar "Invitations" item links to the Guests page.
- **Checked in Chrome** against Atlas with real Resend sends to `delivered@resend.dev` (Resend's test inbox): bulk invitation, single resend and bulk reminder. The test guest was deleted afterwards.
- **Setup still needed for production:** `CRON_SECRET` on Vercel and as a GitHub Actions secret, and the `APP_URL` GitHub Actions variable (the production address).

## Step 6: Guests, invitation page and RSVP (done)

Built from the 28 Stitch screens (`docs/design/guests/`), adjusted as agreed (DECISIONS #34–35).

- **Guests & RSVP page** (`/guests`, now in the menu): RSVP summary, search, RSVP / Event / Side filters (a sheet on phones), server-side pages ("Showing 1–20 of 146"), Copy link and Share on WhatsApp per guest, empty, no-results, loading and error states.
- **Add / edit panel:** name, email, phone, side, party size, events (with Select all; none is fine), private notes; the guest's reply and message when editing; Share invitation; Remove with a confirmation; discard dialog; clash reload.
- **Invitation page** (`/invite/<token>`, no login): welcoming photo with the couple's names, greeting and the couple's note, only the guest's active events (time in the wedding's zone, venue with Maps, dress code), one RSVP for all of them with a count up to the party size and an optional message, thank-you and change-reply states, optional reply-by date, "Invitation unavailable".
- **Elsewhere:** event pages show "Guests invited"; the dashboard's guest card and event cards use real numbers; Wedding details has "Please reply by".
- **API:** `GET/POST /api/guests`, `GET/PATCH/DELETE /api/guests/:id`, `GET /api/guests/:id/invitation-link`, `GET /api/guests/rsvp-summary`, `GET /api/public/invitations/:token`, `POST /api/public/invitations/:token/rsvp`.
- **Verified:** lint, typecheck, all tests and the build pass. Tests cover validation, search that can't inject patterns, filters and pages, event links only to the wedding's active events, stable secret links never in guest data, what the public page reveals (no contacts, notes or ids), RSVP rules and party-size changes, rate limits, cross-site posts refused, summaries, real delete killing the link, Managers allowed, other weddings 404, plus the page, panel, sharing, invitation and reply flows. Checked in Chrome: empty state, adding a guest, the share dialog, opening the link, sending an RSVP with a message, and the updated Guests list, dashboard and event card. Found and fixed in Chrome: the invitation page read data during prerendering, and the couple's names in the photo were dark on dark. The code review fixed the "too many replies" message (it showed a bare number), made reply limits per wedding instead of platform-wide, and added the page view limit.

## Step 5b: Task management (done)

Built from the 35 Stitch "Tasks" screens (`docs/design/tasks/`), adjusted as agreed (DECISIONS #32–33).

- **Tasks page** (`/tasks`, now in the menu): progress strip (done, due this week, overdue), All / My / Completed views, search, Status / Event / Assigned to / Priority filters (a filter sheet on phones), a table on desktop and cards on phones, empty state with starter tasks, "no matches" state, skeleton and error page.
- **Quick actions:** tick to complete, change status from the pill, "Marked as completed · Undo" toast; Edit / Delete from each row's menu; delete asks first.
- **Add / edit panel:** task, description, event, assignee (with "Assign to me"), due date with quick dates (Today, Tomorrow, Next week, Before the wedding), priority, status; note when due after the wedding or linked to an archived event; saving, offline and server banners; "Someone else updated this task" with Reload latest version; discard dialog; Delete task.
- **Event page:** "Tasks for this event" with progress, tick boxes and "+ Add task for this event". **Dashboard:** "Tasks completed" and "Upcoming tasks" use real tasks once there is one.
- **API:** `GET/POST /api/tasks`, `GET/PATCH/DELETE /api/tasks/:taskId` (API_DESIGN §34–38), module `src/modules/tasks`. Removing a member unassigns their tasks.
- **Verified:** lint, typecheck, 503 tests and the build pass. Tests cover validation, defaults, completedAt following the status, ordering and paging, every filter including "none" and "mine", links only to current members and active events of the same wedding, archived-event links kept, stale-version edits refused, real delete, Managers allowed, removed members' tasks unassigned, other weddings' tasks 404 and never listed (also on the dashboard), the form, views, filters, Undo, rollback on failure, reload after a clash and delete. Checked in Chrome against Atlas: empty state, adding through the form with quick date and "Assign to me", list with overdue and completed rows, tick and Undo, the event page card and its "Add task" link, the dashboard cards, no console errors. Found and fixed in Chrome: the task schema pulled the database library into the browser bundle. The code review fixed the API order of completed tasks, and found that edit clashes went undetected (tasks and events); edit forms now send the version they loaded, and a stale save gets the clash message.

## Step 5a: Wedding events (done)

Built from the 26 Stitch "Events" screens (`docs/design/events/`), adjusted as agreed (DECISIONS #31).

- **Events page** (`/events`, now in the menu): events grouped by day in the wedding's time zone, "Wedding day" badge, cards tinted per ceremony with time, venue, dress code and theme; search; "Show archived"; empty state with ceremony shortcuts; loading skeleton and error screen.
- **Add / edit panel:** side panel on desktop, full screen on phones. Type chips (PRD list), name, date, start/end time, venue, address, dress code, theme & decor (with shortcuts), description. Inline errors, the two PRD warnings, saving state, offline and server banners, "someone else changed this event", and a discard dialog for unsaved changes.
- **Archive** from the card menu or the event page, after a confirm dialog. **Event page** `/events/:id` with Edit and Archive; unknown or other-wedding events show "We couldn't find that event".
- **API:** `GET/POST /api/events`, `GET/PATCH/DELETE /api/events/:eventId` (API_DESIGN §29–33), module `src/modules/events`. Time-zone helpers in `src/lib/dates.ts`.
- **Dashboard:** "Ceremonies & events" and the event count use real events once there is one; "All events" links to the page.
- **Verified:** lint, typecheck, 470 tests and the build pass. A code review of the step fixed two bugs: moving an event that ends after midnight now keeps its length, and an event that no longer exists is removed from the list. Tests cover validation, end after start (also after merging a PATCH), clearing fields, archive-only delete and read-only archived events, stale-version edits refused, Managers allowed, other weddings' events 404 for read/edit/archive and never listed (also on the dashboard), client-sent wedding ids rejected, 401/403/400/404 cases, time-zone conversion (also daylight saving), the form, search, grouping, discard and archive flows. Checked in Chrome against Atlas: empty state, adding through the form, grouping, archive and Show archived, event page, dashboard card, no console errors.

## Step 3c: Wedding dashboard and navigation (done)

Built from the Stitch "Ashu & Priya — Home" screen (`docs/design/dashboard/`), adjusted as agreed (DECISIONS #30).

- **Dashboard** (`/dashboard`): "Wedding overview" with the real countdown, date and place; three summary cards (expenses, guests & RSVP, tasks); ceremonies & events; upcoming payments; upcoming tasks with status filters. Everything not built yet is labelled **Sample**. Loading skeleton and error screen. `GET /api/dashboard` (API_DESIGN §20) with `sample` flags.
- **Navigation:** sidebar on desktop, menu drawer on phones, on the dashboard and settings pages: wedding identity, PRD sections with "Soon", current page highlighted, member avatars, name and sign out. Menu links respect unsaved changes on Wedding details.
- **Verified:** lint, typecheck, 437 tests and the build pass. Tests cover the real countdown (including the wedding's time zone), sample flags and labels, members for Admin and Manager, other weddings' members never shown, client-sent wedding ids ignored, 401 without a session, 404 without a wedding, the menu, active page, drawer, unsaved-changes guard, task filters and date formatting. Checked in Chrome against Atlas at desktop and phone width: dashboard, drawer, filters, settings pages in the shell, and discard-on-leave from the menu.

## Step 4b: Change member roles (done)

- `PATCH /api/members/:membershipId` (API_DESIGN §27): Admin only, other members only, never zero Admins (transaction shared with removal), cross-wedding 404. DECISIONS #29.
- Members page: "Change role" on each other member's row; dialog with the role picker; "{name} is now an Admin/a Manager"; last-Admin and retry messages. The confirm dialog now takes extra content and a disabled state; the role picker takes an id prefix so two can share a page.
- Verified: lint, typecheck, all tests and the build pass. Tests cover promoting and demoting (and the new permissions taking effect), no-op, own role refused, last Admin, two Admins demoting each other at once, Manager refused, other wedding 404, and invalid body/id/session/origin. Checked in Chrome against Atlas: promoted the test Manager to Admin and back, at desktop and phone width. Fixed during testing: the disabled "Save role" button didn't look disabled.

## Step 4a: Member invitations (done)

Built from the Stitch "Wedding Members — Default" screens (in `docs/design/members/`); the other states, the join page and the email follow the existing designs, as agreed.

Delivered:

- **APIs:** `GET /api/members`, `POST`/`GET /api/members/invitations`, `DELETE /api/members/invitations/:id`, `GET /api/public/member-invitations/:token`, `POST /api/member-invitations/:token/accept` (API_DESIGN §21–§26).
- **Collection:** `wedding_member_invitations` (unique token hash; one PENDING invitation per wedding + email).
- **Email:** the Resend adapter now sends for real; invitation email in HTML and text.
- **Pages:** `/settings/members`: invite with role picker, members, pending invitations with expiry, revoke dialog, sent / already a member / already invited / email failed / server / offline states, Manager read-only view, skeleton. `/join/<token>`: signed out, join, joining, joined, email mismatch (sign out and switch), expired, invalid, already used, already in a wedding. Sign-in and sign-up return to the invitation and prefill its email. Onboarding mentions a pending invitation. Dashboard links to the members page.
- **Review findings fixed:** #3 (no framing: `X-Frame-Options` and `frame-ancestors`), #4 (orphan account removed if the session fails), #8 (old session ended on re-login).
- **Remove a member** (asked for after 4a): Remove on each other member's row (Admins only), confirmation dialog, `DELETE /api/members/:membershipId`; never yourself, never the last Admin (safe against two Admins removing each other at once). Checked in Chrome against Atlas: the removed account landed on onboarding and lost API access.
- **Decisions:** DECISIONS #27 and #28.

Verified:

- 405 tests pass, including: Admin only for invite/list/revoke, Managers can view members, each wedding sees only its own members and invitations, token stored as HMAC only, names escaped in the email, invitation removed when the email fails, expired invitations replaceable, rate limit, accept by the invited email only, one wedding per account, double-click accepts once, expired/revoked/used links refused.
- Checked in Chrome and against Atlas: members page, invalid email and "already a member" errors, revoke dialog, join page signed out, sign-up prefill, sign-in returning to the invitation, email mismatch and switch account, accept, link reuse refused, Manager view, onboarding redirect, invalid links. Fixed during testing: switch account misread the logout response; returning from sign-in showed a stale signed-out page; the join page read the time before going dynamic.
- Not yet tried: a real invitation email through Resend (needs a real recipient; see the user's test).

## Build log

| Date       | Commit    | What happened                                                                                                     |
| ---------- | --------- | ----------------------------------------------------------------------------------------------------------------- |
| 2026-12-24 | `6d82800` | Step 1 scaffold, planned and approved before building. Dotfiles later untracked; `dev` branch created and pushed. |
| 2026-12-25 | `597cb55` | Step 1a landing page from the Stitch design, rebuilt once to match it closely. Pushed to `dev`.                   |
| 2026-12-25 | `055dd39` | This file expanded into the project's context tracker.                                                            |
| 2026-12-25 | `918b735` | Step 2a accounts: database connected to Atlas, auth built, tested and reviewed.                                   |
| 2026-12-25 | `6e1a747` | Step 3a onboarding built from Stitch, tested and checked in Chrome.                                               |
| 2026-12-25 | `0910ab4` | Step 3b wedding details built from Stitch, tested and checked in Chrome.                                          |
| 2026-12-25 | `868f1c1` | Steps 4a + 4b: member invitations, removing members and changing roles, tested and checked against Atlas.         |
| 2026-12-26 | `5873a4d` | Step 3c: wedding dashboard (sample data clearly labelled) and app navigation, checked against Atlas.              |
| 2026-12-26 | (step 5a) | Step 5a: wedding events from the Stitch design, reviewed (two fixes), tested and checked in Chrome against Atlas. |
| 2026-12-26 | `f42ee96` | Step 7: email invitations and reminders from the Stitch design, tested and sent for real to Resend's test inbox.  |
| 2026-12-26 | `3b34876` | Step 8a: expense tracker from the Stitch design, with the docs' 13 categories, tested and checked in Chrome.      |
| 2026-12-26 | (step 8b) | Step 8b: vendors and Google Places discovery from the Stitch design, tested; real Google search awaits the key.   |

## Open questions

- **"Free to start"** on the landing page: the PRD says nothing about pricing. Confirm before launch (DECISIONS #14).
- **Self-hosting the icon font:** the landing page loads Material Symbols from Google Fonts. Revisit in step 11.
- **README and CLAUDE.md** still say `.env.example` is committed; it is now untracked. Update them or re-track the file.
- Gaps already listed under "Open gaps" in `DECISIONS.md`, each to be settled in the step named there.
- **Test account** `claude-test-step2a@example.com` exists in the Atlas dev database from browser testing. Delete it when convenient.

## Code review findings (step 2a)

A review of step 2a before committing found these. #3, #4 and #8 were fixed in step 4a; fix the rest before production.

| #   | Finding                                                                                                                                   | Suggested fix                                                             |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 1   | Per-email login limit counts every attempt from any IP, so anyone can lock a user out.                                                    | Count only failed attempts; key on email + IP.                            |
| 2   | Per-IP limits count successful attempts, so families on shared mobile (CGNAT) or venue Wi-Fi get blocked.                                 | Count only failed logins per IP; raise the signup limit (e.g. 30/hour).   |
| 3   | ✅ Fixed (4a). No anti-framing header: login and dashboard can be clickjacked.                                                            | `X-Frame-Options: DENY` and `frame-ancestors 'none'` in `next.config.ts`. |
| 4   | ✅ Fixed (4a). If the session write fails after the user is created, signup leaves an unusable account ("email already exists" on retry). | Delete the new user when the session can't be created.                    |
| 5   | The dummy hash for unknown emails is built on first use, so a cold-start request is slower and reveals the email doesn't exist.           | Build it at module load.                                                  |
| 6   | Body-level validation errors (`_root`) and 403 show no useful message in the forms.                                                       | Banner for errors that match no field; a message for 403.                 |
| 7   | 429 has no `Retry-After` and the UI doesn't say how long to wait.                                                                         | Send `Retry-After`; show the wait time.                                   |
| 8   | ✅ Fixed (4a). Signing in again doesn't end the session from the previous cookie.                                                         | Delete the old session on login.                                          |
| 9   | Client IP trusts `x-forwarded-for`, which is only reliable on Vercel.                                                                     | Revisit if hosting elsewhere.                                             |

### Before the first deploy (step 11)

- Set `MONGODB_URI`, `MONGODB_DB_NAME` and a **new** `AUTH_TOKEN_PEPPER` in the Vercel project settings; the app won't start without them. `.env.example` isn't on GitHub, so these three are listed here.
- Set `RESEND_API_KEY` and `RESEND_FROM_EMAIL` in Vercel. The sender must use a domain verified in Resend (currently `codetinder.com`, e.g. `Make My Marriage <no-reply@codetinder.com>`); any other domain makes every invitation fail with 503.
- Log failed sign-ins and rate-limit hits (without email or password) so attacks are visible.
- Consider creating indexes with a one-off script instead of Mongoose `autoIndex` at server start.

## Step 10: Photo gallery, guest uploads and QR codes (done)

Built from the 27 Stitch screens (`docs/design/gallery/`), DECISIONS #36–37. Photos page with albums, uploader filter, viewer, multi-select download/move/delete and the upload panel; Share & QR codes page with switches and per-event QR cards; printable A5 cards; the guest gallery from a link or QR code with a three-step phone upload. Lint, typecheck, 557 tests and the build pass. Checked in Chrome with real Cloudinary uploads: member upload, viewer, move, the Haldi QR link, a guest upload with a name, and delete; fixed in Chrome: switch knobs, dropdown arrows, a stuck Upload button and "1 photos". The code review fixed missing status colours, a load-more race, the gallery page's error handling and refused guest uploads left in Cloudinary.

## Previous plan: 10 photo gallery (before 7)

Members' Photos page, guest gallery from a stable link and QR codes (one for the wedding, one per event), direct-to-R2 uploads. The Stitch prompt is ready in `docs/design/gallery/STITCH_PROMPT.md` (three parts); the gaps are settled in DECISIONS #36. Needs Cloudflare R2 set up by the user at the end of the step. Other options: 2b forgot/reset password (Resend is ready), or the remaining auth review findings.
