// [YK] Zemin yüksekliğinin tek kaynağı: groundY(x, z).
//
// Düz şehir y = 0; Aydos Dağı (terrain.js, x > 900) ve Beyoğlu yokuşu (bu dosya): Galata → Cihangir → Karaköy/Tophane.
// Yokuş alanı dört sınır sokağın bina hattıyla çevrili (x = −150 ve x = 190 ana yolları, z = 60 kıyı yolu, z = −287 sokağı);
// sınırda y = 0, içe doğru sabit eğimle (g) yükselen, köşeleri yumuşatılmış (log-toplam-üs ile yumuşak en küçük uzaklık)
// tepe. Uzaklığın eğimi ≤ 1 olduğundan hiçbir yönde eğim g'yi aşmaz: ara sokaklar ≤ %17,5, ana yollar (sınır) düz.
// Galata Kulesi bloğu düz bir set (teras): kule tabanı tek yükseklikte, çevresi istinat duvarı (yokuş.js çizer).
// Merdivenli sokaklarda zemin basamaklı (map.STAIRS): fizik ile görüntü aynı basamağı kullanır.
//
// Şehir kurulurken (YK.active) örnekleyiciler, birleştiriciler ve çarpışma kutuları liftAt ile yükseltilir:
// bina cephesine yakın nesne binanın taban kotuna, sokaktaki nesne yerel zemine oturur (instancer.js, physics.js kancaları).
import { terrainHeight } from './terrain.js';
import { STAIRS, SIDEWALK } from './map.js';

const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const HILL = {
  // sınır = sınır yolunun yarı genişliği + kaldırım (8 + 3.2 ana yol, 5.5 + 3.2 ara sokak)
  x0: -150 + 11.2, x1: 190 - 11.2, z0: -286.79 + 8.7, z1: 60 - 11.2,
  g: 0.175, // en dik eğim (ara sokak sınırı %18'in altında)
  k: 8, // köşe yumuşatma (m)
  ease: 18, // sınırdan ilk 18 m'de eğim 0'dan g'ye yumuşak artar (düz yoldan yokuşa kırılma yok)
  top: 0, terrace: null, slabs: [], bgrid: null, stairs: [], ready: false,
};
const YK = { active: false, constLift: null };
export { YK };

