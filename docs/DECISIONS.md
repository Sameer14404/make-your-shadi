# Decisions

These are resolutions of gaps and contradictions in the design docs (PRD, SYSTEM_DESIGN, DATABASE_DESIGN, API_DESIGN). Where a decision here conflicts with a design doc, the decision wins. Add new entries when a step resolves another gap; never silently invent a convention.

## Recorded at step 1 (scaffold)

### 1. Gallery token is a stable raw token

The gallery token is a stable, high-entropy raw token, the same as guest invitation tokens (32 random bytes, base64url).

- It has a unique index and is never logged or returned by unrelated APIs.
- API_DESIGN §108 overrides DATABASE_DESIGN §19–§20, §98 and Decision 9 (`gallery.tokenHash`).
- The `tokenHash` field name no longer fits. Step 10 chooses the new name (for example `gallery.token`) and records it here.
- **Why:** printed QR codes and repeated sharing need the same URL to be reconstructable.

### 2. Collection names and route paths

Use DATABASE_DESIGN's 13 collection names (§112) and API_DESIGN's route paths wherever SYSTEM_DESIGN differs. For example:

- `wedding_member_invitations`, not `member_invitations`
- no `guest_invitations` collection
- `POST /api/public/invitations/:token/rsvp`, not `/api/public/invite/:token/rsvp`
- `POST /api/public/galleries/:token/upload-url`, not `/api/public/gallery/:token/upload-request`

### 3. MongoDB rate limiting

Add a `rate_limits` collection, the 14th collection, for MongoDB-based rate limiting.

- Each document is a fixed-window counter keyed by an HMAC of the limited subject.
- A TTL index on its expiry removes old windows.
- Raw tokens, emails and IPs are never stored as keys.
- This is the "lightweight mechanism" from SYSTEM_DESIGN §67. There is no Redis.

### 4. Token lifetimes

- Sessions: 30 days (`SESSION_TTL_DAYS`)
- Password reset tokens: 60 minutes (`PASSWORD_RESET_TTL_MINUTES`)
- Member invitations: 7 days (`MEMBER_INVITE_TTL_DAYS`)

### 5. Password hashing

Passwords are hashed with **argon2id** (`argon2` package).

### 6. Vercel Cron frequency

Vercel Hobby cron runs at most once a day. Check the Vercel plan before building bulk email (step 7). If it's still Hobby, choose between a paid plan and an alternative trigger before writing the worker. **Resolved by #38:** Hobby stays; a GitHub Actions schedule runs the worker every 10 minutes.

## Additional choices made in step 1

### 7. Token hashing

Session, password-reset and member-invitation tokens are stored as **HMAC-SHA-256(token, `AUTH_TOKEN_PEPPER`)**. This refines DATABASE_DESIGN §10's "SHA-256 / secure hash" and matches the later SYSTEM_DESIGN §22 and API §44 wording ("HMAC-hashed").

### 8. Error-code statuses

The error-code → HTTP status mapping (`src/server/http/status.ts`):

| Code                   | Status |
| ---------------------- | ------ |
| VALIDATION_ERROR       | 400    |
| INVALID_TOKEN          | 400    |
| TOKEN_EXPIRED          | 400    |
| UPLOAD_ERROR           | 400    |
| UNAUTHENTICATED        | 401    |
| FORBIDDEN              | 403    |
| NOT_FOUND              | 404    |
| CONFLICT               | 409    |
| RATE_LIMITED           | 429    |
| EXTERNAL_SERVICE_ERROR | 503    |
| INTERNAL_ERROR         | 500    |

- API_DESIGN §9 doesn't say where the token codes go, so they use 400; 410 isn't in the documented status set.
- Business codes such as `EMAIL_ALREADY_EXISTS` and `LAST_ADMIN` must pass an explicit status.
- 5xx responses always use a generic message.

### 9. Environment variables

- Only `NEXT_PUBLIC_APP_URL` is required in step 1.
- Every other variable is optional in `src/config/env.ts` until the step that uses it, which must then make it required.
- The environment is validated at server start in `src/instrumentation.ts`.

### 10. Next.js 16.5 defaults kept

`cacheComponents` and `partialPrefetching` are the create-next-app defaults in 16.5, and the docs say they become mandatory in the next major. We keep them.

- Code must follow the Cache Components model: dynamic by default, `use cache` to opt in.
- Read `node_modules/next/dist/docs/` before using any Next API.

### 11. Node version

Node ≥ 20.9 is required, and we use Node 22 (`.nvmrc`). `@types/node` is ^22 because Vitest 5 requires it.

### 12. Palette contrast rules

These rules keep the "Mauve & cocoa" palette at WCAG AA.

- Muted `#998C8F` is 3.0:1 on the background. It's only for large text, disabled states and form-control borders, which need 3:1 under 1.4.11. Hints and body copy use secondary `#6B5E61` (5.8:1).
- Border `#E8DEDA` (1.2:1) is for decorative dividers only. Inputs use `--control-border` (the muted colour).
- Dark mode wasn't specified. Dark tokens are derived in the same hue family, with no reds, yellows, oranges or golds. They're defined in `src/app/globals.css` and enforced by `tests/design/contrast.test.ts`.
- Tokens are plain values in light and dark blocks, not CSS `light-dark()`. The build's Lightning CSS polyfill resolves `light-dark()` at `:root`, which breaks per-subtree `data-theme` overrides.

### 13. INR formatting

`formatInrFromPaise` uses integer and BigInt arithmetic with Indian grouping, and shows paise only when they aren't zero:

- `123450 → ₹1,234.50`
- `124500000 → ₹12,45,000`

## Recorded at step 1a (landing page)

### 14. Landing page copy follows the PRD, not the Stitch draft

