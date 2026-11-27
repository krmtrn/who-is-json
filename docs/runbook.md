# Runbook

Status: scaffold. The checklists below are for the team to tick off. The scaffold created no
accounts, projects, secrets or deployments, so nothing here has been run against real services.
Facts marked "at planning time" were true on 2026-11-27 and may have changed.

## 1. Preflight (once, before the event)

### Tools

| Tool | Need | Check |
|---|---|---|
| Node | 22.20 or newer is recommended. `.nvmrc` says 22, the apps need 20 or newer, the `skills` CLI wants 22.20 or newer. | `node --version` |
| npm | Any recent npm runs `npm ci`. Use **npm 11** when you change dependencies: `packageManager` pins 11.6.2, and npm 10 rewrites the lockfile with unrelated churn. | `npx -y npm@11.6.2 install ...` |
| uv | CI pins 0.12.17, the version that wrote `apps/api/uv.lock`. | `uv --version` |
| Python | A uv-managed 3.13 (`apps/api/.python-version`). Run `uv python install 3.13` first: otherwise uv can pick an unrelated interpreter from `PATH` (here it picked one embedded in an office suite). | `uv python find 3.13` |
| gh | Logged in. Needed by `fastapi cloud setup-ci`. | `gh auth status` |
| Docker | Optional: the `actionlint` image and the Cloud Run fallback. | `docker version` |
| genmedia | Optional dev tool for fal discovery (section 6). | `genmedia version` |

### Accounts and keys

| Account | Create | Notes |
|---|---|---|
| GitHub | Repo, branch protection, secrets | Section 2. |
| Supabase | One project | Keep the project ref, URL, anon key, service-role key, DB password. Create a personal access token. |
| Netlify | One site from the GitHub repo | Section 2. |
| FastAPI Cloud | Account, one app | At planning time Hobby is free with no card: 3 apps, **1 member**, 0.1 CPU, 500 MiB, scale to zero. Panel access is one person. CI deploys with a token, so the rest of the team does not need access. |
| fal | An **API-scope** key (not ADMIN), credits | Check the dashboard spending limit. A new account allows 2 concurrent requests. |

### Where each value goes