// Profil: s(d) = g · ss(0, ease, d); tablo (0,25 m) — hızlı ve tam pürüzsüz
const PRES = 0.25, PN = Math.ceil(200 / PRES) + 2, PT = new Float32Array(PN);
{ let h = 0; for (let i = 1; i < PN; i++) { const d = (i - 0.5) * PRES; h += HILL.g * ss(0, HILL.ease, d) * PRES; PT[i] = h; } }
function prof(d) {
  if (d <= 0) return 0;
  const f = d / PRES, i = Math.floor(f);
  return i >= PN - 1 ? PT[PN - 1] : PT[i] + (PT[i + 1] - PT[i]) * (f - i);
}
function dsoft(x, z) {
  const H = HILL, a = x - H.x0, b = H.x1 - x, c = z - H.z0, e = H.z1 - z;
  if (a <= 0 || b <= 0 || c <= 0 || e <= 0) return 0;
  const m = Math.min(a, b, c, e), k = H.k;
  return m - k * Math.log(Math.exp((m - a) / k) + Math.exp((m - b) / k) + Math.exp((m - c) / k) + Math.exp((m - e) / k));
}
// A/B: ?noyk ile yokuş kapalı (düz şehir) — ölçüm karşılaştırması için
const OFF = typeof location !== 'undefined' && /[?&]noyk\b/.test(location.search || '');
export function inHill(x, z, pad = 0) { const H = HILL; return !OFF && x > H.x0 - pad && x < H.x1 + pad && z > H.z0 - pad && z < H.z1 + pad; }
// Doğal yamaç (teras/merdiven yok)
export function hillNatural(x, z) { return inHill(x, z) ? prof(dsoft(x, z)) : 0; }
// Yamaç + Galata terası (kaldırım ve basamak hariç): yol yüzeyi ve eşya tabanı
export function hillH(x, z) {
  if (!inHill(x, z)) return 0;
  const T = HILL.terrace;
  if (T && x > T.x0 && x < T.x1 && z > T.z0 && z < T.z1) return T.y;
  return prof(dsoft(x, z));
}
// Merdiven basamağı (yoksa null)
export function stairAt(x, z) {
  for (const s of HILL.stairs) if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) {
    const i = Math.max(0, Math.min(s.top.length - 1, Math.floor((z - s.z0) / s.res)));
    return s.top[i];
  }
  return null;
}
function onSlab(x, z) {
  for (const r of HILL.slabs) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1 && !(r.hole && x > r.hole.x0 && x < r.hole.x1 && z > r.hole.z0 && z < r.hole.z1)) return true;
  return false;
}
// Yüzey: yamaç + kaldırım tablası (0,15) + basamak. Yokuş dışında null (çağıran 0 ya da dağ kullanır).
export function hillSurface(x, z) {
  if (!inHill(x, z)) return null;
  const st = stairAt(x, z); if (st !== null) return st;
  return hillH(x, z) + (onSlab(x, z) ? 0.15 : 0);
}
// Tek kaynak: dağ (x > 900), yokuş, yoksa null (düz şehir: 0 / su)
export function terrainY(x, z) {
  if (x > 900) return terrainHeight(x, z);
  if (!inHill(x, z)) return null;
  return hillSurface(x, z);
}
export function groundY(x, z) { const t = terrainY(x, z); return t === null ? 0 : t; }
export function hillSlope(x, z, out = { x: 0, z: 0 }) {
  const e = 0.5;
  out.x = (hillH(x + e, z) - hillH(x - e, z)) / (2 * e); out.z = (hillH(x, z + e) - hillH(x, z - e)) / (2 * e);
  return out;
}
// Işın - yokuş yüzeyi: ilk kesişme mesafesi ya da -1
export function hillRay(ox, oy, oz, dx, dy, dz, maxD) {
  const H = HILL;
  let t0 = 0, t1 = maxD;
  for (const [o, d, lo, hi] of [[ox, dx, H.x0, H.x1], [oz, dz, H.z0, H.z1]]) {
    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return -1; continue; }
    let a = (lo - o) / d, b = (hi - o) / d; if (a > b) { const t = a; a = b; b = t; }
    t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return -1;
  }
  const top = H.top + 1;
  if (oy + dy * t0 > top && dy >= 0) return -1;
  const step = 0.6;
  let prev = t0, pd = oy + dy * t0 - groundY(ox + dx * t0, oz + dz * t0);
  if (pd < 0) return t0;
  for (let t = t0 + step; t <= t1 + step; t += step) {
    const tt = Math.min(t, t1), y = oy + dy * tt;
    if (y > top && dy >= 0) return -1;
    const d = y - groundY(ox + dx * tt, oz + dz * tt);
    if (d < 0) return prev + (tt - prev) * (pd / (pd - d));
    prev = tt; pd = d;
    if (tt >= t1) break;
  }
  return -1;
}

