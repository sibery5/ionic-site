# Görev YP — Yapılar: yola taşan balkonlar, simge yapıların içleri, ev içinden bozuk dış görünüm, dağlar

Çalışma klasörü ve dal: `.claude/worktrees/w25-yapi`, dal `w25-yapi`. Oyun `istanbul-mafia/` altında.
Önce oku: `CLAUDE.md`, `BEYIN.md`, `docs/PLAN-3.1.md`, `docs/ekip/T-simgeler.md`, `docs/simgeler.md`, `docs/ekip/V3-villa.md` (villa içinden canlı dış görünüm nasıl yapıldı), `docs/ekip/A-arayuz.md` (A4 dağ).

## Neden (sahibin sözleri, 3.0.0)
- "Evlerin önünde ek balkon gibi yapılar yine yola taşmış durumda."
- "Yeni 3B mekânların iç tasarımlarını düzelt; kale var, içi yeşil zemin. Buraları, 3B yapıları özelleştir."
- "Diğer binaların, evlerin içine girip camdan dışarı baktığında dışarısı bozuk gözüküyor. Villada çok güzel; aynı villadaki gibi yap."
- "Dağları, dağ yapılarını, katmanlarını, çimlerini, toprak eğimini düzelt."

## İşler
1. **Taşan balkonlar.** Bina cephesi eklentileri (balkon, cumba, saçak, tente) yol/kaldırım şeridine taşıyor. Tüm şehirde ölç: her eklentinin kutusu yol kutularıyla kesişiyor mu (sayı). Kural: eklenti kaldırımın üstünde ≥ 3 m yükseklikte olabilir, araç yoluna hiç girmez, zemin katta kaldırımı kapatmaz; çarpışma kutuları görünenle aynı. Kabul: kesişme 0 (test), sokak karesi.
2. **Simge iç mekânları.** Rumeli Hisarı (kale) içi yeşil düz zemin — gerçekte avlu: taş döşeme/toprak yollar, ağaçlar, açık hava tiyatrosu basamakları, sur içi merdivenler, kule içleri. Topkapı avluları, Ayasofya/Sultanahmet iç mekânı (halı, kubbe içi, avize, mihrap benzeri niş — kurgusal, saygılı), Kapalıçarşı koridoru (dükkânlar, tavan kemerleri), Galata seyir balkonu, Kız Kulesi içi. Her yapının içi kendine özgü; düz renk zemin kalmasın. CC0 doku (Poly Haven) ve KAYNAK.md. Kare: her yapı içeriden 2 açı, `quality: high`.
3. **Ev ve bina içinden dış görünüm.** Girilebilir her iç mekânda (`src/game/interiors.js`: ev, dükkân, kafe, emniyet vb.) camdan bakınca dışarısı villadaki gibi gerçek şehir olsun. Villada nasıl yapıldığını bul (V3: iç mekânın arkasında canlı şehir çizimi, `main.js` kancası), ortak bir yardımcıya çıkar ve tüm iç mekânlara uygula. Performans: iç mekânda kare süresi villa düzeyinde. Kabul: 5 farklı iç mekândan cam karesi, ilk giriş en kötü kare ≤ 50 ms.
4. **Dağlar.** `mountain.js`, `terrain.js`, `vegetation.js`, `shaders.js` [A4]: eğime göre katmanlar (düzde çimen, orta eğimde toprak/çalı, dikte kaya, zirvede çıplak kaya), geçişler yumuşak, doku tekrarı belli olmasın, çimen öbekleri yakında yoğun, uzakta hava perspektifi; 3.0'daki mavimsi görüntü düzelsin. Dağ silueti katmanlı (tek koni değil). Kare: gündüz 3 açı, gün batımı 1.

## Sahiplik
- Sahip: `src/world/buildings.js` ve cephe eklentileri, `src/world/landmarks/*`, `src/game/interiors.js` (villa dışı iç mekânlar; villa bölümüne dokunma), dağ/arazi/bitki dosyaları.
- Dokunma: araç, uçuş, villa, kanun. `city.js` yerleşimi değişmesin (yalnız eklenti boyutları).

## Test, teslim, rapor
- Aynı anda tek tarayıcı. Sonda birer kez: smoke, collision, mountain, landmark, villa, freeze (FZ=crash), yeni testler (balkon kesişmesi, iç mekân girişi).
- İlk 15 dakikada ilk commit; her iş bitince commit; push yok; kota kesilirse "ARA:" commit'i. Commit sonu iki satır.
- Bütçe ~230 araç çağrısı. Kareler `docs/galeri/yp-*` (≤ 200 KB). Rapor: iş başına durum, ölçüm, kanıt, doğrulayamadıkların.
