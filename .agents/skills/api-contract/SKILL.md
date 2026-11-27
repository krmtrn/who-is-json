---
name: api-contract
description: Keeps the FastAPI (Pydantic/OpenAPI) contract and the Next.js client in sync through generated TypeScript types. Use after changing any API route or schema, or when the web app calls the API.
---

# API contract (FastAPI -> OpenAPI -> TypeScript)

The Pydantic models in `apps/api/app/schemas` and the route signatures in
`apps/api/app/api` are the single source of truth. Two generated files are committed:

- `apps/api/openapi.json`
- `apps/web/lib/api/schema.d.ts`

## Workflow

1. Change the Pydantic models or routes.
2. Run `npm run contract` from the repo root. It runs `npm run openapi -w api`
   (writes `apps/api/openapi.json` from `app.openapi()`, LF line endings) and then
   `npm run openapi:types -w web` (`openapi-typescript`, then Prettier, so
   `npm run format` never changes the output).
3. Run `npm run check`. Typecheck breaks any web call site the change invalidated.
4. Commit the source change and **both generated files together**.

CI (`contract` job) regenerates both files and fails on `git diff` drift. Never
hand-edit generated files. If CI reports drift, rerun step 2 and commit.

## API rules

- Every route declares `response_model` (plus `status_code` and `tags`). Use unique,
  descriptive function names: FastAPI derives operation IDs from them.
- Name schemas after the domain (`Asset`, `Relation`, `Job`). Split `*Create` and
  `*Read` models instead of reusing one model for input and output.
- Generation is a **job**: `POST` returns `202` with a job ID. The browser follows
  progress through Supabase Realtime on the `jobs` table (see `docs/architecture.md`).
- **The OpenAPI export needs no real secrets.** `npm run contract` and CI import
  `app.main` with no secrets, so settings must not fail at import time. Read
  settings lazily (for example a cached `get_settings()` used from dependencies).

## Web client

```ts
import createClient from "openapi-fetch"

import type { paths } from "@/lib/api/schema"

export const api = createClient<paths>({
  baseUrl: process.env.NEXT_PUBLIC_API_URL,
})

const { data, error } = await api.GET("/health")
```

- The browser calls FastAPI **directly** (CORS), not through a Next.js rewrite.
  Long-running and streaming requests must not go through Netlify's proxy.
- Never import anything from `apps/api` into `apps/web`. Only the generated types cross
  the boundary.
- Only `NEXT_PUBLIC_*` values are available in the browser. Never put `FAL_KEY` or the
  Supabase service-role key there.

## CORS and environment

- API: `CORS_ORIGINS` (exact origins) and `CORS_ORIGIN_REGEX` (Netlify deploy-preview
  hostnames of this site) from `apps/api/.env.example`.
- Web: `NEXT_PUBLIC_API_URL` from `apps/web/.env.example`.
