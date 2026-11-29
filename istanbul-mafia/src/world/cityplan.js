// [şehir] Ş2 + Ş4 — Şehir planı: semt dokusu (renk/üslup), Akaretler sıra evleri, Beşiktaş bar sokağı, sanayi sitesi
// (tamirciler, alçak depolar, tır parkı), otogar (peronlar, şehirlerarası otobüsler), Beşiktaş stadyumu (kurgusal "Kartal Arena"),
// büyük reklam panoları (kurgusal reklamlar, mevcut atlas).
// Rastgele sayı kullanmaz (bina kimliği tabanlı karma): harita tohumu, görev ve villa yerleri değişmez; bina sayısı aynı kalır.
// applyCityPlan: harita sonrası, binalar çizilmeden ÖNCE (city_shops.placeCityShops sonunda) · paintCityPlan: zemin maskesi ·
// buildCityPlan: yapılar (city.buildParks içinde).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeoBuilder } from './instancer.js';
import { makeCanvas, AD_COUNT } from '../core/textures.js';

export const CITY_PLAN = { otogar: null, stadium: null, sanayi: [], akaretler: [], barStreet: [], garages: [] };
const hash = (n) => { let x = (n * 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; return (x ^ (x >>> 13)) >>> 0; };

// Semt renk/üslup tabloları (PALETTE indisleri, buildings.js) — gerçek İstanbul: Beyoğlu tuğla/taş sıcak tonlar, Fatih ahşap-sıva
// açık tonlar, Beşiktaş/Kadıköy sıva modern açık tonlar, Üsküdar ahşap köşk renkleri, Eyüp alçak bej-toprak.
const DISTRICT_LOOK = {
  beyoglu: { cols: [0, 1, 2, 7, 10, 11, 14], brick: 0.42 },
  fatih: { cols: [3, 0, 10, 13, 6, 1], brick: 0.18 },
  besiktas: { cols: [5, 4, 9, 12, 0, 13], brick: 0.1 },
  uskudar: { cols: [6, 3, 0, 13, 8, 10], brick: 0.06 },
  kadikoy: { cols: [5, 9, 8, 4, 13, 2], brick: 0.12 },
  eyup: { cols: [1, 11, 14, 0, 10], brick: 0.08 },
};
const GARAGE_NAMES = ['Usta Kemal Oto Tamir', 'Kardeşler Oto Sanayi', 'Hızır Usta Kaporta', 'Yıldırım Motor Revizyon'];
const BAR_NAMES = ['Kuzgun Bar', 'Gece Kuşu Meyhanesi', 'Çarşı Birahanesi', 'Kartal Pub', 'Liman Bar'];

function findPark(map, x, z) {
  let best = null, bd = 1e9;
  for (const b of map.parks) { if (b.landmark) continue; const d = Math.hypot(b.cx - x, b.cz - z); if (d < bd) { bd = d; best = b; } }
  return bd < 60 ? best : null;
}
function toZone(map, b, zone) { map.parks.splice(map.parks.indexOf(b), 1); b.kind = 'zone'; b.zone = zone; }

export function applyCityPlan(map, shops) {
  const P = CITY_PLAN;
  P.sanayi.length = 0; P.akaretler.length = 0; P.barStreet.length = 0; P.garages.length = 0;
  const free = (b) => b.type === 'apartment' && !b.tower && !b.villa && !b.forSale;
  // --- 1) semt dokusu: yalnız renk ve cephe üslubu (kat/yükseklik ve kapılar aynı) ---
  for (const b of map.buildings) {
    if (!free(b)) continue;
    const L = DISTRICT_LOOK[b.district.id]; if (!L) continue;
    const h = hash(b.id + 17);
    b.colorIdx = L.cols[h % L.cols.length] + 15 * ((h >>> 8) % 50); // PALETTE[colorIdx % 15] seçilir; üst bitler cephe çeşitliliği
    if (b.style === 'plaster' || b.style === 'brick') b.style = ((h >>> 4) % 100) / 100 < L.brick ? 'brick' : 'plaster';
  }
  // --- 2) Akaretler sıra evleri: Dolmabahçe'nin kuzeybatısındaki Beşiktaş blokları — 5 katlı, tek tip tuğla cephe, düz çatı ---
  for (const k of map.blocks) {
    if (k.kind !== 'city' || k.district.id !== 'besiktas' || Math.hypot(k.cx - 95, k.cz + 290) > 75) continue;
    for (const b of map.buildings) if (b.block === k.id && free(b)) { b.style = 'brick'; b.floors = 5; b.h = 5 * 3.2 + 0.6; b.roof = 'flat'; b.colorIdx = 7; b.sign = -1; P.akaretler.push(b); }
  }
  // --- 3) sanayi sitesi: Fatih'in batı kenarı (x < −860, z > 380) — alçak depolar, gri cephe; 3 tamirci ---
  for (const k of map.blocks) {
    if (k.kind !== 'city' || k.cx > -860 || k.cz < 380) continue;
    k.sanayi = true;
    for (const b of map.buildings) if (b.block === k.id && free(b)) { b.floors = 1 + (hash(b.id) % 2); b.h = b.floors * 4.2 + 0.6; b.roof = 'flat'; b.style = 'official'; b.colorIdx = 12 + 15 * (hash(b.id) % 7); b.sign = -1; P.sanayi.push(b); }
  }
  const sel = P.sanayi.filter((b) => b.door.nz !== 0 && b.x1 - b.x0 >= 10).sort((a, b) => a.id - b.id);
  for (let i = 0; i < 3 && sel.length; i++) {
    const b = sel[Math.floor((i + 0.5) * sel.length / 3)]; if (!b || b.type !== 'apartment') continue;
    b.type = 'garage'; b.name = GARAGE_NAMES[i]; b.sign = -1; if (!map.specials.includes(b)) map.specials.push(b); P.garages.push(b);
  }
  // --- 4) bar sokağı: Beşiktaş çarşısı (kafe teraslı 4 bar, aynı sokak cephesi) ---
  if (shops && shops.makeCafe) {
    const cands = map.buildings.filter((b) => free(b) && b.type === 'apartment' && b.district.id === 'besiktas' && b.door.nz !== 0 && b.x1 - b.x0 >= 10 && b.z1 - b.z0 >= 14.5 && Math.hypot(b.door.x - 20, b.door.z + 560) < 140);
    // aynı blok ve aynı cephe (kapı yönü) — en kalabalık grup
    const groups = new Map(); for (const b of cands) { const key = b.block + ':' + b.door.nz; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(b); }
    let best = []; for (const g of groups.values()) if (g.length > best.length) best = g;
    best.sort((a, b) => a.x0 - b.x0).slice(0, 4).forEach((b, i) => {
      shops.makeCafe(b, BAR_NAMES[i]); b.type = 'kafe'; b.bar = true; b.sign = -1;
      if (!map.specials.includes(b)) map.specials.push(b); shops.list.push(b); P.barStreet.push(b);
    });
  }
  // --- 5) otogar ve stadyum: iki rastgele park bloğu (simge yapı arsası değil) ---
  const og = findPark(map, -924, -159); if (og) { toZone(map, og, 'otogar'); P.otogar = og; }
  const st = findPark(map, -88, -337); if (st) { toZone(map, st, 'stadium'); P.stadium = st; }
  return P;
}

export function paintCityPlan(paint) {
  const AS = [255, 0, 0, 0], PV = [0, 255, 0, 0], GR = [0, 0, 255, 0];
  const O = CITY_PLAN.otogar; if (O) { paint.rect(O.x0, O.z0, O.x1, O.z1, AS); paint.rect(O.x0, O.z0, O.x1, O.z0 + 10, PV); }
  const S = CITY_PLAN.stadium; if (S) { paint.rect(S.x0, S.z0, S.x1, S.z1, PV); paint.rect(S.cx - 26, S.cz - 17, S.cx + 26, S.cz + 17, GR); }
}

// ---- yazı atlası ----
const ROWS = ['BÜYÜK İSTANBUL OTOGARI', 'KARTAL ARENA', 'OTO SANAYİ SİTESİ', 'PERON 1–12', 'İSTANBUL · ANKARA · İZMİR'];
let _tex = null;
function atlas() {
  if (_tex) return _tex;
  const c = makeCanvas(1024, 128 * ROWS.length), g = c.getContext('2d');
  ROWS.forEach((t, i) => {
    const y = i * 128;
    g.fillStyle = i === 1 ? '#111111' : i === 2 ? '#1d3d6e' : '#0f4f8a'; g.fillRect(0, y, 1024, 128);
    g.fillStyle = i === 1 ? '#ffffff' : '#ffffff'; g.font = 'bold 66px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 512, y + 66);
    if (i === 1) { g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.strokeRect(10, y + 10, 1004, 108); }
  });
  _tex = new THREE.CanvasTexture(c); _tex.colorSpace = THREE.SRGBColorSpace; _tex.anisotropy = 4;
  return _tex;
}
function plate(row, w, h, ry, x, y, z) {
  const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / ROWS.length);
  g.rotateY(ry); g.translate(x, y, z); return g;
}
// şehirlerarası otobüs / tır (statik, +Z burun)
function coach(gb, x, z, ry, col) {
  const o = (lx, lz) => [x + Math.sin(ry) * lz + Math.cos(ry) * lx, z + Math.cos(ry) * lz - Math.sin(ry) * lx];
  const [cx, cz] = o(0, 0);
  gb.box(2.5, 3.2, 12, { x: cx, z: cz, y: 0.45, ry, color: col, rough: 0.4, metal: 0.2 });
  gb.box(2.52, 1.0, 10.6, { x: cx, z: cz, y: 2.0, ry, color: 0x1a222a, rough: 0.1, metal: 0.4 });
  const [fx, fz] = o(0, 6.0); gb.box(2.3, 1.6, 0.06, { x: fx, z: fz, y: 1.7, ry, color: 0x1a222a, rough: 0.1 });
  for (const lz of [-4, 3.6]) for (const lx of [-1.15, 1.15]) { const [wx, wz] = o(lx, lz); gb.cyl(0.5, 0.5, 0.3, 10, { x: wx, z: wz, y: 0.0, rz: Math.PI / 2, ry, color: 0x161616 }); }
}
function tir(gb, x, z, ry, col) {
  const o = (lz) => [x + Math.sin(ry) * lz, z + Math.cos(ry) * lz];
  const [kx, kz] = o(7.2); gb.box(2.5, 3.0, 2.6, { x: kx, z: kz, y: 0.6, ry, color: col, rough: 0.4, metal: 0.3 });
  const [gx, gz] = o(8.52); gb.box(2.2, 1.0, 0.05, { x: gx, z: gz, y: 2.3, ry, color: 0x1a222a, rough: 0.1 });
  const [tx, tz] = o(-0.8); gb.box(2.55, 3.0, 13.2, { x: tx, z: tz, y: 1.1, ry, color: 0xe4e4e0, rough: 0.6 });
  for (const lz of [-5.6, -4.4, 7.2]) for (const lx of [-1.1, 1.1]) { const wx = x + Math.sin(ry) * lz + Math.cos(ry) * lx, wz = z + Math.cos(ry) * lz - Math.sin(ry) * lx; gb.cyl(0.5, 0.5, 0.35, 10, { x: wx, z: wz, rz: Math.PI / 2, ry, color: 0x161616 }); }
}