// ---- Şehir kurulumu: bina tabanları, kaldırım tablaları, teras, merdivenler ----
const BC = 16;
export function initGround(map) {
  const H = HILL;
  H.top = hillNatural((H.x0 + H.x1) / 2, (H.z0 + H.z1) / 2);
  // Galata bloğu: kıyı kotunda (y = 0) düz teras; yokuş kuzey ve doğusunda istinat duvarıyla yükselir.
  // Neden 0: haritada kule kıyıya 47 m; yükseltilmiş terasın güney/batı yüzü kıyı yoluna 4,5 m duvar olur ve Galata evlerinin
  // güney sokağından meydana girişi kapanır (landmark testi). Kule tabanı zeminde, simge dosyalarına dokunulmaz.
  const gb = map.landmarkBlocks.find((b) => b.landmark === 'galata');
  H.terrace = null;
  if (gb && inHill(gb.cx, gb.cz)) H.terrace = { x0: gb.x0, x1: gb.x1, z0: gb.z0, z1: gb.z1, y: 0, block: gb };
  // kaldırım tablaları (blok + kaldırım; simge blokta yalnız halka)
  H.slabs = [];
  for (const b of map.blocks) {
    if (b.kind === 'zone') continue;
    const r = { x0: b.x0 - SIDEWALK, x1: b.x1 + SIDEWALK, z0: b.z0 - SIDEWALK, z1: b.z1 + SIDEWALK };
    if (r.x1 < H.x0 || r.x0 > H.x1 || r.z1 < H.z0 || r.z0 > H.z1) continue;
    if (b.kind === 'landmark') r.hole = { x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 };
    H.slabs.push(r);
  }
  // merdivenler: basamak üst kotu z boyunca (genişlik boyunca en yüksek doğal kot, 0,16 m rıht)
  H.stairs = [];
  for (const s of STAIRS) {
    const res = 0.05, n = Math.ceil((s.z1 - s.z0) / res), top = new Float32Array(n), RISE = 0.16;
    for (let i = 0; i < n; i++) {
      const z = s.z0 + (i + 0.5) * res;
      let h = 0; for (const fx of [0.02, 0.5, 0.98]) h = Math.max(h, hillNatural(s.x0 + (s.x1 - s.x0) * fx, z));
      top[i] = Math.ceil(h / RISE - 0.02) * RISE;
    }
    H.stairs.push({ ...s, res, top, rise: RISE });
  }
  // bina ızgarası (liftAt)
  const grid = new Map();
  for (const b of map.buildings) {
    if (b.x1 < H.x0 - 2 || b.x0 > H.x1 + 2 || b.z1 < H.z0 - 2 || b.z0 > H.z1 + 2) continue;
    const dx = b.door.x - (b.door.nx || 0) * 0.3, dz = b.door.z + (b.door.nz || 0) * 0.6; // kapı önü (kaldırım)
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const h = hillH(b.x0 + (b.x1 - b.x0) * i / 4, b.z0 + (b.z1 - b.z0) * j / 4); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    b.yk = { base: Math.max(lo, Math.min(hi, hillH(dx, dz))), lo, hi };
    for (let cx = Math.floor((b.x0 - 2) / BC); cx <= Math.floor((b.x1 + 2) / BC); cx++) for (let cz = Math.floor((b.z0 - 2) / BC); cz <= Math.floor((b.z1 + 2) / BC); cz++) {
      const k = cx * 4096 + cz; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b);
    }
  }
  H.bgrid = grid;
  H.ready = true;
}
// Bina ayak izine (1,5 m pay) en yakın bina ya da null
export function buildingNear(x, z, pad = 1.5) {
  const G = HILL.bgrid; if (!G) return null;
  const L = G.get(Math.floor(x / BC) * 4096 + Math.floor(z / BC)); if (!L) return null;
  let best = null, bd = pad;
  for (const b of L) {
    const ex = Math.max(b.x0 - x, 0, x - b.x1), ez = Math.max(b.z0 - z, 0, z - b.z1), d = Math.hypot(ex, ez);
    if (d < bd || (d === 0 && bd === 0)) { bd = d; best = b; if (d === 0) break; }
  }
  return best;
}
// Kurulum sırasında nesne kaldırma payı: bina yakınında bina tabanı, değilse yerel yamaç
export function liftAt(x, z) {
  if (!YK.active) return 0;
  if (YK.constLift !== null) return YK.constLift;
  return ykLift(x, z);
}
// Kurulumdan sonra da aynı kural (oyun sırasında eşyaya göre konan NPC: bankta oturan vb.)
export function ykLift(x, z) {
  if (!inHill(x, z, 2)) return 0;
  const b = buildingNear(x, z);
  return b && b.yk ? b.yk.base : hillH(x, z);
}
