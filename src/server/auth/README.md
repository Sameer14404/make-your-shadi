# src/server/auth

Empty in step 1. Step 2 (Accounts) adds sessions, password hashing (argon2id),
HMAC-SHA-256 token hashing with `AUTH_TOKEN_PEPPER`, and the authenticated-membership
resolver that derives `weddingId` (see /CLAUDE.md and docs/DECISIONS.md).
