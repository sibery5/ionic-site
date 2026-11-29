# Görev UÇ — Helikopter ve savaş uçağı kullanımı (açık dünya aksiyon oyunlarının alışılmış düzeni), silah nişangâhları

Çalışma klasörü ve dal: `.claude/worktrees/w24-ucus`, dal `w24-ucus`. Oyun `istanbul-mafia/` altında.
Önce oku: `CLAUDE.md`, `BEYIN.md` (tamamı), `docs/PLAN-3.1.md`, `docs/ekip/B-beden.md` (reticle), helikopter/uçak kodu (ara: `heli`, `jet`, `plane`, `flight`).

## Neden (sahibin sözleri, 3.0.0)
- "Helikopter, savaş uçağı kullanımı aşırı zor; hele ki F-16 kullanmasını GTA 5'teki gibi istiyorum, helikopterde de aynı şekilde."
  (Kurgusal ad kullan; oyunun kendisini değil, o türün tanıdık kontrol hissini hedefle.)
- "Silah nişangâhlarını düzelt, tasarımlarını iyi yap; çok saçma duruyor, ateş ederken anlaşılmıyor."

## İşler
1. **Savaş uçağı.** Tür standardı: W/S gaz (S düşük hızda fren/geri itiş yok), A/D yalpa (roll), fare ya da Num tuşları yunuslama, Q/E dümen (yaw), boşta kendiliğinden düz uçuşa yavaş toparlanma (yardımlı mod, ayarlarda kapatılabilir), stall yalnız çok yavaşta ve yumuşak. Pistten kalkış: gaz → ~180 km/s'te burun kalkar; iniş takımı (G), iniş mümkün. Kamera arkadan, hızla hafif uzaklaşır, dönüşte gecikmeli takip (sarsıntısız). Silahlar: top (sol tık) ve güdümlü füze (sağ tık, kilitlenme göstergesi).
   Kabul (test): kalkış ≤ 25 sn, 360° dönüş tuşla ≤ 12 sn, tuş bırakılınca 5 sn içinde düz uçuş, kontrolsüz düşme yok, iniş ve durma mümkün.
2. **Helikopter.** W/S eğilme ileri/geri (hız), A/D yan kayma ya da yalpa, fare/Q-E dönüş, Shift/Ctrl (ya da Space/Ctrl) yükselme/alçalma; tuş bırakılınca kendini dengeler ve havada asılı kalır. Yere iniş yumuşak. Kabul: kalkış-asılı kalma-ileri uçuş-dönüş-iniş senaryosu test ile, devrilme yok.
3. **Ekran yardımları.** Uçarken irtifa, hız, ufuk çizgisi (sade HUD), ilk binişte kısa kontrol ipucu (Türkçe).
4. **Nişangâhlar.** Silaha göre (tabanca, tüfek, pompalı, keskin nişancı, araç/uçak silahı) okunaklı, ince ve kontrastlı tasarım: dış hat gölgeli, yayılma ile açılan çizgiler, isabette X işareti (hitmarker), öldürmede kırmızı, hedef üzerinde renk değişimi; keskin nişancı dürbünü ayrı. Arka plan aydınlık/karanlık her yerde görünür. Kare: gündüz/gece, 5 silah, ateş anında.

## Sahiplik
- Sahip: helikopter/uçak uçuş kodu ve kameraları, uçuş HUD'u, `src/ui/reticle.js`.
- Dokunma: `vehicles.js` kara aracı fiziği ve `engine.js` (AR ekibi), şehir, villa. Ortak dosyada zorunlu küçük kanca: `[UÇ]` etiketi.

## Test, teslim, rapor
- Aynı anda tek tarayıcı (`pgrep -f "play.js|atolye"` boşalana dek bekle; AR ekibi de koşuyor). Sonda birer kez: smoke, heli, xhair, combat, freeze (FZ=crash), yeni uçuş testleri.
- İlk 15 dakikada ilk commit; her iş bitince commit; push yok; kota kesilirse "ARA:" commit'i. Commit sonu iki satır.
- Bütçe ~200 araç çağrısı. Kareler `docs/galeri/uc-*` (≤ 200 KB). Rapor: iş başına durum, ölçüm, kanıt, doğrulayamadıkların.
