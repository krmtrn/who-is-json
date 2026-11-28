// Üret-sonra-anlat zinciri.
// Riskleri bir VLM tahmin etmiyor: generative model olayı simüle ediyor, küçük bir VLM sadece üretileni anlatıyor.
//
//  fotoğraf (veya videodan kare)
//    ├─ Nano Banana 2.1 Edit → olay anı görseli        ┐ paralel
//    └─ Nano Banana 2.1 Edit → önlem alınmış görsel    ┘
//  → VLM (önce / olay / önlem görsellerini karşılaştırır) → risk listesi + anlatım metni
//    ├─ H3 Max (ilk kare: fotoğraf, son kare: olay)    → olay videosu      ┐
//    ├─ H3 Max (önlemli görselden)                     → önlemle videosu   │ paralel
//    ├─ SAM 3 (riskli nesne)                           → işaretli fotoğraf │
//    └─ MiniMax Speech Turbo × 2                       → Türkçe anlatım    ┘
//  → ffmpeg compose → seslendirilmiş tek rapor videosu
import { fal } from "@fal-ai/client";

export const MODELS = {
  frame: "fal-ai/ffmpeg-api/extract-frame",
  edit: "google/nano-banana-2.1/edit",
  vlm: "openrouter/router/vision",
  vlmModel: "google/gemini-2.5-flash",
  video: "minimax/h3-max/image-to-video",
  sam: "fal-ai/sam-3/image",
  tts: "fal-ai/minimax/speech-2.8-turbo",
  compose: "fal-ai/ffmpeg-api/compose",
};
export const VIDEO = { resolution: "768P", duration: 5, seconds: 5 };
// Maliyet paneli için: fal fiyat listesinden. Nano Banana 2.1 token bazlı → tahmini.
export const COST = {
  frame: 0.001, edit: 0.04, vlm: 0.002, sam: 0.005, compose: 0.002,
  video: 0.0375 * VIDEO.seconds, tts: (chars) => (chars / 1000) * 0.06,
};

export const SCENARIOS = {
  cocuk: {
    label: "Çocuk kazası",
    // Gerçek ortama kurgusal bir çocuk eklenir; olay çarpmadan hemen önce biter, yaralanma gösterilmez.
    actor: "Add one fictional, AI-generated child of about 4 years old, running happily across the room toward the corner of the nearest wooden table. Natural pose, realistic lighting and shadows matching the room",
    event: "the same child has just tripped and is falling forward toward the sharp corner of the wooden table, a split second before reaching it. No contact yet, no injury, only a surprised expression",
    eventMotion: "The child runs, trips and falls forward toward the sharp corner of the wooden table; the clip ends a split second before contact. No injury shown",
    safeMotion: "The child runs and trips the same way, but the table corner has a soft rounded rubber guard and the floor has a foam play mat; the child lands softly on the mat, sits up and smiles",
    measures: "soft rounded rubber corner guards on every table corner, a foam play mat covering the floor in the running area, rug edges taped flat",
    safeEnd: "the same child is now sitting on the foam play mat next to the table, unhurt and smiling, as if just after a soft fall",
    safety: " Photorealistic, same camera angle, same framing, same lighting. The child is fictional. No blood, no injury, no crying.",
    vlmHint: "Asıl risk sivri masa köşeleridir: ilk risk bu olsun ve object_en değeri 'table' olsun. Yaralanma olduğunu söyleme; olay anlatımında 'masa köşesine çarpmak üzere' gibi ifade kullan, önlem anlatımında çocuğun minderin üstüne güvenle düştüğünü söyle.",
  },
  deprem: {
    label: "Deprem",
    event: "2 seconds into a strong earthquake. Realistically show what fails first: loose materials and boards falling, unsecured parts shifting or collapsing, dust rising",
    eventMotion: "Strong earthquake: the camera shakes, the structure sways, loose boards and materials break free and fall, dust rises, ending exactly on the final frame",
    safeMotion: "The same strong earthquake: the camera shakes and the structure sways, but everything stays in place thanks to guardrails, nets and ties; nothing falls",
    measures: "guardrails and toe boards on every platform, debris safety netting, loose boards and materials strapped down and moved away from edges, extra diagonal bracing",
  },
  firtina: {
    label: "Fırtına",
    event: "during a violent storm with very strong wind gusts. Realistically show what fails first: sheets, boards, nets and light materials blown off, unsecured parts tipping over",
    eventMotion: "Violent storm wind: rain streaks, loose sheets and boards are torn away and fly off, unsecured parts tip over, ending exactly on the final frame",
    safeMotion: "The same violent storm wind: rain streaks and nets flutter, but every material stays tied down and in place",
    measures: "every sheet, board and light material strapped or weighted down, nets tightly tied, unstable items lowered to the ground",
  },
  yangin: {
    label: "Yangın",
    event: "a few seconds after a fire starts at the most likely ignition point. Realistically show flames and thick smoke spreading over flammable materials",
    eventMotion: "A fire starts and spreads: flames grow over flammable materials, thick smoke rises and fills the frame, ending exactly on the final frame",
    safeMotion: "A small fire starts but is contained immediately: fire extinguisher station and fire-resistant covers prevent spread, only a little smoke",
    measures: "fire extinguisher stations, flammable materials covered with fire-resistant sheets and separated, cables tidied and protected",
  },
};

