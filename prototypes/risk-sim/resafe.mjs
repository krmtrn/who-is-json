// Önlemle videosunu (son kareyle kilitli) ve montajı yeniden yapar. Kullanım: node resafe.mjs <senaryo>
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { makeSafeVideo, compose, SCENARIOS } from "./pipeline.mjs";
dotenv.config({ path: fileURLToPath(new URL("./.env", import.meta.url)) });
const scenario = process.argv[2];
const dir = fileURLToPath(new URL("./cache2/", import.meta.url));
for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
  const run = JSON.parse(readFileSync(dir + f, "utf8"));
  if (run.status !== "done" || run.scenario !== scenario) continue;
  const save = (r) => writeFileSync(dir + f, JSON.stringify(r, null, 2));
  run.steps = run.steps.filter((s) => !["Önlemle videosu", "Anlatım", "Riskli nesneyi", "Rapor videosu"].some((p) => s.name.startsWith(p)));
  await makeSafeVideo(run, SCENARIOS[scenario], "", save);
  await compose(run, save);
  run.totalCost = run.steps.reduce((a, s) => a + (s.cost || 0), 0);
  save(run);
  console.log("safeEnd", run.safeEndImageUrl, "\nsafeVideo", run.safeVideoUrl, "\nreport", run.reportVideoUrl, "\ntotal $" + run.totalCost.toFixed(2));
}
