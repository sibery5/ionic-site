// [T] Galata Kulesi ve çevresi (gerçek ölçü: docs/simgeler.md).
// Gövde: dış çap 16,45 m; Ceneviz alt gövde (kaba moloz taş, mazgal pencereler) + Osmanlı üst gövde (açık kesme taş,
// iki sıra kemerli pencere), taş konsollu seyir balkonu, 16 kemerli cam galeri, çan biçimli kurşun külah (tepe 62,6 m,
// alemle 66,9 m). Çevre: arnavut kaldırımlı meydan, 3–5 katlı dar cepheli Galata evleri, aralarında dar sokaklar.
// Gece: gövde altın projektörle aydınlanır, galeri ve ev pencereleri yanar.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ashlarPBR, plasterPBR, roofTilePBR } from '../../core/textures.js';
import { pbrMaterial, floodMaterial, nightGlowMaterial } from '../shaders.js';
import { M, SM, LEAD, WIN, GOLD, add, archGeo, place, uvS, uvFlood, mats } from './common.js';

// Oyun sistemleri (main.js seyir terası çarpışması) bu ölçüleri kullanır.
export const GALATA = { R: 8.2, deckY: 47.1, top: 62.6 };
const TAU = Math.PI * 2;

function cyl(rt, rb, h, n, tile, open = false) {
  const g = new THREE.CylinderGeometry(rt, rb, h, n, 1, open);
  return uvS(g, (TAU * Math.max(rt, rb)) / tile, h / tile);
}