export const NO_PEOPLE = " Photorealistic, same camera angle, same framing, same lighting. No people, no workers, no injuries.";

export async function step(run, name, model, cost, fn, save) {
  const s = { name, model, status: "running", startedAt: Date.now() };
  run.steps.push(s); save(run);
  try {
    const out = await fn();
    Object.assign(s, { status: "done", ms: Date.now() - s.startedAt, cost: typeof cost === "function" ? cost(out) : cost });
    save(run);
    return out;
  } catch (e) {
    Object.assign(s, { status: "error", ms: Date.now() - s.startedAt, error: e.body?.detail?.[0]?.msg || e.message });
    save(run);
    throw e;
  }
}

export function parseJSON(text) {
  const a = text.indexOf("{"), b = text.lastIndexOf("}");
  return JSON.parse(text.slice(a, b + 1));
}

// SAM 3: riskli nesnenin tüm örneklerini maskele (arayüz bunları fotoğrafın üzerine kırmızı bindirir).
// Nesne bulunamazsa sıradaki riskin nesnesini dener.
export async function markRisk(run, save) {
  const raw = (run.hazards || []).map((h) => h.object_en).filter(Boolean);
  const simple = raw.map((t) => (/scaffold/i.test(t) ? "scaffolding" : t.split(" ").pop()));
  const targets = [...new Set([...raw.slice(0, 2), ...simple])].slice(0, 4);
  for (const target of targets) {
    const d = await step(run, `Riskli nesneyi işaretle (“${target}”)`, MODELS.sam, COST.sam, () => fal.subscribe(MODELS.sam, { input: {
      image_url: run.imageUrl, prompt: target, apply_mask: false, return_multiple_masks: true, max_masks: 6, output_format: "png",
    } }), save);
    const urls = (d.data.masks || []).map((m) => m.url).filter(Boolean);
    if (urls.length) { run.maskUrls = urls; run.maskTarget = target; save(run); return urls; }
  }
  return null;
}

