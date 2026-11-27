---
name: fal-pipeline
description: "How apps/api calls fal.ai: model registry, fal_client async usage, uploads, retries, cost guards, and persisting outputs to Supabase Storage. Use when adding or changing any fal model call, picking an endpoint, or handling generation jobs."
---

# fal pipeline (apps/api)

## Rules

1. fal is called **only** from `apps/api/app/integrations/fal/`. Never from the browser
   or from Next.js. `FAL_KEY` lives only in the API environment (local `.env`, FastAPI
   Cloud secret). Never in `NEXT_PUBLIC_*`, never in GitHub secrets.
2. **One model registry** maps a role (for example `asset_generate`, `asset_edit`,
   `relight`, `cutout`) to an endpoint ID and its quirks (mask polarity, input names).
   No endpoint ID string appears anywhere else.
3. **Never invent endpoint IDs.** Docs and catalogs lag behind each other
   ("GPT Image 1.5" vs "GPT Image 2"). Verify before use.
4. **Persist every output immediately** (download, store in Supabase Storage, record
   path and SHA-256). Treat fal URLs as transient: CDN retention follows the account
   default or `X-Fal-Object-Lifecycle-Preference`, and expired or deleted files cannot
   be recovered.
5. fal's "fal Assets" library is not our scene asset store (see `scene-graph-domain`).

## Adding or changing a model

1. Discover: `genmedia models "<query>" --json` or the `fal-models-catalog` skill.
2. Verify: `genmedia models --endpoint_id <id> --json`, then
   `genmedia schema <id> --json`, then `genmedia pricing <id>`.
3. Try **once** with a minimal input. No paid generation without the user's approval.
4. Add it to the registry, and record the decision in `docs/fal-models.md`.

`genmedia` is a development-time tool. Production code uses the Python `fal_client`.

## Call patterns (`fal_client`, async)

- Create one `fal_client.AsyncClient(key=settings.fal_key, default_timeout=...)`.
- Calls we wait for: `await client.subscribe(endpoint, arguments=..., with_logs=...,
  on_queue_update=..., start_timeout=..., client_timeout=...)`.
  `start_timeout` is a server-side time-to-start deadline (queue wait + retries).
  `client_timeout` is the total client-side wait. Set both on user-facing calls.
- Work that outlives an HTTP request: `await client.submit(...)` returns a handle
  (`request_id`, `status()`, `get()`, `cancel()`), or pass `webhook_url=`. Store the
  `request_id` on the `jobs` row. Never block an HTTP request on long generation.
- Uploads: `client.upload_file(path)`, `client.upload_image(pil_image, format="png")`,
  `client.upload(bytes, content_type)`. Pass `lifecycle=fal_client.StorageSettings(
  expires_in="1h")` for short-lived inputs.
- Errors: catch `fal_client.FalClientHTTPError` (`status_code`, `response_headers`)
  and `fal_client.FalClientTimeoutError`. Map them to a job failure with a readable
  message. Never swallow them.

## Retries and concurrency

- Queue calls (`subscribe`, `submit`) are retried by fal (up to 10 attempts on 503, 504
  and connection errors). Do not stack a second retry loop on top. Disable with header
  `X-Fal-No-Retry: 1` when a retry would double the cost.
- The synchronous `run` path is **not** retried by fal. A temporary failure comes back
  with `X-Fal-Needs-Retry: 1`. Prefer the queue.
- A new account allows only **2 concurrent in-progress requests** (up to 40 after
  buying credits). Extra requests wait in the queue. Bound our own fan-out with an
  `asyncio.Semaphore` sized from env, and size asset-parallelism to that limit.
- fal may reroute to an equivalent endpoint when the primary is down. If the pipeline
  needs the exact model (style or pixel consistency), send `x-app-fal-disable-fallback: true`.

## Cost guards

- Check price before first use (`genmedia pricing <id>`). Add a per-job request cap and
  a global kill switch as env settings when implementing the pipeline.
- Tag requests with `X-Fal-Tags: project=who-is-json,env=<env>,role=<registry role>`
  (max 10 tags, no commas in values, never personal data or secrets). Reports only
  show tags after fal activates them for the account.
- The fal dashboard spending limit is the hard backstop. Check it before the event.

## Privacy

For user-provided images send `X-Fal-Store-IO: 0` (otherwise request payloads are kept
90 days) and a short expiry via header
`X-Fal-Object-Lifecycle-Preference: {"expiration_duration_seconds": 3600}`.
`X-Fal-Store-IO` covers request-history payloads only, not CDN files or app logs.

## Masks

Repo convention: single-channel PNG, white = editable (impact mask), black = protected.
Endpoints differ (some invert, some want RGBA alpha). Record polarity per registry
entry and convert at the adapter boundary, not in pipeline code.

## Discovery tools

`genmedia` (skill `genmedia`), fal docs MCP (`fal-docs` in `kilo.json`), and the fal
model MCP (`fal`, OAuth, spends credits, disabled by default).
