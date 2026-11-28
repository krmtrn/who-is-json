# Ortam risk analizi (prototip)

> **Bu klasör hakkında:** Hackathon sırasında ayrı geliştirilmiş, bağımsız çalışan bir Node.js prototipi. Monorepo'nun npm workspace'lerinin (`apps/*`, `packages/*`) dışında durur; turbo, `npm run check` ve CI'yı etkilemez.
> Repo kuralına göre fal çağrıları `apps/api` (FastAPI) içinde olmalı. Bu prototip referans olarak burada duruyor; ürüne taşınırken zincir (`pipeline.mjs`, `intervention.mjs`) `apps/api/app/integrations/fal/` altına Python olarak aktarılmalı ve çıktılar Supabase Storage'a kaydedilmeli.

Bir şantiye (veya herhangi bir ortam) fotoğrafı yükle. Olay anı (deprem, fırtına, yangın) ve önlem alınmış hali **üretken modellerle simüle edilir**. Sonuç, Türkçe seslendirilmiş tek bir rapor videosu olarak gelir.

## Üret, sonra anlat

Riskleri bir dil modeli tahmin etmiyor. Generative model olayı **simüle ediyor**, küçük bir VLM ise sadece üretilen görselleri karşılaştırıp anlatıyor.

```
fotoğraf
  ├─ Nano Banana 2.1 Edit → olay anı görseli          ┐ paralel
  └─ Nano Banana 2.1 Edit → önlem alınmış görsel      ┘
  → Gemini 2.5 Flash (3 görseli karşılaştırır) → risk listesi + anlatım metni
  ├─ H3 Max (ilk kare: fotoğraf, son kare: olay)      → olay videosu       ┐
  ├─ H3 Max (önlemli görselden)                       → önlemle videosu    │ paralel
  ├─ SAM 3                                            → riskli nesne maskesi│
  └─ MiniMax Speech 2.8 Turbo × 2                     → Türkçe anlatım     ┘
  → ffmpeg compose → seslendirilmiş rapor videosu (10 sn)
```

| Adım | Model | Neden | Maliyet |
|---|---|---|---|
| Olay ve önlem görseli | `google/nano-banana-2.1/edit` | Aynı açı ve ışıkta gerçekçi düzenleme; riskleri görsel olarak simüle ediyor | ~$0.04 × 2 (token bazlı, tahmini) |
| Sahneyi anlatma | `openrouter/router/vision` (Gemini 2.5 Flash) | Sadece üretileni anlatıyor, risk uydurmuyor | ~$0.002 |
| Olay videosu | `minimax/h3-max/image-to-video` (ilk + son kare, 768p, 5 sn) | Son kare olay görseli olduğu için hareket kontrollü | ~$0.19 |
| Önlemle videosu | `minimax/h3-max/image-to-video` | | ~$0.19 |
| Riskli nesne | `fal-ai/sam-3/image` | Nesnenin tüm örneklerini maskeliyor; arayüz kırmızı bindiriyor | ~$0.005 |
| Anlatım | `fal-ai/minimax/speech-2.8-turbo` | Türkçe, hızlı, ucuz | ~$0.004 × 2 |
| Montaj | `fal-ai/ffmpeg-api/compose` | Videolar ve sesler tek dosyada | ~$0.002 |

Bir simülasyon yaklaşık **45 saniye** sürüyor ve **~$0.48** tutuyor. Her sonuç `cache2/` klasörüne kaydedilir, tekrar açmak bedavadır.

## Çocuk kazası senaryosu (kurgusal çocuk)

Gerçek bir ortam fotoğrafına (ör. boş bir anaokulu sınıfı) **AI ile üretilmiş kurgusal bir çocuk** eklenir. Gerçek çocukların görüntüsü kullanılmaz.

```
gerçek sınıf → kurgusal çocuk ekle → olay anı (sivri köşeye doğru düşüş, çarpmadan önce)
                                   → önlem alınmış hali (köşe koruyucu + köpük minder) → önlemli son kare (çocuk minderde, gülümsüyor)
→ iki video (ikisi de ilk + son kareyle kilitli, sabit kamera) → anlatım → rapor videosu
```

Video çarpmadan hemen önce biter, yaralanma gösterilmez. Bu senaryoda bir simülasyon ~70 saniye sürüyor ve ~$0.55 tutuyor.

Kayıtlı bir çalıştırmada sadece bazı adımları yeniden yapmak için:
- `node renarrate.mjs cocuk`: anlatım, işaretleme ve montaj (~$0.02)
- `node resafe.mjs cocuk`: önlemle videosu ve montaj (~$0.25)

## Müdahale senaryoları: kaza olmadan durdur, uyar, çözüm söyle

`intervention.mjs`: Kaza tam yaşanacakken kurgusal bir öğretmen çocuğu durdurur, yakın planda kameraya dönüp uyarır ve çözümü söyler. Kaza hiçbir zaman gösterilmez. İki senaryo var: **masa köşesi** (`kose`) ve **priz** (`priz`).

```
gerçek sınıf → kurgusal çocuk → müdahale anı (öğretmen son anda tutuyor) + önlemli ortam
→ yakın plan uyarı karesi + önlemli son kare → VLM: riskler + öğretmenin cümlesi
→ TTS (öğretmen + anlatıcı) → H3 Max × 3: müdahale (ilk+son kare), uyarı (dudak senkronu), çözüm (ilk+son kare)
→ ffmpeg compose: müdahale → uyarı → çözüm (~20 sn)
```

Simülasyon başı ~$0.96 tutuyor (5 görsel, 3 video) ve tek başına çalışırken ~1,5-3 dakika sürüyor. Zincir yeniden başlatılabilir: var olan çıktılar atlanır. Sadece bazı adımları yenilemek için:

```bash
node redo.mjs <runId> talkImageUrl talkVideoUrl eventVideoUrl
```

## Çalıştırma

```bash
cd prototypes/risk-sim
npm install
cp .env.example .env   # sonra FAL_KEY değerini doldur
npm start
```

Ardından http://localhost:3000 adresini aç.

Sunucu çalışırken komut satırından da deneyebilirsin:

```bash
node run-sample.mjs santiye-tayvan.jpg deprem
```

## Örnek görseller

`samples/` klasöründeki fotoğraflar Wikimedia Commons'tan alındı ve CC BY 2.0 lisanslı. Kaynak bağlantıları `samples/sources.json` dosyasında.

## Not

Videolar temsili canlandırmadır, mühendislik hesabı değildir. API anahtarı yalnızca sunucuda kullanılır.
