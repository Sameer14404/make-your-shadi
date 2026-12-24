@AGENTS.md

# Make My Marriage: project rules

A collaborative Indian wedding-management web app. It's a TypeScript modular monolith on Next.js, deployed to Vercel.

## Stack

- **Framework:** Next.js 16.5 (App Router, Route Handlers, Turbopack, Cache Components), React 19 and TypeScript strict. Run it with Node 22 (`nvm use`).
- **Database:** MongoDB Atlas through Mongoose. Validation uses Zod.
- **Auth:** custom. Server-side sessions in MongoDB, an HttpOnly cookie, and argon2id password hashes.
- **Services:** Cloudflare R2 (S3 API, signed URLs), Resend (email), Google Places (vendor discovery), YouTube embeds (livestream).
- **Background work:** MongoDB-backed email jobs, triggered by Vercel Cron.
- **UI:** Tailwind CSS v4 with the design tokens in `src/app/globals.css`, Fraunces and Inter fonts, and our own components in `src/components/ui`.
- **Tooling:** Vitest, Testing Library, happy-dom, ESLint and Prettier.
- This Next.js version has breaking changes from older releases. Read `node_modules/next/dist/docs/` before using any Next API, and don't assume older conventions.

## Source of truth

- `docs/PRD.md`, `docs/SYSTEM_DESIGN.md`, `docs/DATABASE_DESIGN.md` and `docs/API_DESIGN.md` are the source of truth.
- `docs/DECISIONS.md` resolves the gaps between them, and its decisions win.
- When the docs contradict each other or are silent, **point it out and ask**. Don't invent a convention. Record the resolution in `docs/DECISIONS.md`.
- Doc sections marked "Implemented 2026-09-…" are requirements for their roadmap step, not existing code.
- Work **one feature per step**, following `docs/PROJECT_STATUS.md`, and update that file at the end of every step.

## Architecture

- `src/app` holds routes, layouts, pages and **thin** Route Handlers only. A handler parses input, authenticates, authorises, validates with Zod, calls a service, and returns a response through `src/server/http`.
- `src/modules/<feature>` holds the business logic: `schemas.ts`, `model.ts`, `repository.ts` and `service.ts`.
- `src/server` holds the infrastructure: db, http, auth, email, storage, places and logging.
- Business code never imports the Resend, AWS or Google SDKs directly. It goes through the service interfaces.
- Every server-only module imports `"server-only"`. Secrets come only from `getServerEnv()` in `src/config/env.ts`. The client may read only `src/config/public-env.ts`.

## Tenant isolation and authorisation (critical)

- **Derive `weddingId` from the authenticated user's membership. Never take it from client input:** not from the body, query, params or headers. Reject or ignore client-supplied wedding IDs.
- Scope **every** query on wedding-owned data by `_id` and `weddingId`. Never use `findById` for wedding-owned data.
- A resource in another wedding returns **404 NOT_FOUND**, never 403.
- Validate that referenced IDs (events, members, vendors) belong to the same wedding before writing.
- Only member management (invite, revoke, change role, remove) needs ADMIN. A wedding must never be left with zero admins.

## Validation

- Validate **every** body, query and route param with Zod, using `parseJson`, `parseQuery` and `parseParams` in `src/server/http/handler.ts`. Use strict object schemas.
- Validate ObjectIds with `objectIdSchema` or `parseObjectId` from `src/server/db/object-id.ts`. Malformed IDs return 400.
- Wrap every Route Handler in `route()` so errors map to `{ error: { code, message, details? } }` with the right status, and stack traces never leak.

## Money, dates and tokens

- Money is **integer paise** (`amountPaise`). Display it with `formatInrFromPaise`, and never use floating-point rupees.
- Wedding dates are `YYYY-MM-DD` strings. Event times are UTC instants, rendered in the wedding's `timeZone`.
- Session, password-reset and member-invitation tokens are stored only as **HMAC-SHA-256 with `AUTH_TOKEN_PEPPER`**. Guest-invitation and gallery tokens are stable, high-entropy raw tokens (DECISIONS #1).
- Generate all tokens with `crypto.randomBytes`, never `Math.random`.

## Logging and secrets

- Never log tokens, passwords, cookies or signed URLs. Use `logger` from `src/server/logging/logger.ts`, which also redacts them, but don't pass them to it in the first place.
- Never commit `.env*` files except `.env.example`, which holds placeholders only.

## Dependencies

- Don't add a dependency without a documented need in `docs/DECISIONS.md`.
- SYSTEM_DESIGN §93 forbids auth libraries, Redis, queues, state libraries and UI kits.

## Tests

- Every feature adds tests for its **business rules, authorisation (Admin vs Manager) and tenant isolation** (wedding A can't read or modify wedding B's data).
- Before finishing a step, run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. All must pass.
