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

## 6. Ş1 — Yol omurgası (bu tur, 2 × 2 km dünyada)

Veri: `src/world/highway_profile.js` (three.js'siz: harita, fizik, araç, test ortak), yapılar: `src/world/highways.js`.
Harita rastgele sayı dizisine dokunulmadı: bina sayısı 2 417, görev/villa/marina/liman/emniyet/askerî üs yerleri aynı.

| Yapı | Konum | Ayrıntı |
|---|---|---|
| E-5 viyadüğü | z = −450 aksı, x −977 → 52 (≈ 1 km) | 2 × 3 şerit (3 m), orta + kenar New Jersey bariyeri, tabliye y = 6 m, kiriş altı 4,8 m; gişe yok |
| Bağlantı rampaları | batı x −977 → −868 (%5,5), doğu x −21 → 52 (en çok %10,2) | 2 × 2 şerit, 16 m yol içinde (kaldırım ve bina kapıları açık); doğu rampası Boğaz köprüsü yaklaşımına bağlanır; dayanak duvarları viyadük altındaki yolu kapatır |
| Araç üst geçitleri | viyadüğün altından geçen 12 ara sokak | Trafik ışığı direkleri viyadük altında kısaltıldı |
| Ayaklar + aydınlatma | 33 m arayla orta refüjde, 45 m arayla çift kollu direk | Işık kaynağı 47 (viyadük 38 + tünel 7 + üst geçit 2) |
| Yön levhaları | iki uçta portal | "E-5 ⟶ 15 Temmuz Şehitler Köprüsü · Üsküdar", "E-5 ⟵ Eyüpsultan · Edirne" |
| Tüneller (aç-kapa) | Levent Tüneli x = −500 (81 m), Topkapı Tüneli x = −860 (62 m) | Beton kutu + yeşil sırt, portal adı, tavanda ışık bantları, iç gölge örtüsü |
| Yaya üst geçitleri | x = −500, z = −160 (Beyoğlu); x = −150, z = 330 (Eminönü) | 5,4 m tabliye, kaldırım boyunca 30 basamaklı merdiven (0,18 m rıht) |

Trafik YZ'si: tabliye düğümleri yol grafiğine rampa kenarlarıyla bağlı (`map.hwNodes/hwEdges`); A* ve rastgele yön seçimi otoyolu kullanır,
otoyolda seyir ≈ 80 km/s, şerit ofsetleri 1,9 / 4,9 m. Katman ayrımı: araç yüksekliği `bridgeHeightAt(x, z, y)` (tabliyede mi, altında mı),
önündeki aracı/yayayı yalnız aynı katta (|Δy| < 2,5 m) sayar.

Ertelenenler (gerekçe): yokuşlu araç sokakları ve gerçek bayır — şehir zemini düz tek düzlem (y = 0); eğimli sokak için zemin yükseklik alanı gerekir,
bu da Ş0 akış işiyle birlikte zemin maskesinin hücrelere bölünmesine bağlı (ikinci tur). Dar Beyoğlu sokakları / geniş bulvarlar — yol genişliği
blok boyutunu, o da tohumlu parsel dizisini değiştirir (bütün bina ve görev yerleri kayar); dönüşüm tablosuyla ikinci turda.

Sokak eşyası (lamba, durak, pano, direk, ağaç) yapıların ayak izinde yerleşimden SONRA çıkarılır: tohumlu yerleşim dizisi değişmez,
şehrin geri kalanındaki her eşya eski yerinde kalır (çarpışma testinin sürüş sondası eski hedefleri bulur).

### Ölçüm: Ş1 öncesi / sonrası (sehir0-steps.js, aynı koşullar)

| Ölçü | Önce | Sonra | Fark |
|---|---|---|---|
| Şehir üçgeni | 1 818 k | 1 827 k | +9 k (+%0,5); yapıların kendisi 12,3 k |
| Şehir geometri belleği | 118,4 MB | 120,4 MB | +2,0 MB |
| Fizik kutusu | 29 846 | 30 035 | +189 (yapılar +683, çıkarılan eşya −≈490) |
| JS yığını | 307 MB | 307 MB | 0 |
| Sahne ağı / GL geometri | 1 939 / 1 057 | 1 956 / 1 059 | +17 / +2 (levha atlası 1 doku, 1 malzeme) |
| Beyoğlu görünümü çizim çağrısı | 419 | 411 | −8 |
| Bina aşaması süresi | 2 006 ms | 1 696 ms | ölçüm gürültüsü (yapılar ≈ 20 ms) |

Bellek sınırı (BEYIN V2) için: artış +%0,5 üçgen, +2 MB; villa testinin bellek sınırını belirgin öne çekmesi beklenmez (villa testi bu turda koşulmadı).

### Testler
- `sehir1-steps.js` 7/7: araç batı rampasından tabliyeye (y = 6,0 m) çıkar, tabliyede x −800…−100 boyunca y ≥ 6, doğu rampasından y = 0'a iner;
  viyadük altında zemin aracı y = 0'da kalır, dayanak duvarı geçilmez; iki tünel uçtan uca hasarsız; YZ aracı 41,6 sn tabliyede, 76 km/s, doğu rampasından iner;
  yaya üst geçit merdiveni 5,4 m'ye çıkılır, karşı merdivene geçilir; tabliye/rampa altında sokak eşyası 0.
- story 18/18, story2 39/39, smoke, bridge (Boğaz + Galata; Galata geçişi Eminönü üst geçidinin altından hasarsız) geçti.

## 7. İkinci tur — Ş3 havalimanı, Ş4, Ş2, Ş5 (dünya 2 × 2 km, akış bağlanmadı)

| İş | Yapılan | Ölçüm / test |
|---|---|---|
| Ş3 havalimanı (`airport.js`) | Mevcut sınırda (185 × 605 m) iki paralel pist: 1 = 550 m (eski), 2 = 450 m — 1,2 km sığmaz. Taksi yolu + 5 bağlantı, içi yürünebilir iki katlı terminal (12 check-in bankosu, 2 bagaj bandı, uçuş bilgi panosu, 2 yürüyen merdiven oyuncuyu taşır, kapı katı + bekleme koltukları), 5 yolcu köprüsü (yürünebilir), 4 park etmiş yolcu uçağı (kurgusal "Boğaziçi Hava Yolları", çarpışmalı), 40 m kule, 2 hangar, iniş (pist 1, taksi yoluna çıkış) ve kalkış (pist 2) yapan uçaklar | sehir3 7/7; yapılar 7,5 k üçgen |
| Ş4 (`cityplan.js`) | Otogar (Eyüp; 2 peron saçağı, 12 şehirlerarası otobüs, 4 tır, terminal binası), "Kartal Arena" stadyumu (Beşiktaş; 4 tribün × 8 sıra, ışık kuleleri, kaleler) + mevcut Kadıköy stadyumu = 2, sanayi sitesi (59 alçak depo/atölye, 3 tamirci), 2 büyük pano, bakkal 23 / market 12 (×2) | sehir4 8/8; 4,9 k üçgen |
| Ş2 semt dokusu | Semt başına renk paleti ve tuğla/sıva oranı (kat ve kapılar aynı), Akaretler (7 bina: 5 kat tek tip tuğla), Beşiktaş bar sokağı (4 bar, teraslı) | bina sayısı 2 417 aynı |
| Ş5 yoğunluk | `districtDensity`: yaya ×(0,7–1,35), trafik ×(0,8–1,15) oyuncunun semtine göre; havalimanı/üs/orman 0,4 | — |

Bilinen eksikler: bar tabelası türün genel adını ("KAFE") gösteriyor; inen/kalkan uçaklar betikli dekor (çarpışma yok, pistte oyuncu için durmaz);
Levent/Maslak kuleleri mevcut kule bölgesiyle bırakıldı; tamirci içi mevcut garaj iç mekânı.

Son batarya (ikinci tur, tek tek): smoke geçti; story 18/18; story2 39/39; villa 11/11 (bellekten düşmedi); freeze FZ=crash: en kötü kare 51 ms,
100 ms üstü kare 0; law8 8/8; sehir3 7/7; sehir4 8/8. collision: denetimde 1 "çarpışmasız" bank (−7, 818,8) — bankın çarpışma kutusu
var (tarayıcıda sorgulandı: x −7,9…−6,1, z 818,4…819,0); dört denetim ışını bir yanda sahil korkuluğuna, öbür yanda yeni yerleşen
sokak ağacına başlıyor (iki park otogar/stadyum olunca ağaç yerleşim dizisi kaydı). Gerçek eksik çarpışma değil, denetim yanlış pozitifi;
ana dal (a668a75) denetimi 0 eksik.