The full matrix is in [`architecture.md`](architecture.md#deploy-topology-and-environment).
In short: `FAL_KEY` and the service-role key live only in `apps/api/.env` locally and in
FastAPI Cloud secrets in production. Netlify holds only `NEXT_PUBLIC_*`. GitHub holds only the
deploy tokens and the project ref.

### Open items to settle with the team

- Confirm with the organizers that a prepared scaffold or template is allowed.
- GitHub repo name and visibility.
- A `LICENSE` file, if you want one (MIT is the usual choice).
- Team size against the single-member limit of FastAPI Cloud Hobby (Pro if more people need the panel).

## 2. Setup checklists

### GitHub

- [ ] Create the repo and push `main`.
- [ ] Branch protection on `main`: require pull requests and the status check **`ci-ok`**. It is
      the only check to list. It always runs and treats skipped jobs as passing.
- [ ] Settings -> Code security: enable secret scanning and push protection.
- [ ] CodeQL runs from `.github/workflows/codeql.yml` (languages: actions, javascript-typescript, python,
      build mode none). Add a matrix entry there when a new language appears. An empty
      `matrix.include` makes the whole workflow invalid, which is how it started out.
- [ ] Settings -> Secrets and variables -> Actions:
  - secrets `FASTAPI_CLOUD_TOKEN`, `FASTAPI_CLOUD_APP_ID` (set by `setup-ci`, below)
  - secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`
  - variables `SUPABASE_PROJECT_REF`, `API_URL` (public URL of the deployed API; empty skips the smoke test)
- [ ] Never add `FAL_KEY` or the service-role key to GitHub.

### Supabase

- [ ] Create the project. Collect URL, anon key, service-role key, project ref, DB password.
- [ ] `npx -y supabase@3.4.0 login`, then `npx -y supabase@3.4.0 link --project-ref <ref>` (one `npx`
      at a time, see section 6).
- [ ] First migration (the schema is not designed yet): scenes, assets, relations and jobs tables,
      the private storage bucket named in `SUPABASE_STORAGE_BUCKET`, and `alter publication
      supabase_realtime add table public.jobs;` so the browser can follow jobs.
- [ ] Row Level Security: the browser uses the anon key, so give `anon` read access to exactly the
      rows the UI needs and nothing sensitive. Realtime respects RLS.
- [ ] A personal access token for CI. If you scope it, the Supabase docs ask for read access to
      Project Settings, API Keys and API Key Secrets (`supabase link` uses them).
- [ ] After the first migration, add the generated snapshot `supabase/schema.sql`. Do not edit it by hand.

### Netlify

- [ ] New site from the repo. Production branch `main`.
- [ ] Project configuration -> Build & deploy -> Continuous deployment -> Build settings:
      **Package directory `apps/web`**, Base directory **empty**. This cannot be set in a file.
- [ ] Environment variables: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`,
      `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Optional: `NETLIFY_NEXT_SKEW_PROTECTION=true`.
- [ ] Open the first Deploy Preview and check it. `apps/web/netlify.toml` is a candidate config
      (build command, skip-build rule), validated only by a local test of its `ignore` command.
- [ ] `NEXT_PUBLIC_*` values are inlined at build time. Changing one in the UI needs a new deploy.

### FastAPI Cloud

Do this after `apps/api/app/main.py` exists. In `apps/api`:

- [ ] `uv run fastapi login`
- [ ] First deploy: `uv run fastapi deploy`
- [ ] `uv run fastapi cloud setup-ci --secrets-only` provisions the deploy token and sets the two
      GitHub secrets through `gh`. **Never run it without `--secrets-only`**: it would overwrite
      `.github/workflows/deploy.yml`.
- [ ] Set the environment. `fastapi cloud env set` **redeploys by default** (checked in CLI 0.28.1),
      so batch with `--no-redeploy` and deploy once at the end:
      `uv run fastapi cloud env set --secret --no-redeploy FAL_KEY <value>`, then the same for
      `SUPABASE_SERVICE_ROLE_KEY`, and without `--secret` for `SUPABASE_URL`,
      `SUPABASE_STORAGE_BUCKET`, `CORS_ORIGINS`, `CORS_ORIGIN_REGEX`, `LOG_LEVEL`.
      `--value-stdin` keeps a value out of your shell history.
- [ ] CORS: `CORS_ORIGINS` is the Netlify production URL. `CORS_ORIGIN_REGEX` should match the
      Deploy Preview hostnames of your site (they look like
      `https://deploy-preview-<n>--<site>.netlify.app`; check a real one).
- [ ] Final `uv run fastapi deploy`, then call `/health`.

### fal

- [ ] API-scope key into `apps/api/.env` (local) and FastAPI Cloud (production).
- [ ] Spending limit and credits checked. Pick the model per role with `/fal-pick`.

## 3. Milestones

Order matters, and each step builds on the one before. No clock times are fixed here, because
the event schedule is not known.

| # | Milestone | Done when |
|---|---|---|
| T0 | Contract, first migration, `main.py` with `GET /health`, pipeline smoke | `npm run contract` writes both generated files and CI's `api` and `contract` jobs are active. The first migration is applied. One fal call is stored in Storage with its sha256. |
| M1 | Decompose and persist | An input image yields proposed assets and relations, stored in Postgres and Storage. |
| M2 | Asset generation and gallery | Each asset is generated, stored and shown in the UI. |
| M3 | Relations and graph UI | The relation graph is shown (`@xyflow/react`) and editable. |
| M4 | Edit, impact, partial render | Editing one asset re-renders only its impact set, inside the impact mask. |
| M5 | Verification and diff view | Before, after and a diff overlay are shown. The verify step rejects a composite that changed pixels outside the mask. |
| M6 | Demo script and video | A rehearsed script, a recorded fallback video, and a saved demo scene. |
| M7 | Final freeze | Only fixes land on `main`. Production URLs verified, credits checked. |

## 4. Demo day

- [ ] Call `/health` a few minutes before: the API scales to zero and the first request is slow.
- [ ] Check the fal balance and the spending limit.
- [ ] Netlify production shows the commit you expect.
- [ ] A pre-generated scene is saved, so a live generation failure does not end the demo.
- [ ] The fallback video is on the demo machine.

## 5. When something breaks

**Web build or deploy fails.** Fix forward. If the site is down, roll back (section 7).

**FastAPI Cloud is unusable** (cold starts, the 500 MiB limit, an outage, an unknown request timeout):

1. *Local backend and a tunnel.* Run `npm run dev:api`, expose port 8000 with a tunnel tool
   (for example `cloudflared tunnel --url http://localhost:8000` or `ngrok http 8000`), add the
   tunnel origin to `CORS_ORIGINS` in `apps/api/.env`, set `NEXT_PUBLIC_API_URL` in Netlify and
   trigger a new deploy (it is inlined at build time). Fast to set up, but the laptop must stay on.
2. *Cloud Run.* More memory and a configurable request timeout. Not set up by this scaffold:
   - Add a `Dockerfile` in `apps/api`: a Python 3.13 base, install with `uv sync --locked --no-dev`,
     run `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
   - In a GCP project enable Cloud Run, Cloud Build and Artifact Registry, and create a deploy
     service account.
   - Keep `FAL_KEY` and the service-role key in Secret Manager and pass them with
     `--set-secrets`, not through GitHub.
   - Deploy: `gcloud run deploy <service> --source apps/api --region <region> --allow-unauthenticated`,
     adding `--memory`, `--timeout` and `--min-instances` as needed (check the Cloud Run docs for limits).
   - CI used to follow the SuperApp pattern: `actions/checkout`, then `google-github-actions/auth`
     (service-account JSON key in a GitHub secret), then `google-github-actions/setup-gcloud`, then
     `gcloud run deploy ... --source`. Prefer Workload Identity Federation over a long-lived key if
     you have time. Point `NEXT_PUBLIC_API_URL` and `API_URL` at the new service.

**fal is slow, failing or out of credit.** Switch the role to its fallback endpoint (decision table
in [`fal-models.md`](fal-models.md)), check the dashboard limit, and use the saved demo scene.

**Supabase is down.** There is no fallback. Keep the saved demo scene and the fallback video ready.

## 6. Tool notes

### genmedia

Upstream installs it with a remote script (`irm https://genmedia.sh/install.ps1 | iex` on Windows
PowerShell). That runs code from the network, so read it first with `irm https://genmedia.sh/install.ps1`.
Use **0.7.1 or newer** (0.7.1 was the latest at planning time). If you have 0.7.0, reinstall
instead of trusting `genmedia update`. Configure it with
`genmedia setup --non-interactive --api-key $env:FAL_KEY`. It stores the key in your user config, not
in the repo.