export async function runPipeline(run, save) {
  const sc = SCENARIOS[run.scenario] || SCENARIOS.deprem;
  const ctx = run.context ? ` Context: ${run.context}.` : "";

  // 0) Video girdiyse ortadaki kareyi al
  if (!run.imageUrl && run.videoUrl) {
    const d = await step(run, "Videodan kare", MODELS.frame, COST.frame, () =>
      fal.subscribe(MODELS.frame, { input: { video_url: run.videoUrl, frame_type: "middle" } }), save);
    run.imageUrl = d.data.images[0].url; save(run);
  }

  const SAFE = sc.safety || NO_PEOPLE;
  // 1a) Oyunculu senaryo: önce gerçek ortama kurgusal kişiyi ekle; olay ve önlem bu kareden üretilir
  let base = run.imageUrl;
  if (sc.actor) {
    const a = await step(run, "Kurgusal çocuğu ekle", MODELS.edit, COST.edit, () => fal.subscribe(MODELS.edit, { input: {
      image_urls: [run.imageUrl], output_format: "jpeg", thinking_level: "minimal", prompt: `${sc.actor}.${ctx}${SAFE}`,
    } }), save);
    base = run.startImageUrl = a.data.images[0].url; save(run);
  }
  // 1b) Olay ve önlem görselleri (paralel) — riskleri generative model simüle ediyor
  const [ev, fx] = await Promise.all([
    step(run, "Olay anı görseli", MODELS.edit, COST.edit, () => fal.subscribe(MODELS.edit, { input: {
      image_urls: [base], output_format: "jpeg", thinking_level: "minimal",
      prompt: `Show this exact scene: ${sc.event}.${ctx}${SAFE}`,
    } }), save),
    step(run, "Önlem alınmış görsel", MODELS.edit, COST.edit, () => fal.subscribe(MODELS.edit, { input: {
      image_urls: [base], output_format: "jpeg", thinking_level: "minimal",
      prompt: `Show this exact scene made safe according to safety standards: ${sc.measures}. Make the safety measures clearly visible. Keep everything else identical${sc.actor ? ", including the child in the same pose" : ""}. No signs, no text, no letters.${ctx}${SAFE}`,
    } }), save),
  ]);
  run.eventImageUrl = ev.data.images[0].url;
  run.fixImageUrl = fx.data.images[0].url;
  save(run);

  // 2) VLM sadece üretileni anlatır (3 görseli karşılaştırır)
  await describe(run, sc, save);

  // 3) Videolar, işaretleme ve anlatım (paralel)
  const [evVid, safeVid] = await Promise.all([
    step(run, "Olay videosu (ilk + son kare)", MODELS.video, COST.video, () => fal.subscribe(MODELS.video, { input: {
      prompt: `${sc.eventMotion}. Static camera, the camera does not move. Realistic${sc.actor ? "" : ", no people"}.`, image_url: base, end_image_url: run.eventImageUrl,
      resolution: VIDEO.resolution, duration: VIDEO.duration, prompt_expansion_mode: "disabled",
    } }), save),
    makeSafeVideo(run, sc, ctx, save),
  ]);
  run.eventVideoUrl = evVid.data.video.url;
  save(run);
  await compose(run, save);
  run.status = "done";
  run.totalCost = run.steps.reduce((a, s) => a + (s.cost || 0), 0);
  run.totalMs = Date.now() - run.startedAt;
  save(run);
  return run;
}

// Önlemle videosu. Senaryoda safeEnd varsa önce son kareyi üretir; böylece kamera ve oda sabit kalır.
export async function makeSafeVideo(run, sc, ctx, save) {
  if (sc.safeEnd && !run.safeEndImageUrl) {
    const e = await step(run, "Önlemli son kare", MODELS.edit, COST.edit, () => fal.subscribe(MODELS.edit, { input: {
      image_urls: [run.fixImageUrl], output_format: "jpeg", thinking_level: "minimal",
      prompt: `Show this exact scene: ${sc.safeEnd}. Keep the room, camera angle and safety measures identical.${ctx}${sc.safety || NO_PEOPLE}`,
    } }), save);
    run.safeEndImageUrl = e.data.images[0].url; save(run);
  }
  const d = await step(run, run.safeEndImageUrl ? "Önlemle videosu (ilk + son kare)" : "Önlemle videosu", MODELS.video, COST.video, () => fal.subscribe(MODELS.video, { input: {
    prompt: `${sc.safeMotion}. Static camera, the camera does not move. Realistic${sc.actor ? "" : ", no people"}.`,
    image_url: run.fixImageUrl, ...(run.safeEndImageUrl ? { end_image_url: run.safeEndImageUrl } : {}),
    resolution: VIDEO.resolution, duration: VIDEO.duration, prompt_expansion_mode: "disabled",
  } }), save);
  run.safeVideoUrl = d.data.video.url; save(run);
  return d;
}

