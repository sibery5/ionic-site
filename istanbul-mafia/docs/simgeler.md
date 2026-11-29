# Simge yapılar — ölçüler, kaynaklar, oyundaki karşılıkları (T ekibi)

Arsalar: `src/world/landmarks/plots.js` (`LANDMARK_PLOTS`: id, x, z, yön, boyut, harita, not). Ş ekibi yeni haritada bu tabloyu
kullanabilir; `harita: true` girişler `map.js` LANDMARKS'a `[T]` kancasıyla uygulanır (en yakın boş şehir bloğu binasız kalır).

> **Doğrulama notu:** Bu oturumda ağ erişimi yoktu (wikipedia.org çözülemedi). Aşağıdaki ölçüler genel kaynaklardan bilinen
> değerlerdir; bağlantılar kaynağın kendisidir, bu turda yeniden açılıp doğrulanamadı. "?" işaretliler belirsizdir.

Ölçek: blok boyu gerçek yapıdan küçük olduğunda tüm yapı tek katsayı `k` ile küçültülür (oranlar korunur). Ş daha büyük arsa
verirse `k` kendiliğinden 0,8'e kadar büyür (yapı kodu blok ölçüsünden hesaplar).

| Yapı | Gerçek ölçü | Oyunda | Kaynak |
|---|---|---|---|
| Galata Kulesi | yükseklik 62,59 m (alemle 66,90 m), dış çap 16,45 m, iç çap 8,95 m, duvar 3,75 m; seyir balkonu ~51 m? | k = 1: çap 16,4 m, balkon tablası 47,1 m (main.js teras çarpışması değişmesin diye), külah tepesi 62,6 m, alem 66,9 m | [tr.wikipedia: Galata Kulesi](https://tr.wikipedia.org/wiki/Galata_Kulesi), [en.wikipedia: Galata Tower](https://en.wikipedia.org/wiki/Galata_Tower) |
| Kız Kulesi | kule ~23 m?; adacık ~ 30–40 m; bitişik iki katlı yapı | ada r 16 m (map.js ISLAND), kule kare gövde 7,4 m + sekizgen kat, külah tepesi 27 m | [tr.wikipedia: Kız Kulesi](https://tr.wikipedia.org/wiki/K%C4%B1z_Kulesi) |
| Sultanahmet Camii | harim 64 × 72 m, ana kubbe Ø 23,5 m, kubbe tepesi 43 m, 6 minare (4'ü 3 şerefeli, avlu köşesindeki 2'si 2 şerefeli), minare ~64 m, avlu harim büyüklüğünde | k = 0,75: harim 48 m, kubbe Ø 17,6 m, tepe ~32 m, minare 48 m; avlu batıda | [tr.wikipedia: Sultan Ahmed Camii](https://tr.wikipedia.org/wiki/Sultan_Ahmed_Camii) |
| Ayasofya | 82 × 73 m, ana kubbe Ø 31,87 m (K-G) / 30,86 m, kubbe tepesi 55,6 m, kubbe eteğinde 40 pencere, 4 minare (biri tuğla) | k ≈ 0,74: gövde 49 × 43 m, kubbe Ø 23,5 m, tepe ~33 m; minare 44 m | [tr.wikipedia: Ayasofya](https://tr.wikipedia.org/wiki/Ayasofya) |
| Yerebatan Sarnıcı | 138 × 65 m yeraltı, 336 sütun (9 m) | yalnız giriş köşkü (10 × 8 m), Ayasofya karşısında; iç mekân yok | [tr.wikipedia: Yerebatan Sarnıcı](https://tr.wikipedia.org/wiki/Yerebatan_Sarn%C4%B1c%C4%B1) |
| Topkapı Sarayı | ~700.000 m² alan; Bab-üs Selam iki sekizgen kuleli; Adalet Kulesi ~41 m? | blok 65 × 68 m'ye sığdırılmış özet: sur, Bab-üs Selam (kuleler 17 m + 9,5 m külah), Divan Meydanı, Kubbealtı, Adalet Kulesi 41 m, mutfaklar, Bab-üs Saade, Harem kubbeleri | [tr.wikipedia: Topkapı Sarayı](https://tr.wikipedia.org/wiki/Topkap%C4%B1_Saray%C4%B1) |
| Kapalıçarşı | ~30.700 m², 61 sokak, ~4.000 dükkân, 22 kapı | blok 72 × 82 m: artı planlı 2 cadde (7 m, tonozlu), 4 taç kapı, çeyrek blok kubbecikleri | [tr.wikipedia: Kapalıçarşı](https://tr.wikipedia.org/wiki/Kapal%C4%B1%C3%A7ar%C5%9F%C4%B1) |

## Üçgen bütçesi (atölye `bilgi`, çevre dahil)
| Yapı | Üçgen | Çizim çağrısı (ağ) |
|---|---|---|
| Galata (kule + 40 ev + meydan) | 27.764 | 14 |
| Kız Kulesi | 6.232 | 12 |
| Sultanahmet Camii (bahçe dahil) | 91.428 | 11 |
| Ayasofya + Yerebatan köşkü | 27.438 | 15 |
| Topkapı Sarayı | 36.490 | 12 |
| Kapalıçarşı | 24.760 | 10 |

Sultanahmet en ağır yapı (kaburgalı kubbeler + 6 minare + bahçe korkuluğu): uzak LOD siluet bir sonraki işte.

## Atölye
`node scripts/atolye.js yapi:galata yapi:galata-cekirdek yapi:kizkulesi yapi:bluemosque yapi:ayasofya yapi:topkapi yapi:bazaar --gorunus q,f,s,b`
Kareler: `docs/galeri/t-*.jpg`.

## Yapılmayanlar / öneri konumları (5–6. öncelik)
Dolmabahçe (var olan), Ortaköy, Rumeli Hisarı, İstiklal/Taksim, Balat/Fener, Pierre Loti, Adalar: yerleri `plots.js`'te `harita: false`.

## Test (bu tur, `quality: low`)
- `landmark-steps.js`: Topkapı kapısı açık 24/24 m, sur dolu (4 m'de isabet), Bab-üs Saade geçidi açık; Kapalıçarşı ana cadde 85,8 m / ara cadde 71,7 m boydan boya açık;
  Sultanahmet avlu kapısı 30 m açık; Galata sokağından kuleye 30,8 m; minare taşması 0. Not: Kapalıçarşı doğu kapısının önündeki kaldırımda telefon kulübesi (Ş eşyası) var.
- smoke geçti; collision OK (24.241 örnek, eksik 0); bridge 2/2 OK; freeze FZ=crash: p95 17 / 3,4 ms, en büyük kalemler npcs/audio (simge yapılarla ilgisiz).
