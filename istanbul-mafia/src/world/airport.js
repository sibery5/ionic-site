// [şehir] Ş3 — Boğaziçi Havalimanı (mevcut AIRPORT sınırı içinde, x 800–985, z −985…−380):
// iki paralel pist (36R/18L 550 m, 36L/18R 450 m — dünya 2 km olduğu için 1,2 km sığmaz; sınırdaki en uzun),
// taksi yolu ve bağlantılar, içi yürünebilir iki katlı terminal (check-in bankoları, yürüyen merdivenler, kapı katı,
// uçuş bilgi panosu), yolcu köprüleri (körük), kule, apronda park etmiş yolcu uçakları ve iniş/kalkış yapan uçaklar
// (kurgusal "Boğaziçi Hava Yolları"). Yapılar eşya malzemesiyle tek birleşik ağ; yazılar tek tuval atlası.
// Yerleşim (batıdan doğuya): şehir tarafı geliş yolu x 810–824 · terminal x 826–858 · apron x 858–893 · taksi yolu x 893–905 ·
// pist 2 x 908–926 · pist 1 x 930–962 (eski pist; oyuncu uçağı doğma noktası aynı).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeoBuilder } from './instancer.js';
import { makeCanvas } from '../core/textures.js';
import { AIRPORT as AP } from './map.js';
import { SHAPE_OBB } from './physics.js'; // [Ş4] hareket eden uçak kutuları

// ---- yerleşim sabitleri ----
export const TERM = { x0: 826, x1: 858, z0: -800, z1: -620, h: 13, mez: 6.0, mezX: 845 };
const LAND = { x0: 810, x1: 824 }; // geliş yolu (kaldırım terminal cephesinde)
const APRON = { x0: 858, x1: 893 };
export const RWY2 = { x0: 908, x1: 926, z0: -930, z1: -480 };
const TWY = { x0: 893, x1: 905 };
// harita/mini harita zemin çiziminden önce de doğru olsun diye modül yüklenirken yazılır
AP.runway2 = RWY2; AP.taxiway = { x0: TWY.x0, x1: TWY.x1, z0: -945, z1: -440 }; AP.apron = { x0: APRON.x0, x1: APRON.x1, z0: TERM.z0 - 10, z1: TERM.z1 + 4 };
const GATES = [-780, -745, -710, -675, -640]; // yolcu köprüsü z konumları (kapı A1…A5)
const ESC = [{ z: -711, w: 1.3 }, { z: -703, w: 1.3 }]; // yürüyen merdivenler (doğuya doğru yükselir)
const ESC_X0 = TERM.mezX - 12, ESC_RUN = 0.4, ESC_RISE = 0.2;

const WHITE = 0xf2f3f5, NAVY = 0x15335e, RED = 0xb8262b, GLASS = 0x1e3446, STEEL = 0x6b7680, CONC = 0xb3b0a8, FLOOR = 0xd9d4ca;

