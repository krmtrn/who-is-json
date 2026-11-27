# Architecture

Status: scaffold. This describes the intended design. Nothing below is implemented yet, and
the first migration and `apps/api/app/main.py` do not exist.

## Context

```mermaid
flowchart LR
  Browser["Browser"]
  Web["Next.js app<br/>Netlify"]
  API["FastAPI<br/>FastAPI Cloud"]
  FAL["fal.ai model APIs"]
  DB[("Supabase Postgres")]
  Store[("Supabase Storage")]
  RT["Supabase Realtime"]

  Browser -->|"loads the app"| Web
  Browser -->|"REST, CORS"| API
  API -->|"fal_client, FAL_KEY"| FAL
  API -->|"service role"| DB
  API -->|"service role"| Store
  DB --> RT
  RT -->|"job and scene updates"| Browser
```

- The browser calls FastAPI directly (CORS). It does not go through a Next.js rewrite, so
  long or streaming requests never hit Netlify's proxy.
- Only `apps/api` talks to fal and holds `FAL_KEY` and the Supabase service-role key.
- The browser reads job progress and scene changes from Supabase Realtime with the anon key.

## Flow

```mermaid
flowchart TD
  A["Decompose the input image<br/>assets and relations proposed"] --> B["Generate each asset<br/>store in Storage with sha256"]
  B --> C["First composite<br/>the model builds the scene"]
  C --> D["User edits one asset"]
  D --> E["New asset version<br/>mask-bounded edit"]
  E --> F["Impact set from<br/>propagating relations"]
  F --> G["Partial re-render<br/>inside the impact mask only"]
  G --> H["Verify: pixels outside<br/>the mask are identical"]
  H -->|"pass"| I["Store the new composite version"]
  H -->|"fail"| J["Reject, keep the previous composite,<br/>show the diff"]
```

The first composite is the only full-frame generation: there is nothing to preserve yet. Every
edit after that is mask-bounded. See `docs/scene-graph.md` and the `scene-graph-domain` skill.

## Modules (`apps/api/app`)

| Module | Responsibility |
|---|---|
| `api` | HTTP routers. Validate, call the pipeline, return. |
| `core` | Settings (`pydantic-settings`), logging, error types. |
| `domain` | Pure scene-graph model and impact propagation. No I/O. |
| `pipeline` | Orchestration: decompose, generate, compose, verify. |
| `integrations` | fal (model registry and client) and Supabase (database and Storage) adapters. |
| `schemas` | Pydantic request and response models. This is the API contract. |

Dependencies point one way: `api -> pipeline -> domain`, and `pipeline -> integrations`.

## Jobs

Generation is slower than a request should be, so it runs as a job. This is intent, and the
real schema comes from the first migration.

| Field | Purpose |
|---|---|
| `id`, `scene_id`, `kind` | What the job is: `decompose`, `generate_asset`, `edit`, `compose`, `verify`. |
| `status` | `queued`, `running`, `succeeded`, `failed`, `canceled`. |
| `progress`, `error` | For the UI. `error` is a readable message. |
| `fal_request_ids` | Saved right after each fal `submit`, so unfinished work can be resumed. |
| `result` | References to the stored assets and composites. |

1. `POST` validates, inserts a `queued` row and returns `202` with the job ID.
2. The API runs the work and updates the row on every change. Supabase Realtime pushes the
   change to the browser, which falls back to polling `GET /jobs/{id}` if Realtime drops.
3. State lives in Postgres, never in memory. FastAPI Cloud scales to zero and a restart can
   kill in-process work, so on start, or through a resume route, the API asks fal for the
   status of the stored `request_id`s of any unfinished job.
4. Bound parallel fal calls with a semaphore. A new fal account runs only 2 requests at the
   same time (up to 40 after buying credits). The rest wait in fal's queue.

## Failure modes

