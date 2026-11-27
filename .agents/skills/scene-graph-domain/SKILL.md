---
name: scene-graph-domain
description: Domain model and invariants of the WHO-IS-JSON asset + relation scene graph (assets, typed relations, impact propagation, protected regions, composites). Use when designing or changing scene/asset/relation schemas, edit-propagation logic, compose/verify pipeline steps, or any code that must not alter unaffected pixels.
---

# Scene graph domain

## Problem

Single-shot image models fail an edit in two ways:

- **Collateral edits**: pixels you did not ask to change get altered or degraded.
- **Missing propagation**: a change should affect other objects but does not
  (example: a light added to a lantern must also light the coat that reflects it).

The product answer: a scene is a set of separately generated and stored **assets**
plus a typed JSON graph of **relations** between them. An edit to one asset updates
only what the relations say is affected. Everything else stays byte-identical.

## Vocabulary

- **Scene**: a set of assets, the relations between them, and the composite image.
- **Asset** ("scene asset"): one object of the scene, generated and stored on its own
  (image with alpha/mask). This is **not** fal's "fal Assets" media library product.
  Never use the fal Assets API as the store; Supabase Storage is the store.
- **Relation**: a directed, typed edge `source -> target` with an `effect` and a
  `propagates` flag. Example: `lantern --emits_light--> coat`, effect `reflection`.
- **Effect**: what a relation implies visually on the target (reflection, shadow,
  occlusion, color bleed, ...).
- **Impact set**: the changed asset plus every asset reachable through
  `propagates: true` relations (transitive, cycle-safe).
- **Impact mask**: the union of the regions the impact set may change.
- **Protected region**: everything outside the impact mask.
- **Version**: an immutable snapshot of an asset (and of the scene) with a content hash.
- **Composite**: the final image assembled from asset layers.

## Invariants (do not break)

1. **Immutable versions.** An edit creates a new asset version. Never overwrite one.
2. **Typed, explicit propagation.** Only relations with `propagates: true` extend the
   impact set. Compute it with a visited set so cycles terminate.
3. **Protected means identical.** Unaffected assets and pixels are byte-for-byte equal
   before and after an edit (compare hashes of decoded pixel data).
4. **Persist and hash everything.** Every generated output is stored in Supabase
   Storage immediately, with its SHA-256 recorded.
5. **Mask-bounded model work.** The composite is a deterministic alpha composition of
   unchanged layers. A generative model may write only inside the impact mask.
   Outside the mask the new composite copies the previous composite verbatim.
   For the very first composite there is nothing to preserve, so the impact mask is
   the whole frame. Every later edit is mask-bounded.
6. **Models do not read arbitrary JSON.** Relations must be serialized into the
   model's structured input or prompt through one stable, tested serializer
   (for example Bria FIBO's JSON prompt, or per-region instructions).
7. **Pure domain.** `app/domain` does no I/O and imports nothing from fal, Supabase,
   FastAPI or `app/pipeline`.

## Module map

| Module | Responsibility |
|---|---|
| `app/domain` | Scene/asset/relation models, impact propagation. Pure. |
| `app/pipeline` | decompose -> generate -> compose -> verify orchestration. |
| `app/integrations` | fal and Supabase adapters (see the `fal-pipeline` skill). |
| `app/schemas` | Pydantic API contract (see the `api-contract` skill). |

Concept notes and an example JSON live in `docs/scene-graph.md` (draft).

## Test oracle

- **Pixel invariant:** for any edit, every pixel outside the final impact mask is
  identical in the old and new composite. Tolerance is zero.
- **Propagation:** pure unit tests on graphs: chain, fan-out, cycle, disconnected node,
  and a non-propagating edge that must not extend the set.
- **Determinism:** composing the same layers with the same masks twice yields the same bytes.

## Pitfalls

- Lossy formats (JPEG) and resampling change pixels. Store assets and composites as
  lossless PNG, normalize size and color space once at ingestion, and compare decoded
  arrays rather than file bytes of re-encoded files.
- Full-frame regeneration is forbidden for edits. Use mask-limited operations only.
- Feathered or blurred mask edges: the feather ring is part of the impact mask, and
  the oracle must use the final mask.
- Memory: the API host is small (see `docs/runbook.md`). Keep working images at or
  below 2048 px on the long side.