The Stitch design promised things the docs don't include. The copy was changed:

- **"Sign in with Google" / "your own Google account"** became email sign-up and "their own account". Auth is custom email and password (System Design).
- **"Explore Ashu & Priya's demo wedding"** became "See how it works", and the demo band became a "Ready to start planning?" sign-up band. There is no demo workspace in the PRD.
- **"aligned in real time"** was removed. Real-time updates are out of scope (PRD).
- **"unlisted website"** was rewritten. The wedding website is public at its URL; only the gallery is private and unindexed (PRD 9.18, 9.20).
- **"Shortlists & contracts"** became "Search & shortlists". The app doesn't handle contracts or bookings.
- The **"Demo"** header link and the **"Privacy"** footer link were dropped; the privacy link returns once a privacy page exists.
- Everything else keeps the Stitch wording, including **"free to start"**. The PRD is silent on pricing; confirm before launch.

### 15. Account page paths

The landing page links to `/signup` and `/login`. The docs define only the API routes (`/api/auth/*`), so step 2 should build the pages at these paths or update `SIGN_UP_HREF` and `LOG_IN_HREF` in `src/components/landing/content.ts`.

### 16. Icons and theme on the landing page

- **Icons:** the page uses Material Symbols Outlined, the icon font in the Stitch design. `next/font` doesn't offer it, so the landing page loads Google's stylesheet with only the glyphs it uses (`icon_names`). That is a request to Google Fonts from the visitor's browser, but no npm dependency. Self-hosting the font file is an option for step 11 (production readiness).
- **Theme:** the Stitch design is light only, so the landing page always renders in the light theme (`data-theme="light"`). The signed-in app still follows the OS setting.

## Recorded at step 2a (accounts)

### 17. Test database

Tests that need MongoDB run against `mongodb-memory-server` (dev dependency), started per test file by `tests/helpers/test-database.ts`. Tests never touch Atlas. The first run downloads a MongoDB binary into the user cache.

### 18. Password rules

8–128 characters, no composition rules (NIST SP 800-63B). The upper bound stops oversized input reaching argon2. Login checks only presence and the upper bound.

### 19. Auth rate limits

