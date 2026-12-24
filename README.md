# Make My Marriage

A collaborative wedding-management app for Indian weddings, built as a Next.js modular monolith. Design docs are in [`docs/`](docs), progress is in [`docs/PROJECT_STATUS.md`](docs/PROJECT_STATUS.md), and project rules for contributors and coding agents are in [`CLAUDE.md`](CLAUDE.md).

## Prerequisites

- **Node.js 22** (Next.js 16 needs ≥ 20.9). With nvm, run `nvm install && nvm use`; it reads `.nvmrc`.
- **npm** 10 or later.

## Setup

```bash
nvm use
npm install
cp .env.example .env.local   # then fill in values (see below)
npm run dev                  # http://localhost:3000
```

- The home page is a placeholder.
- In development, `/dev/ui` shows every component and state in light and dark themes.
- `/dev/ui/shell` previews the app shell. Both `/dev/*` routes return 404 in production.

### Environment variables

`.env.example` lists them all. Only `NEXT_PUBLIC_APP_URL` is required today. The others become required in the roadmap step that first uses them:

| Variable                                                                                          | Needed from                                 |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`                                                                             | now                                         |
| `MONGODB_URI`, `MONGODB_DB_NAME`                                                                  | step 2                                      |
| `AUTH_TOKEN_PEPPER` (≥ 32 random chars, e.g. `openssl rand -base64 48`)                           | step 2                                      |
| `SESSION_COOKIE_NAME`, `SESSION_TTL_DAYS`, `PASSWORD_RESET_TTL_MINUTES`, `MEMBER_INVITE_TTL_DAYS` | step 2 (defaults: `mmm_session`, 30, 60, 7) |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL`                                                             | step 2 (password reset)                     |
| `CRON_SECRET` (≥ 32 chars)                                                                        | step 7                                      |
| `GOOGLE_PLACES_API_KEY`                                                                           | step 8                                      |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`                     | steps 9–10                                  |

The server checks the environment at startup and refuses to start if it's invalid. The error lists the bad keys but never their values.

## Scripts

| Command                           | What it does                       |
| --------------------------------- | ---------------------------------- |
| `npm run dev`                     | Development server                 |
| `npm run build` / `npm start`     | Production build and serve         |
| `npm run lint`                    | ESLint                             |
| `npm run typecheck`               | `next typegen` then `tsc --noEmit` |
| `npm test` / `npm run test:watch` | Vitest                             |
| `npm run format`                  | Prettier                           |

## Layout

```
src/
  app/           routes, layouts, pages, thin Route Handlers
  modules/       domain modules (schemas, model, repository, service per feature)
  server/
    db/          cached Mongoose connection, ObjectId validation
    http/        AppError, status mapping, response helpers, route() wrapper
    auth/        sessions and passwords (step 2)
    email/       EmailService + Resend adapter (stub)
    storage/     StorageService + R2 adapter (stub)
    places/      VendorDiscoveryService + Google Places adapter (stub)
    logging/     structured logger with secret redaction
  config/        env.ts (server, Zod) and public-env.ts (browser-safe)
  components/
    ui/          Button, Input, Card, Badge/StatusChip, Banner, Spinner, EmptyState
    layout/      AppShell (desktop sidebar, mobile drawer)
  lib/           shared utilities (INR formatting, cn)
tests/           Vitest setup, stubs, design-token tests
docs/            PRD, system/database/API design, DECISIONS, PROJECT_STATUS
```
