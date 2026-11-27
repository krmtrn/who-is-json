## What and why

<!-- What does this change, and why? Link the issue or task if there is one. -->

## Screenshots

<!-- UI changes: before and after. Delete this section if there is no UI change. -->

## Checklist

- [ ] `npm run check` is green locally
- [ ] If an API route or schema changed: ran `npm run contract` and committed `apps/api/openapi.json` and `apps/web/lib/api/schema.d.ts`
- [ ] If an edit or pipeline step changed: unaffected assets and pixels are still byte-identical (verified, not assumed)
- [ ] If a fal model call changed: the endpoint ID is verified and lives only in the model registry
- [ ] No secrets in the diff: no `.env*` (except `.env.example`), no `FAL_KEY`, no service-role key
