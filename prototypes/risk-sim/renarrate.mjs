// Görselleri ve videoları koruyup yalnızca anlatım, işaretleme ve montajı yeniden yapar (~$0.02).
// Kullanım: node renarrate.mjs <senaryo>   (ör. cocuk)
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { describe, compose, SCENARIOS } from "./pipeline.mjs";
dotenv.config({ path: fileURLToPath(new URL("./.env", import.meta.url)) });

const scenario = process.argv[2];
const dir = fileURLToPath(new URL("./cache2/", import.meta.url));
const redo = ["Sahneyi anlat", "Anlatım", "Riskli nesneyi", "Rapor videosu"];
for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
  const run = JSON.parse(readFileSync(dir + f, "utf8"));
  if (run.status !== "done" || run.scenario !== scenario) continue;
  const save = (r) => writeFileSync(dir + f, JSON.stringify(r, null, 2));
  run.steps = run.steps.filter((s) => !redo.some((p) => s.name.startsWith(p)));
  delete run.maskUrls; delete run.maskTarget;
  await describe(run, SCENARIOS[scenario], save);
  await compose(run, save);
  run.totalCost = run.steps.reduce((a, s) => a + (s.cost || 0), 0);
  save(run);
  console.log(JSON.stringify({ title: run.title, hazards: run.hazards.map((h) => `${h.severity}: ${h.title} (${h.object_en})`), narration_event: run.narration_event, narration_fix: run.narration_fix, mask: run.maskTarget, report: run.reportVideoUrl }, null, 1));
}