// VLM sadece üretileni anlatır (3 görseli karşılaştırır)
export async function describe(run, sc, save) {
  const v = await step(run, "Sahneyi anlat", `${MODELS.vlm} · ${MODELS.vlmModel}`, COST.vlm, () => fal.subscribe(MODELS.vlm, { input: {
    model: MODELS.vlmModel, temperature: 0.2,
    image_urls: [run.imageUrl, run.eventImageUrl, run.fixImageUrl],
    system_prompt: "Sen bir iş sağlığı ve güvenliği uzmanısın. Sadece geçerli JSON döndür, markdown kullanma.",
    prompt: `1. görsel: mevcut durum. 2. görsel: aynı yerde "${sc.label}" anının simülasyonu${sc.actor ? " (görseldeki çocuk kurgusaldır)" : ""}. 3. görsel: önlem alınmış hali.
2. görselde gerçekten olan bozulmaları ve 3. görselde görünen önlemleri karşılaştırarak en önemli en fazla 3 riski yaz. Görsellerde olmayan bir şey uydurma. Sadece "${sc.label}" senaryosuyla ilgili riskleri yaz. ${sc.vlmHint || ""}
Şema: {"title":"rapor başlığı (Türkçe, kısa)","score":0-100 güvenlik skoru,"hazards":[{"title":"kısa başlık","severity":"kritik"|"orta"|"düşük","why":"ne oldu, neden (1 cümle)","fix":"somut önlem (1 cümle)","object_en":"1. görselde (mevcut durumda) zaten görünen riskli nesne, 1-2 kelimelik basit ve yaygın İngilizce isim, ör. scaffolding, brick pallet, cable"}],"narration_event":"olay videosu için en fazla 14 kelimelik sakin Türkçe cümle","narration_fix":"önlem videosu için en fazla 14 kelimelik Türkçe cümle"}`,
  } }), save);
  Object.assign(run, parseJSON(v.data.output));
  save(run);
}

// SAM işaretleme + iki Türkçe anlatım (paralel) → ffmpeg ile tek rapor videosu
export async function compose(run, save) {
  const tts = (text, emotion) => fal.subscribe(MODELS.tts, { input: {
    prompt: text, output_format: "url", language_boost: "Turkish",
    voice_setting: { voice_id: "Calm_Woman", speed: 1.05, emotion },
  } });
  const [, ttsEv, ttsFix] = await Promise.all([
    markRisk(run, save).catch(() => null),
    step(run, "Anlatım: olay", MODELS.tts, () => COST.tts(run.narration_event.length), () => tts(run.narration_event, "fearful"), save),
    step(run, "Anlatım: önlem", MODELS.tts, () => COST.tts(run.narration_fix.length), () => tts(run.narration_fix, "neutral"), save),
  ]);
  run.narrationEventUrl = ttsEv.data.audio.url;
  run.narrationFixUrl = ttsFix.data.audio.url;
  save(run);
  const D = VIDEO.seconds * 1000;
  const rep = await step(run, "Rapor videosu (montaj)", MODELS.compose, COST.compose, () => fal.subscribe(MODELS.compose, { input: { tracks: [
    { id: "v", type: "video", keyframes: [
      { timestamp: 0, duration: D, url: run.eventVideoUrl },
      { timestamp: D, duration: D, url: run.safeVideoUrl },
    ] },
    { id: "a1", type: "audio", keyframes: [{ timestamp: 300, duration: Math.min(ttsEv.data.duration_ms, D - 300), url: run.narrationEventUrl }] },
    { id: "a2", type: "audio", keyframes: [{ timestamp: D + 300, duration: Math.min(ttsFix.data.duration_ms, D - 300), url: run.narrationFixUrl }] },
  ] } }), save);
  run.reportVideoUrl = rep.data.video_url;
  save(run);
}
