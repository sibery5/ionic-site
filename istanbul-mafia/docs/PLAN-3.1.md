# Plan 3.1 — Sahibin 3.0.0 geri bildirimi

Kaynak: 3.0.0'ı oynayan sahibin sözleri (aşağıda her iş, onun cümlesiyle başlar). Kural değişmedi: tek son exe, CC0, kurgusal marka, BEYIN.md §5 ekip düzeni (en çok 2 ekip aynı anda).

## Dalgalar
| Dalga | Ekip | Brif | Dal |
|---|---|---|---|
| 1 | AR — araç: ses, eller, fren/tutuş, kapı ve iç | `docs/ekip/AR-arac.md` | w23-arac |
| 1 | UÇ — helikopter, savaş uçağı, nişangâhlar | `docs/ekip/UC-ucus.md` | w24-ucus |
| 2 | YP — yapılar: taşan balkonlar, simge iç mekânları, ev içi cam görünümü, dağlar | `docs/ekip/YP-yapi.md` | w25-yapi |
| 2 | VL — villa korumaları, düşme hasarı, tekne/gemi yansıması | `docs/ekip/VL-villa-deniz.md` | w26-villa |
| 3 | Ş4 — şehrin eksikleri: İstiklal/Taksim, Adalar, yokuşlar, Levent/Maslak, tabelalar, uçak çarpışması | `docs/ekip/S4-sehir.md` | w27-sehir |
| 4 | YK — yokuşlu semt (Beyoğlu/Cihangir/Galata) | `docs/ekip/YK-yokus.md` | w29-yokus |
| son | Tam batarya, son düzeltmeler, 3.1.0 exe | — | — |

## Kabul (hepsi)
- Her iş: önce kanıt (sayı ya da gerçek oyun kamerasından kare), sonra düzeltme, sonra aynı ölçüm. "Kod çalışıyor" kabul değil.
- Testler `quality: low` ile koşuyor; görsel hatalar (yansıma, iç mekân, kapı) **`quality: high`** ile ayrıca karelenir — 3.0'da tekne yansıması düşük kalitede görülmediği için kaçtı.
- Bataryadaki geçen testler kırmızıya dönmez; eşik gevşetilmez.
