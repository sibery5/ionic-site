# Plan UE — İstanbul Mafya'yı Unreal Engine 5'e taşıma (Android hedefli)

Sahibin kararı: oyun Unreal Engine 5'te yeniden kurulacak, Android APK alınacak. Bilgisayar Windows, hedef telefon Xiaomi Redmi Note 13 Pro
(orta segment; 4G sürümü Helio G99-Ultra, 5G sürümü Snapdragon 7s Gen 2). Kural: orta segmentte akıcı; NPC/trafik sayısı azaltılmaz, akıcılık LOD,
akış (World Partition) ve mobil çizim ayarıyla sağlanır.

## Lisans kuralı (sahibin sözü: "açık ve ticari kullanıma izin olanlar")
- Kendi kodla ürettiğimiz her şey (model, ses, şehir verisi) bizim: serbest.
- CC0 (Poly Haven vb.): serbest.
- Epic'in Unreal için ücretsiz verdiği içerik (ör. animasyon örnek projesi, Fab'daki Epic içerikleri): Unreal ile yapılan oyunda ticari kullanım serbest,
  ham dosyalar ayrıca dağıtılamaz. Kullanmadan önce her paketin lisans sayfası kontrol edilip `docs/unreal/LISANS.md`'ye yazılır.
- Atıf isteyen / ticari kullanımı kısıtlı içerik yok. Gerçek marka adı yok.

## Aşamalar
| Aşama | İş | Nerede |
|---|---|---|
| U0 | Dışa aktarma: tüm modeller (glTF), dokular, sesler (WAV), şehir yerleşim verisi (JSON), Unreal Python içe aktarma ve şehir dizme betiği | bu ortam |
| U1 | Kurulum rehberi (Unreal + Android SDK/NDK, proje ayarları, mobil çizim, APK alma) | bu ortam → sahip uygular |
| U2 | Dikey dilim: bir semt + yürüyen karakter + binilen araç + dokunmatik joystick, APK telefonda | C++ bu ortamda yazılır, sahibin bilgisayarında derlenir |
| U3+ | Sistemler sırayla: silah/çatışma, aranma/polis, NPC/trafik (Mass), görevler, villa/korumalar, deniz, uçuş, arayüz/harita | aynı |

## Derleme
Bu ortamda Unreal yok. Sahip bilgisayarından Remote Control ile bir klasör paylaşırsa derleme ve APK alma oradan yapılır; paylaşmazsa her derleme hatası sahibin üstünden gelir.
