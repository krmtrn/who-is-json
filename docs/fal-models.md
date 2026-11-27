# fal models: candidates per role

Status: **candidates, not decisions.**

Every endpoint ID below existed and was `active` in fal's public model catalog on
2026-11-27 (no `retires_at`, no `replacement`). That checks existence only. Input schemas,
mask conventions, output formats, quality and price were **not** evaluated. Notes come from
fal's own model descriptions.

Sources: the `fal-models-catalog` skill, fal's public catalog
(`GET https://api.fal.ai/v1/models?endpoint_id=<id>`), and `https://fal.ai/docs/llms.txt`.
Docs and catalog lag each other (the docs index still has a "GPT Image 1.5" page while the
catalog lists "GPT Image 2"), so never trust an ID you have not verified.

## Procedure before an ID goes into code

1. `genmedia models --endpoint_id <id> --json`: it exists and is active.
2. `genmedia schema <id> --json`: exact input names, image and mask fields.
3. `genmedia pricing <id> --json`: price per call.
4. One minimal test run, **only with the user's approval** (it spends credits).
5. Add a row to the decision table below. Put the ID in the model-registry module
   (`apps/api/app/integrations/fal/`) and nowhere else (see the `fal-pipeline` skill).

Without `genmedia` (see `docs/runbook.md` to install it), the first check also works with no
key: `Invoke-RestMethod "https://api.fal.ai/v1/models?endpoint_id=<id>"`. Unauthenticated
calls are rate limited (HTTP 429 after a few requests); repeat `endpoint_id` to batch IDs.

## Candidates

### Scene understanding and decomposition

| Endpoint | Notes |
|---|---|
| `openrouter/router/vision` | Runs a chosen vision language model through fal. Candidate for proposing assets and relations from an input image. |
| `fal-ai/moondream3-preview/detect`, `/segment`, `/point`, `/query` | Moondream 3 preview: object detection, segmentation, pointing, visual Q&A. Fast and cheap by its own description. |
| `fal-ai/florence-2-large/object-detection`, `/open-vocabulary-detection`, `/region-to-segmentation`, `/referring-expression-segmentation`, `/dense-region-caption` | Florence-2 large, prompt-based. More sub-endpoints exist (captions, OCR). |
| `fal-ai/sam-3/image`, `fal-ai/sam-3-1/image` | SAM 3 / 3.1 promptable segmentation. |
| `fal-ai/sam-3/image/embed` | SAM 3 image embeddings (category `vision`). |
| `bria/extract-object` | Isolates an object by text prompt and returns an RGBA PNG with transparent background. Close to the "one asset per object" need. |

### Asset generation

| Endpoint | Notes |
|---|---|
| `openai/gpt-image-2` | OpenAI image model, detailed output, fine typography. |
| `fal-ai/nano-banana-pro`, `fal-ai/nano-banana-2` | Google generation and editing models. The `-2` one is described as the fast variant. |
| `fal-ai/bytedance/seedream/v5/lite/text-to-image` | Seedream 5.0 Lite text-to-image. |
| `fal-ai/flux-2/klein/4b`, `fal-ai/flux-2/klein/9b`, `fal-ai/flux-2/flash` | Fast drafts. FLUX.2 klein 4B and 9B, FLUX.2 Flash. |
| `fal-ai/z-image/turbo` | Z-Image Turbo, 6B, very fast. |
| `fal-ai/recraft/v4/text-to-image`, `fal-ai/recraft/v4/text-to-vector` | Recraft V4, raster and vector. Newer v4.1 variants also exist. |
| `bria/fibo/generate` | Bria Fibo: JSON-structured prompts for controllable generation. |
| `bria/fibo/generate/structured_prompt` | Category `text-to-json`: turns a text prompt into Fibo's structured prompt. Useful to see what the JSON looks like. |

### Cutout and matting

| Endpoint | Notes |
|---|---|
| `fal-ai/birefnet/v2` | BiRefNet v2 background removal. |
| `fal-ai/bria/background/remove` | Bria RMBG 2.0. |

### Instruction edit, multi-reference compositing

The mainstream pattern per the catalog skill. Ask each one about masks (see "Spikes").

