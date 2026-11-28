// Kayıtlı çalıştırmalarda yalnızca SAM işaretleme adımını yeniden yapar (~$0.005-0.015 / çalıştırma).
// Kullanım: node remask.mjs
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { markRisk } from "./pipeline.mjs";
dotenv.config({ path: fileURLToPath(new URL("./.env", import.meta.url)) });

const dir = fileURLToPath(new URL("./cache2/", import.meta.url));
for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
  const run = JSON.parse(readFileSync(dir + f, "utf8"));
  if (run.status !== "done") continue;
  run.steps = run.steps.filter((s) => !s.name.startsWith("Riskli nesneyi"));
  delete run.maskImageUrl;
  const save = (r) => writeFileSync(dir + f, JSON.stringify(r, null, 2));
  const urls = await markRisk(run, save).catch((e) => console.error(e.body || e.message));
  run.totalCost = run.steps.reduce((a, s) => a + (s.cost || 0), 0);
  save(run);
  console.log(run.sample, "→", run.maskTarget, urls?.length || 0, "maske");
}
