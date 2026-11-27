# WHO-IS-JSON

A scene is a set of separately generated and stored **assets** plus a typed JSON graph of
**relations** between them. A large image model builds the final image from the assets and the
relations. When one asset changes, only what its relations affect is updated, and every other
pixel stays byte-identical. A light added to a lantern shows up in the coat's reflection, and
nothing else degrades.

Built for the fal.ai hackathon (dev track).

**Status: scaffold.** There is no application code, no database schema and no deployed service
yet. This repo holds the monorepo, the tooling, CI/CD, agent skills and the design notes.

## Stack

| Layer | Tech | Host |
|---|---|---|
| Web | Next.js 16, React 19, Tailwind 4, shadcn (`packages/ui`) | Netlify |
| API | FastAPI, Python 3.13, `uv` | FastAPI Cloud |
| Data | Supabase: Postgres, Storage, Realtime | Supabase |
| Models | fal.ai, called only from the API | fal |

## Prerequisites

- Node 22.20 or newer (`.nvmrc` says 22)
- [`uv`](https://docs.astral.sh/uv/) and a uv-managed Python 3.13 (`uv python install 3.13`)
- [`gh`](https://cli.github.com/), logged in
- npm 11 only when you change dependencies (see [`docs/runbook.md`](docs/runbook.md#1-preflight-once-before-the-event))

## Quickstart (PowerShell or bash)

```powershell
npm ci
uv sync --project apps/api
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/web/.env.example apps/web/.env.local
npm run dev:web
```

Fill in the `.env` files when you need real services. Once `apps/api/app/main.py` exists,
`npm run dev` starts the web app and the API together.

## Commands

Run from the repo root.

| Command | What |
|---|---|
| `npm run dev` | Web and API through turbo. The API part needs `apps/api/app/main.py`. |
| `npm run dev:web`, `npm run dev:api` | One side only. |
| `npm run check` | lint, typecheck and test for everything. Must be green before a PR. |
| `npm run build` | Production build of the web app. |
| `npm run contract` | Regenerate `apps/api/openapi.json` and `apps/web/lib/api/schema.d.ts` after an API change. |
| `npm run format` | Format web and API code. |

## Repo map

| Path | What |
|---|---|
| `apps/web` | Next.js app. |
| `apps/api` | FastAPI app. The only place that calls fal.ai. |
| `packages/ui` | shadcn components and Tailwind globals (`@workspace/ui`). |
| `packages/eslint-config`, `packages/typescript-config` | Shared lint and TypeScript config. |
| `supabase/` | Supabase CLI project (`config.jsonc`, `migrations/`). |
| `.agents/skills/` | Agent skills. |
| `.kilo/` | Kilo commands and worktree setup scripts. |
| `.github/` | CI, deploy and CodeQL workflows, PR template. |
| `docs/` | Design notes and the runbook. |

## Docs

- [`docs/architecture.md`](docs/architecture.md): context, flows, jobs, failure modes, deploy topology.
- [`docs/scene-graph.md`](docs/scene-graph.md): scene-graph concepts (draft).
- [`docs/fal-models.md`](docs/fal-models.md): candidate fal endpoints per role (unverified beyond existence).
- [`docs/runbook.md`](docs/runbook.md): checklists, accounts, milestones, fallbacks, rollback.
- [`AGENTS.md`](AGENTS.md): rules and conventions for coding agents (and humans).

## Provenance

Baseline: `InnovisVC/SuperApp@327b3a01` (generic Next.js, shadcn and turbo template plus agent
skills only; no product code). Everything else was added for this project.