export function buildGalata(g, cols, b, landmarkDoors) {
  const cx = b.cx, cz = b.cz, { R } = GALATA;
  const set = ashlarPBR();
  const lower = uvFlood('galLow', set, { color: 0xa99c86, rough: 1, flood: 0.62, floodCol: 0xffbf70, floodTop: 75, normalScale: 1.4 });
  const upper = uvFlood('galUp', set, { color: 0xcdbfa4, rough: 0.95, flood: 0.62, floodCol: 0xffbf70, floodTop: 75 });
  const trim = SM('galTrim', '#d6cab0', 0.5);
  const T = 2.2; // doku döşemesi (m): taş sıraları ~35 cm

  // ---- meydan ----
  add(g, new THREE.CylinderGeometry(21, 21, 0.14, 40), SM('cobbleG', '#8a7f6e', 0.08), cx, 0.07, cz, false);
  // ---- kaide + Ceneviz alt gövde (hafif daralan) ----
  add(g, cyl(R + 0.35, R + 0.75, 2.4, 40, T), lower, cx, 1.2, cz);
  add(g, cyl(R - 0.05, R + 0.3, 31.6, 40, T), lower, cx, 2.4 + 15.8, cz);
  add(g, cyl(R + 0.3, R + 0.3, 0.55, 40, T), trim, cx, 34.2, cz); // Ceneviz/Osmanlı sınır silmesi
  // ---- Osmanlı üst gövde ----
  add(g, cyl(R - 0.15, R - 0.05, 10.4, 40, T), upper, cx, 34.5 + 5.2, cz);
  add(g, cyl(R + 0.15, R + 0.15, 0.4, 40, T), trim, cx, 39.4, cz);
  // ---- pencereler: altta düzensiz mazgallar (merdiven boyunca sarmal), üstte iki sıra kemerli ----
  const win = WIN(), slit = archGeo(0.55, 1.5, 0.3), arch = archGeo(1.0, 2.2, 0.3), frame = archGeo(1.5, 2.65, 0.25);
  for (let k = 0; k < 14; k++) {
    const a = k * 2.39 + 0.3, y = 5 + k * 2.05, r = R + 0.2 - (y / 34) * 0.33;
    if (Math.abs(Math.sin(a) - 1) < 0.15 && y < 8) continue; // kapının üstü boş
    place(g, slit, win, cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, a);
  }
  for (const [y, off] of [[35.6, 0], [40.6, Math.PI / 8]]) for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + off + Math.PI / 16;
    place(g, frame, trim, cx + Math.cos(a) * (R - 0.02), y - 0.2, cz + Math.sin(a) * (R - 0.02), a, false);
    place(g, arch, win, cx + Math.cos(a) * (R + 0.08), y, cz + Math.sin(a) * (R + 0.08), a);
  }
  // ---- taş konsollar (mahfuz) + seyir balkonu (tabla üstü 47,1: main.js teras çarpışması) ----
  const cons = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * TAU;
    const c = new THREE.BoxGeometry(0.5, 1.7, 1.3); c.translate(0, -0.1, 0.45); c.rotateY(Math.PI / 2 - a); c.translate(cx + Math.cos(a) * (R + 0.2), 45.0, cz + Math.sin(a) * (R + 0.2));
    c.deleteAttribute('uv'); cons.push(c.toNonIndexed());
  }
  add(g, mergeGeometries(cons), trim, 0, 0, 0);
  add(g, cyl(R + 1.25, R + 0.3, 1.25, 40, T), trim, cx, 46.47, cz);
  add(g, new THREE.CylinderGeometry(R + 1.2, R + 1.2, 0.95, 40, 1, true), M('galRail', { color: 0x262626, metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }), cx, 47.58, cz, false);
  add(g, new THREE.TorusGeometry(R + 1.2, 0.05, 4, 48).rotateX(Math.PI / 2), M('galRail', {}), cx, 48.06, cz, false);
  // ---- galeri: 16 ayak + kemer, iç cam (gece yanar), üst duvar halkası ----
  const piers = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const p = new THREE.BoxGeometry(0.8, 2.6, 0.7); p.rotateY(Math.PI / 2 - a); p.translate(cx + Math.cos(a) * (R - 0.35), 47.1 + 1.3, cz + Math.sin(a) * (R - 0.35));
    p.deleteAttribute('uv'); piers.push(p.toNonIndexed());
    const b2 = a + Math.PI / 16, w = (TAU * (R - 0.35)) / 16 - 0.8;
    const ar = new THREE.TorusGeometry(w / 2, 0.2, 4, 10, Math.PI); ar.rotateY(Math.PI / 2 - b2 + Math.PI / 2); ar.translate(cx + Math.cos(b2) * (R - 0.3), 49.7, cz + Math.sin(b2) * (R - 0.3));
    ar.deleteAttribute('uv'); piers.push(ar.toNonIndexed());
  }
  add(g, mergeGeometries(piers), upper, 0, 0, 0);
  add(g, new THREE.CylinderGeometry(R - 0.9, R - 0.9, 3.0, 32), nightGlowMaterial(0x2a2f36, 0xffcf80, 1.6, { rough: 0.15, metal: 0.4 }), cx, 48.6, cz, false);
  add(g, cyl(R - 0.1, R - 0.1, 1.2, 40, T), upper, cx, 50.6, cz);
  add(g, cyl(R + 0.75, R, 0.5, 40, T), trim, cx, 51.45, cz); // saçak
  // ---- külah: çan biçimli kurşun koni (etek kıvrımı), 4 çatı penceresi, alem ----
  const prof = [[R + 0.85, 0], [R + 0.4, 0.5], [R - 0.6, 1.6], [R - 2.4, 3.7], [R - 4.6, 6.3], [R - 6.6, 8.7], [R - 7.8, 10.3], [0.2, 10.95], [0.02, 11.0]].map(([r, y]) => new THREE.Vector2(r, y));
  add(g, new THREE.LatheGeometry(prof, 40), LEAD(), cx, 51.6, cz);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4, r = R - 1.3;
    place(g, new THREE.BoxGeometry(1.0, 1.4, 1.2), LEAD(), cx + Math.cos(a) * r, 54.4, cz + Math.sin(a) * r, a, true);
    place(g, archGeo(0.6, 0.9, 0.1), win, cx + Math.cos(a) * (r + 0.62), 53.95, cz + Math.sin(a) * (r + 0.62), a);
  }
  add(g, new THREE.CylinderGeometry(0.06, 0.12, 4.2, 6), GOLD(), cx, 62.6 + 2.1, cz, false);
  for (const [y, r] of [[63.6, 0.34], [64.8, 0.26], [65.9, 0.18]]) add(g, new THREE.SphereGeometry(r, 10, 8), GOLD(), cx, y, cz, false);
  // ---- kapı (güney, Haliç yönü): taş çerçeveli kemer ----
  place(g, archGeo(3.4, 4.6, 0.5), trim, cx, 0, cz + R + 0.45, Math.PI / 2, true);
  place(g, archGeo(2.4, 3.8, 0.5), M('mdoor', { color: 0x3a2412, roughness: 0.7 }), cx, 0, cz + R + 0.62, Math.PI / 2);
  cols.add(cx - R, cz - R, cx + R, cz + R, 0, 66, 'galata');
  landmarkDoors.push({ x: cx, z: cz + R + 1.5, type: 'tower', name: 'Galata Kulesi' });
  return buildGalataHouses(cx, cz, b, cols);
}

