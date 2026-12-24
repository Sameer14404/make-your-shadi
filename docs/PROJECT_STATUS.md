# Project status

This file is the running record of how Make My Marriage is being built: what is done, how it was done, where things live, and what comes next. Read it first when picking up the project in a new session.

The design docs in this folder (`PRD.md`, `SYSTEM_DESIGN.md`, `DATABASE_DESIGN.md`, `API_DESIGN.md`) are the source of truth, and `DECISIONS.md` resolves the gaps between them. Build one feature per step, and update this file at the end of every step.

## Current state

- **Last completed step:** 1a, landing page (2026-12-25)
- **Next step:** 2, accounts
- **Branch:** work happens on `dev`, pushed to `origin`. `main` holds only the first commit so far.
- **Checks:** lint, typecheck, 186 tests and the production build all pass.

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

| #   | Step                                                                              | Status               |
| --- | --------------------------------------------------------------------------------- | -------------------- |
| 1   | Scaffold                                                                          | ✅ Done (2026-12-24) |
| 1a  | Landing page at `/` (from the Stitch design)                                      | ✅ Done (2026-12-25) |
| 2   | Accounts: signup, login, logout, me, forgot/reset password, sessions, rate limits | ⏳ Next              |
| 3   | Wedding creation and dashboard shell                                              | Not started          |
| 4   | Wedding members: invitations, roles, removal, last-admin rule                     | Not started          |
| 5   | Events and tasks                                                                  | Not started          |
| 6   | Guests, public invitation and RSVP, WhatsApp share                                | Not started          |
| 7   | Email jobs: single and bulk invitations, reminders, cron worker                   | Not started          |
| 8   | Expenses, vendors and vendor discovery                                            | Not started          |
| 9   | Wedding website, livestream and cover images                                      | Not started          |
| 10  | Gallery, guest uploads and QR code                                                | Not started          |
| 11  | Production readiness                                                              | Not started          |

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

## Build log

| Date       | Commit    | What happened                                                                                                     |
| ---------- | --------- | ----------------------------------------------------------------------------------------------------------------- |
| 2026-12-24 | `6d82800` | Step 1 scaffold, planned and approved before building. Dotfiles later untracked; `dev` branch created and pushed. |
| 2026-12-25 | `597cb55` | Step 1a landing page from the Stitch design, rebuilt once to match it closely. Pushed to `dev`.                   |
| 2026-12-25 | (this)    | This file expanded into the project's context tracker.                                                            |

## Open questions

- **"Free to start"** on the landing page: the PRD says nothing about pricing. Confirm before launch (DECISIONS #14).
- **Self-hosting the icon font:** the landing page loads Material Symbols from Google Fonts. Revisit in step 11.
- **README and CLAUDE.md** still say `.env.example` is committed; it is now untracked. Update them or re-track the file.
- Gaps already listed under "Open gaps" in `DECISIONS.md`, each to be settled in the step named there.

## Next step: 2, accounts

Signup, login, logout, `me`, forgot and reset password, MongoDB sessions and rate limits. It also gives the landing page's `/signup` and `/login` links somewhere to go. Before starting, re-read the auth sections of the API and database docs and DECISIONS #3, #4, #5 and #7.
