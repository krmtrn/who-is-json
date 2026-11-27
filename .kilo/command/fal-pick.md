---
description: Pick and verify a fal endpoint for a task, then record the decision in docs/fal-models.md
---
Task: $ARGUMENTS

Choose a fal endpoint for this task. Use the `genmedia`, `fal-models-catalog` and
`model-routing` skills, and the `fal-pipeline` skill for project rules.

1. Shortlist candidates: start with `docs/fal-models.md`, then the `fal-models-catalog` skill,
   then `genmedia models "<query>" --json`. If `genmedia` is not installed, follow the install
   note in `docs/runbook.md`, or use the `fal-docs` MCP server for lookups.
2. For each finalist verify, in this order:
   `genmedia models --endpoint_id <id> --json`, then `genmedia schema <id> --json`, then
   `genmedia pricing <id> --json`. Never use an endpoint ID you have not verified this way.
3. Do NOT run a paid generation without explicit user approval. If a test run is needed,
   state the endpoint, the exact input and the price first, and wait for a yes.
4. Recommend one endpoint and one fallback. Note input field names, mask polarity (see the
   `fal-pipeline` skill), output shape, price per call and known quirks.
5. Add the decision to the decision table in `docs/fal-models.md`.

Do not edit application code. The model registry in `apps/api/app/integrations/fal/` is
updated separately, by the person implementing the call.
