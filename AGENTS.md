<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# WHO-IS-JSON

fal.ai hackathon project (dev track). A scene is a set of separately generated and
stored **assets** plus a typed JSON graph of **relations** between them. A large image
model builds the final image from the assets and relations. When one asset changes,
only what its relations affect is updated, and every other pixel must stay
byte-identical (example: a light added to a lantern must show in the coat's
reflection, and nothing else may degrade).

Stack: Next.js on Netlify, FastAPI on FastAPI Cloud, Supabase (Postgres, Storage, Realtime).

## Repo map

| Path | What |
|---|---|
| `apps/web` | Next.js 16 app (React 19, Tailwind 4). Deploys on Netlify. |
| `apps/api` | FastAPI app (Python, `uv`). The only place that calls fal.ai. Deploys to FastAPI Cloud. |
| `packages/ui` | shadcn components and Tailwind globals (`@workspace/ui`). |
| `packages/eslint-config`, `packages/typescript-config` | Shared lint and TypeScript config. |
| `supabase/` | Supabase CLI project: `config.jsonc`, `migrations/`. |
| `.agents/skills/` | Agent skills (table below). |
| `docs/` | Architecture, scene graph (draft), fal models, runbook. |

## Commands

Run from the repo root unless noted. Commands must work in PowerShell and in CI (bash).

| Command | What |
|---|---|
| `npm ci` | Install JS dependencies. Use npm 11 when changing dependencies (`packageManager` pins 11.6.2); npm 10 rewrites the lockfile with unrelated churn. |
| `uv sync` (in `apps/api`) | Create `.venv` and install Python dependencies. |
| `npm run dev` | Web and API through turbo. The API part needs `apps/api/app/main.py`. |
| `npm run dev:web`, `npm run dev:api` | One side only. |
| `npm run check` | lint + typecheck + test for everything. Must be green before a PR. |
| `npm run build` | Production build of the web app. |
| `npm run contract` | Regenerate `apps/api/openapi.json` and `apps/web/lib/api/schema.d.ts`. |
| `uv run ...` | Python tools. Run inside `apps/api`. |

## Hard rules

1. **Secrets.** `FAL_KEY` and the Supabase service-role key exist only in the API
   environment (`apps/api/.env`, FastAPI Cloud). Never in `NEXT_PUBLIC_*`, `apps/web`,
   GitHub secrets, or any committed file.
2. **fal calls** live only in `apps/api/app/integrations/fal/`. Endpoint IDs live in a
   single model-registry module. Never invent an endpoint ID: verify it with
   `genmedia models --endpoint_id <id>`.
3. **Persist every fal output** to Supabase Storage immediately. fal URLs are transient.
4. **Pydantic is the API contract.** After any route or schema change run
   `npm run contract` and commit the generated files with the change.
5. **Scene-graph invariant.** Unaffected assets and pixels stay byte-identical. A model
   works only inside the impact mask. See the `scene-graph-domain` skill.
6. **Windows first.** PowerShell-compatible commands, LF line endings, no symlinks, no
   bash-only scripts.
7. **Minimal dependencies.** UI comes from `packages/ui` (shadcn). Do not add a library
   without a concrete need.
8. **Git hygiene.** No `.env*` commits (except `.env.example`), no force-push, small
   PRs, conventional commits (`feat:`, `fix:`, `chore:`, `docs:`).
9. **Terminology.** "Scene asset" is this project's stored object. It is not fal's
   "fal Assets" media library. Do not use the fal Assets API.

## Skills (`.agents/skills/`)

| When you are... | Use |
|---|---|
| Designing scene/asset/relation models, propagation, compose or verify steps | `scene-graph-domain` |
| Adding or changing a fal model call, jobs, persistence | `fal-pipeline` |
| Changing API routes or schemas, or calling the API from web | `api-contract` |
| Writing FastAPI code | `fastapi` |
| Discovering fal models, schemas and prices from a terminal | `genmedia` |
| Choosing a model for a role, comparing model families | `model-routing`, `fal-models-catalog` |
| Doing deterministic pixel work (crop, resize, composite) in Python | `photo-editing` |
| Configuring or deploying on Netlify | `netlify-config`, `netlify-deploy`, `netlify-frameworks` |
| Adding shadcn components | `shadcn` |
| Optimizing React or Next.js code | `vercel-react-best-practices` |
| Using Supabase (client, auth, RLS, CLI) | `supabase` |
| Designing Postgres schema or queries | `supabase-postgres-best-practices` |
| Searching the codebase | `semble` MCP (notes in `.agents/skills/semble/SKILL.md`) |

## Database

Supabase Postgres schema reference: `supabase/schema.sql`. It is a generated snapshot
that appears after the first migration; never edit it by hand. The source of truth is
`supabase/migrations/`. Read the snapshot before writing queries, types, RLS policies,
or API routes that touch the database.

## Docs

- [`docs/architecture.md`](docs/architecture.md): context, flows, jobs, failure modes, deploy topology.
- [`docs/scene-graph.md`](docs/scene-graph.md): scene-graph concepts (draft v0).
- [`docs/fal-models.md`](docs/fal-models.md): candidate fal endpoints per role (unverified).
- [`docs/runbook.md`](docs/runbook.md): checklists, accounts, milestones, fallbacks.