// ---- yolcu uçağı modeli (≈ 0,75 ölçek dar gövde: 28 m boy, 26 m kanat) — +Z burun ----
export function airlinerGeometry() {
  const g = new GeoBuilder();
  const L = 28, R = 1.55, yC = 2.6;
  const body = new THREE.CylinderGeometry(R, R, L * 0.72, 16, 1); body.rotateX(Math.PI / 2);
  g.add(body, { y: yC, color: WHITE, rough: 0.35, metal: 0.2 });
  const nose = new THREE.SphereGeometry(R, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2); nose.rotateX(Math.PI / 2); nose.scale(1, 1, 1.9);
  g.add(nose, { y: yC, z: L * 0.36, color: WHITE, rough: 0.35, metal: 0.2 });
  const tail = new THREE.CylinderGeometry(R, 0.35, L * 0.22, 16, 1); tail.rotateX(-Math.PI / 2); tail.translate(0, 0.5, 0);
  g.add(tail, { y: yC, z: -L * 0.47, color: WHITE, rough: 0.35, metal: 0.2 });
  g.box(0.08, 0.38, L * 0.6, { x: R * 0.985, y: yC + 0.25, z: 0.5, color: 0x1a2028, rough: 0.2 }); // pencere bantları
  g.box(0.08, 0.38, L * 0.6, { x: -R * 0.985, y: yC + 0.25, z: 0.5, color: 0x1a2028, rough: 0.2 });
  g.box(0.1, 0.22, L * 0.7, { x: R * 0.99, y: yC - 0.35, color: NAVY, rough: 0.4 }); // gövde şeridi
  g.box(0.1, 0.22, L * 0.7, { x: -R * 0.99, y: yC - 0.35, color: NAVY, rough: 0.4 });
  g.box(1.6, 0.45, 0.6, { y: yC + 0.9, z: L * 0.42, color: 0x1a2028, rough: 0.1 }); // kokpit camı
  // kanatlar (ok açılı) + motorlar
  for (const s of [-1, 1]) {
    const w = new THREE.BoxGeometry(11.5, 0.28, 3.6); const p = w.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), t = (x + 5.75) / 11.5; p.setZ(i, p.getZ(i) * (1 - 0.55 * t) - t * 3.2); p.setY(i, p.getY(i) + t * 0.7); }
    w.computeVertexNormals(); w.translate(s * (R + 5.6), 0, 0); if (s < 0) w.scale(1, 1, 1);
    g.add(w, { y: yC - 0.7, z: 1.0, color: 0xdfe2e6, rough: 0.4, metal: 0.3 });
    g.cyl(0.85, 0.75, 3.2, 14, { x: s * 4.6, y: yC - 1.75, z: 2.4, rx: Math.PI / 2, color: 0xd7dade, rough: 0.3, metal: 0.4 });
    g.cyl(0.62, 0.62, 0.1, 14, { x: s * 4.6, y: yC - 1.75, z: 4.05, rx: Math.PI / 2, color: 0x24282c, rough: 0.6 });
    // yatay stabilizör
    const hs = new THREE.BoxGeometry(4.6, 0.16, 1.8); const q = hs.attributes.position;
    for (let i = 0; i < q.count; i++) { const t = (q.getX(i) + 2.3) / 4.6; q.setZ(i, q.getZ(i) * (1 - 0.5 * t) - t * 1.2); }
    hs.computeVertexNormals(); hs.translate(s * 2.6, 0, 0);
    g.add(hs, { y: yC + 0.5, z: -L * 0.5 + 0.8, color: WHITE, rough: 0.4 });
  }
  // dikey stabilizör (kuyruk: kırmızı, lacivert şerit)
  const vs = new THREE.BoxGeometry(0.22, 4.8, 3.6); const vp = vs.attributes.position;
  for (let i = 0; i < vp.count; i++) { const t = (vp.getY(i) + 2.4) / 4.8; vp.setZ(i, vp.getZ(i) * (1 - 0.45 * t) - t * 2.2); }
  vs.computeVertexNormals();
  g.add(vs, { y: yC + 3.4, z: -L * 0.46, color: RED, rough: 0.4 });
  g.box(0.24, 0.5, 2.4, { y: yC + 3.0, z: -L * 0.5 + 0.4, color: NAVY, rough: 0.4 });
  // iniş takımı
  g.cyl(0.08, 0.08, 1.5, 6, { y: 0.4, z: L * 0.3, color: 0x555555, metal: 0.6 }); g.cyl(0.35, 0.35, 0.3, 10, { y: 0.35, z: L * 0.3, rz: Math.PI / 2, color: 0x1b1b1b });
  for (const s of [-1, 1]) { g.cyl(0.12, 0.12, 1.4, 6, { x: s * 2.4, y: 0.5, z: 0.2, color: 0x555555, metal: 0.6 }); g.cyl(0.5, 0.5, 0.5, 12, { x: s * 2.4, y: 0.5, z: 0.2, rz: Math.PI / 2, color: 0x1b1b1b }); }
  // dış ışıklar
  g.sphere(0.12, { x: -(R + 11.1), y: yC - 0.1, z: -2.4, color: 0xff2020, emis: 2.5 }, 6, 4);
  g.sphere(0.12, { x: R + 11.1, y: yC - 0.1, z: -2.4, color: 0x20ff40, emis: 2.5 }, 6, 4);
  return g.build();
}

