# Görev YK — Yokuşlu semt: Beyoğlu/Cihangir/Galata eğimi ve merdivenli sokaklar

Çalışma klasörü ve dal: `.claude/worktrees/w29-yokus`, dal `w29-yokus`. Oyun `istanbul-mafia/` altında.
Önce oku: `CLAUDE.md` (altın kural 3), `BEYIN.md`, `docs/PLAN-3.1.md`, `docs/ekip/S4-sehir.md` (iş 2 — neden yapılmadı), `docs/ekip/S3-sehir.md`.

## Neden
Sahip: "Bayırlar, yokuşlar, dar ve geniş sokaklar" (3.0 isteği; 3.1'de "vermiş olduğum tüm işleri yapmaya devam et"). Şehir zemini bugün tek düz düzlem (y = 0); Ş4 ekibi bu yüzden başlayamadı.

## Kapsam (bilerek dar)
Tüm şehri değil, **tek semt**: Galata Kulesi çevresi → Cihangir → Karaköy kıyısına inen bölge (kıyı y = 0, tepe ≈ 25–35 m). Diğer semtler düz kalır; geçişler yumuşak.

## İşler
1. **Yükseklik alanı.** `groundY(x, z)` tek kaynak: düz semtlerde 0, bu semtte pürüzsüz tepe (sokak eğimi ≤ %18, ana yollar ≤ %10). Fizik zemini, araç tekerleri, yaya ve oyuncu ayağı, navgrid, sokak eşyası, bina tabanları, trafik ve kanun araçları bunu kullanır. Bina tabanı eğimde gömülü kaide (yokuş tarafında bodrum duvarı) — havada bina yok.
2. **Yokuş sokakları.** Bölgedeki yollar eğimli yüzey olarak çizilir (şerit/kaldırım çizgileri yüzeye oturur). Araç yokuşta gerçekçi: çıkarken yavaşlar, inerken hızlanır, fren tutar, park eden araç kaymaz.
3. **Merdivenli sokaklar.** En az 2 merdivenli sokak (Kamondo benzeri, kurgusal ad): yaya ve oyuncu çıkar/iner, araç giremez (baba/korkuluk), navgrid'de yalnız yaya.
4. **Doğrulama.** Testte: oyuncu tepeye yürür ve iner; araç tepeye çıkar ve iner (havaya kalkma, gömülme yok — teker-zemin farkı ≤ 5 cm); yayalar ve trafik bölgede takılmadan döner; görev noktaları ve simgeler (Galata Kulesi) zemine oturuyor. Kare: yokuş sokağı, merdivenli sokak, Galata'ya tırmanış (quality high).

## Sahiplik
- Sahip: `terrain.js` / yeni `ground.js`, `map.js`/`city.js` içinde yükseklik kullanımı, `navgrid.js`, `streetprops.js` y konumu, araç/yaya/oyuncu zemin sorgusu (küçük `[YK]` kancaları).
- Dikkat: son düzeltme ekibi aynı anda villa, helikopter, iç mekân, Kız Kulesi/Galata balkonu, dağ, tekne ve deniz trafiğinde çalışıyor — o dosyalara dokunma; Galata Kulesi yalnız taban yüksekliği kadar.

## Test, teslim, rapor
- Aynı anda tek tarayıcı. Sonda birer kez: smoke, collision, bridge, story, story2, drivefeel, arfeel, mountain, landmark, sehir1, s4, law, freeze (FZ=crash ve wanted), yeni yokuş testi.
- Ölçüm kaldırmazsa (FPS, fizik, navgrid) sayıyla dur ve raporla; yarım eğim bırakma — ya bölge tam çalışır ya düz kalır.
- İlk 15 dakikada ilk commit; her iş bitince commit; push yok; kota kesilirse "ARA:" commit'i. Commit sonu iki satır.
- Bütçe ~230 araç çağrısı. Kareler `docs/galeri/yk-*` (≤ 200 KB). Rapor: iş başına durum, ölçüm, kanıt, doğrulayamadıkların.
