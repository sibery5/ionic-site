# Ş0 — Şehir ölçek ve bellek ölçümü, hücre akışı tasarımı

Ölçüm: `scripts/test/sehir0-steps.js` (tarayıcı, `quality: low`, yazılımsal ekran kartı), `scripts/test/stream-node.mjs` (tarayıcısız zamanlayıcı benzetimi).
Taban: dal `w19-sehir`, c67796f üstü. Dünya 2 × 2 km (4 km²), kara ≈ 2,9 km² (Boğaz, Haliç, Marmara düşülünce).

## 1. Bugünkü şehir (tamamı açılışta kuruluyor)

| Ölçü | Toplam | km² kara başına |
|---|---|---|
| Şehir kurulum süresi (harita + zemin + su + bina + sokak eşyası + simge/köprü/park) | 4 511 ms | 1 556 ms |
| — bina aşaması / simge+park aşaması / zemin | 2 006 / 1 442 / 483 ms | |
| Açılış toplamı (`__boot.ready`, ısınma karesi 9,1 sn dahil) | 18,0 sn | |
| Bina | 2 417 | 833 |
| Şehir grubu üçgeni (tüm örnekler) | 1,82 M | 627 k |
| Şehir grubu geometri belleği (öznitelik + indeks + örnek matrisi, CPU kopyası; GPU'da bir o kadar) | 118 MB | 40,8 MB |
| Doku belleği (tahmin, mip dahil) | 66–68 MB | (km²'den bağımsız) |
| Fizik kutusu (`physics.city.boxes`) | 29 846 | 10 292 |
| Sahne ağ sayısı / GL geometri / doku / program | 1 939 / 1 057 / 106 / 225 | |
| JS yığını (oyun başladıktan 2 sn sonra) | 307 MB | |

Kare başına (tek kare, `renderer.info`):

| Görünüm | Çizim çağrısı | Üçgen |
|---|---|---|
| Beyoğlu sokak (göz hizası) | 419 | 1,42 M |
| Levent kuleleri | 81 | 0,84 M |
| Boğaz, 120 m yukarıdan | 142 | 1,03 M |
| Kadıköy | 215 | 1,16 M |

Not: ilk görünümün 4,6 sn'si gölgelendirici derlemesi (yazılımsal); kare süreleri burada anlamsızdır (BEYIN §3.2), çizim çağrısı ve üçgen ölçülür.

## 2. 6 × 6 km doğrusal büyütme (akışsız) — KALDIRMAZ

36 km² ≈ 26 km² kara (deniz payı aynı oranda):

| Ölçü | Bugün | 6 × 6 km tam kurulum |
|---|---|---|
| Şehir kurulumu | 4,5 sn | **≈ 40 sn** |
| Geometri belleği | 118 MB | **≈ 1,06 GB** (GPU kopyasıyla ≈ 2 GB) |
| Üçgen | 1,8 M | ≈ 16 M |
| Fizik kutusu | 30 k | ≈ 268 k |
| Bina | 2,4 k | ≈ 22 k |

Test tarayıcısı bugün bile villa testinin son adımında bellekten düşüyor (BEYIN V2). Tam kurulum 6 × 6 km'yi de 4 × 4 km'yi de (≈ 470 MB) taşımaz.
**Sonuç:** büyütmenin ön koşulu hücre akışıdır. Akışla 6 × 6 km hesapta kalkıyor (§3); bu turda dünya 2 × 2 km kaldı, yeni yollar (Ş1) hücre-dostu veriyle yazıldı.

## 3. Hücre akışı tasarımı (`src/world/stream.js`)

- Hücre 250 m. Kamera hücresine Chebyshev uzaklığı: ≤ 1 **yakın** (3 × 3 = 0,56 km², tam ayrıntı + fizik + navgrid + trafik/yaya/kanun),
  ≤ 2 **orta** (16 hücre, birleşik kutu bina + yol yüzeyi, fizik yok), ötesi **uzak** (hücre başına tek siluet ağı).
- Katman = `{ build(cell, level) → function*, dispose(cell, level) }`. Üreteç işi dilimlere böler; zamanlayıcı kare başına 6 ms dolana dek dilim çalıştırır.
- İleri bakış: hızın 1,5 sn sonrasındaki hücre de yakın sayılır (gidilen yön önce hazır).
- Düzey değişiminde önce yeni düzey kurulur, sonra eski yıkılır (arada boşluk görünmez).
- Yükleme ekranı (`warm`) yalnız yakın + orta hücreleri bekler; uzak siluetler oyunda kare kare gelir.

Benzetim (`node scripts/test/stream-node.mjs`, maliyetler §1'in km² değerlerinden: yakın hücre 97 ms / 2,55 MB, orta %15 / %12, uzak %3 / %2, dilim 2,5 ms):

| Senaryo | Açılış bekleme | Kare başına en büyük akış işi | Bütçe aşan kare | Oyuncu hücresi hazır değil | En yüksek geometri belleği |
|---|---|---|---|---|---|
| 6 × 6 km, 120 km/s köşegen | 0,98 sn | 8,3 ms (6 ms + son dilim) | 0 | 0 kare | **≈ 70 MB** (tam kurulum 1 058 MB) |
| 6 × 6 km, 250 km/s | 0,98 sn | 8,3 ms | 0 | 0 | ≈ 70 MB |
| 4 × 4 km, 120 km/s | — | 7,8 ms | 0 | 0 | ≈ 53 MB |

100 ms üstü kare: akıştan gelen iş kare başına ≤ 8,3 ms olduğundan hücre geçişinde 0 (benzetim). Gerçek tarayıcıda doğrulanamadı (aşağı bakın).

## 4. Önerilen boyut ve sıra

- **Hedef 6 × 6 km korunabilir, ancak yalnız akışla.** Akış olmadan önerilebilecek en büyük dünya ≈ 2,5 × 2,5 km'dir (≈ 4,5 km² kara: 7 sn şehir kurulumu, ≈ 185 MB geometri).
- Akışa geçiş sırası (ikinci tur, Ş2'den önce): (1) bina katmanı hücreye (bina verisi zaten `block`/konum tabanlı, kimlik korunur); (2) sokak eşyası (`NearInstancer` zaten 40 m ızgaralı);
  (3) fizik kutuları hücre başına `Colliders` alt kümesi; (4) zemin maskesi 2000 m'lik tek doku → hücre başına 256² doku ya da dünya ölçekli düşük çözünürlük + yakın ayrıntı;
  (5) trafik/yaya/kanun yalnız yakın hücrelerde doğar.
- Bilinen engeller: zemin maskesi ve mini harita `±1000` sabitlerine bağlı (`city.js buildGround`, `ui/bigmap.js`); görevler bina kimliğine bağlı (kimlik akışta da kalıcı olmalı).

## 5. Doğrulanamayanlar
- Gerçek ekran kartında kare süresi ve hücre geçişinde takılma (benzetim sanal saatle; tarayıcıda akışa bağlı katman henüz yok).
- Orta/uzak düzey maliyet oranları (%15 / %3) tahmindir; ilk katman bağlandığında ölçülecek.
