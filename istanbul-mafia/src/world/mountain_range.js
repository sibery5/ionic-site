// [SON2] Harita dışındaki sıradağlar (x > 1000) — yükseklik fonksiyonları (three.js bağımlılığı yok; node ile ölçülür).
//
// 3.1 sorunu: silüet dağın haritadaki yamacını x = 1000'deki değeriyle 1,8 katına dek "sürdürüyordu"; doğuya bakınca
// 150–200 m'lik tek parça düz tümsek görünüyordu (x profilinde 0 belirgin tepe, z boyunca 1–2 kambur).
// Yeni yapı: harita kenarına dikişsiz bağlanan etek → vadiyle ayrılmış üç sırt (kayalık ana kütle önde, gerideki daha yüksek)
// → sırtları yarıp inen dereler (sırta dik vadi oluğu) → yukarıda kaya basamakları (dik kaya yüzleri) → en arkada
// hava perspektifiyle soluklaşan uzak sıradağ katmanları (farLayerHeight, ayrı ağ).
import { terrainHeight, MOUNTAIN } from './terrain.js';

const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function h2(x, z, s) { let h = (x * 374761393 + z * 668265263 + s * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vn(x, z, s) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = h2(xi, zi, s), b = h2(xi + 1, zi, s), c = h2(xi, zi + 1, s), d = h2(xi + 1, zi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// sırt gürültüsü (keskin tepe çizgileri)
function ridged(x, z, s, oct) {
  let sum = 0, amp = 0.55, f = 1, w = 1;
  for (let o = 0; o < oct; o++) {
    let n = 1 - Math.abs(vn(x * f, z * f, s + o) * 2 - 1); n *= n; n *= w; w = Math.min(1, n * 1.7);
    sum += n * amp; amp *= 0.5; f *= 2.05;
  }
  return sum; // ~0..1
}

// sırtlar: [tepe çizgisinin haritadan uzaklığı (m), tepe yüksekliği, değişim, batı yarı genişlik, doğu yarı genişlik, z ölçeği, tohum, z zarfı]
const RIDGES = [
  { u: 130, A: 165, dA: 80, Ww: 100, We: 90, zs: 150, seed: 11, env: [140, 330, 930, 760] }, // kayalık ana kütle
  { u: 360, A: 210, dA: 85, Ww: 110, We: 100, zs: 190, seed: 23, env: [40, 280, 1050, 820] },
  { u: 600, A: 265, dA: 100, Ww: 135, We: 140, zs: 230, seed: 37, env: [-120, 220, 1180, 860] },
];
const crestU = (r, z) => r.u + 28 * Math.sin(z * 0.0083 + r.seed) + 14 * Math.sin(z * 0.021 + r.seed * 2.3);

// harita kenarının yüksekliği (x = 1000 dikişi); orman kuşağının dışında 40 m'de sıfıra iner
function edgeHeight(z) {
  const M = MOUNTAIN;
  if (!M.ready) return 0;
  const zc = Math.max(M.z0, Math.min(M.z1, z));
  const fade = z < M.z0 ? Math.max(0, 1 - (M.z0 - z) / 40) : z > M.z1 ? Math.max(0, 1 - (z - M.z1) / 40) : 1;
  return (terrainHeight(1000, zc) ?? 0) * fade;
}

// Yakın sıradağ yüksekliği (x ≥ 999). x = 1000'de haritadaki arazinin kenarına eşit (dikiş yok).
export function rangeHeight(x, z) {
  const u = x - 1000, E = edgeHeight(z);
  let h = 0;
  for (const r of RIDGES) {
    const env = ss(r.env[0], r.env[1], z) * ss(r.env[2], r.env[3], z);
    if (env <= 0) continue;
    // tepe dizisi: z boyunca sivri doruklar ve aralarında boyunlar
    // (iki oktav + yumuşak gürültü: tek oktavlı sırt gürültüsü iğne gibi sivri doruklar veriyordu — Dolomit değil Aydos)
    const pk = 0.55 * ridged(z / r.zs, r.seed * 7.1, r.seed, 2) + 0.45 * vn(z / (r.zs * 0.6), r.seed * 3.3, r.seed + 9);
    const A = (r.A + r.dA * (pk - 0.45)) * env;
    const d = u - crestU(r, z), W = d < 0 ? r.Ww : r.We;
    let p = Math.max(0, 1 - (d / W) * (d / W)); p = p * p * (1.6 - 0.6 * p); // yamaçta içbükey (aşağıda yayvan, sırtta dik)
    // dereler: sırta dik inen oluklar (z'de hızlı, x'te yavaş değişen gürültü). Yalnız yamacın ortasını oyar (p(1-p)):
    // tepe çizgisine çarpan oluk ±%20 genlikle 34 m'de bir iğne gibi sivri doruk üretiyordu.
    const gully = ridged(x / 160, z / 38, r.seed + 3, 2);
    const rr = A * (p - 1.3 * gully * p * (1 - p));
    h = Math.max(h, rr) + Math.min(h, rr) * 0.12; // yumuşak birleşim: etekler birbirine dolar, vadiler kalır
  }
  // ince doku (kaya tümsekleri)
  h += (vn(x / 23, z / 23, 5) - 0.5) * 7 + (vn(x / 9, z / 9, 6) - 0.5) * 2.5;
  // kaya basamakları: ağaç sınırının üstünde dik yüzler + düz şeritler (katmanlı kireçtaşı)
  const ter = ss(95, 150, h) * 0.55, st = 13, t = h / st, f = t - Math.floor(t);
  h = h * (1 - ter) + (Math.floor(t) + ss(0.3, 0.7, f)) * st * ter;
  // harita kenarı: kenar yüksekliği yavaşça söner, sırt eteği yükselir; ilk 45 m'de kenara dikişsiz bağlanır
  const H = Math.max(h, E * (1 - ss(0, 170, u)) + h * 0.3);
  const b = ss(0, 45, u);
  return Math.max(-6, E * (1 - b) + H * b - 0.6 * Math.max(0, 1 - u / 30) * b);
}

// Uzak sıradağ katmanları (x 1700..3700): her katman kendi tepe çizgisi; gerideki daha yüksek, daha soluk (malzeme)
export const FAR_LAYERS = [
  { u: 1050, A: 300, W: 260, seed: 51 },
  { u: 1550, A: 380, W: 320, seed: 63 },
  { u: 2250, A: 470, W: 420, seed: 77 },
];
export function farLayerHeight(x, z) {
  const u = x - 1000;
  let h = 0;
  for (const L of FAR_LAYERS) {
    const env = ss(-1100, -300, z) * ss(2300, 1500, z) * 0.6 + 0.4;
    const pk = ridged(z / (L.W * 0.9), L.seed, L.seed, 4);
    const A = L.A * (0.55 + 0.75 * pk) * env;
    const d = (u - L.u - 60 * Math.sin(z * 0.003 + L.seed)) / L.W;
    const p = Math.max(0, 1 - d * d);
    const rr = A * p * p * (0.8 + 0.3 * ridged(x / 300, z / 70, L.seed + 2, 2));
    h = Math.max(h, rr) + Math.min(h, rr) * 0.1;
  }
  return h - 20;
}
