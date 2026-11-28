// Kayıtlı bir çalıştırmada verilen alanları silip zinciri yeniden çalıştırır; var olan çıktılar atlanır.
// Kullanım: node redo.mjs <runId> alan1 alan2 ...   (ör. talkImageUrl talkVideoUrl eventVideoUrl)
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { readFileSync, writeFileSync } from "node:fs";
import { runIntervention } from "./intervention.mjs";
dotenv.config({ path: fileURLToPath(new URL("./.env", import.meta.url)) });
const [, , id, ...fields] = process.argv;
const p = fileURLToPath(new URL(`./cache2/${id}.json`, import.meta.url));
const run = JSON.parse(readFileSync(p, "utf8"));
const save = (r) => writeFileSync(p, JSON.stringify(r, null, 2));
for (const f of fields) delete run[f];
const drop = { teacher_line: "Sahneyi anlat", maskUrls: "Riskli nesneyi", talkImageUrl: "Öğretmen kameraya", talkVideoUrl: "Uyarı videosu", eventVideoUrl: "Müdahale videosu", safeVideoUrl: "Çözüm videosu" };
run.steps = run.steps.filter((s) => !fields.some((f) => drop[f] && s.name.startsWith(drop[f])) && !/^(Öğretmenin sesi|Anlatım|Rapor videosu)/.test(s.name));
if (fields.includes("startImageUrl")) run.steps = [];
run.status = "running"; run.startedAt = Date.now(); save(run);
await runIntervention(run, save);
console.log("talk", run.talkImageUrl, "\ntalkVideo", run.talkVideoUrl, "\nevent", run.eventVideoUrl, "\nreport", run.reportVideoUrl, "\ntotal $" + run.totalCost.toFixed(2));
