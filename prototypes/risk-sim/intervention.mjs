// Müdahale senaryoları: kaza tam yaşanacakken kurgusal bir öğretmen çocuğu durdurur, kameraya dönüp uyarır ve çözümü söyler.
// Ortam gerçek bir fotoğraf; çocuk ve öğretmen AI ile üretilmiş kurgusal karakterler. Kaza hiçbir zaman gösterilmez.
//
//  gerçek ortam
//  → Nano Banana: kurgusal çocuğu ekle (A)
//    ├─ Nano Banana: müdahale anı — öğretmen son anda tutuyor (B)        ┐ paralel
//    └─ Nano Banana: önlem alınmış ortam, çocuk aynı yerde (F)           ┘
//    ├─ Nano Banana: öğretmen diz çöküp kameraya konuşuyor (T, B'den)    ┐ paralel
//    └─ Nano Banana: önlemli son kare, çocuk güvenle oynuyor (S, F'den)  ┘
//  → VLM: üç görseli karşılaştırıp risk listesi + öğretmenin uyarı cümlesi
//  → MiniMax TTS: öğretmenin sesi + çözüm anlatımı
//    ├─ H3 Max: A → B  (müdahale videosu)                                ┐
//    ├─ H3 Max: T + öğretmenin sesi (dudak senkronu)                     │ paralel
//    ├─ H3 Max: F → S  (çözüm videosu)                                   │
//    └─ SAM 3: riskli nesne                                              ┘
//  → ffmpeg compose: müdahale → uyarı → çözüm
import { fal } from "@fal-ai/client";
import { MODELS, COST, VIDEO, step, parseJSON, markRisk } from "./pipeline.mjs";

const PEOPLE = " Photorealistic, same camera angle, same framing, same lighting as the input photo. The child and the teacher are fictional, AI-generated people. No injury, no blood, no crying.";
const CAM = " Static camera, the camera does not move. Realistic.";
// Konuşma karesi için kamera yakınlaşır (yakın plan); kimlik ve mekân korunur
const CLOSE = " Medium close-up shot from a new, closer camera angle at the teacher's eye level: the teacher fills the center of the frame from the waist up, her face clearly visible, same face, hair and clothes as in the input image, the same classroom in the softly blurred background. Photorealistic. The child and the teacher are fictional, AI-generated people. No injury, no crying.";

export const INTERVENTIONS = {
  kose: {
    label: "Müdahale: masa köşesi",
    actor: "Add one fictional, AI-generated child of about 4 years old, running happily across the room toward the sharp corner of the nearest wooden table. Natural pose, realistic lighting and shadows matching the room",
    intervene: "a fictional kindergarten teacher, a woman in her thirties in a cardigan, has just rushed in from the side and caught the child by the shoulders a split second before the child, who tripped, would hit the sharp corner of the wooden table. The child is safe and only surprised",
    interveneMotion: "The child runs and trips toward the sharp corner of the wooden table. At first no adult is visible; only in the last two seconds a teacher rushes in from the right edge of the frame and catches the child by the shoulders just before the corner. The child is safe",
    talk: "the same teacher kneels next to the child beside the table, one hand gently on the child's shoulder, the other pointing at the sharp table corner of the wooden table, looking straight into the camera with a calm, serious expression, mouth slightly open as if speaking",
    talkMotion: "The teacher looks at the camera and speaks calmly, pointing at the table corner, with natural lip movement and small gestures; the child stands next to her",
    measures: "soft rounded rubber corner guards on every table corner and a foam play mat on the floor in the running area; keep the child in the same place",
    safeEnd: "the same child is now playing happily on the foam play mat next to the table with the rubber corner guards",
    safeMotion: "The child runs, bumps lightly into the rubber corner guard, laughs and keeps playing on the foam mat",
    vlmHint: "Asıl risk sivri masa köşeleridir; ilk risk bu olsun ve object_en değeri 'table' olsun. Öğretmen çocuğu son anda durdurdu, kaza olmadı. teacher_line sadece masa köşesi ve düşme güvenliği hakkında olsun.",
  },
  priz: {
    label: "Müdahale: priz",
    actor: "In the foreground close to the camera, add a realistic white wall power outlet low on the side panel of the nearest cabinet or wall at the bottom-left of the frame, about 30 cm above the floor. Add one fictional, AI-generated toddler of about 2 years old crawling on the floor in the foreground right next to it, large in the frame, reaching out with one finger toward the outlet",
    intervene: "a fictional kindergarten teacher, a woman in her thirties in a beige cardigan, has just knelt down in the foreground and gently holds the toddler's hand back a few centimeters before the finger reaches the power outlet. Both are large and close to the camera. The toddler is safe",
    interveneMotion: "The toddler crawls to the wall outlet and slowly reaches a finger toward it. At first no adult is visible; only in the last two seconds a teacher rushes in from the edge of the frame, kneels and gently pulls the toddler's hand back just in time",
    talk: "the same teacher kneels next to the toddler by the wall, holding the toddler gently, pointing at the power outlet with her other hand, looking straight at the camera with a calm, serious expression, mouth slightly open as if speaking",
    talkMotion: "The teacher looks at the camera and speaks calmly, pointing at the power outlet, with natural lip movement and small gestures; the toddler sits beside her",
    measures: "a white child-proof safety cap plugged into the power outlet, cables tidied behind furniture; keep the toddler in the same place",
    safeEnd: "the same toddler is now sitting on the floor near the capped outlet, happily playing with soft colorful blocks",
    safeMotion: "The toddler touches the plastic safety cap on the outlet, loses interest and turns to play with soft blocks",
    vlmHint: "Asıl risk alçaktaki açık prizdir; ilk risk bu olsun ve object_en değeri 'power outlet' olsun. Öğretmen çocuğu son anda durdurdu, kaza olmadı. teacher_line ve narration_fix sadece priz güvenliği hakkında olsun (priz kapağı, kabloları toplamak, çocuğu prizden uzak tutmak); masa köşesinden bahsetme.",
  },
};