// Meydanı çevreleyen dar cepheli evler: blok, 8 × 9 m'lik hücrelere bölünür; meydan (r 21 m) ve dar sokaklar
// (kuzey-güney ve doğu-batı 5 m, ikincil 3,5 m) boş kalır. Komşusu olmayan cephelere katlara göre pencere,
// her eve kiremit kırma çatı. Renkler köşe rengiyle (tek çizim çağrısı); çarpışma ev başına bir kutu.
const PALETTE = ['#d9b98c', '#c98f6b', '#e3d3b0', '#b9c3a6', '#d7a7a0', '#cfc4b4', '#e0c27a', '#a9b7bf'];
function hsh(i, j, k = 0) { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); }

function buildGalataHouses(cx, cz, b, cols) {
  const x0 = b.x0 + 0.4, x1 = b.x1 - 0.4, z0 = b.z0 + 0.4, z1 = b.z1 - 0.4;
  const nx = Math.max(1, Math.round((x1 - x0) / 8.4)), nz = Math.max(1, Math.round((z1 - z0) / 9));
  const cw = (x1 - x0) / nx, cd = (z1 - z0) / nz;
  const alleyX = [[cx - 2.5, cx + 2.5], [cx - 30, cx - 26.5], [cx + 26.5, cx + 30]], alleyZ = [[cz - 2.5, cz + 2.5]];
  const hit = (a0, a1, list) => list.some(([s0, s1]) => a1 > s0 && a0 < s1);
  const occ = [];
  for (let i = 0; i < nx; i++) {
    occ.push([]);
    for (let j = 0; j < nz; j++) {
      const ax = x0 + i * cw, bx = ax + cw, az = z0 + j * cd, bz = az + cd;
      const dx = Math.max(Math.abs(cx - (ax + bx) / 2) - cw / 2, 0), dz = Math.max(Math.abs(cz - (az + bz) / 2) - cd / 2, 0);
      occ[i].push(!(Math.hypot(dx, dz) < 21.5 || hit(ax, bx, alleyX) || hit(az, bz, alleyZ)));
    }
  }
  const at = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && occ[i][j];
  const wallG = [], winG = [], roofG = [], col = new THREE.Color();
  const pushC = (geo, hex, k = 1) => {
    geo.deleteAttribute('uv'); const g2 = geo.toNonIndexed(); col.set(hex).multiplyScalar(k);
    const c = new Float32Array(g2.attributes.position.count * 3); for (let q = 0; q < c.length; q += 3) { c[q] = col.r; c[q + 1] = col.g; c[q + 2] = col.b; }
    g2.setAttribute('color', new THREE.BufferAttribute(c, 3)); wallG.push(g2);
  };
  let houses = 0;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    if (!occ[i][j]) continue;
    houses++;
    const ax = x0 + i * cw, az = z0 + j * cd, mx = ax + cw / 2, mz = az + cd / 2;
    const fl = 3 + Math.floor(hsh(i, j) * 3), H = fl * 3.1 + 0.6, hex = PALETTE[Math.floor(hsh(j, i, 3) * PALETTE.length)];
    const w = cw - 0.08, d = cd - 0.08;
    pushC(new THREE.BoxGeometry(w, H, d).translate(mx, H / 2, mz), hex);
    pushC(new THREE.BoxGeometry(w + 0.3, 0.35, d + 0.3).translate(mx, H - 0.2, mz), '#efe7d6'); // saçak silmesi
    pushC(new THREE.BoxGeometry(w + 0.1, 0.9, d + 0.1).translate(mx, 0.45, mz), '#8c8478'); // taş subasman
    cols.add(ax, az, ax + cw, az + cd, 0, H, 'galataHouse');
    // kırma çatı
    const rh = 1.6 + hsh(i, j, 7) * 0.8;
    roofG.push(new THREE.CylinderGeometry(0.01, Math.SQRT1_2, rh, 4, 1).rotateY(Math.PI / 4).scale(w + 0.6, 1, d + 0.6).translate(mx, H + rh / 2, mz));
    // açık cephelere pencereler (+ zemin katta dükkân kapısı/vitrin)
    for (const [di, dj, nxv, nzv] of [[1, 0, 1, 0], [-1, 0, -1, 0], [0, 1, 0, 1], [0, -1, 0, -1]]) {
      if (at(i + di, j + dj)) continue;
      const span = nxv ? d : w, nwin = Math.max(1, Math.round(span / 2.6));
      for (let f = 0; f < fl; f++) for (let k = 0; k < nwin; k++) {
        const t = -span / 2 + (k + 0.5) * (span / nwin), y = f === 0 ? 0.9 : 1.0 + f * 3.1;
        const hgt = f === 0 ? 2.4 : 1.7, wid = f === 0 ? Math.min(2.0, span / nwin - 0.4) : 1.0;
        const px = mx + (nxv ? nxv * (w / 2 + 0.03) : t), pz = mz + (nzv ? nzv * (d / 2 + 0.03) : t);
        const gw = new THREE.BoxGeometry(nxv ? 0.1 : wid, hgt, nxv ? wid : 0.1).translate(px, y + hgt / 2, pz);
        gw.deleteAttribute('uv'); winG.push(gw.toNonIndexed());
        if (f > 0) pushC(new THREE.BoxGeometry(nxv ? 0.16 : wid + 0.3, 0.14, nxv ? wid + 0.3 : 0.16).translate(px + nxv * 0.04, y - 0.05, pz + nzv * 0.04), '#f2ecdf'); // denizlik
      }
    }
  }
  const out = [];
  if (wallG.length) {
    if (!mats.galHouse) mats.galHouse = floodMaterial(plasterPBR(), { color: 0xffffff, scale: 0.45, rough: 0.85, flood: 0.12, floodTop: 18, vertexColors: true });
    const m = new THREE.Mesh(mergeGeometries(wallG), mats.galHouse); m.castShadow = m.receiveShadow = true; m.userData.flag = true; out.push(m);
    if (!mats.galWin) mats.galWin = nightGlowMaterial(0x232a31, 0xffc47a, 1.1);
    const w2 = new THREE.Mesh(mergeGeometries(winG), mats.galWin); w2.userData.flag = true; out.push(w2);
    if (!mats.galRoof) mats.galRoof = pbrMaterial(roofTilePBR(), { color: 0xc8735a, scale: 0.4, rough: 0.9 });
    roofG.forEach((r, k) => { r.deleteAttribute('uv'); roofG[k] = r.toNonIndexed(); });
    const r2 = new THREE.Mesh(mergeGeometries(roofG), mats.galRoof); r2.castShadow = r2.receiveShadow = true; r2.userData.flag = true; out.push(r2);
  }
  out.houses = houses;
  return out;
}
