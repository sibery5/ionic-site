// [şehir] Ş1 — Yol omurgası verisi ve yükseklik profili (three.js bağımsız: harita, fizik, araç ve node testleri ortak kullanır).
//
// E-5 viyadüğü: z = -450 ana caddesinin (Boğaz köprüsüne giden aks) üstünde, Eyüpsultan'dan Beşiktaş'a uzanan
// yükseltilmiş otoyol. 2 × 3 şerit, orta ve kenar bariyerleri, gişe yok. Batı ucu (x -977 → -868) ve doğu ucu (x -21 → 52)
// tam yol genişliğinde rampalarla zemine iner; doğu rampası Boğaz köprüsünün yaklaşım caddesine bağlanır (gerçek O-1 gibi).
// Viyadük altında zemin caddesi trafiğe açık kalır (orta refüjde ayaklar); üstündeki her ara sokak araç üst geçidi olur.
// Yükseklik kararı katmanlıdır: aynı (x,z)'de hem zemin hem tabliye var. Araç tabliye yüksekliğine yakınsa (y ≥ h − 2)
// tabliyededir, değilse zemindedir. Bu yüzden `highwayHeightAt` yalnız y verilince karar verir.
//
// Tüneller (aç-kapa tipi): ana caddenin iki kavşağı arasındaki kesimi örten beton kutu + üstünde yeşil sırt; yol y = 0'da kalır.
// Yaya üst geçidi: ana caddenin iki kaldırımını bağlayan köprü + kaldırım boyunca merdivenler.

export const HW_DECK = 6.0; // tabliye yol yüzeyi (alt kiriş 1,2 m → altında 4,8 m serbest yükseklik)
export const HW_W = 20; // tabliye genişliği: 2 × (3 şerit × 3 m) + orta refüj 0,8 + kenar bariyer 2 × 0,6
export const HW_LANE = 3.0;
export const HW_RAMP = 8.2; // rampa yarı genişliği: 2 × 2 şerit, yol (16 m) içinde kalır — kaldırım ve bina kapıları açık

// Viyadük ekseni ve kesimleri (x boyunca, z = -450)
export const E5 = {
  name: 'E-5 Otoyolu', z: -450, axis: 'x',
  // rampa: [zemin ucu, tabliye ucu]
  rampW: [-977, -868], rampE: [52, -21],
  x0: -977, x1: 52,
  // grafik düğümleri: zemin düğümü → tabliye düğümü → tabliye düğümü → zemin düğümü
  nodes: { groundW: -985, deckW: -860, deckE: -29, groundE: 60 },
};

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
// Rampa profili: doğrusal + uçlarda 14 m yumuşatma (en büyük eğim ortada, uçlarda 0). s ∈ [0, L] → [0, 1]
function rampK(s, L) {
  const b = Math.min(14, L * 0.25);
  if (s <= 0) return 0; if (s >= L) return 1;
  // sabit eğimli orta kesim + iki ucunda parabolik geçiş (birinci türev sürekli)
  const m = 1 / (L - b); // orta eğim (birim yükseklik / m)
  if (s < b) return m * s * s / (2 * b);
  if (s > L - b) { const r = L - s; return 1 - m * r * r / (2 * b); }
  return m * (s - b / 2);
}
function rampSlope(s, L) {
  const b = Math.min(14, L * 0.25), m = 1 / (L - b);
  if (s <= 0 || s >= L) return 0;
  if (s < b) return m * s / b;
  if (s > L - b) return m * (L - s) / b;
  return m;
}