const edit = (url, prompt) => fal.subscribe(MODELS.edit, { input: { image_urls: [url], output_format: "jpeg", thinking_level: "minimal", prompt } });
const video = (input) => fal.subscribe(MODELS.video, { input: { resolution: VIDEO.resolution, prompt_expansion_mode: "disabled", ...input } });
const tts = (text, emotion, voice = "Calm_Woman") => fal.subscribe(MODELS.tts, { input: {
  prompt: text, output_format: "url", language_boost: "Turkish", voice_setting: { voice_id: voice, speed: 1.0, emotion },
} });

export async function runIntervention(run, save) {
  const sc = INTERVENTIONS[run.scenario];
  const ctx = run.context ? ` Context: ${run.context}.` : "";

  // 1) Kurgusal çocuk
  if (!run.startImageUrl) {
  const A = await step(run, "Kurgusal çocuğu ekle", MODELS.edit, COST.edit, () => edit(run.imageUrl, `${sc.actor}.${ctx}${PEOPLE}`), save);
  run.startImageUrl = A.data.images[0].url; save(run);
  }

  // 2) Müdahale anı ve önlemli ortam
  if (!run.eventImageUrl || !run.fixImageUrl) {
  const [B, F] = await Promise.all([
    step(run, "Müdahale anı", MODELS.edit, COST.edit, () => edit(run.startImageUrl, `Show this exact scene: ${sc.intervene}.${ctx}${PEOPLE}`), save),
    step(run, "Önlem alınmış ortam", MODELS.edit, COST.edit, () => edit(run.startImageUrl, `Show this exact scene made safe: ${sc.measures}. Make the safety measures clearly visible. Keep everything else identical. No signs, no text.${ctx}${PEOPLE}`), save),
  ]);
  run.eventImageUrl = B.data.images[0].url; run.fixImageUrl = F.data.images[0].url; save(run);
  }

  // 3) Öğretmenin konuşma karesi ve önlemli son kare
  const [T, S] = await Promise.all([
    run.talkImageUrl ? null : step(run, "Öğretmen kameraya dönüyor (yakın plan)", MODELS.edit, COST.edit, () => edit(run.eventImageUrl, `${sc.talk}.${ctx}${CLOSE}`), save),
    run.safeEndImageUrl ? null : step(run, "Önlemli son kare", MODELS.edit, COST.edit, () => edit(run.fixImageUrl, `Show this exact scene a moment later: ${sc.safeEnd}. Keep the room, camera angle and safety measures identical.${ctx}${PEOPLE}`), save),
  ]);
  if (T) run.talkImageUrl = T.data.images[0].url;
  if (S) run.safeEndImageUrl = S.data.images[0].url;
  save(run);

  // 4) VLM: risk listesi + öğretmenin uyarı cümlesi (sadece üretilen görsellerden)
  if (!run.teacher_line) {
  const v = await step(run, "Sahneyi anlat", `${MODELS.vlm} · ${MODELS.vlmModel}`, COST.vlm, () => fal.subscribe(MODELS.vlm, { input: {
    model: MODELS.vlmModel, temperature: 0.2,
    image_urls: [run.imageUrl, run.eventImageUrl, run.fixImageUrl],
    system_prompt: "Sen bir çocuk güvenliği uzmanısın. Sadece geçerli JSON döndür, markdown kullanma.",
    prompt: `1. görsel: gerçek kreş ortamı. 2. görsel: kurgusal bir çocuğun kazaya çok yaklaştığı ve kurgusal bir öğretmenin son anda durdurduğu an. 3. görsel: önlem alınmış hali.
En önemli en fazla 3 riski yaz, görsellerde olmayan bir şey uydurma. ${sc.vlmHint}
Şema: {"title":"rapor başlığı (Türkçe, kısa)","score":0-100 güvenlik skoru,"hazards":[{"title":"kısa başlık","severity":"kritik"|"orta"|"düşük","why":"ne olabilirdi (1 cümle)","fix":"somut önlem (1 cümle)","object_en":"1. görselde görünen riskli nesne, 1-2 kelimelik basit İngilizce isim"}],"narration_event":"müdahale videosu için en fazla 10 kelimelik gerilimli ama sakin Türkçe anlatıcı cümlesi","teacher_line":"öğretmenin kameraya söylediği uyarı ve çözüm, sıcak ve net, en fazla 22 kelime, ör. 'Bir saniyede olabilirdi. Masa köşelerine koruyucu takın, oyun alanına yumuşak minder serin.'","narration_fix":"çözüm videosu için en fazla 12 kelimelik Türkçe cümle"}`,
  } }), save);
  Object.assign(run, parseJSON(v.data.output)); save(run);
  }

  // 5) Sesler: öğretmen (dudak senkronu için) + anlatıcı
  const [tTeacher, tEvent, tFix] = await Promise.all([
    step(run, "Öğretmenin sesi", MODELS.tts, () => COST.tts(run.teacher_line.length), () => tts(run.teacher_line, "neutral", "Calm_Woman"), save),
    step(run, "Anlatım: müdahale", MODELS.tts, () => COST.tts(run.narration_event.length), () => tts(run.narration_event, "fearful", "Wise_Woman"), save),
    step(run, "Anlatım: çözüm", MODELS.tts, () => COST.tts(run.narration_fix.length), () => tts(run.narration_fix, "happy", "Wise_Woman"), save),
  ]);
  run.teacherAudioUrl = tTeacher.data.audio.url;
  run.narrationEventUrl = tEvent.data.audio.url;
  run.narrationFixUrl = tFix.data.audio.url;
  const talkSec = Math.min(12, Math.max(3, Math.ceil(tTeacher.data.duration_ms / 1000) + 0.5));
  run.talkSeconds = talkSec; save(run);

  // 6) Üç video + işaretleme (paralel)
  const [V1, V2, V3] = await Promise.all([
    run.eventVideoUrl ? null : step(run, "Müdahale videosu (ilk + son kare)", MODELS.video, COST.video, () => video({ prompt: `${sc.interveneMotion}.${CAM}`, image_url: run.startImageUrl, end_image_url: run.eventImageUrl, duration: VIDEO.duration }), save),
    run.talkVideoUrl ? null : step(run, "Uyarı videosu (dudak senkronu)", MODELS.video, 0.0375 * talkSec, () => video({ prompt: `${sc.talkMotion}.${CAM}`, image_url: run.talkImageUrl, target_audio_url: run.teacherAudioUrl, duration: talkSec }), save),
    run.safeVideoUrl ? null : step(run, "Çözüm videosu (ilk + son kare)", MODELS.video, COST.video, () => video({ prompt: `${sc.safeMotion}.${CAM}`, image_url: run.fixImageUrl, end_image_url: run.safeEndImageUrl, duration: VIDEO.duration }), save),
    run.maskUrls ? null : markRisk(run, save).catch(() => null),
  ]);
  if (V1) run.eventVideoUrl = V1.data.video.url;
  if (V2) run.talkVideoUrl = V2.data.video.url;
  if (V3) run.safeVideoUrl = V3.data.video.url;
  save(run);

  // 7) Montaj: müdahale → uyarı (videonun kendi sesiyle) → çözüm
  const D = VIDEO.seconds * 1000, T2 = talkSec * 1000;
  const rep = await step(run, "Rapor videosu (montaj)", MODELS.compose, COST.compose, () => fal.subscribe(MODELS.compose, { input: { tracks: [
    { id: "v", type: "video", keyframes: [
      { timestamp: 0, duration: D, url: run.eventVideoUrl },
      { timestamp: D, duration: T2, url: run.talkVideoUrl },
      { timestamp: D + T2, duration: D, url: run.safeVideoUrl },
    ] },
    { id: "a1", type: "audio", keyframes: [{ timestamp: 200, duration: Math.min(tEvent.data.duration_ms, D - 200), url: run.narrationEventUrl }] },
    { id: "a2", type: "audio", keyframes: [{ timestamp: D, duration: Math.min(tTeacher.data.duration_ms, T2), url: run.teacherAudioUrl }] },
    { id: "a3", type: "audio", keyframes: [{ timestamp: D + T2 + 300, duration: Math.min(tFix.data.duration_ms, D - 300), url: run.narrationFixUrl }] },
  ] } }), save);
  run.reportVideoUrl = rep.data.video_url;
  run.status = "done";
  run.totalCost = run.steps.reduce((a, s) => a + (s.cost || 0), 0);
  run.totalMs = Date.now() - run.startedAt;
  save(run);
  return run;
}
