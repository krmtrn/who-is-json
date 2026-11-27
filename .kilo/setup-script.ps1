# Agent Manager worktree setup (Windows). Runs once per new worktree, 5 minute limit.
# Env: WORKTREE_PATH = the new worktree, REPO_PATH = the main repository root.
# Agent Manager already copies root-level .env files. This copies the nested ones.
$ErrorActionPreference = "Stop"

if (-not $env:WORKTREE_PATH -or -not $env:REPO_PATH) {
  throw "WORKTREE_PATH and REPO_PATH must be set (Agent Manager sets them)."
}

# Nested env files hold secrets and are not tracked by git. Never overwrite.
foreach ($rel in @("apps\api\.env", "apps\web\.env.local")) {
  $src = Join-Path $env:REPO_PATH $rel
  $dst = Join-Path $env:WORKTREE_PATH $rel
  if ((Test-Path -LiteralPath $src) -and -not (Test-Path -LiteralPath $dst)) {
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dst) | Out-Null
    Copy-Item -LiteralPath $src -Destination $dst
    Write-Host "copied $rel"
  }
}

Set-Location -LiteralPath $env:WORKTREE_PATH

npm ci
if ($LASTEXITCODE -ne 0) { throw "npm ci failed" }

if (Test-Path -LiteralPath "apps\api\pyproject.toml") {
  Push-Location "apps\api"
  try {
    uv sync
    if ($LASTEXITCODE -ne 0) { throw "uv sync failed" }
  } finally {
    Pop-Location
  }
}

Write-Host "worktree ready: $env:WORKTREE_PATH"
