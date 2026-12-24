# Project status

The design docs in this folder are the source of truth. Build one feature per step, and update this file at the end of every step.

## Roadmap

| #   | Step                                                                              | Status               |
| --- | --------------------------------------------------------------------------------- | -------------------- |
| 1   | Scaffold                                                                          | ✅ Done (2026-12-24) |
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
