# Görev U0 — Unreal için dışa aktarma: modeller, dokular, sesler, şehir verisi, içe aktarma betiği

Çalışma klasörü ve dal: `.claude/worktrees/w32-ue`, dal `w32-ue`. Çıktı `istanbul-mafia/unreal/` altına (büyük ikili çıktılar git'e girmez; aşağıya bak).
Önce oku: `CLAUDE.md`, `BEYIN.md`, `docs/unreal/PLAN-UE.md`, `ARCHITECTURE.md`.

## Neden
Oyun Unreal Engine 5'te yeniden kurulacak (Android). Bugün modeller ve sesler kodla, tarayıcıda üretiliyor; Unreal'ın alacağı dosyalara çevrilmeli.

## İşler
1. **Dışa aktarma aracı** (`scripts/ue/export.js`, headless tarayıcıda oyunun kendi üreticileriyle): Three.js `GLTFExporter` ile `.glb`.
   - Araçlar (her tip; gövde, tekerlekler, kapılar, direksiyon AYRI düğüm — Unreal'da Chaos Vehicle için teker düğümleri adlı), helikopter, uçak, tekneler/gemiler, silahlar.
   - Bina tipleri ve cephe eklentileri (tekrarlanan modüller ayrı; şehir instancing ile dizilecek), sokak eşyaları, simge yapılar (her biri ayrı), villa, iç mekânlar, dağ/sıradağ, köprüler, havalimanı, adalar, İstiklal, yokuş zemini.
   - Karakterler: MakeHuman gövde + giysi + saç, iskeletli (skinned) `.glb`; kemik adları listesi. (Animasyon: hareketleri birkaç klip olarak pişirmek mümkünse yürü/koş/dur/çömel/oturma/direksiyon; değilse kemik adlarını raporla.)
   - Ölçek: Unreal 1 birim = 1 cm, oyun 1 birim = 1 m → dışa aktarmada metre bırak, içe aktarmada 100× (betik ayarlar); eksen: oyun Y-yukarı → Unreal Z-yukarı dönüşümünü içe aktarma betiği yapar.
   - Malzemeler: PBR (baseColor/roughness/metalness/normal) glTF standardı; kodla üretilen gölgelendirici efektleri (su, cam) için `materials.json`'da not.
2. **Dokular** `assets/tex/` → PNG, `KAYNAK.md` ile.
3. **Sesler**: `src/core/sfx/` sentezleyicileri OfflineAudioContext ile WAV'a (motor devir döngüleri ayrı ayrı: rölanti, düşük/orta/yüksek devir; silahlar, adım, ortam, müzik). `sounds.json` listesi.
4. **Şehir yerleşimi** `city.json`: her bina (tip, konum, yön, boyut, kat), yollar (çizgi + genişlik + şerit), kavşaklar, köprüler, simgeler, sokak eşyası, semtler, dükkânlar/görev noktaları/villa/emniyet, yokuş yükseklik alanı (ızgara), deniz sınırları. Hücre (ör. 250 m) kimliği her nesnede (World Partition için).
5. **Unreal içe aktarma betiği** `unreal/import_all.py` (Unreal Editor Python, `unreal` modülü): tüm `.glb`/PNG/WAV'ı içe aktarır, ölçek/eksen dönüşümü, `city.json`'dan seviyeyi kurar (bina tekrarları Instanced/HISM), yolları spline mesh ya da hazır parçayla dizer. Unreal 5.3–5.5 API'siyle uyumlu yaz; çalıştırılamayacağı için her API çağrısını resmî belgeye göre yaz ve dosya başında "denenmedi" notu + Unreal'da çalıştırma adımları.
6. **Doğrulama (burada)**: her `.glb`'yi Three.js `GLTFLoader` ile geri yükle, üçgen/düğüm/malzeme sayısı ve sınır kutusu karşılaştır; kontak kare (4 açı) birkaç örnek için `docs/galeri/u0-*`. `city.json` nesne sayısı oyundaki sayılarla eşleşsin.
7. **Paket**: `unreal/` çıktısını tek zip olarak `releases/` altına (≤ 95 MB; aşarsa parçalara böl: modeller / sesler / şehir). Büyük ikililer yalnız zip içinde, dalda değil.

## Sahiplik
- Sahip: `scripts/ue/`, `unreal/`, `docs/unreal/`. Oyun koduna dokunma (dışa aktarma için gerekirse yalnız okunur kanca, `[UE]` etiketli).

## Test, teslim, rapor
- Aynı anda tek tarayıcı. Oyunun mevcut testlerinden smoke bir kez (kanca eklediysen).
- İlk 15 dakikada ilk commit; her iş bitince commit; push yok; kota kesilirse "ARA:" commit'i. Commit sonu iki satır.
- Rapor: dışa aktarılan dosya listesi ve sayıları, boyutlar, doğrulama sonuçları, Unreal tarafında denenmemiş olanlar, eksikler.
