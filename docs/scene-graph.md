# Scene graph (DRAFT v0)

Concept notes, not a spec. Once implementation starts, the Pydantic models in
`apps/api/app/schemas` become the source of truth and this file is trimmed to match them.

## Problem

Single-shot image models fail an edit in two ways. They alter pixels nobody asked to change
(collateral edits), and they miss effects that should follow from the change. Example: a
light added to a lantern must show in the coat's reflection, and nothing else may degrade.

The answer is to store a scene as separately generated **assets** plus a typed graph of
**relations**. An edit touches one asset, the relations say what else is affected, and every
other pixel stays byte-identical.

## Concepts

| Term | Meaning |
|---|---|
| Scene | A set of assets, the relations between them, and the composite image. |
| Asset | One object of the scene, generated and stored on its own (image with alpha). Not fal's "fal Assets" media library. |
| Relation | A directed, typed edge `source -> target`, with an `effect` and a `propagates` flag. |
| Effect | What the relation implies visually on the target: reflection, shadow, occlusion, color bleed, and so on. |
| Impact set | The edited asset plus every asset reachable through `propagates: true` relations. |
| Impact mask | The union of the regions the impact set may change. |
| Protected region | Everything outside the impact mask. |
| Version | An immutable snapshot of an asset (and of the scene) with a content hash. |
| Composite | The final image, assembled from the asset layers. |

## Example

A street scene with a lantern, a person in a coat, and the background. The lantern lights
the coat. The coat covers part of the background, but changing light does not change the
coat's silhouette, so that relation does not propagate.

```json
{
  "scene": { "id": "scn_demo", "version": 3, "canvas": { "width": 1536, "height": 1024 } },
  "assets": [
    {
      "id": "ast_street",
      "label": "rainy street background",
      "layer": 0,
      "version": 1,
      "storage_path": "scenes/scn_demo/ast_street/v1.png",
      "sha256": "<hex digest>"
    },
    {
      "id": "ast_coat",
      "label": "man in a dark wool coat",
      "layer": 1,
      "version": 1,
      "storage_path": "scenes/scn_demo/ast_coat/v1.png",
      "sha256": "<hex digest>"
    },
    {
      "id": "ast_lantern",
      "label": "street lantern",
      "layer": 2,
      "version": 2,
      "storage_path": "scenes/scn_demo/ast_lantern/v2.png",
      "sha256": "<hex digest>"
    }
  ],
  "relations": [
    {
      "id": "rel_1",
      "type": "emits_light",
      "source": "ast_lantern",
      "target": "ast_coat",
      "effect": "reflection",
      "propagates": true,
      "params": { "color": "#ffb347", "side": "left", "strength": 0.6 }
    },
    {
      "id": "rel_2",
      "type": "occludes",
      "source": "ast_coat",
      "target": "ast_street",
      "effect": "occlusion",
      "propagates": false
    }
  ]
}
```

The user turns the lantern on (`ast_lantern` goes from version 1 to 2):

```json
{
  "edit": { "asset": "ast_lantern", "from_version": 1, "to_version": 2, "change": "turn on, warm light" },
  "impact_set": ["ast_lantern", "ast_coat"],
  "protected": ["ast_street"]
}
```

Only the lantern and the coat's reflection are re-rendered, inside the impact mask. The
street is copied byte for byte from the previous composite.

## Propagation rules

1. Start from the edited asset (several edited assets: take the union).
2. Follow outgoing relations with `propagates: true`. Keep a visited set so cycles end.
3. A relation with `propagates: false` is still stored, because it informs rendering and
   prompting, but it does not extend the impact set.
4. Edges are directed. `a -> b` means a change in `a` may affect `b`. A reverse effect needs
   its own edge.
5. The `effect` and `params` of every relation that reaches an affected asset are serialized
   into the model input through one stable, tested serializer. Models do not read arbitrary
   JSON.
6. Impact mask = union of the regions of the impact set (plus any feather ring).
   Everything else is protected.

## Test oracle

- **Pixels:** for any edit, every pixel outside the final impact mask is identical in the old
  and new composite. Tolerance is zero. Compare decoded pixel arrays, not re-encoded files.
- **Propagation:** pure unit tests on graphs: chain, fan-out, cycle, disconnected node, and a
  non-propagating edge that must not extend the set.
- **Determinism:** composing the same layers with the same masks twice yields the same bytes.

## Open questions

- How is the affected region of a relation computed: a bounding box, a segmentation mask, or
  something the model predicts?
- How is layer order and occlusion represented (per-asset `layer`, or relations only)?
- Are versions per asset, per scene, or both? What is stored for the scene-level snapshot?
- Alpha and color handling: one color space and size normalized at ingestion?
- Where do relations come from: proposed by a vision model, then edited by the user?
- Relation vocabulary: a closed enum of types, or free-form `type` plus `effect`?
- Global consistency (for example scene-wide lighting) conflicts with protected pixels. What
  is allowed to change, and who decides?
- Largest scene size that fits the API host's memory (see `docs/runbook.md`).
