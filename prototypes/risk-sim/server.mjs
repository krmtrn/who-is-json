// Ortam risk analizi — üret-sonra-anlat prototipi
import dotenv from "dotenv";
import express from "express";
import { fileURLToPath } from "node:url";
import { fal } from "@fal-ai/client";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { runPipeline, SCENARIOS, MODELS } from "./pipeline.mjs";
import { runIntervention, INTERVENTIONS } from "./intervention.mjs";
const ALL = { ...INTERVENTIONS, ...SCENARIOS };

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
dotenv.config({ path: here("./.env") });

const app = express();
app.use(express.json({ limit: "15mb" }));
app.use(express.static(here("./public")));
app.use("/samples", express.static(here("./samples")));

const CACHE = here("./cache2/");
const file = (id) => `${CACHE}${id}.json`;
const load = (id) => JSON.parse(readFileSync(file(id), "utf8"));
const save = (run) => writeFileSync(file(run.id), JSON.stringify(run, null, 2));

async function uploadBuffer(buf, type) {
  return fal.storage.upload(new Blob([buf], { type }));
}

app.get("/api/config", (_req, res) => {
  const samples = existsSync(here("./samples/sources.json")) ? JSON.parse(readFileSync(here("./samples/sources.json"), "utf8")) : [];
  res.json({ scenarios: Object.fromEntries(Object.entries(ALL).map(([k, v]) => [k, v.label])), models: MODELS, samples });
});

app.post("/api/runs", async (req, res) => {
  try {
    const { image, sample, videoUrl, scenario = "deprem", context = "" } = req.body;
    let buf = null;
    if (sample) buf = readFileSync(here(`./samples/${sample.replace(/[^\w.-]/g, "")}`));
    else if (image) buf = Buffer.from(image.split(",")[1], "base64");
    else if (!videoUrl) throw new Error("Fotoğraf, örnek veya video adresi gerekli.");

    const id = createHash("sha256").update((buf || videoUrl) + scenario + context).digest("hex").slice(0, 16);
    if (existsSync(file(id))) {
      const old = load(id);
      if (old.status !== "error") return res.json(old);
    }
    const run = { id, scenario, context, sample: sample || null, videoUrl: videoUrl || null, status: "running", startedAt: Date.now(), createdAt: new Date().toISOString(), steps: [] };
    if (buf) run.imageUrl = await uploadBuffer(buf, "image/jpeg");
    save(run);
    res.json(run);
    (INTERVENTIONS[scenario] ? runIntervention : runPipeline)(run, save).catch((e) => {
      console.error(e.body || e);
      run.status = "error"; run.error = e.body?.detail?.[0]?.msg || e.message; save(run);
    });
  } catch (e) {
    console.error(e); res.status(500).json({ error: e.message });
  }
});

app.get("/api/runs", (_req, res) => {
  const runs = readdirSync(CACHE).filter((f) => f.endsWith(".json")).map((f) => load(f.slice(0, -5)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json(runs);
});
app.get("/api/runs/:id", (req, res) => res.json(load(req.params.id.replace(/\W/g, ""))));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`http://localhost:${PORT}`));