// E-5 tabliye/rampa yol yüzeyi yüksekliği (x'e bağlı); viyadük dışında null
export function e5DeckY(x) {
  const [wg, wd] = E5.rampW, [eg, ed] = E5.rampE;
  if (x < wg || x > eg) return null;
  if (x <= wd) return HW_DECK * rampK(x - wg, wd - wg);
  if (x >= ed) return HW_DECK * rampK(eg - x, eg - ed);
  return HW_DECK;
}
export function e5DeckSlope(x) {
  const [wg, wd] = E5.rampW, [eg, ed] = E5.rampE;
  if (x <= wg || x >= eg) return 0;
  if (x <= wd) return HW_DECK * rampSlope(x - wg, wd - wg);
  if (x >= ed) return -HW_DECK * rampSlope(eg - x, eg - ed);
  return 0;
}
export function inE5(x, z, margin = 0) {
  if (x < E5.x0 - margin || x > E5.x1 + margin) return false;
  const half = x < E5.rampW[1] || x > E5.rampE[1] ? HW_RAMP : HW_W / 2;
  return Math.abs(z - E5.z) <= half + margin;
}

// Katmanlı karar: (x,z,y) noktasının bastığı yol yüzeyi tabliye ise yüksekliği, değilse null.
// Rampada tabliye zemine indiği için (h küçük) zeminden gelen araç kesintisiz rampaya çıkar.
export function highwayHeightAt(x, z, y) {
  if (y === undefined || !inE5(x, z)) return null;
  const h = e5DeckY(x);
  if (h === null) return null;
  return y >= h - 2.0 ? h : null;
}
export function highwaySlopeAt(x, z, y, out) {
  if (highwayHeightAt(x, z, y) === null) return false;
  out.x = e5DeckSlope(x); out.z = 0;
  return true;
}

// Tüneller: ana cadde kesimi (axis 'z': x sabit, z0..z1 boyunca). Uçlar kavşak kaldırımından 12 m içeride.
export const TUNNELS = [
  { name: 'LEVENT TÜNELİ', axis: 'z', x: -500, z0: -674.6, z1: -594.0, w: 16, h: 5.6 },
  { name: 'TOPKAPI TÜNELİ', axis: 'z', x: -860, z0: 290.4, z1: 352.0, w: 16, h: 5.6 },
];
// Yaya üst geçitleri: ana cadde (axis 'z': x sabit) üstünde, z'de. Merdivenler kaldırım boyunca (dz yönünde) iner.
export const FOOTBRIDGES = [
  { name: 'Beyoğlu yaya üst geçidi', axis: 'z', x: -500, z: -160, top: 5.4, w: 2.6 },
  { name: 'Eminönü yaya üst geçidi', axis: 'z', x: -150, z: 330, top: 5.4, w: 2.6 },
];

// Yaya üst geçidi ölçüleri: yol 16 m + kaldırımlar; merdiven kaldırım üstünde, yol kenarına paralel (z boyunca) iner.
export const FB = { roadHW: 8, stairW: 1.7, rise: 0.18, run: 0.3, deckT: 0.45 };
export function footbridgeParts(f) {
  const steps = Math.ceil((f.top - 0.15) / FB.rise), L = steps * FB.run;
  const xw = f.x - FB.roadHW - 0.35 - FB.stairW, xe = f.x + FB.roadHW + 0.35; // merdiven bantlarının batı kenarı
  return {
    steps, L,
    deck: { x0: xw, x1: xe + FB.stairW, z0: f.z - f.w / 2, z1: f.z + f.w / 2 },
    // batı merdiveni güneye (z+), doğu merdiveni kuzeye (z−) iner
    stairs: [{ x0: xw, x1: xw + FB.stairW, zTop: f.z + f.w / 2, dir: 1 }, { x0: xe, x1: xe + FB.stairW, zTop: f.z - f.w / 2, dir: -1 }],
  };
}
// Sokak eşyası (lamba, ağaç, durak, pano, direk...) bu yapıların altına/içine konmaz.
export function propBlocked(x, z) {
  if (inE5(x, z, 1.2)) return true;
  for (const t of TUNNELS) if (Math.abs(x - t.x) < t.w / 2 + 1.6 && z > t.z0 - 3 && z < t.z1 + 3) return true;
  for (const f of FOOTBRIDGES) { const P = footbridgeParts(f); if (x > P.deck.x0 - 0.8 && x < P.deck.x1 + 0.8 && z > f.z - f.w / 2 - P.L - 1.5 && z < f.z + f.w / 2 + P.L + 1.5) return true; }
  return false;
}