### Quirks found while building the scaffold

- **turbo and Windows.** Turbo's strict env mode hides Windows variables from tasks. `ComSpec` is
  listed in `globalPassThroughEnv` in `turbo.json`. If a task fails on Windows with a "command not
  found" error that works outside turbo, look there first.
- **`uv run fastapi --help` crashes** on a console that is not UTF-8 (for example code page 1254),
  because of an emoji in the banner. Set `$env:PYTHONUTF8 = "1"` for that session.
  Subcommands are not affected.
- **Supabase CLI 3.x** writes `supabase/config.jsonc`, not `config.toml`. Two `npx supabase` runs at
  the same time can corrupt the shared npx cache (`EPERM`, `TAR_ENTRY_ERROR`). Run them one at a time.
- **`shadcn add` from the repo root** (`-c apps/web`) wrote `import { cn } from "cn"` into the
  generated components and added a bogus `cn` dependency. After every `shadcn add`, change
  those imports to `@workspace/ui/lib/utils` and remove the `cn` package.
- **`npx skills add`** rewrites `skills-lock.json` (it computes new hashes for old entries). Check
  `git diff skills-lock.json` before committing, and keep the original hashes of unchanged skills.
- **`npm run check` runs the API checks through `uv`**, so run `uv sync` in `apps/api` first.
- **Executable bit.** Git on Windows records new files as non-executable. `.kilo/setup-script.sh` is
  committed with the executable bit set (mode 100755, see `git ls-files -s .kilo/setup-script.sh`).
  If you re-create that file on Windows, run `git update-index --chmod=+x .kilo/setup-script.sh`
  again so macOS and Linux teammates can run the Agent Manager setup script (Windows uses
  `setup-script.ps1`).
- **`npm run format` rewrites three baseline files** (`apps/web/app/layout.tsx`, `apps/web/app/page.tsx`,
  `apps/web/next.config.ts`). The imported template is not in this repo's Prettier style (semicolons,
  quotes, Tailwind class order), and the change is formatting only. They were left untouched so the
  baseline stays a pure import. Run the formatter once and commit it on its own as a `style:` commit.
- **Unauthenticated `api.fal.ai/v1/models`** is rate limited (HTTP 429 after a few requests).

## 7. Rollback

- **Web.** Netlify -> Deploys -> open the last good deploy -> Publish deploy.
- **API.** The FastAPI Cloud CLI has no rollback command (`fastapi cloud deployments` only has
  `list`, `get` and `build-logs`). Revert the bad commit (`git revert <sha>`) and push `main`, and
  `deploy.yml` redeploys. For a manual deploy, check out the last good commit in a clean worktree and
  run `uv run fastapi deploy` in `apps/api`.
- **Database.** Migrations only go forward. Fix a bad one with a **new** migration and never edit an
  applied one. `npx -y supabase@3.4.0 migration list --remote` shows what is applied. Check which
  backups your Supabase plan includes before you rely on them.
- **Environment variables.** `uv run fastapi cloud env list`, `get`, `set`, `delete`.
- **Never force-push** (see `AGENTS.md`).