export function buildCityPlan(city) {
  const cols = city.physics.city, gb = new GeoBuilder(), plates = [], P = city.props;
  const box = (x0, z0, x1, z1, y0, y1, tag) => cols.add(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), y0, y1, tag);
  const billboard = (x, z, rot, ad) => { P.billboard.addTRS(x, 0, z, rot); city.addAd(x, 7 + 1.8, z, rot, ad % AD_COUNT, 7.0, 3.4, 0.01); cols.addCircle(x, z, 0.35, 0, 7, 'billboard'); cols.addLocal(x, z, rot, 0, -0.25, 7.4, 0.35, 7.1, 10.8, 'billboard'); };
  const stats = { otogar: 0, stadium: 0, tir: 0, ads: 0 };
  // ================= otogar =================
  const O = CITY_PLAN.otogar;
  if (O) {
    const w = O.x1 - O.x0, d = O.z1 - O.z0;
    // terminal binası (kuzey kenar) + tabela
    city.addZoneBuilding(O.x0 + 8, O.z0 + 1, O.x1 - 8, O.z0 + 9, 7.5, 0, '#d9d6cf', 0, 0);
    plates.push(plate(0, 22, 2.2, 0, (O.x0 + O.x1) / 2, 6.2, O.z0 + 9.06), plate(4, 14, 1.4, 0, (O.x0 + O.x1) / 2, 3.6, O.z0 + 9.06));
    // iki peron saçağı (doğu-batı), kolonlar; altında 6'şar otobüs (burun kuzeye, peron kenarına)
    const rows = [O.z0 + 26, O.z0 + 48].filter((zz) => zz < O.z1 - 14);
    const CO = [0xb8262b, 0x1d5aa8, 0xf2f2f2, 0x2d7a3a, 0xe8b830, 0x4a2a6a];
    rows.forEach((pz, ri) => {
      gb.box(w - 12, 0.35, 7, { x: (O.x0 + O.x1) / 2, z: pz, y: 5.2, color: 0xe6e8ea, rough: 0.5, metal: 0.2 });
      box(O.x0 + 6, pz - 3.5, O.x1 - 6, pz + 3.5, 5.2, 5.55, 'canopy');
      gb.box(w - 12, 0.18, 3.2, { x: (O.x0 + O.x1) / 2, z: pz - 2.2, color: 0xc8c3b8, rough: 0.8 }); box(O.x0 + 6, pz - 3.8, O.x1 - 6, pz - 0.6, 0, 0.18, 'curb'); // peron kaldırımı
      for (let x = O.x0 + 8; x < O.x1 - 6; x += 9) { gb.box(0.35, 5.2, 0.35, { x, z: pz - 2.2, color: 0x6b7680, metal: 0.5 }); cols.addCircle(x, pz - 2.2, 0.25, 0, 5.2, 'column'); }
      for (let i = 0; i < 6; i++) {
        const x = O.x0 + 12 + i * ((w - 24) / 5); if (x > O.x1 - 10) break;
        coach(gb, x, pz + 6.5, Math.PI, CO[(i + ri * 3) % CO.length]); cols.addOBB(x, pz + 6.5, 2.5, 12, 0, 0, 3.6, 'bus'); stats.otogar++;
      }
      city.addLight((O.x0 + O.x1) / 2, 5.0, pz, 0xfff0d0, 0.8, true, 0.02);
    });
    plates.push(plate(3, 7, 0.9, Math.PI, (O.x0 + O.x1) / 2, 4.6, rows[0] - 3.6));
    // tır parkı (güney kenar)
    for (let i = 0; i < 4; i++) { const x = O.x0 + 10 + i * 8; if (x > O.x1 - 8) break; tir(gb, x, O.z1 - 12, 0, [0x2b4a8a, 0xb8262b, 0xdedede, 0x2d6a3a][i]); cols.addOBB(x, O.z1 - 12 + 0.55, 2.6, 16, 0, 0, 4.1, 'truck'); stats.tir++; }
    billboard(O.x1 - 3, O.z0 + 14, -Math.PI / 2, 3); stats.ads++;
    void d;
  }
  // ================= stadyum (Kartal Arena) =================
  const S = CITY_PLAN.stadium;
  if (S) {
    const cx = S.cx, cz = S.cz, hx = Math.min(44, (S.x1 - S.x0) / 2 - 3), hz = Math.min(36, (S.z1 - S.z0) / 2 - 3);
    // saha çizgileri
    const Wc = new THREE.Color(0xf4f4f0);
    city.mark(cx, cz, 0.15, 34, 0, Wc, 0.006); city.mark(cx - 26, cz, 0.15, 34, 0, Wc, 0.006); city.mark(cx + 26, cz, 0.15, 34, 0, Wc, 0.006);
    city.mark(cx, cz - 17, 52, 0.15, 0, Wc, 0.006); city.mark(cx, cz + 17, 52, 0.15, 0, Wc, 0.006);
    // dört tribün: basamaklı (8 sıra), arka duvar, çatı saçağı; köşe girişleri açık
    const TR = 8, step = 0.9, rise = 0.8;
    const stand = (axis, s) => {
      const inner = axis === 'x' ? 28 : 19, len = axis === 'x' ? 2 * 17 + 2 : 2 * 26 + 2;
      for (let i = 0; i < TR; i++) {
        const off = inner + i * step, h = 0.6 + i * rise;
        const x0 = axis === 'x' ? cx + s * off : cx - len / 2, x1 = axis === 'x' ? cx + s * (off + step) : cx + len / 2;
        const z0 = axis === 'x' ? cz - len / 2 : cz + s * off, z1 = axis === 'x' ? cz + len / 2 : cz + s * (off + step);
        gb.box(Math.abs(x1 - x0), h, Math.abs(z1 - z0), { x: (x0 + x1) / 2, z: (z0 + z1) / 2, color: i % 2 ? 0x2b2b2b : 0xf2f2f2, rough: 0.7 });
        box(x0, z0, x1, z1, 0, h, 'stand');
      }
      const ob = inner + TR * step, Hh = 0.6 + TR * rise + 2;
      const bx = axis === 'x' ? cx + s * (ob + 0.4) : cx, bz = axis === 'x' ? cz : cz + s * (ob + 0.4);
      gb.box(axis === 'x' ? 0.8 : len, Hh, axis === 'x' ? len : 0.8, { x: bx, z: bz, color: 0x1a1a1a, rough: 0.6 });
      box(bx - (axis === 'x' ? 0.4 : len / 2), bz - (axis === 'x' ? len / 2 : 0.4), bx + (axis === 'x' ? 0.4 : len / 2), bz + (axis === 'x' ? len / 2 : 0.4), 0, Hh, 'stadiumWall');
      const rc = inner + TR * step * 0.45;
      gb.box(axis === 'x' ? TR * step + 1 : len, 0.4, axis === 'x' ? len : TR * step + 1, { x: axis === 'x' ? cx + s * rc : cx, z: axis === 'x' ? cz : cz + s * rc, y: Hh + 1.6, color: 0xdcdcdc, rough: 0.5, metal: 0.3 });
      return Hh;
    };
    const Hh = Math.max(stand('x', -1), stand('x', 1), stand('z', -1), stand('z', 1));
    void hx; void hz;
    // kale direkleri
    for (const s of [-1, 1]) { gb.box(0.12, 2.44, 7.3, { x: cx + s * 26, z: cz, color: 0xffffff, rough: 0.4 }); gb.box(0.12, 0.12, 7.3, { x: cx + s * 26, z: cz, y: 2.44, color: 0xffffff }); cols.add(cx + s * 26 - 0.1, cz - 3.7, cx + s * 26 + 0.1, cz + 3.7, 0, 2.5, 'goal').noClimb = true; }
    // ışık kuleleri (köşeler)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = cx + sx * 37, z = cz + sz * 28;
      gb.cyl(0.35, 0.5, 30, 8, { x, z, color: 0x8a9096, metal: 0.6 }); gb.box(3.4, 2.2, 0.5, { x, z, y: 30, color: 0xfffbe8, emis: 1.4, rough: 0.4 });
      cols.addCircle(x, z, 0.5, 0, 30, 'pole'); city.addLight(x - sx * 1.5, 30, z - sz * 1.5, 0xfff6e0, 1.2, true, 0.02);
    }
    plates.push(plate(1, 20, 2.5, 0, cx, Hh + 3.6, cz + 19 + TR * step + 1.05), plate(1, 20, 2.5, Math.PI, cx, Hh + 3.6, cz - 19 - TR * step - 1.05));
    billboard(S.x1 - 2, S.z1 - 4, Math.PI / 2, 5); stats.ads++;
    stats.stadium = 1;
  }
  // ================= sanayi sitesi: tabela + yol kenarı tamirci önü eşyası (lastik yığını) =================
  for (const b of CITY_PLAN.garages) {
    const nz = b.door.nz, z = b.door.z + nz * 1.6;
    for (let k = 0; k < 3; k++) { gb.cyl(0.42, 0.42, 0.28 * 3, 12, { x: b.door.x + 3 + k * 0.95, z, color: 0x151515, rough: 0.9 }); }
    cols.addCircle(b.door.x + 3.95, z, 1.4, 0, 0.9, 'tires');
  }
  const SB = CITY_PLAN.sanayi.find((b) => b.door.nz !== 0);
  if (SB) plates.push(plate(2, 12, 1.4, SB.door.nz > 0 ? 0 : Math.PI, (SB.x0 + SB.x1) / 2, SB.h + 1.2, SB.door.nz > 0 ? SB.z1 + 0.05 : SB.z0 - 0.05));
  // ================= ağlar =================
  if (gb.parts.length) { const g = gb.build(); const m = new THREE.Mesh(g, city.propsMat2); m.castShadow = city.quality !== 'low'; m.receiveShadow = true; city.group.add(m); stats.tris = g.attributes.position.count / 3; }
  if (plates.length) { const sg = mergeGeometries(plates, false); sg.computeBoundingSphere(); city.group.add(new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ map: atlas(), roughness: 0.6, emissive: 0xffffff, emissiveMap: atlas(), emissiveIntensity: 0.25 }))); } // tek yüz: tabelanın arkası içeriden ters okunmasın
  city.cityPlan = stats;
  return stats;
}