Fixed windows in `rate_limits` (DECISIONS #3), subjects stored only as HMACs:

- Signup: 10 per IP per hour
- Login: 30 per IP and 10 per email, per 15 minutes

All attempts count, including successful ones. The IP is the first `x-forwarded-for` entry, which Vercel sets.

### 20. Wedding fields before step 3

Until memberships exist, login returns `hasWedding: false`, and `/api/auth/me` returns `membership: null` and `wedding: null`. Step 3/4 replaces this. **Superseded in step 3a:** both now come from `wedding_memberships`.

### 21. Auth pages and session details

- Pages: `/login` (Stitch "Sign In" screens) and `/signup` (not in Stitch, built in the same style). Both are always light.
- Copy changes from the Stitch draft: "Explore a demo wedding first" became "New here? Create an account" (no demo, #14). The Terms/Privacy line was dropped until those pages exist. The pop-up blocked and cancelled screens belong to OAuth sign-in and are not used.
- Inputs use `--control-border`, not the design's light outline, for contrast (#12).
- After signing in or up, users go to `/dashboard`, a placeholder until step 3. **Updated in step 3a:** sign-up goes to `/onboarding`; sign-in goes to `/dashboard` with a wedding, `/onboarding` without one.
- Notices reach `/login` as `?reason=expired` or `?reason=signed-out`; only those fixed keys are shown.
- Sessions have a fixed 30-day expiry with no sliding renewal; `lastUsedAt` is not stored.
- Logout without a valid session returns 401 and still clears the cookie.
- CSRF: `route()` rejects POST/PUT/PATCH/DELETE whose `Origin` doesn't match the site (API_DESIGN §100). Server-to-server endpoints can opt out with `allowCrossOrigin`.
- `MONGODB_URI`, `MONGODB_DB_NAME` and `AUTH_TOKEN_PEPPER` are now required (#9).

## Recorded at step 3a (onboarding)

### 22. Wedding date: today or later

New weddings must be dated today or later, where "today" is in the wedding's time zone. The form and the API both enforce it ("Choose a date from today onwards"). Already-married couples are not a V1 case.

### 23. Default wedding title

Step 3 pre-fills the title as "Groom ❤️ Bride" (e.g. "Akshay ❤️ Princi"), matching the design and API_DESIGN's example. "Skip for now" stores no title; screens then show the same default.

### 24. New wedding details

- **Website slug:** bride first, as in API_DESIGN §17 (`princi-akshay-14022027`). SYSTEM_DESIGN §27's example has the names the other way round. Names in non-Latin scripts fall back to `wedding-DDMMYYYY`; collisions add `-2`, `-3`, ….
- **Gallery token field:** `gallery.token` (DECISIONS #1 left the name to step 10, but creation already needs it). 32 random bytes, unique index, never returned by the wedding APIs.
- **Defaults:** theme `CLASSIC`, website unpublished, gallery and guest uploads enabled (as in API_DESIGN §18's example), livestream off.
- **Time zone:** `Asia/Kolkata` unless the request gives another valid IANA zone. The onboarding form doesn't ask.
- **Location:** step 2 has one "City" field, sent as `location.formattedAddress`; the server sets `city` to the text before the first comma. Google Places search is step 8.
- **Cover photo:** shown as "add later"; uploads come with R2 in step 9.
- **Creation** runs in a MongoDB transaction with the ADMIN membership (DATABASE_DESIGN §85). Atlas supports this; tests use a one-node in-memory replica set.
- `ALREADY_HAS_WEDDING` returns 409. `GET /api/wedding` returns 404 when the user has no wedding yet.

### 25. Onboarding pages

- `/onboarding` is only for signed-in users without a wedding; others are redirected (to sign-in or the dashboard). `/dashboard` sends users without a wedding to onboarding.
- Nothing is saved until "Create wedding" or "Skip for now", so the wedding is created in one request.
- A small "Sign out" link is added to every onboarding screen (not in the design) so someone who signed up by mistake isn't stuck.
- "Invited by family? …" is plain guidance text until member invitations exist (step 4).
- Scope: onboarding only. The real dashboard is step 3b, after its Stitch design.

## Recorded at step 3b (wedding details)

### 26. Editing wedding details

- **Page:** `/settings/wedding` (PRD 9.25 "Settings → Wedding details"), from the Stitch "Wedding Details — …" screens. Linked from the dashboard placeholder until the dashboard shell exists, so it has its own header with "Back to dashboard".
- **API:** `PATCH /api/wedding` (API_DESIGN §18). Admin and Manager may edit; the wedding comes from the caller's membership. Editable: bride and groom names, wedding date, location, title and description. Not editable here: website slug (never changes, API_DESIGN §18), theme, gallery, livestream and time zone; sending them is a 400.
- **Wedding date:** a _changed_ date must be today or later (as in onboarding, DECISIONS #22). An unchanged date that has already passed is accepted, so other details can still be edited after the wedding.
- **Clearing:** an empty title or note (or `null`) removes it; screens then show the default title "Groom ❤️ Bride".
- **Location** is replaced whole, so map data from a future Places lookup never outlives a new address. `city` is again the text before the first comma.
- **The form sends only changed fields.** An empty request is a 400.
- **Website address** is shown as `<app host>/w/<slug>`, per SYSTEM_DESIGN §7.2, rather than the design's address without `/w/`.
- **Unsaved changes:** Cancel and "Back to dashboard" ask "Discard unsaved changes?"; closing or reloading the tab uses the browser's own warning. Sign out does not ask.
- **Concurrent edits:** the last save wins. Field-level conflict handling can come later if families report it.
- **Cover photo** shows "coming soon" until R2 uploads (step 9).

## Recorded at step 4a (member invitations)

### 27. Wedding member invitations

- **Scope:** 4a covers the member list, inviting (Admin or Manager role), the email, accepting, and revoking pending invitations. Changing roles and removing members are 4b.
- **Who sees what:** API_DESIGN §21 lets Managers view members, while PRD 9.4 says Managers can't access member administration. Resolved: Managers see a **read-only member list**; inviting, listing invitations and revoking are Admin only (403 for Managers).
- **Pages:** `/settings/members`, and `/join/<token>` for the invitation link, because `/invite/<token>` is the guest invitation page (SYSTEM_DESIGN §15). Only the Stitch "Wedding Members — Default" screens existed; the other states, the join page and the email were built in the existing style, as the user chose.
- **Token:** 32 random bytes in the link; only its HMAC is stored. Expiry `MEMBER_INVITE_TTL_DAYS` (7). "Expired" is derived from PENDING + `expiresAt`.
- **Accepting** needs the link _and_ a signed-in account with the invited email. Emails aren't verified (SYSTEM_DESIGN §19), so the link is the proof of inbox access. Membership creation and the ACCEPTED update run in one transaction; a double click joins once.
- **Onboarding banner:** shows "You have a pending wedding invitation … open the invitation link we emailed you" without a link or wedding name, for the same reason: matching the email alone proves nothing.
- **Email failure:** if Resend fails, the invitation is deleted and the Admin sees "Couldn't send the invitation. Please try again." (503 `EXTERNAL_SERVICE_ERROR`), so no link exists that nobody received.
- **Re-inviting:** a pending, unexpired invitation for the same email is a 409 (`INVITATION_PENDING`); an expired one is revoked automatically and replaced.
- **Privacy:** "already a member" is checked only within the Admin's own wedding. Whether the person has an account or another wedding is only checked when they accept.
- **Errors:** `ALREADY_MEMBER` and `INVITATION_PENDING` (409, with an `email` field error), `INVALID_TOKEN` (unknown, malformed or revoked), `TOKEN_EXPIRED`, `INVITATION_ALREADY_ACCEPTED` (409), `INVITATION_EMAIL_MISMATCH` (403), `ALREADY_HAS_WEDDING` (409).
- **Rate limits:** 20 invitations per wedding per hour, 60 invitation look-ups per IP per 15 minutes, 20 accepts per user per 15 minutes.
- **Return path:** `/login` and `/signup` accept `?next=/join/<token>` and nothing else, so it can't send people to another site. They return with a full page load, because the browser may hold a signed-out copy of the invitation page.
- **The join page** sends no referrer (the token is in its URL), and the logger redacts `/join/<token>`.
- **Email:** sent from `RESEND_FROM_EMAIL` on the user's verified domain. A single-column, table-based HTML email plus a text version; every name is HTML-escaped.

### 28. Removing wedding members (pulled forward from 4b)

- **Asked for by the user** right after 4a: Admins can remove a member, after a confirmation dialog ("Remove {name}?", "Keep member" / "Remove"). Changing roles stays in 4b.
- `DELETE /api/members/:membershipId` (API_DESIGN §28): Admin only (403 for Managers); a membership in another wedding is a 404.
- **Not yourself:** an Admin can't remove their own membership (400 `CANNOT_REMOVE_SELF`); the page shows no Remove button on your own row. Leaving a wedding is a separate feature for later.
- **Last Admin:** never removed (409 `LAST_ADMIN`, PRD "never zero Admins"). Because you can't remove yourself, this only happens in a race; the check runs in a transaction that also writes `weddings.membersChangedAt`, so two Admins removing each other at once conflict and only one succeeds.
- **Effect:** the membership is deleted; the account and session stay, and the next request finds no wedding (they land on onboarding). Their name stays on anything they created. They can be invited again.
- Tasks assigned to a removed member (DATABASE_DESIGN §37) don't exist yet; the tasks step must handle assignees who have left.

### 29. Changing member roles (step 4b)

- `PATCH /api/members/:membershipId` with `{ role }` (API_DESIGN §27): Admin only (403 for Managers); a membership in another wedding is a 404; the body is a strict object, so extra fields such as `weddingId` are rejected.
- **Other members only** (PRD: "change another member's role"): an Admin can't change their own role (400 `CANNOT_CHANGE_OWN_ROLE`), so nobody demotes themselves by accident. Stepping down means another Admin changes your role.
- **Never zero Admins:** demoting the last Admin is a 409 `LAST_ADMIN`. As with removal, this can only happen in a race, and the same `membersChangedAt` transaction makes two Admins demoting each other at once leave one Admin.
- Setting the role a member already has succeeds and changes nothing.
- **Takes effect at once:** permissions are read from the membership on every request, so a new Admin can invite on their next action, and a demoted Admin's next admin action gets 403 (their page refreshes into the Manager view).
- **UI:** "Change role" next to "Remove" on each other member's row opens a dialog with the Manager/Admin picker; "Save role" stays disabled until the choice differs. Built in the existing style (no Stitch screen), as for 4a.

## Recorded at step 3c (wedding dashboard)

### 30. Wedding dashboard and navigation

- **Design:** the only dashboard design in Stitch is "Ashu & Priya — Home" (desktop; in `docs/design/dashboard/`). Its look is followed; the phone layout, drawer, skeleton and error screen are built in the same style.
- **Departures from that design, chosen by the user:**
  - **Menu:** the design's grouping (Plan, People, Money, Share, plus Settings) with the PRD §10 sections. The design's extra Shopping, Family members and Files are left out. Sub-pages such as Discover vendors or QR code will live inside their sections. Unbuilt items show "Soon".
  - **Top bar:** no search or "Quick add" until there's something to search or add; only member avatars, linking to Wedding members.
  - **Task table:** PRD tasks (Task, Event, Assigned to, Due date, Status: To do / In progress / Done) with status filter chips, instead of the design's mixed tasks and vendor payments.
  - **Countdown:** to the main wedding date (PRD 9.3), with "Today's the day!" and "Married N days ago". Counting to the first ceremony can come once events exist.
- **Sample data on a live app:** for features that don't exist yet (events, tasks, guests, RSVPs, expenses, vendors), the cards show example data, never stored, with a "Sample" tag on each card, a "coming soon" note and a banner saying it isn't the couple's data. Ceremonies are placed around the real wedding date and tasks after today, assigned to the couple's first names. `GET /api/dashboard` returns `sample: { summary, upcomingEvents, upcomingTasks, upcomingPayments }`; each feature step replaces its part with real data and sets its flag to false, which removes the labels.
- **Real data:** wedding identity, countdown (in the wedding's time zone), place, and members (count and initials).
- **Shell everywhere signed in:** the dashboard and both settings pages share the sidebar (phones: menu drawer). The old settings header is gone. On phones a "Back to dashboard" link stays above the heading.
- **Unsaved changes:** a page can block menu navigation (`useLeaveGuard`); Wedding details uses it, so leaving through the menu asks "Discard unsaved changes?" like its back link.
- The dashboard renders per request (countdown); a failure shows "We couldn't load your dashboard" with "Try again" (Next 16 `retry`).

## Recorded at step 5a (wedding events)

### 31. Wedding events

- **Design:** the 26 Stitch "Events — …" screens (in `docs/design/events/`). Their look is followed; departures below were chosen by the user.
- **Theme & decor (new field):** events get an optional `theme` (text, up to 200 characters), not in the PRD or DATABASE_DESIGN. The form offers four shortcuts from the design (Haldi & Marigold, Sage & Botanical, Lavender Night, Mauve & Roses) and free text. Shown on cards and the event page. Create and PATCH accept it like the other optional text fields.
- **Event types:** the PRD's full list (Roka, Engagement, Mehendi, Haldi, Sangeet, Cocktail, Wedding, Reception, Custom), not the design's six. "Mehendi" uses the PRD spelling. Picking a type fills in the name until the person types their own.
- **Search:** the page's search box filters the loaded events in the browser (name, type, venue, address, dress code, theme). No search API.
- **Scope:** roadmap step 5 is split: **5a events** (this), **5b tasks** next with its own design.
- **Who:** Admins and Managers can add, edit and archive events (API_DESIGN §30). Another wedding's event is a 404.
- **Times:** the form takes a date and start/end time in the wedding's time zone and sends UTC instants with an offset. The end must be after the start on the same day in the form. The API accepts any later end (an event past midnight shows "7:00 PM – 1:00 AM (14 Feb)"). Opening such an event in the form leaves End time blank; saving without touching it keeps the stored end, and moving the date or start time moves that end by the same amount (the event keeps its length).
- **Delete = archive:** `DELETE /api/events/:id` sets `archivedAt` and returns the event (`200 { data }`, the DELETE shape for this feature). Archiving again changes nothing. Archived events are read-only (`409 EVENT_ARCHIVED`) and there is no restore. The page lists them under "Show archived", marked "Archived · Read-only".
- **Concurrent edits:** PATCH updates only if the event's version (`__v`) is unchanged since it was read; otherwise `409 CONFLICT` "Someone else changed this event", and the form asks the person to reopen it.
- **Warnings (PRD §14), not errors:** a date after the wedding date, and no venue. The "deleted after guests were invited" warning comes with guests (step 6).
- **Event page** (`/events/:id`): date and time, venue with an "Open in Google Maps" search link, dress code, theme, description; "Tasks for this event" and "Guests invited" say "Coming soon". Cover images stay deferred (API_DESIGN §30).
- **Dashboard:** once a wedding has an active event, "Ceremonies & events" shows its next four (by start; those already over are left out) linking to each event, `summary.events` is the real count of active events, and `sample.upcomingEvents` is false. With no events, the sample cards stay. Guest counts appear only on samples until step 6.

## Recorded before step 5b (tasks), agreed with the user

### 32. Task management: settled gaps

- **Default order:** due date ascending, tasks without a due date last, then newest first. This resolves the §92 vs §34 gap.
- **Page size:** 50 by default, at most 100. A wedding rarely has more, so the page loads them in one request.
- **Removed member:** when a member is removed from the wedding, their tasks become Unassigned (in the same operation as the removal).
- **Archived event:** a task keeps its link to an archived event; the UI shows the event as "(archived)". New tasks can't be linked to an archived event.
- **Design:** Stitch prompt in `docs/design/tasks/STITCH_PROMPT.md`.

## Recorded at step 5b (tasks)

### 33. Task management

- **Design:** the 35 Stitch "Tasks — …" screens (in `docs/design/tasks/`). Their look is followed; the sidebar keeps our menu (no "Family members").
- **Chosen by the user while building:**
  - **Edit clash:** "Someone else updated this task" offers only **Reload latest version** (the form reloads with their save; you re-apply yours). No "keep my changes / overwrite", so nobody's work is silently lost.
  - **No designs for the event page and dashboard:** built in the Tasks style. The event page's "Tasks for this event" lists its tasks with tick boxes, "N of M done" and "+ Add task for this event" (opens Tasks with that event chosen). The dashboard's "Tasks completed" card and "Upcoming tasks" (next 5 open) use real tasks once the wedding has one, with "View all tasks".
  - **Order:** open tasks first by due date (undated last), then completed ones, most recently done first (with #32).
- **Removed members:** DECISIONS #32 (their tasks become Unassigned, in the removal transaction) is followed over API_DESIGN's "Former member" note.
- **Linking rules:** a new or changed assignee must be a current member, and a new or changed event an active event, of the same wedding. Otherwise `400 VALIDATION_ERROR` on that field (`assignedMembershipId` / `eventId`), the same for missing and other-wedding ids so nothing leaks. An existing link to an archived event is kept (shown "(archived)") until changed.
- **Due dates:** sent and stored as midnight of the due day in the wedding's time zone (API_DESIGN §35). "Overdue" = not completed and due before today there; "due this week" = open and due today through six days on.
- **Delete** is a real delete and returns `200 { success: true }`; the browser helper now accepts that answer.
- **Quick status:** ticking a task or picking a status from its pill saves at once, shows "Marked as completed · Undo", and is put back if the save fails.
- **Page loads everything:** the Tasks page loads all of the wedding's tasks once and filters in the browser (views, search, the four filters; phones use a filter sheet). `GET /api/tasks` keeps paging (50 by default, at most 100) for other uses.
- **"My tasks"** uses the caller's membership, now part of `getCurrentWedding`.
- **Edit clashes, for tasks and events:** responses carry a `version`, and the edit forms send back the version they loaded (`PATCH … { …changes, version }`). If someone saved since, the answer is `409 CONFLICT`: tasks offer "Reload latest version", events ask to reopen. Without `version` (e.g. one-tap status changes) only the server's own read-then-write check applies. Found by the step 5b code review; it fixes the same gap in events (#31).
- **Shared ObjectId check** moved to `src/lib/object-id.ts` so browser code can validate ids without loading Mongoose; `src/server/db/object-id.ts` re-exports it.

## Recorded before step 6 (guests and RSVP), agreed with the user

### 34. Guests, invitation page and RSVP: settled gaps

- **One RSVP for the whole invitation** (PRD 9.11), not one per event. The guest answers once for every event they're invited to.
- **Side** (Bride's / Groom's / Both): an optional guest field with a filter. Not in the PRD or DATABASE_DESIGN §41; added at the user's request because Indian guest lists are split this way.
- **Invitation page look:** romantic and festive, with a welcoming photo at the top, in our mauve palette. Until cover uploads (step 9) the photo is a fixed local image chosen from the Stitch design (API_DESIGN §50 already allows "a local decorative asset").
- **Guest list is paginated** on the server (API_DESIGN §39: 20 per page by default, at most 100), with search and filters sent to the API.
- **Bulk import** (spreadsheet/CSV) is left out for now.
- **Email invitations and reminders** stay in step 7; step 6 shares by copying the link and "Share on WhatsApp" (a `wa.me` link with a pre-filled message, no WhatsApp API).

## Recorded at step 6 (guests and RSVP)

### 35. Guests, invitation page and RSVP

- **Design:** the 28 Stitch "Guests & RSVP — …" and "Guest Invitation — …" screens (`docs/design/guests/`). The sidebar keeps our menu (no "Family members"); links use `/invite/<token>`, not the design's `/i/…`.
- **Chosen by the user while building:**
  - **RSVP message:** guests may add an optional note (up to 500 characters) with their reply. It is stored on the guest (`rsvpMessage`), shown to the team in the edit panel and on hover over the RSVP pill, and cleared when a later reply has none.
  - **Reply-by date:** an optional, soft "Please reply by" date (`wedding.rsvpBy`, YYYY-MM-DD) set in Wedding details and shown on invitations. Guests can still reply or change their answer after it.
  - **Events not required:** a guest can be saved with no events (the design's "Select at least one event" error is not used). The form then explains that events can be ticked later, and the invitation says the celebrations are still being finalised; RSVP still works.
- **Hero photo:** the welcoming photo from the Stitch design is a fixed local image (`public/invite/welcome.jpg`) until cover uploads (step 9).
- **Party size:** includes the named guest. It can't be set below a saved "attending" count (`400` with the reason). A reply larger than the current party size is refused with "Your invitation is now for up to N…", and the page lowers its counter.
- **Public RSVP:** same-origin only, limited to 20 replies per invitation per 15 minutes, 60 per minute per IP, and 300 per minute per wedding (not one platform-wide ceiling, so one wedding can't block another's guests; this replaces API_DESIGN §51's shared ceiling, found by the step 6 code review). The link is checked before any limit is used. A repeat of the same reply changes nothing. Views of the page and the API are limited to 120 per minute per IP. Responses and the page send `no-referrer` and `noindex`, and invite URLs are left out of the dev request log.
- **Unavailable links** (malformed, unknown, deleted guest or wedding) all show the same "Invitation unavailable" page; the API answers `404`.
- **Sharing:** "Copy link" copies the stable URL built from `NEXT_PUBLIC_APP_URL`. "Share on WhatsApp" opens a dialog with the link and a pre-filled message; "Open WhatsApp" goes to `wa.me`, straight to the guest's chat only when the phone has a country code (we never guess one). Copying or sharing does not mark the invitation as sent (that is email, step 7).
- **Edit clashes** work as for tasks and events (#33): the form sends `version`; a stale save offers "Reload latest version".
- **Counts:** "Total invited" is people (sum of party sizes) with the number of invitations under it; Attending shows people, Pending and Declined show invitations. The dashboard's guest card and each event card's "N guests" (people invited) use real data once the wedding has a guest (`sample.guestSummary`). Event pages show "Guests invited" for that event.
- **Shared form controls** (`Select`, `Segmented`, `Note`) moved to `src/components/forms/choice-fields.tsx`.

## Recorded before step 10 (gallery), agreed with the user

### 36. Photo gallery, guest uploads and QR codes: settled gaps

- **Order:** the gallery (roadmap step 10) is built before step 7 (email). Cloudflare R2 (bucket, keys, CORS) is set up by the user at the end of the step; the code waits on it.
- **Guests can download** photos as well as view and upload (PRD 9.20 lists only view and upload). They can never delete.
- **Albums by event:** each photo belongs to one active event of the wedding or to "Other memories" (no event).
- **Per-event QR codes** (user request): besides the stable wedding QR code (PRD 9.23), each event has its own code: the gallery link with the event, e.g. `/gallery/<token>?event=<eventId>`. It opens the guest gallery on that album and pre-selects it for uploads (the guest may change it). The event id is checked against the wedding; an unknown or archived event falls back to "Other memories" with a note. The gallery token stays the only secret.
- **Optional guest name** on uploads ("So the couple knows who shared them"), stored on the photo; not in DATABASE_DESIGN §60.
- **Move to album:** members can change a photo's event (not in API_DESIGN; added for the selection bar).
- **Previews made in the browser:** before uploading, the browser makes a smaller preview (about 1600 px, JPEG) next to the original, so the grid loads fast without a server image library. Download gives the original.
- **Limits:** JPG, PNG or WebP; up to 20 MB each; up to 50 per batch; short-lived signed upload URLs; per-gallery and per-IP rate limits on guest uploads.
- **No ZIP "download all"** in V1 (needs a new dependency and server work); members can select several photos to download.
- **Couple controls:** "Gallery open to guests" and "Guests can upload" switches (API_DESIGN §73–74).

### 37. Photo storage on Cloudinary, and how the gallery is built

- **Cloudinary replaces Cloudflare R2** (user's choice) for gallery photos and, later, cover images. It is called through its plain HTTP APIs from `src/server/storage/cloudinary-adapter.ts`; no SDK is added. Business code uses the `PhotoStorage` interface only. The unused `@aws-sdk/*` packages and `R2_*` settings were removed; `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` are server-only.
- **Private photos:** images are stored as `type=authenticated` and shown only through URLs signed with the API secret. Those URLs can't be guessed or altered, but Cloudinary's free plan has no expiry on them, so anyone given a photo's URL can keep opening it. The gallery link is the real secret, as for invitations.
- **Uploads:** the server returns a signed Cloudinary upload (one hour, `overwrite=false`, `allowed_formats=jpg,png,webp,heic,heif`) plus our own `uploadToken` (HMAC with `AUTH_TOKEN_PEPPER`, naming the wedding, object key, album, uploader and expiry). The browser posts the file to Cloudinary, then confirms with the token and Cloudinary's signed upload response; the server checks Cloudinary's signature (no Admin API call, whose free quota is ~500/hour). Confirming twice is harmless. This replaces API_DESIGN §77/§82's `{objectKey, filename, mimeType, sizeBytes}` body.
- **Limits:** 10 MB per photo (the free plan's limit; the design said 20 MB), 50 per batch, three uploads at a time. A file that breaks the rules after upload is deleted again. Guests: 400 upload calls per hour per IP and 4000 per wedding; gallery views 240 per minute per IP.
- **Sizes** are made by Cloudinary: a 480 px square thumbnail, an up to 1800 px view, and the original as a download (`fl_attachment`). HEIC photos are converted for viewing. Turn on "Strict transformations" in Cloudinary; signed URLs still work.
- **Albums:** active events plus "Other memories" (no event, or an archived event). Photos are listed newest first in cursor pages of 30.
- **Extra endpoints:** `GET /api/photos/albums` (counts), `POST /api/photos/bulk` (delete or move up to 100). Delete removes the Cloudinary image first; a photo whose image couldn't be removed stays listed (503).
- **Who uploaded:** members' uploads carry their name; guests may give one. The members' page can filter Everyone / Our team / Guests.
- **Pages:** `/photos`, `/photos/share` (switches, whole-wedding and per-event QR cards, Download PNG, Print), `/photos/print?event=…` (A5 card), and the public `/gallery/<token>?event=…`, whose header shows the album's newest photo (else the invitation's welcome photo). Gallery URLs are hidden from the dev request log and signed Cloudinary URLs are redacted in logs.
- **Downloads of several photos** start one by one; there is still no ZIP.

## Recorded before step 7 (email invitations and reminders), agreed with the user

### 38. Email invitations and RSVP reminders: settled gaps

- **Free plans only.** Vercel stays on Hobby and Resend on its free plan. This resolves decision 6.
- **Batches.** The email worker sends at most **50 emails per run**, with runs **every 10 minutes**.
- **Trigger.** Vercel Hobby cron runs only once a day, so the 10-minute runs come from a free **GitHub Actions scheduled workflow**. It calls `POST /api/internal/jobs/email` with `Authorization: Bearer CRON_SECRET`. The Vercel daily cron stays as a backstop. GitHub may delay scheduled runs by a few minutes, which is fine.
- **Send immediately.** Pressing Send also processes the first batch straight away, so small sends finish without waiting for the scheduler.
- **Daily quota.** Resend's free plan allows about 100 emails a day and 3,000 a month. The worker stops bulk sending for the day once **90** have gone out (UTC day), keeping headroom for password-reset and member-invite emails. The remaining jobs stay pending and continue the next day. The page says so ("Daily email limit reached; sending continues tomorrow").
- **Reply-To** is the member who pressed Send. The From address is `RESEND_FROM_EMAIL`.
- **Where it lives.** Sending is on the Guests & RSVP page. The sidebar "Invitations" item links there.
- **RSVP deadline.** No new field: weddings already have an optional "RSVP by" date (Wedding details). The reminder mentions it only when it's set.
- **Added endpoints** (not in API_DESIGN): `GET /api/guests/email-summary` (counts for the strip and dialogs), `GET /api/guests/email-preview?type=` (the email with sample details, shown in a sandboxed frame), `GET /api/email-batches/latest` (the progress banner), and an `emailFailed=true` filter on `GET /api/guests` ("View guests" after failures).
- **Guest fields:** `emailFailedAt` marks a guest whose last email failed for good; a later successful send clears it. Bulk sends refuse with 409 while another batch is still sending.
- **Daily counter** is one row per UTC day in `email_daily_usage`, shared by every wedding (one Resend account). Single sends count too, and get 429 once it's full.
- Guests without an email are skipped, never failed. Copying a link or sharing on WhatsApp still doesn't mark an invitation sent. A guest reminded in the last 24 hours is skipped by bulk reminders.

## Recorded at step 8a (expense tracker), agreed with the user

### 39. Expense tracker: settled gaps

- **Split step 8:** 8a is the expense tracker; 8b adds vendors, vendor discovery and the expense → vendor link. `vendorId` exists in the model (DATABASE_DESIGN §55) but the API refuses it until 8b.
- **Categories:** the 13 from DATABASE_DESIGN §56 (PRD 9.15's list). The Stitch screens drew 6 merged ones; the user chose the docs' 13. `OTHER` is stored and labelled "Miscellaneous" (resolves the open gap below).
- **Not a budget** (PRD 9.15): no budget, remaining amount or variance anywhere. The category breakdown shows each category's share of the total spent.
- **Money:** `amountPaise` is a positive integer, at most ₹1,000 crore; currency is always `INR`. The form takes rupees with up to 2 decimals and converts with integer maths.
- **Dates:** `expenseDate` is stored as a `YYYY-MM-DD` string (CLAUDE.md wedding-date rule), not the `Date` in DATABASE_DESIGN §55, so a day never shifts with time zones. "Last 7 days", "Last 30 days" and "This month" count from today in the wedding's zone.
- **API:** `GET /api/expenses` also takes `search` (title or notes, literal and case-insensitive) and `eventId=none`; `from`/`to` are inclusive days. `GET /api/expenses/summary` takes the same filters, returns `count` and `lastAddedAt` too, and sorts `byCategory` largest first. Page size 20 (max 100).
- **Rights and integrity:** Admins and Managers have the same rights. The creator comes from the membership. A new or changed event link must be a current (not archived) event of the same wedding; an unchanged link to an event archived since is kept. Edits carry the version the form loaded (409 on a clash). Deletes are hard and return `{ success: true }`.
- **Added by** shows "Former member" when that member has left the wedding.
- **Dashboard:** the "Total expenses" card shows the real total once the wedding has an expense; vendors and upcoming payments stay samples until 8b.

## Recorded before step 8b (vendors and discovery), agreed with the user

### 40. Vendors and vendor discovery: settled gaps

- **Google Places API (New)** powers discovery, called only from our server with `GOOGLE_PLACES_API_KEY` (the user is setting up the key and billing account; Google's monthly free usage covers a wedding app's searches). The browser never calls Google.
- **Discovery only:** no booking, no payments, no "Book now". Results scroll and load more as you reach the end (Google's `nextPageToken`, up to 60 results a search).
- **Location:** never the browser's location. Searches default to the wedding's place (`location`, using its coordinates when known as a 30 km bias, else its address as text). "Change" lets a member type another city or area (`near`, not stored). A wedding with neither gets 400 asking for a place.
- **Search API:** `GET /api/vendor-discovery/search?category=&query=&near=&pageToken=` (`latitude`/`longitude` from API_DESIGN §65 are not taken from the client). Each result adds `phone`, `website`, `mapsUrl` and `inMyVendors`, plus `nextPageToken`. Results aren't stored (Google's terms); only a vendor's place id is kept once added.
- **Limits:** 100 searches per wedding per hour and 20 per member per minute (429 beyond), so one wedding can't use up the shared Google allowance. Google failures are 503 `EXTERNAL_SERVICE_ERROR` "Vendor discovery is temporarily unavailable." (API_DESIGN §103).
- **Adding a result:** `POST /api/vendors/from-place` takes `googlePlaceId` and `category`, plus the member's own optional fields (contact person, email, agreed cost, events, notes) and edits to name, phone, address and website. The server fetches the place from Google first, so an unknown id is refused, and fills any field the member left out. One place per wedding (409 `VENDOR_ALREADY_ADDED`, including archived ones).
- **Categories:** PRD 9.16's 14 (`PHOTOGRAPHER` … `TRANSPORT`, `OTHER`). Discovery offers the ones a search makes sense for.
- **Vendors:** archived, never deleted (DATABASE_DESIGN §54); archived vendors are listed with `includeArchived=true` and can be restored with `PATCH { archived: false }`. Events must be current events of the wedding. Agreed cost is optional integer paise and never a payment.
- **Expenses → vendor:** expenses now accept `vendorId` (an active vendor of the same wedding); an unchanged link to a vendor archived since is kept. Each vendor shows "spent so far", the sum of its linked expenses.

### 41. Google Places daily cap and reusing results

- **Daily cap:** at most 30 Google calls per UTC day across all weddings (searches, each "load more" page, and "Add to my vendors"), so a month stays under Google's roughly 1,000 free calls per kind. Beyond it the API returns 429 `DISCOVERY_DAILY_LIMIT` "Vendor search has reached today's limit…". The per-member and per-wedding limits (#40) still apply. Counted in `rate_limits` (scope `discovery:all`), so it needs no new collection.
- **No server cache of results:** the user asked for caching, but Google's Maps Platform terms don't allow storing Places content (names, ratings, phone numbers, addresses) beyond the place id, so results are never written to the database.
- **Reuse within the page instead:** searches already run stay in the page's memory for 30 minutes (Google's next-page tokens expire), so switching back to a category or scrolling a list already loaded makes no new Google call. Reloading the page starts afresh.
- **Also set in Google Cloud (user):** a daily quota on Places API (New) and a budget alert, as a second guard.

### 42. Wedding website and live stream (step 9)

- **Designs:** Stitch "Wedding Website" and "Website Settings" screens (`docs/design/website/`).
- **Themes:** `CLASSIC` (shown as "Printed Card", the docs' "Classic Indian"), `ROYAL` ("Royal Rajasthani") and `GARDEN` ("Garden Pastel"), from the designs; this replaces the docs' MINIMAL/MODERN examples. Same content in every theme. The public site may use marigold, gold and maroon; the app keeps its own palette.
- **Content:** blessing line (defaults to "॥ श्री गणेशाय नमः ॥", can be cleared), welcome message, "signed by", cover photo, up to 12 website photos with captions and an order (the first three are "Our story", the rest "Photo memories"), events (not archived) with a Google Maps _search_ link (no API call), YouTube live stream, and switches for countdown, story, events, live stream and photos. The countdown counts to the WEDDING-type event, else the wedding day.
- **Photos are separate from the private gallery.** Website photos are uploaded for the website (Cloudinary, same signed upload as #37, own HMAC ticket) and live on the wedding document; the gallery and its link are never shown.
- **Who:** any member (Admin or Manager) may edit, publish and unpublish. The slug is never editable.
- **API:** `GET/PATCH /api/wedding/website`, `POST /api/wedding/website/upload-url`, `POST /api/wedding/website/images`, `DELETE /api/wedding/website/photos/:photoId`, `GET/PATCH/DELETE /api/wedding/livestream`, `GET /api/public/weddings/:slug`. Unknown and unpublished are the same 404.
- **Live stream:** only YouTube links (watch, youtu.be, live, embed, shorts) are accepted and stored as `https://www.youtube.com/watch?v=<id>`; the page embeds youtube-nocookie. Set up on the Website page; the "Live stream" nav item links there.
- **Public page:** `/w/<slug>`, no sign-in, rate-limited per IP, `noindex` (shared by link, not listed by search engines). Members see unpublished changes at `/website/preview`, which alone may be framed by the same site (the settings phone preview).

### 43. Live stream on the website: timing and frame

- Guests watch inside the website: YouTube's embed (youtube-nocookie) in a themed, ornamented frame (an arch in Royal Rajasthani). YouTube does the streaming; no video passes through the app.
- Timing follows the WEDDING event's start (no extra setting): before it, a "starting soon" cover (cover photo, time, countdown); from 30 minutes before until 5 hours after, the player moves to the top of the page under the names with a "Live now" badge; afterwards the same frame offers the recording. With no WEDDING event the player is simply shown.
- The visitor's clock decides the phase, so nothing needs a page reload or server job.

### 44. Faster requests without a client page cache

- The session lookup also joins the user's membership and wedding (one round trip). The wedding still comes only from the user's own membership. A deleted wedding is never returned. The joined result is handed to the first getCurrentWedding() of the same request and then dropped; later calls read the database.
- We do not turn on `experimental.staleTimes`: a cached page could show an expense or task list without a change the user just made. Instead, menu pages are preloaded in the background once the screen is idle.

## Open gaps (to resolve in the step named)

| Gap                                                                                                                                                           | Step |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| DELETE response shape is inconsistent: §9 says 204, §33 says `{ success: true }`, photos say `{ data: { success: true } }`. Decide per feature and record it. | 3    |
| Bulk email depends on decision 6 (cron frequency on the Vercel plan).                                                                                         | 7    |
