// Sunucu çalışırken bir örneği zincirden geçirir ve adımları canlı yazdırır.
// Kullanım: node run-sample.mjs santiye-tayvan.jpg deprem
const [, , sample, scenario = "deprem"] = process.argv;
const base = "http://localhost:3000";
let run = await (await fetch(`${base}/api/runs`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sample, scenario }) })).json();
if (run.error) { console.error(run.error); process.exit(1); }
const seen = new Set();
while (run.status === "running") {
  await new Promise((r) => setTimeout(r, 2000));
  run = await (await fetch(`${base}/api/runs/${run.id}`)).json();
  for (const s of run.steps) {
    const k = s.name + s.status;
    if (s.status !== "running" && !seen.has(k)) { seen.add(k); console.log(`${s.status === "done" ? "✓" : "✗"} ${s.name.padEnd(36)} ${(s.ms / 1000).toFixed(1)}s  $${(s.cost || 0).toFixed(3)}  ${s.error || ""}`); }
  }
}
console.log("\nstatus:", run.status, run.error || "", "| toplam:", (run.totalMs / 1000).toFixed(1) + "s", "$" + (run.totalCost || 0).toFixed(2));
console.log(JSON.stringify({ title: run.title, score: run.score, hazards: run.hazards, narration_event: run.narration_event, narration_fix: run.narration_fix }, null, 1));
for (const k of ["eventImageUrl", "fixImageUrl", "maskImageUrl", "eventVideoUrl", "safeVideoUrl", "reportVideoUrl"]) console.log(k, run[k]);