| Failure | What happens | Mitigation |
|---|---|---|
| fal call is slow or times out | Job waits or fails. | Set `start_timeout` and `client_timeout`, fail with a readable message, allow retry. |
| fal CDN file expires or is deleted | The image is gone and cannot be recovered. | Copy every output to Supabase Storage immediately. Never keep only a fal URL. |
| Cost runs away | Credits drain. | Per-job request cap, a global kill switch (env), and the fal dashboard spending limit. |
| Out of memory on the API host | Process killed. The host has 500 MiB at planning time. | Keep images at 2048 px or less on the long side, process one image at a time. |
| Cold start after scale to zero | First request is slow. | Call `/health` before a demo. The UI shows a "waking up" state. |
| Model changes pixels outside the mask | The core invariant breaks. | The compose step pastes model output only through the mask. The verify step diffs the pixels. |
| CORS blocks a Netlify Deploy Preview | Browser calls fail. | `CORS_ORIGIN_REGEX` matches the preview hostnames of this site. |
| Realtime disconnects | UI stops updating. | Poll `GET /jobs/{id}` as a fallback. |

## Deploy topology and environment

| Part | Host | Deploys from |
|---|---|---|
| `apps/web` | Netlify (Next.js, Package directory `apps/web`) | Netlify Git integration. No workflow. |
| `apps/api` | FastAPI Cloud | GitHub Actions: `uv run fastapi deploy` on `main`. |
| Database | Supabase | GitHub Actions: `supabase db push` when `supabase/migrations/**` changes. |

Where each value lives. A dash means it must not be there.

| Variable | Local | FastAPI Cloud | Netlify | GitHub |
|---|---|---|---|---|
| `FAL_KEY` | `apps/api/.env` | secret | - | - |
| `SUPABASE_URL`, `SUPABASE_STORAGE_BUCKET` | `apps/api/.env` | env | - | - |
| `SUPABASE_SERVICE_ROLE_KEY` | `apps/api/.env` | secret | - | - |
| `CORS_ORIGINS`, `CORS_ORIGIN_REGEX`, `LOG_LEVEL` | `apps/api/.env` | env | - | - |
| `NEXT_PUBLIC_API_URL` | `apps/web/.env.local` | - | env | - |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `apps/web/.env.local` | - | env | - |
| `FASTAPI_CLOUD_TOKEN`, `FASTAPI_CLOUD_APP_ID` | - | - | - | secrets |
| `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` | - | - | - | secrets |
| `SUPABASE_PROJECT_REF`, `API_URL` | - | - | - | variables |

`FAL_KEY` and the service-role key never go to GitHub, Netlify or any `NEXT_PUBLIC_*` value.

## Decisions

| # | Decision | Why | Rejected |
|---|---|---|---|
| 1 | FastAPI Cloud hosts the API | Free tier without a card, `fastapi deploy`, fits FastAPI. Limits at planning time: 3 apps, 1 member, 0.1 CPU and 500 MiB, scale to zero. | Cloud Run (kept as a fallback in `docs/runbook.md`). fal Serverless (needs per-account approval, not meant for this backend). |
| 2 | Netlify Git integration for the web app | Atomic deploys and Deploy Previews with no workflow. | A GitHub Actions deploy to Netlify. |
| 3 | npm workspaces and turbo, with a thin `apps/api/package.json` | One `npm run check` covers both languages. | Separate repos, a Makefile. |
| 4 | Pydantic to OpenAPI to `openapi-typescript`, generated files committed, CI drift check | Web types cannot drift from the API. | Hand-written TypeScript types. |
| 5 | fal is called only from `apps/api` | One place for `FAL_KEY`, cost guards and persistence. | `@fal-ai/server-proxy` through Next.js: it splits fal access across two runtimes, has no cost guard, and leaves persistence to the browser. |
| 6 | Async jobs: `202`, a `jobs` row, Realtime | Generation outlives a request, and the host scales to zero. | Long-held HTTP requests. |
| 7 | Browser calls FastAPI directly | Avoids proxy timeouts and buffering. | A Next.js rewrite to FastAPI. |
| 8 | Supabase for Postgres, Storage and Realtime | One managed service for all three. | Netlify Functions, Blobs or Database: they overlap with Supabase. |
| 9 | v0 has no auth and no local Supabase | The 24 hour budget. The project is in the cloud. | |
| 10 | `AGENTS.md` and `.agents/skills`, no tool-specific folders | Works across Kilo, Cursor, Claude Code and Codex. | |

## Open points

- v0 has no auth, but Realtime reads use the anon key. Row Level Security must let `anon`
  select the job and scene rows the UI needs, and nothing sensitive may live in them.
- FastAPI Cloud does not document a request timeout. Assume a long request can be cut, and
  keep every request short.
