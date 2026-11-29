// [T] Simge yapı arsaları — tek tablo. Şehir ekibi (Ş) kendi LANDMARK_PLOTS tablosunu verene kadar bugünkü haritaya
// (map.js, tohum 1453) göre seçildi; Ş yeni haritada bu tabloyu kullanabilir/güncelleyebilir.
//   id     : simge kimliği (landmarks.js buildLandmark tipi)
//   x, z   : arsa merkezi (m). map.js bu noktaya EN YAKIN boş şehir bloğunu simgeye ayırır (binasız kalır).
//   yon    : ön cephenin (ana kapının) baktığı yön, radyan; yön vektörü (sin yon, cos yon): 0 = +z (güney), π/2 = +x (doğu),
//            π = -z (kuzey), -π/2 = -x (batı). Harita: -z kuzey (Haliç z 70..190), +z güney (Marmara z > 820), Boğaz x 200..420.
//   boyut  : [x genişliği, z derinliği] m — bugünkü blok ölçüsü (kaldırım içi). Ş daha büyük arsa verirse yapılar ölçeklenir.
//   harita : true → map.js LANDMARKS'a uygulanır (bugün kurulan); false → yalnız öneri (henüz kurulmaz, yeri gerçek coğrafyaya göre)
//   not    : seçim gerekçesi
export const LANDMARK_PLOTS = [
  { id: 'galata', x: -110, z: 10, yon: 0, boyut: [101, 72], harita: true, not: 'Haliç kuzey yamacı, Galata Köprüsü (x≈-150) kuzey ucunun hemen doğusu' },
  { id: 'kizkulesi', x: 312, z: 290, yon: -Math.PI / 2, boyut: [32, 32], harita: false, not: 'map.js ISLAND (r=16); Boğaz girişinde, Üsküdar açığı. Ada map.js\'te zaten var, blok gerekmez' },
  { id: 'ayasofya', x: -20, z: 470, yon: -Math.PI / 2, boyut: [72, 60], harita: true, not: 'Sultanahmet Meydanı\'nın kuzeydoğusu; giriş (narteks) batıda, apsis doğuda' },
  { id: 'sultanahmet_park', x: -88, z: 502, yon: 0, boyut: [101, 60], harita: true, not: 'Ayasofya ile Sultanahmet Camii arası park + fıskiye (gerçekte aynı dizilim)' },
  { id: 'bluemosque', x: -88, z: 582, yon: -Math.PI / 2, boyut: [101, 65], harita: true, not: 'Parkın güneyi; avlu batıda (At Meydanı tarafı), kıble güneydoğu. Eski blok (53 m) 6 minare + avlu için dardı' },
  { id: 'yerebatan', x: -46, z: 480, yon: Math.PI / 2, boyut: [12, 10], harita: false, not: 'Park bloğunun kuzeydoğu köşesi, Ayasofya\'nın karşısı (gerçekte Divanyolu başı). Giriş köşkü ayasofya ile birlikte kurulur' },
  { id: 'topkapi', x: 101, z: 321, yon: -Math.PI / 2, boyut: [65, 68], harita: true, not: 'Sarayburnu: Haliç ağzı ile Boğaz arasındaki burun, Ayasofya\'nın kuzeydoğusu; Bab-üs Selam batıya (Ayasofya yönüne) bakar' },
  { id: 'bazaar', x: -450, z: 430, yon: 0, boyut: [72, 82], harita: true, not: 'Beyazıt–Nuruosmaniye arası; Süleymaniye\'nin güneydoğusu' },
  { id: 'suleymaniye', x: -620, z: 290, yon: 0, boyut: [104, 68], harita: true, not: 'Haliç\'e bakan üçüncü tepe' },
  { id: 'taksim', x: -250, z: -330, yon: 0, boyut: [87, 83], harita: true, not: 'Beyoğlu sırtı' },
  { id: 'dolmabahce', x: 150, z: -360, yon: Math.PI / 2, boyut: [27, 83], harita: true, not: 'Boğaz Avrupa kıyısı, cephesi denize (+x)' },
  { id: 'haydarpasa', x: 480, z: 520, yon: 0, boyut: [52, 67], harita: true, not: 'Kadıköy kıyısı' },
  { id: 'mihrimah', x: 480, z: -60, yon: 0, boyut: [52, 66], harita: true, not: 'Üsküdar iskelesi' },
  // ---- öneri (5–6. öncelik; bugün kurulmaz) ----
  { id: 'ortakoy', x: 165, z: -417, yon: Math.PI / 2, boyut: [27, 43], harita: true, not: '15 Temmuz Köprüsü Avrupa ayağının hemen güneyi (köprü z -461..-439), kıyı bloğu; cami denize (+x) bakar' },
  { id: 'rumelihisari', x: 101, z: -723, yon: Math.PI / 2, boyut: [65, 56], harita: true, not: 'Bebek (marina z -700..-560) kuzeyi, kıyı yalı şeridinin arkasındaki yamaç bloğu; surlar denize (+x) iner' },
  { id: 'istiklal', x: -180, z: -160, yon: 0, boyut: [14, 360], harita: false, not: 'Ş yaya yolu gerekir (yol ızgarası Ş\'nin); bu tur yalnız Taksim ucunda tramvay durağı + ray başı. Taksim (-250,-330) ile Tünel/Galata (-110,10) arası yaya caddesi; nostaljik tramvay hattı' },
  { id: 'balat', x: -815, z: 240, yon: Math.PI, boyut: [68, 58], harita: true, not: 'Haliç güney kıyısı batısı (Fener-Balat), Süleymaniye\'nin batısı' },
  { id: 'pierreloti', x: -924, z: 13, yon: Math.PI / 2, boyut: [105, 72], harita: true, not: 'Eyüp sırtı, Haliç\'in batı ucuna bakan tepe; teleferik Haliç kıyısından' },
  { id: 'adalar', x: 500, z: 940, yon: Math.PI, boyut: [120, 60], harita: false, not: 'Marmara (z > 820), Kadıköy limanının güneyi; harita sınırı 1000 → Ş akışlı haritası gerekir' },
];

// map.js LANDMARKS dizisine uygula: aynı tipteki girişin konumu tablodan alınır, olmayan (harita: true) eklenir.
export function applyLandmarkPlots(list) {
  for (const p of LANDMARK_PLOTS) {
    if (!p.harita) continue;
    const e = list.find((l) => l.type === p.id);
    if (e) { e.x = p.x; e.z = p.z; } else list.splice(list.findIndex((l) => l.type === 'stadium'), 0, { type: p.id, x: p.x, z: p.z });
  }
  return list;
}
export const plotOf = (id) => LANDMARK_PLOTS.find((p) => p.id === id);