| Endpoint | Notes |
|---|---|
| `openai/gpt-image-2/edit` | Up to 16 input images, mask and instruction. The catalog lists it as best for both mask-based and instruction-based edits. |
| `fal-ai/nano-banana-pro/edit`, `fal-ai/nano-banana-2/edit` | Google editing models. |
| `fal-ai/bytedance/seedream/v5/lite/edit` | Seedream 5.0 Lite edit, multiple inputs. |
| `fal-ai/qwen-image-edit-plus` | Qwen-Image-Edit-2509. |
| `fal-ai/flux-2/klein/9b/edit` | FLUX.2 klein 9B edit, cheaper. |
| `fal-ai/flux-2-pro/edit` | FLUX.2 [pro] edit. |
| `fal-ai/flux-pro/kontext/multi` | FLUX.1 Kontext [pro], experimental multi-image. |

### JSON-controlled edit (best fit for the project thesis)

The thesis is "relations as JSON drive a controlled edit". fal describes Fibo Edit as
combining **JSON + mask + image** for precise edits. Newer Fibo generations exist and are
instruction-based with up to four reference images, so read each schema before choosing.

| Endpoint | Notes |
|---|---|
| `bria/fibo-edit/edit` | Fibo Edit: JSON + mask + image, "state-of-the-art controllability". |
| `bria/fibo-edit/edit/structured_instruction` | Category `text-to-json`: generates the structured instruction for Fibo Edit. |
| `bria/fibo-edit/relight` | Controllable re-lighting with structured text inputs. Closest match to the lantern-light example. |
| `bria/fibo-edit/add_object_by_text` | Inserts objects using structured spatial commands. |
| `bria/fibo-edit/replace_object_by_text`, `bria/fibo-edit/erase_by_text` | Replace or remove an object from a text prompt. |
| `bria/fibo-edit/blend` | Image composition. |
| `bria/fibo-edit-1.5/edit`, `bria/fibo-2/edit` | Newer generations: instruction-based, multi-reference (up to four images). |

### Lighting

| Endpoint | Notes |
|---|---|
| `bria/fibo-edit/relight` | See above. |
| `fal-ai/qwen-image-edit-2509-lora-gallery/lighting-restoration`, `/remove-lighting` | Remove harsh shadows and light spots, or remove existing lighting and apply soft even light. Qwen 2509. |
| `fal-ai/qwen-image-edit-plus-lora-gallery/lighting-restoration`, `/remove-lighting` | Same, Qwen Edit Plus. |

These remove light. The project mostly needs to add light, so `bria/fibo-edit/relight` or an
instruction edit is the likelier fit.

### Add, remove, inpaint

| Endpoint | Notes |
|---|---|
| `bria/embed-product` | Embeds products into a scene with automatic perspective and lighting. |
| `fal-ai/bria/product-shot` | Places a product in a scene while keeping the product intact. |
| `fal-ai/bria/genfill`, `bria/genfill/v2` | Generates an object by prompt in a chosen region. |
| `fal-ai/z-image/turbo/inpaint` | Text, image and mask with Z-Image Turbo. |
| `fal-ai/bria/eraser` | Removes masked objects. |

### Upscale

| Endpoint | Notes |
|---|---|
| `fal-ai/topaz/upscale/image` | Topaz image enhancer. |
| `clarityai/crystal-upscaler` | Aimed at faces and portraits. |
| `fal-ai/seedvr/upscale/image` | SeedVR2. |

## Spikes worth running first

1. **Does the edit stay inside the mask?** Many edit models re-render the whole frame even
   when given a mask. For every edit endpoint, run one test and measure the pixel
   difference **outside** the mask. If it is not zero, the pipeline must paste the model
   output into the previous composite through the mask (see the `scene-graph-domain` skill).
2. **Lantern light.** Try `bria/fibo-edit/relight` and an instruction edit
   (`openai/gpt-image-2/edit` or `fal-ai/nano-banana-pro/edit`) on the lantern and coat
   example. Compare the coat reflection and the outside-mask difference.
3. **JSON serialization.** Call the two `text-to-json` endpoints once to see what structure
   Fibo expects, then design how relations are serialized into it.

## Decision table

Empty on purpose. Fill it with `/fal-pick`. Do not add a row before the procedure above is done.

| Role | Endpoint | Fallback | Input notes (fields, mask polarity) | Price per call | Date | By |
|---|---|---|---|---|---|---|
| | | | | | | |
