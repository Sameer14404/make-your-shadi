# src/modules

Domain modules, one folder per feature (e.g. `weddings/`, `events/`, `guests/`).
Each feature adds its own:

- `schemas.ts`: Zod schemas for bodies, queries and params
- `model.ts`: Mongoose model (collection names from docs/DATABASE_DESIGN.md §112)
- `repository.ts`: persistence. Every query is scoped by `_id` + `weddingId`
- `service.ts`: business rules and workflow coordination

Route handlers in `src/app` stay thin and call services. Empty in step 1.
