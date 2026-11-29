# Görev VL — Villa korumaları her zaman orada, balkondan düşme hasarı, tekne/gemi yansıması

Çalışma klasörü ve dal: `.claude/worktrees/w26-villa`, dal `w26-villa`. Oyun `istanbul-mafia/` altında.
Önce oku: `CLAUDE.md`, `BEYIN.md`, `docs/PLAN-3.1.md`, `docs/ekip/V3-villa.md`, `docs/ekip/D-deniz-arac.md` (D1 — kanıtlanamadı).

## Neden (sahibin sözleri, 3.0.0)
- "Adamlarım villaya gittiğimde bazen olmuyor; adamlarım her zaman villada olmalı."
- "Villamın balkonundan aşağı atladığımda doğrudan ölüyorum. Sadece binaların, evlerin çatısından atladığımda ölme olsun; balkondan düştüğümde/atladığımda değil."
- "Tekne, gemi yansımaları hâlâ devam ediyor."

## İşler
1. **Korumalar her zaman.** Hangi durumda yoklar: bul (oyuncu uzaktayken despawn? NPC bütçesi/hücre sınırı? kayıttan yüklemede? ölüp yenilenmeme? görev/aranma sırasında kaldırılma?). Kabul: test — 10 farklı senaryoda (uzaktan dönüş, kayıt yükleme, 3★ aranma sonrası, gece, koruma ölümünden 3 dk sonra, ışınlanma) villaya varınca 4–6 koruma yerinde.
2. **Düşme hasarı.** Hasar yüksekliğe göre eğri: ≤ 4 m hasarsız, 4–8 m hafif (yuvarlanma/sendeleme), 8–15 m ağır hasar, ≥ ~15 m (çok katlı çatı) ölüm; suya düşüş ayrı. Villa balkonu/terası (~4–8 m) asla öldürmez. Neden şimdi öldürüyor: ölç (düşme hızı? çarpışma kutusuna takılıp aniden durma? zemin yüksekliği hatalı?). Kabul: test — villa balkonu ve terasından atlayış: canlı; 5 katlı çatıdan: ölüm.
3. **Tekne/gemi yansıması.** 3.0'da düşük kalitede görülemedi. Bu kez `quality: high` (ve orta) ile, gerçek oyun kamerasından, marinada ve Boğaz'da 4 tekne tipi + kargo gemisi, gündüz ve gece, sakin ve dalgalı kare al. Şüpheliler: su yansıma kamerasının (Reflector/planar) kırpma düzlemi yok → gövdenin ters görüntüsü su üstünde/gövdenin içinde; yansımaya tekne gövdesinin su altındaki kısmı giriyor; su yüzeyi tekne içinden görünüyor (derinlik/sıralama); saydam cam/jelkot malzemesi. Kanıtla (kare + hangi ayarda), düzelt, aynı karelerle göster. Gerekirse tekne gövdesinin içine su maskesi.

## Sahiplik
- Sahip: villa koruma YZ'si (`npc.js` `[V3]`/`[VL]` kancaları, villa dosyaları), düşme hasarı (`player.js` içinde `[VL]` etiketli), su yansıması ve tekne malzemeleri (`water`, `ships*.js`, `boats.js` görsel kısmı).
- Dokunma: araç fiziği, uçuş, şehir yapıları.

## Test, teslim, rapor
- Aynı anda tek tarayıcı. Sonda birer kez: smoke, villa, v3, villaenter, sea, character, freeze (FZ=crash), yeni testler.
- İlk 15 dakikada ilk commit; her iş bitince commit; push yok; kota kesilirse "ARA:" commit'i. Commit sonu iki satır.
- Bütçe ~200 araç çağrısı. Kareler `docs/galeri/vl-*` (≤ 200 KB). Rapor: iş başına durum, ölçüm, kanıt, doğrulayamadıkların.
