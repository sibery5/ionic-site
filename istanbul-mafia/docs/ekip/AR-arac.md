# Görev AR — Araç: eski motor sesi, direksiyonu tutan eller, fren/tutuş/geri vites, kapı açınca bozuk iç

Çalışma klasörü ve dal: `.claude/worktrees/w23-arac`, dal `w23-arac`. Oyun `istanbul-mafia/` altında.
Önce oku: `CLAUDE.md`, `BEYIN.md` (tamamı), `docs/PLAN-3.1.md`, önceki brifler `docs/ekip/D-deniz-arac.md` (D5–D7), `A2-arac-surus.md`, `B-beden.md` (seatDriver).

## Neden (sahibin sözleri, 3.0.0)
- "Bu sürümde araba vites değiştirme sesi aşırı kötü, önceki sürüm daha iyiydi. Önceki sürümdeki araç sesini istiyorum."
- "Karakter araca binince elleri teslim olmuş gibi gözüküyor; direksiyonu tutsun, çevirsin."
- "Frenleme sistemi aşırı kötü; yol ile araba tekeri uyumsuz, fren yok; geri gelirken yön değiştirme, durma aşırı kötü."
- "Araba kapısını açınca direkt iç kısım buglı gözüküyor, aracın iç sac kısmı gözüküyor. Bu tür hatalar istemiyorum. Araç mekaniklerini, 3B yapılarını dikkatlice düzelt."

## İşler
1. **Motor sesi 2.0.0'a dönsün.** 2.0.0 commit'i `f1c16cb`. `git diff f1c16cb HEAD -- src/core/sfx/engine.js` (ve ilgili `vehicles.js` ses kancaları). D7'nin vites "kesme"/turbo/egzoz patlaması eklemeleri sesi bozdu: 2.0.0 motor sentezine dön; egzoz alevi görseli kalabilir, patlama sesi yalnız spor araçta, çok kısık ve seyrek. Vites geçişinde ses kopmasın/çıtlamasın. Kanıt: aynı hızlanma senaryosunda 2.0.0 ve yeni sesin dalga çıktısı (OfflineAudioContext ya da kayıt) — tıkırtı/kopma yok.
2. **Eller direksiyonda.** `character.js` `seatDriver`: kollar havada ("teslim olmuş"). Eller direksiyon simidinin 10-2 konumunda (her araç modelinin direksiyon konumundan, kol IK ya da kemik açıları), direksiyon dönüş açısıyla eller ve simit birlikte döner; motosiklette gidona. Kare: sedan, SUV, otobüs, motosiklet — yandan ve içeriden, düz ve tam dönüşte.
3. **Fren, tutuş, geri vites.** Ölç (`drivefeel-steps.js` ve yenisi): 100→0 fren mesafesi 38–45 m ve fren pedalına basınca anında yavaşlama (gecikme ≤ 0,1 sn); ileri giderken S basılıyken önce fren, durunca geri vites; geri giderken direksiyon doğru yönde çevirir (gerçek araç gibi), geri hız ≤ 30 km/s; durunca araç kaymaz/sürünmez (bırakınca 2 sn içinde 0). Tekerler yola oturur: görsel tekerlek yüksekliği = süspansiyon, tekerler yolun içine gömülmez/havada değil (kare + sayı); tekerlek dönüşü araç hızıyla uyumlu. 60 km/s 90° viraj kaymasız. "Buz" hissi biter: yanal tutuş eğrisi, ABS, el freni.
4. **Kapı açınca iç.** Kapı açıldığında görünen iç sac/yüzler: büyük olasılıkla tek yüzlü malzeme (arka yüz çizilmiyor ya da iç yüz olmadan dış kabuk), kapı iç panelinin olmaması, z-fighting. Kapının iç paneli, koltuklar, gösterge, tavan döşemesi modellensin; malzemeler `side` doğru. `quality: high` ile 5 araç tipinde kapı açık 3 açıdan kare, ve araç içi kamera.
5. **Genel 3B denetim.** Her araç tipini atölyede (`scripts/atolye.js`) stüdyo ışığında 4 açıdan bak: delik, ters yüz, havada parça, gömülü teker. Bulduklarını düzelt.

## Sahiplik
- Sahip: `src/entities/vehicles.js`, araç modelleri, `src/core/sfx/engine.js`, `character.js` içinde yalnız `seatDriver`/sürücü pozu (`[AR]` etiketli), `carjack.js` kapı animasyonu.
- Dokunma: helikopter/uçak uçuşu ve nişangâh (UÇ ekibi), şehir, villa.

## Test, teslim, rapor
- Aynı anda tek tarayıcı (`pgrep -f "play.js|atolye"` boşalana dek bekle; UÇ ekibi de koşuyor). Sonda birer kez: smoke, drivefeel, seatlook, collision, bridge, mountain, freeze (FZ=crash), yeni testler.
- İlk 15 dakikada ilk commit; her iş bitince commit; push yok; kota kesilirse "ARA:" commit'i. Commit sonu iki satır (Co-Authored-By, Claude-Session; O-oynanis.md'deki gibi).
- Bütçe ~220 araç çağrısı. Kareler `docs/galeri/ar-*` (≤ 200 KB). Rapor: iş başına durum, ölçüm, kanıt, doğrulayamadıkların.
