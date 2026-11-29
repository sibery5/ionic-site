# Görev Ş4 — Şehrin eksikleri: İstiklal/Taksim, Adalar, yokuşlar, Levent/Maslak, tabelalar, uçak çarpışması

Çalışma klasörü ve dal: `.claude/worktrees/w27-sehir`, dal `w27-sehir`. Oyun `istanbul-mafia/` altında.
Önce oku: `CLAUDE.md`, `BEYIN.md`, `docs/PLAN-3.1.md`, `docs/ekip/S3-sehir.md` (önceki tur ve yapılmayanlar), `docs/S3-sehir-olcum.md`, `docs/ekip/T-simgeler.md` (iş 6).

## Neden
Sahip: "Yapmadığın eksik görevleri, şehir mimarisi olan, vermiş olduğum tüm işleri yapmaya devam et." 3.0.0 raporunda açık kalanlar:

## İşler
1. **İstiklal Caddesi + Taksim Meydanı.** Yaya caddesi (araç yok), iki yanında 4–6 katlı tarihî cepheler, dükkânlar/kafeler, nostaljik tramvay (rayda gidip gelir), kalabalık yaya, Taksim meydanı ve anıt (kurgusal, saygılı), Tünel ucu.
2. **Yokuşlar.** Beyoğlu/Cihangir/Galata çevresinde gerçek eğimli sokaklar ve merdivenli sokaklar (`terrain.js` ile uyumlu; araç, yaya, navgrid, fizik birlikte — altın kural 3).
3. **Levent/Maslak gökdelenleri** ve Ataşehir kuleleri: cam cepheli, gerçek İstanbul siluetine sadık, kurgusal ad.
4. **Adalar.** Harita içinde (Marmara'da, z > 820 bölgesi) en az 2 ada: iskele, köşkler, faytonsuz/araçsız sokaklar, vapur hattı. Harita sınırına sığmıyorsa ölçeği küçült ama koy.
5. **Tabelalar.** Bar sokağındaki "KAFE" yazıları doğru (BAR, MEYHANE vb. kurgusal adlar); tüm dükkân tabelalarını gözden geçir.
6. **Havalimanı uçakları** çarpışmalı (park edenler zaten; hareket eden uçak oyuncu/araçla çarpışsın ya da durup beklesin).
7. **Akış (Ş0 devamı).** `src/world/stream.js` oyuna bağlanabilir mi: ölç; bağlanırsa dünyayı büyüt (önce 3×3 km), kare süresi ve bellek raporu. Kaldırmıyorsa sayıyla dur ve raporla.

## Sahiplik
- Sahip: `src/world/map.js`, `city.js`, `buildings.js` (YP birleştikten sonra), `navgrid.js`, `traffic*.js`, `terrain.js`, `streetprops.js`, `city_shops.js`, `airport.js`, `stream.js`, `landmarks/` içinde yalnız İstiklal/Taksim/Adalar.
- Dokunma: araç, uçuş, villa. Mevcut oyun yerleri korunur; görev testleri geçer.

## Test, teslim, rapor
- Aynı anda tek tarayıcı. Sonda birer kez: smoke, collision, bridge, story, story2, drivefeel, mountain, villa, sehir1, sehir3, sehir4, freeze (FZ=crash ve wanted).
- İlk 15 dakikada ilk commit; her iş bitince commit; push yok; kota kesilirse "ARA:" commit'i. Commit sonu iki satır.
- Bütçe ~250 araç çağrısı. Kareler `docs/galeri/s4-*` (≤ 200 KB). Rapor: iş başına durum, ölçüm, kanıt, doğrulayamadıkların.