// ---- yazı atlası ----
const ROWS = ['BOĞAZİÇİ HAVALİMANI', 'DIŞ HATLAR · GİDİŞ', 'CHECK-IN 1–12', 'KAPILAR A1–A5  ↑', 'BOĞAZİÇİ HAVA YOLLARI', 'FIDS'];
let _tex = null;
function atlas() {
  if (_tex) return _tex;
  const c = makeCanvas(1024, 768), g = c.getContext('2d');
  ROWS.forEach((t, i) => {
    const y = i * 128;
    if (t === 'FIDS') { // uçuş bilgi panosu
      g.fillStyle = '#0b1220'; g.fillRect(0, y, 1024, 128); g.font = 'bold 20px monospace'; g.textBaseline = 'top';
      const L = [['GİDİŞ', 'SAAT', 'KAPI', 'DURUM'], ['ANKARA', '14:05', 'A1', 'BİNİŞ'], ['İZMİR', '14:30', 'A3', 'ZAMANINDA'], ['TRABZON', '15:10', 'A5', 'ERTELENDİ']];
      L.forEach((r, j) => r.forEach((s, k) => { g.fillStyle = j === 0 ? '#ffd24a' : s === 'ERTELENDİ' ? '#ff6a4a' : '#e8f0ff'; g.fillText(s, 20 + k * 250, y + 8 + j * 29); }));
      return;
    }
    const brand = i === 4;
    g.fillStyle = i === 0 ? '#16324f' : brand ? '#ffffff' : '#ffd24a'; g.fillRect(0, y, 1024, 128);
    g.fillStyle = i === 0 ? '#ffffff' : brand ? '#b8262b' : '#141414';
    g.font = `bold ${i === 0 ? 70 : 60}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 512, y + 66);
    g.textAlign = 'left';
  });
  _tex = new THREE.CanvasTexture(c); _tex.colorSpace = THREE.SRGBColorSpace; _tex.anisotropy = 4;
  return _tex;
}
function plate(row, w, h, ry, x, y, z) {
  const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / ROWS.length);
  g.rotateY(ry); g.translate(x, y, z); return g;
}

// ---- zemin boyası (city.buildGround maskesi) ----
export function paintAirport(paint) {
  const GR = [0, 0, 255, 0], AS = [255, 0, 0, 0], PV = [0, 255, 0, 0];
  paint.rect(AP.x0, AP.z0, AP.x1, AP.z1, GR);
  const r1 = AP.runway;
  paint.rect(r1.x0, r1.z0, r1.x1, r1.z1, AS);
  paint.rect(RWY2.x0, RWY2.z0, RWY2.x1, RWY2.z1, AS);
  paint.rect(TWY.x0, -945, TWY.x1, -440, AS);
  for (const z of [-930, -800, -700, -560, -455]) paint.rect(TWY.x0, z - 8, r1.x0 + 2, z + 8, AS); // bağlantılar
  paint.rect(APRON.x0, TERM.z0 - 10, APRON.x1, TERM.z1 + 4, AS); // apron
  paint.rect(LAND.x0, -810, LAND.x1, -490, AS); // geliş yolu
  paint.rect(AP.x0, -520, LAND.x1, -490, AS); // kapıdan giriş
  paint.rect(LAND.x1, TERM.z0, TERM.x0, TERM.z1, PV); // terminal önü kaldırım
  paint.rect(TERM.x0, TERM.z0, TERM.x1, TERM.z1, PV); // terminal içi zemin
  paint.rect(826, -606, 893, -515, AS); // hangar önü
  paint.rect(AP.x0 + 5, -470, 890, -410, AS); // helipad alanı
}

export function buildAirportWorld(city) {
  const P = city.props, cols = city.physics.city, gb = new GeoBuilder(), plates = [];
  const box = (x0, z0, x1, z1, y0, y1, tag, noClimb) => { const b = cols.add(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), y0, y1, tag); if (noClimb) b.noClimb = true; return b; };
  const W = null, Y = new THREE.Color(0xe8b830);
  AP.hangars.length = 0; AP.planeSpawns.length = 0; AP.heliSpawns.length = 0;

  // ================= pistler, taksi yolu, işaretler, ışıklar =================
  for (const R of [AP.runway, RWY2]) {
    const cx = (R.x0 + R.x1) / 2, w = R.x1 - R.x0;
    for (let z = R.z0 + 60; z < R.z1 - 60; z += 50) city.mark(cx, z, 0.9, 30, 0, W, 0.005);
    city.mark(R.x0 + 1, (R.z0 + R.z1) / 2, 0.9, R.z1 - R.z0 - 4, 0, W, 0.005);
    city.mark(R.x1 - 1, (R.z0 + R.z1) / 2, 0.9, R.z1 - R.z0 - 4, 0, W, 0.005);
    for (const [zEnd, dir] of [[R.z1, -1], [R.z0, 1]]) {
      const n = Math.floor((w - 6) / 3.6);
      for (let i = 0; i < n; i++) { const x = R.x0 + 3 + i * 3.6 + (i >= n / 2 ? 1.6 : 0); city.mark(x, zEnd + dir * 22, 1.8, 30, 0, W, 0.005); }
      for (const dx of [-w / 4, w / 4]) city.mark(cx + dx, zEnd + dir * 150, 3.5, 45, 0, W, 0.005);
    }
    for (let z = R.z0 + 5; z < R.z1; z += 30) for (const x of [R.x0 - 1.2, R.x1 + 1.2]) P.rlight.addTRS(x, 0, z, 0);
  }
  P.rwyNum.addTRS((AP.runway.x0 + AP.runway.x1) / 2, 0, AP.runway.z1 - 52, 0);
  P.rwyNum2.addTRS((AP.runway.x0 + AP.runway.x1) / 2, 0, AP.runway.z0 + 52, Math.PI);
  P.rwyNum.addTRS((RWY2.x0 + RWY2.x1) / 2, 0, RWY2.z1 - 52, 0, 0.8, 1, 0.8);
  P.rwyNum2.addTRS((RWY2.x0 + RWY2.x1) / 2, 0, RWY2.z0 + 52, Math.PI, 0.8, 1, 0.8);
  for (let z = -945; z < -440; z += 6) city.mark((TWY.x0 + TWY.x1) / 2, z + 1.5, 0.3, 3.5, 0, Y, 0.005);
  for (let z = -945; z < -440; z += 40) for (const x of [TWY.x0 - 0.8, TWY.x1 + 0.8]) P.rlight.addTRS(x, 0, z, 0, 0.8, 0.8, 0.8);
  for (const z of [-930, -800, -700, -560, -455]) city.mark((TWY.x1 + AP.runway.x0) / 2, z, AP.runway.x0 - TWY.x1, 0.3, 0, Y, 0.005);
  P.windsock.addTRS(AP.runway.x1 + 8, 0, -620, 0); cols.addCircle(AP.runway.x1 + 8, -620, 0.1, 0, 6, 'pole');

  // ================= hangarlar (ağız apron/taksi yoluna, +x) =================
  for (let i = 0; i < 2; i++) {
    const hx = 851, hz = -545 - i * 38;
    P.hangar.addTRS(hx, 0, hz, Math.PI / 2);
    for (const s of [-1, 1]) cols.add(hx - 25, hz + s * 14 - 1, hx + 25, hz + s * 14 + 1, 0, 10, 'hangar');
    cols.add(hx - 26, hz - 14, hx - 24, hz + 14, 0, 14, 'hangar');
    city.addSign('hangar', hx + 25.2, 10.5, hz, Math.PI / 2, 12, 1.4);
    AP.hangars.push({ x: hx, z: hz, w: 50, d: 28, door: { x: hx + 26, z: hz }, heading: Math.PI / 2 });
    AP.planeSpawns.push({ x: hx + 40, z: hz, heading: Math.PI / 2, type: i === 1 ? 'jet' : 'prop' });
  }
  AP.planeSpawns.push({ x: AP.runway.start.x, z: AP.runway.start.z, heading: Math.PI, type: 'runway' });
  for (const h of AP.helipads) { P.helipad.addTRS(h.x, 0, h.z, 0); AP.heliSpawns.push({ x: h.x, z: h.z, heading: 0 }); }

  // ================= terminal (içi yürünebilir) =================
  const T = TERM, cz = (T.z0 + T.z1) / 2, len = T.z1 - T.z0;
  AP.terminal = { x0: T.x0, z0: T.z0, x1: T.x1, z1: T.z1, door: { x: T.x0 - 1, z: -720 }, walkable: true };
  const DOORS = [-760, -720, -680]; // şehir tarafı cephe kapıları (4 m)
  // cepheler: cam paneller + çelik dikmeler; batı cephesinde kapı boşlukları, doğu cephesinde üst katta köprü ağızları
  const wallRuns = (gaps, z0, z1) => { const out = []; let a = z0; for (const [g0, g1] of gaps.slice().sort((p, q) => p[0] - q[0])) { if (g0 > a) out.push([a, g0]); a = Math.max(a, g1); } if (a < z1) out.push([a, z1]); return out; };
  for (const [za, zb] of wallRuns(DOORS.map((z) => [z - 2, z + 2]), T.z0, T.z1)) {
    gb.box(0.2, 4.2, zb - za, { x: T.x0, z: (za + zb) / 2, color: GLASS, rough: 0.05, metal: 0.6 });
    box(T.x0 - 0.15, za, T.x0 + 0.15, zb, 0, 4.2, 'glassWall', true);
  }
  for (const z of DOORS) { gb.box(0.3, 0.8, 4.4, { x: T.x0, z, y: 3.4, color: STEEL, metal: 0.5, rough: 0.4 }); box(T.x0 - 0.15, z - 2.2, T.x0 + 0.15, z + 2.2, 3.4, 4.2, 'glassWall', true); }
  gb.box(0.2, T.h - 4.2, len, { x: T.x0, z: cz, y: 4.2, color: GLASS, rough: 0.05, metal: 0.6 }); box(T.x0 - 0.15, T.z0, T.x0 + 0.15, T.z1, 4.2, T.h, 'glassWall', true);
  // doğu cephesi: zemin katı tam duvar; üst katta köprü ağızları
  gb.box(0.2, T.mez, len, { x: T.x1, z: cz, color: GLASS, rough: 0.05, metal: 0.6 }); box(T.x1 - 0.15, T.z0, T.x1 + 0.15, T.z1, 0, T.mez - 0.5, 'glassWall', true); // üst kenar döşeme altında: kapı katında yürüyenin ayağına takılmasın
  for (const [za, zb] of wallRuns(GATES.map((z) => [z - 1.4, z + 1.4]), T.z0, T.z1)) { gb.box(0.2, T.h - T.mez, zb - za, { x: T.x1, z: (za + zb) / 2, y: T.mez, color: GLASS, rough: 0.05, metal: 0.6 }); box(T.x1 - 0.15, za, T.x1 + 0.15, zb, T.mez, T.h, 'glassWall', true); }
  for (const z of GATES) { gb.box(0.25, T.h - T.mez - 2.6, 2.8, { x: T.x1, z, y: T.mez + 2.6, color: GLASS, rough: 0.05, metal: 0.6 }); box(T.x1 - 0.15, z - 1.4, T.x1 + 0.15, z + 1.4, T.mez + 2.6, T.h, 'glassWall', true); }
  for (const zz of [T.z0, T.z1]) { gb.box(T.x1 - T.x0, T.h, 0.4, { x: (T.x0 + T.x1) / 2, z: zz, color: 0xc9ccd0, rough: 0.6 }); box(T.x0, zz - 0.2, T.x1, zz + 0.2, 0, T.h, 'termWall'); }
  for (let z = T.z0; z <= T.z1; z += 6) for (const xx of [T.x0, T.x1]) gb.box(0.3, T.h, 0.3, { x: xx, z, color: STEEL, metal: 0.5, rough: 0.4 });
  // çatı: dalgalı görünüm için iki eğimli yüz + ışık bantları (tavan)
  gb.box(T.x1 - T.x0 + 3, 0.6, len + 3, { x: (T.x0 + T.x1) / 2, z: cz, y: T.h, color: 0xe3e5e8, rough: 0.5, metal: 0.2 });
  box(T.x0 - 1.5, T.z0 - 1.5, T.x1 + 1.5, T.z1 + 1.5, T.h, T.h + 0.6, 'termRoof');
  for (let z = T.z0 + 6; z < T.z1 - 3; z += 12) gb.box(T.x1 - T.x0 - 4, 0.08, 1.2, { x: (T.x0 + T.x1) / 2, z, y: T.h - 0.1, color: 0xfff6e0, emis: 1.4, rough: 0.4 });
  // iç zemin (cilalı taş) — kaldırımla aynı hizada
  gb.box(T.x1 - T.x0, 0.15, len, { x: (T.x0 + T.x1) / 2, z: cz, color: FLOOR, rough: 0.25 });
  box(T.x0, T.z0, T.x1, T.z1, 0, 0.15, 'curb');
  // kapı katı (asma kat): x mezX…x1, y = mez
  gb.box(T.x1 - T.mezX, 0.5, len, { x: (T.mezX + T.x1) / 2, z: cz, y: T.mez - 0.5, color: 0xcfcac0, rough: 0.4 });
  box(T.mezX, T.z0, T.x1, T.z1, T.mez - 0.5, T.mez, 'bridgeDeck');
  // asma kat korkuluğu (merdiven ağızları açık)
  for (const [za, zb] of wallRuns(ESC.map((e) => [e.z - e.w / 2 - 0.1, e.z + e.w / 2 + 0.1]), T.z0, T.z1)) {
    gb.box(0.08, 1.05, zb - za, { x: T.mezX + 0.05, z: (za + zb) / 2, y: T.mez, color: 0x9fb8c8, rough: 0.05, metal: 0.4 });
    box(T.mezX - 0.05, za, T.mezX + 0.15, zb, T.mez, T.mez + 1.1, 'rail', true);
  }
  // asma kat taşıyıcı kolonları
  for (let z = T.z0 + 15; z < T.z1; z += 30) { gb.box(0.6, T.mez - 0.5, 0.6, { x: T.mezX + 0.4, z, color: 0xe6e6e6, rough: 0.5 }); box(T.mezX + 0.1, z - 0.3, T.mezX + 0.7, z + 0.3, 0, T.mez - 0.5, 'column'); }
  // yürüyen merdivenler: basamaklar (yaya basamak desteği 0,2 m), cam korkuluk, siyah küpeşte; oyuncuyu yukarı taşır (update)
  AP.escalators = [];
  for (const e of ESC) {
    const n = Math.round(T.mez / ESC_RISE);
    for (let i = 0; i < n; i++) {
      const xa = ESC_X0 + i * ESC_RUN, h = (i + 1) * ESC_RISE;
      gb.box(ESC_RUN, h, e.w, { x: xa + ESC_RUN / 2, z: e.z, color: i % 2 ? 0x4a4f55 : 0x5a6067, metal: 0.5, rough: 0.4 });
      box(xa, e.z - e.w / 2, xa + ESC_RUN, e.z + e.w / 2, 0, h, 'stairs');
    }
    for (const s of [-1, 1]) {
      const zz = e.z + s * (e.w / 2 + 0.08), L = Math.hypot(n * ESC_RUN, T.mez);
      const gl = new THREE.BoxGeometry(L, 0.9, 0.04); gl.rotateZ(Math.atan2(T.mez, n * ESC_RUN)); gl.translate(ESC_X0 + n * ESC_RUN / 2, T.mez / 2 + 0.6, zz);
      gb.add(gl, { color: 0x9fc4d6, rough: 0.05, metal: 0.3 });
      const hr = new THREE.BoxGeometry(L, 0.08, 0.12); hr.rotateZ(Math.atan2(T.mez, n * ESC_RUN)); hr.translate(ESC_X0 + n * ESC_RUN / 2, T.mez / 2 + 1.05, zz);
      gb.add(hr, { color: 0x111111, rough: 0.6 });
      box(ESC_X0, zz - 0.06, ESC_X0 + n * ESC_RUN, zz + 0.06, 0, T.mez + 1.1, 'rail', true);
    }
    AP.escalators.push({ x0: ESC_X0, x1: ESC_X0 + n * ESC_RUN, z0: e.z - e.w / 2, z1: e.z + e.w / 2, speed: 0.6 });
  }
  // check-in bankoları (12): zemin katı, batı cephesine bakar; arkasında bagaj bandı ve tabelalar
  for (let i = 0; i < 12; i++) {
    const z = i < 6 ? -790 + i * 6 : -700 + (i - 6) * 6; // iki banko adası (yürüyen merdivenler arada)
    gb.box(1.0, 1.1, 2.4, { x: 834, z, color: 0x2d3e52, rough: 0.5 }); gb.box(1.1, 0.06, 2.5, { x: 834, z, y: 1.1, color: 0xe8e8e8, rough: 0.3 });
    gb.box(0.3, 0.4, 1.6, { x: 835, z, y: 1.15, color: 0x111820, emis: 0.4, rough: 0.2 }); // ekran
    box(833.5, z - 1.2, 834.5, z + 1.2, 0, 1.15, 'counter');
  }
  gb.box(1.2, 0.5, 74, { x: 836.4, z: -753, y: 0.5, color: 0x333333, rough: 0.6 }); box(835.8, -790, 837, -716, 0, 1.0, 'counter'); // bagaj bandı
  gb.box(1.2, 0.5, 30, { x: 836.4, z: -683, y: 0.5, color: 0x333333, rough: 0.6 }); box(835.8, -698, 837, -668, 0, 1.0, 'counter');
  plates.push(plate(2, 9, 1.1, -Math.PI / 2, 833.2, 4.2, -760), plate(2, 9, 1.1, -Math.PI / 2, 833.2, 4.2, -684));
  plates.push(plate(3, 7, 0.9, -Math.PI / 2, T.mezX - 0.2, T.mez + 3.2, -720));
  plates.push(plate(5, 6, 0.75, -Math.PI / 2, 830.5, 3.0, -720)); // uçuş bilgi panosu
  gb.box(0.2, 1.0, 6.2, { x: 830.7, z: -720, y: 2.5, color: 0x111111, rough: 0.5 }); box(830.6, -723.1, 830.8, -716.9, 2.5, 3.5, 'sign');
  // kapı katında bekleme koltuk sıraları
  for (const gz of GATES) for (let r = 0; r < 2; r++) { gb.box(0.6, 0.45, 5, { x: 851 + r * 2.2, z: gz + 5, y: T.mez, color: 0x2a3440, rough: 0.6 }); box(850.7 + r * 2.2, gz + 2.5, 851.3 + r * 2.2, gz + 7.5, T.mez, T.mez + 0.45, 'seat'); }
  // dış tabelalar
  plates.push(plate(0, 20, 2.2, -Math.PI / 2, T.x0 - 0.3, 10.5, cz), plate(1, 10, 1.2, -Math.PI / 2, T.x0 - 0.3, 5.0, -720));
  plates.push(plate(4, 14, 1.75, Math.PI / 2, T.x1 + 0.3, 11.0, cz));
  // içerisi aydınlatma
  for (const z of [-770, -720, -670]) { city.addLight(838, T.h - 1, z, 0xfff0d8, 0.9, true, 0.17); city.addLight(851, T.h - 1.5, z, 0xfff0d8, 0.7, true, T.mez + 0.02); }
  // geliş yolu kaldırımı (terminal önü) ve saçak
  gb.box(T.x0 - LAND.x1, 0.15, len, { x: (LAND.x1 + T.x0) / 2, z: cz, color: 0xc9c3b6, rough: 0.8 });
  box(LAND.x1, T.z0, T.x0, T.z1, 0, 0.15, 'curb');
  gb.box(T.x0 - LAND.x0 + 1, 0.4, len * 0.7, { x: (LAND.x0 + T.x0) / 2, z: -720, y: 7.5, color: 0xe3e5e8, rough: 0.5, metal: 0.2 });
  for (const z of [-776, -720, -664]) { gb.cyl(0.25, 0.25, 7.5, 10, { x: LAND.x0 + 0.6, z, color: STEEL, metal: 0.6 }); cols.addCircle(LAND.x0 + 0.6, z, 0.3, 0, 7.5, 'column'); }

  // ================= yolcu köprüleri (körük) + park etmiş uçaklar =================
  const plane = airlinerGeometry(), parked = [];
  AP.gates = [];
  GATES.forEach((gz, i) => {
    const bx0 = T.x1, bx1 = T.x1 + 6, by = T.mez;
    gb.box(bx1 - bx0, 2.6, 2.6, { x: (bx0 + bx1) / 2, z: gz, y: by - 0.25, color: 0xc4c8cc, rough: 0.5, metal: 0.3 });
    gb.box(2.0, 2.9, 3.2, { x: bx1 + 0.6, z: gz, y: by - 0.4, color: 0x2b2f33, rough: 0.8 }); // körük ağzı
    gb.box(0.5, by - 0.25, 0.5, { x: bx1 - 1, z: gz, color: STEEL, metal: 0.5 }); cols.addCircle(bx1 - 1, gz, 0.35, 0, by - 0.25, 'column');
    box(bx0, gz - 1.3, bx1 + 1.6, gz + 1.3, by - 0.5, by, 'bridgeDeck'); // yürünebilir taban
    for (const s of [-1, 1]) box(bx0, gz + s * 1.3 - 0.06, bx1 + 1.6, gz + s * 1.3 + 0.06, by, by + 2.3, 'rail', true);
    box(bx0, gz - 1.3, bx1 + 1.6, gz + 1.3, by + 2.2, by + 2.5, 'bridgeRoof');
    box(bx1 + 1.6, gz - 1.3, bx1 + 1.8, gz + 1.3, by, by + 2.3, 'planeDoor', true); // körük ağzı uçak kapısına dayalı: boşluğa düşülmez
    AP.gates.push({ name: 'A' + (i + 1), x: bx1 + 1.6, z: gz, y: by });
    if (i === 3) return; // A4 boş (uçak bekleniyor)
    // uçak: burun terminale (−x), kapı köprü ağzında
    const px = bx1 + 1.8 + 13.2, pz = gz - 2.0; // burun ucu (yerel z ≈ 13,2) körük ağzında
    const g = plane.clone(); g.rotateY(-Math.PI / 2); g.translate(px, 0, pz); parked.push(g);
    cols.addOBB(px, pz, 28, 3.2, 0, 0.9, 4.3, 'airliner'); // gövde (yerel +X boyunca)
    cols.addOBB(px - 1.0, pz, 3.6, 26, 0, 1.6, 2.4, 'airliner'); // kanat + motorlar
  });

  // ================= kule =================
  {
    const tx = 840, tz = -840, H = 40;
    gb.cyl(2.6, 3.4, H, 16, { x: tx, z: tz, color: 0xe9e9e6, rough: 0.6 });
    gb.cyl(5.2, 4.2, 4.5, 12, { x: tx, z: tz, y: H, color: GLASS, rough: 0.05, metal: 0.6, emis: 0.15 });
    gb.cyl(5.8, 5.8, 0.7, 12, { x: tx, z: tz, y: H + 4.5, color: 0xdddddd, rough: 0.5 });
    gb.cyl(0.1, 0.1, 7, 6, { x: tx, z: tz, y: H + 5.2, color: 0xcc2222, emis: 1.5 });
    gb.box(10, 4, 8, { x: tx, z: tz + 6, color: 0xcfd2d4, rough: 0.6 });
    cols.addCircle(tx, tz, 3.4, 0, H, 'ctower'); cols.addCircle(tx, tz, 5.2, H, H + 5.2, 'ctower'); box(tx - 5, tz + 2, tx + 5, tz + 10, 0, 4, 'zoneBuilding');
    city.addLight(tx, H + 5.6, tz, 0xff3020, 0.6, false);
  }

  // ================= çit, giriş kapısı, lambalar (eski düzen) =================
  city.fenceLine(AP.x0, AP.z0, AP.x1, AP.z0, 'chain', 2.6, 'razor');
  city.fenceLine(AP.x1, AP.z0, AP.x1, AP.z1, 'chain', 2.6, 'razor');
  city.fenceLine(AP.x0, AP.z1, AP.x1, AP.z1, 'chain', 2.6, 'razor');
  city.fenceLine(AP.x0, AP.z0, AP.x0, -522, 'chain', 2.6, 'razor');
  city.fenceLine(AP.x0, -488, AP.x0, AP.z1, 'chain', 2.6, 'razor');
  P.booth.addTRS(AP.x0 + 3, 0, -484, -Math.PI / 2); cols.addOBB(AP.x0 + 3, -484, 1.7, 1.7, -Math.PI / 2, 0, 2.7, 'booth');
  for (let z = -500; z > -800; z -= 40) { P.lampModern.addTRS(LAND.x0 - 0.5, 0, z, -Math.PI / 2); cols.addCircle(LAND.x0 - 0.5, z, 0.2, 0, 6.6, 'lamp'); city.addLight(LAND.x0 + 1.1, 6.4, z, 0xffe6c0, 1); }

  // ================= ağlar =================
  const geo = gb.build();
  const mesh = new THREE.Mesh(geo, city.propsMat2); mesh.castShadow = city.quality !== 'low'; mesh.receiveShadow = true; city.group.add(mesh);
  const pg = mergeGeometries(parked, false); pg.computeBoundingSphere();
  const pm = new THREE.Mesh(pg, city.propsMat); pm.castShadow = city.quality !== 'low'; pm.receiveShadow = true; city.group.add(pm);
  const sg = mergeGeometries(plates, false); sg.computeBoundingSphere();
  city.group.add(new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ map: atlas(), roughness: 0.6, emissive: 0xffffff, emissiveMap: atlas(), emissiveIntensity: 0.3, side: THREE.DoubleSide })));
  // iniş / kalkış yapan uçaklar (dekor, betikli yol): pist 1 inişten sonra yeniden kalkış (dokun-kalk), pist 2 kalkış
  const flyers = [0, 1].map((k) => { const m = new THREE.Mesh(plane, city.propsMat); m.castShadow = city.quality !== 'low'; m.frustumCulled = false; city.group.add(m); return { m, k, t: 0, rate: 1, wait: 0, cols: flyerColliders(cols, k) }; });
  city.airport = { flyers, update: airportUpdate, tris: (geo.attributes.position.count + pg.attributes.position.count) / 3, parked: parked.length };
  plane.computeBoundingSphere();
  return city.airport;
}

// Uçuş yolları: zamanlı ara noktalar [t, x, z, y, hızlanan?]. Pist 1: güneyden süzülüş (3°, [Ş4] yaklaşma koridoru approach.js), teker koyma (z −470), frenleme,
// bağlantıdan taksi yoluna çıkış ve güneye taksi. Pist 2: pist başında bekleme, kalkış koşusu, tırmanış.
const X1 = 946, X2 = 917, TX = 899;
const PATHS = [
  { cycle: 112, pts: [[0, X1, 300, 40], [22, X1, -470, 0], [37, X1, -850, 0], [44, X1, -915, 0], [50, 940, -930, 0], [58, TX, -930, 0], [100, TX, -470, 0], [104, TX, -440, 0]] },
  { cycle: 96, off: 30, pts: [[0, X2, RWY2.z1 - 6, 0], [12, X2, RWY2.z1 - 6, 0], [34, X2, RWY2.z0 + 10, 0, 1], [56, X2, RWY2.z0 - 1150, 120], [60, X2, RWY2.z0 - 1350, 140]] },
];
function flightPose(k, t, o) {
  const P = PATHS[k], s = (((t + (P.off || 0)) % P.cycle) + P.cycle) % P.cycle, pts = P.pts;
  o.vis = s <= pts[pts.length - 1][0];
  let i = 0; while (i < pts.length - 2 && s > pts[i + 1][0]) i++;
  const a = pts[i], b = pts[i + 1];
  let u = Math.max(0, Math.min(1, (s - a[0]) / Math.max(0.01, b[0] - a[0])));
  if (b[4]) u = u * u; // kalkış koşusu: düzgün hızlanma
  o.x = a[1] + (b[1] - a[1]) * u; o.z = a[2] + (b[2] - a[2]) * u; o.y = a[3] + (b[3] - a[3]) * u;
  const dx = b[1] - a[1], dz = b[2] - a[2], hl = Math.hypot(dx, dz);
  if (hl > 0.5) o.heading = Math.atan2(dx, dz);
  o.pitch = hl > 0.5 ? Math.atan2(b[3] - a[3], hl) : 0;
  return o;
}
// [Ş4] Hareket eden uçakların çarpışması: gövde ve kanat için birer döndürülmüş kutu. Kutular fizik ızgarasına bir kez,
// uçuş yolunun tamamını kapsayan sınırla girer (her karede sil/ekle yok: 30 bin kutuluk listede indexOf + navgrid
// geçersizleme pahalı); her karede yalnız şekil alanları uçağın pozuna yazılır. Ağ görünmezken kutu yerin altına iner.
const FLY_PARTS = [[0, 28, 3.2, 0.9, 4.3], [-1.0, 3.6, 26, 1.6, 2.4]]; // [yerel z kayması, boy (uçak ekseni), en, y0, y1] — park edenlerle aynı
function flyerColliders(cols, k) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const q of PATHS[k].pts) { x0 = Math.min(x0, q[1]); x1 = Math.max(x1, q[1]); z0 = Math.min(z0, q[2]); z1 = Math.max(z1, q[2]); }
  return FLY_PARTS.map((fp) => {
    const b = { shape: SHAPE_OBB, x0: x0 - 16, z0: z0 - 16, x1: x1 + 16, z1: z1 + 16, y0: -100, y1: -99, tag: 'airliner', s: 0, rs: 0, cx: 0, cz: 0, hx: 1, hz: 1, ca: 1, sa: 0, noClimb: true, moving: true, fp };
    cols._insert(b); return b;
  });
}
function placeColliders(f, p) {
  const c = Math.cos(p.heading), s = Math.sin(p.heading), ac = Math.abs(c), as = Math.abs(s);
  for (const b of f.cols) {
    const [oz, len, wid, y0, y1] = b.fp;
    // rotation.y = heading: yerel +Z (burun) dünyada (sin h, cos h); OBB yerel X = en, Z = boy
    b.cx = p.x + s * oz; b.cz = p.z + c * oz; b.ca = c; b.sa = s; b.hx = wid / 2; b.hz = len / 2;
    const bw = (wid * ac + len * as) / 2, bd = (wid * as + len * ac) / 2;
    b.x0 = b.cx - bw; b.x1 = b.cx + bw; b.z0 = b.cz - bd; b.z1 = b.cz + bd;
    if (p.vis) { b.y0 = p.y + y0; b.y1 = p.y + y1 + Math.abs(Math.sin(p.pitch)) * len / 2; } else { b.y0 = -100; b.y1 = -99; }
  }
}
// Yerdeki uçak önündeki oyuncu, araç ya da yaya için yavaşlayıp durur, yol açılınca devam eder (zaman ölçeği üstel yumuşatılır).
// Havadaki (süzülüş, tırmanış) uçak duramaz; kalkış koşusu başlamadan beklenir.
const _fwd = { x: 0, z: 0 };
function blockedAhead(p, g) {
  if (!p.vis || p.y > 0.5 || !g) return false;
  _fwd.x = Math.sin(p.heading); _fwd.z = Math.cos(p.heading);
  const test = (o, y) => {
    if (!o || y > p.y + 7) return false;
    const dx = o.x - p.x, dz = o.z - p.z, ah = dx * _fwd.x + dz * _fwd.z, lat = Math.abs(dx * _fwd.z - dz * _fwd.x);
    return ah > 4 && ah < 55 && lat < 15;
  };
  const pl = g.player;
  if (pl && !pl.vehicle && test(pl.pos, pl.pos.y)) return true;
  const vl = g.vehicles && g.vehicles.list;
  if (vl) for (let i = 0; i < vl.length; i++) { const v = vl[i]; if (!v.destroyed && test(v.pos, v.pos.y)) return true; }
  const nl = g.npcs && g.npcs.list;
  if (nl) for (let i = 0; i < nl.length; i++) { const n = nl[i]; if (!n.dead && !n.vehicle && test(n.pos, n.pos.y)) return true; }
  return false;
}
const _pose = { x: 0, y: 0, z: 0, pitch: 0, heading: Math.PI, vis: true };
function airportUpdate(dt, t) {
  const g = typeof window !== 'undefined' ? window.game : null;
  for (const f of this.flyers) {
    let p = flightPose(f.k, t + f.t, _pose);
    const block = blockedAhead(p, g);
    f.rate += ((block ? 0 : 1) - f.rate) * (1 - Math.exp(-(block ? 2.2 : 0.8) * dt));
    if (f.rate < 0.02 && block) f.rate = 0;
    if (f.rate < 0.999) { f.t -= (1 - f.rate) * dt; p = flightPose(f.k, t + f.t, _pose); }
    f.wait = block ? f.wait + dt : 0;
    f.m.visible = p.vis; f.m.position.set(p.x, p.y, p.z); f.m.rotation.set(-p.pitch, p.heading, 0, 'YXZ');
    placeColliders(f, p);
  }
  // yürüyen merdiven: üstünde duran oyuncu yukarı (doğuya) taşınır
  const pl = g && g.player;
  if (pl && !pl.vehicle && AP.escalators) for (const e of AP.escalators) {
    if (pl.pos.x > e.x0 && pl.pos.x < e.x1 && pl.pos.z > e.z0 && pl.pos.z < e.z1) { pl.pos.x = Math.min(e.x1 + 0.3, pl.pos.x + e.speed * dt); break; }
  }
}
