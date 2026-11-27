# apps/api

FastAPI backend for WHO-IS-JSON. It is the only place that talks to fal.ai and to
Supabase with the service-role key. Python is managed with [`uv`](https://docs.astral.sh/uv/).

Only the skeleton exists. There is intentionally **no `app/main.py` yet**; the
entrypoint `app.main:app` is already declared in `pyproject.toml` (`[tool.fastapi]`).

## Layout

| Path | Responsibility |
|---|---|
| `app/api/` | HTTP routers. Thin: validate, call the pipeline, return. |
| `app/core/` | Settings (`pydantic-settings`), logging, error types. |
| `app/domain/` | Pure scene-graph model and impact propagation. **No I/O.** |
| `app/pipeline/` | Orchestration: decompose, generate, compose, verify. |
| `app/integrations/` | Adapters: fal.ai (model registry + client), Supabase (DB + Storage). |
| `app/schemas/` | Pydantic request/response models. This is the API contract. |
| `tests/` | pytest. |

Dependency direction: `api -> pipeline -> domain`, `pipeline -> integrations`.
`domain` must not import from the other layers.

## Commands

Run from this directory, or through the root `npm run` scripts (turbo).

| Command | What it does |
|---|---|
| `uv sync` | Create `.venv` and install locked dependencies. |
| `npm run dev` | `uv run fastapi dev` (needs `app/main.py`). |
| `npm run lint` | `ruff check` + `ruff format --check`. |
| `npm run format` | `ruff check --fix` + `ruff format`. |
| `npm run typecheck` | `pyright` (standard mode). |
| `npm run test` | `pytest -q`. Exit code 5 (no tests collected) counts as success so the empty skeleton stays green. |
| `npm run openapi` | Write `openapi.json` from the app. Needs `app/main.py`; must work with no real secrets, so settings must not fail at import time. |
| `uv run fastapi deploy` | Deploy to FastAPI Cloud (CI does this on `main`). |

## Environment

Copy `.env.example` to `.env`. In production the values live in FastAPI Cloud
(`uv run fastapi cloud env set --secret NAME VALUE`), never in GitHub.
