// İstanbul'un simge yapıları: Galata Kulesi, Sultanahmet, Ayasofya, Süleymaniye, Kapalıçarşı,
// Dolmabahçe, Haydarpaşa, Mihrimah Sultan, Taksim Anıtı, stadyum.
// Mimari ayrıntı: kaburgalı kurşun kubbeler (kenet dikişli kurşun dokusu), pencereli kasnaklar, yarım kubbe
// kademeleri, ağırlık kuleleri, iki sıra kemerli pencereler, şerefeli (balkonlu) yivli minareler ve kurşun külahlar,
// alemler, revaklı avlular, şadırvan. Gece: taş yüzeyler projektörle aydınlanır (floodMaterial), pencereler yanar,
// şerefelerde kandil ışıkları. Her yapı malzemeye göre birleştirilir (birkaç çizim çağrısı).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { flagTexture, brickPBR } from '../core/textures.js';
import { pbrMaterial, nightGlowMaterial } from './shaders.js';
import { buildGalata } from './landmarks/galata.js';
import { buildKizKulesi } from './landmarks/kizkulesi.js';
import { buildAyasofya } from './landmarks/ayasofya.js';
import { buildTopkapi } from './landmarks/topkapi.js';
import { buildKapalicarsi } from './landmarks/kapalicarsi.js';
import { buildOrtakoy } from './landmarks/ortakoy.js';
import { buildTaksim } from './landmarks/taksim.js';
import { buildBalat } from './landmarks/balat.js';
import { buildPierreLoti } from './landmarks/pierreloti.js';
import { buildRumeliHisari } from './landmarks/rumelihisari.js';
export { GALATA } from './landmarks/galata.js';
import { M, SM, MM, LEAD, WIN, GOLD, mergeByMaterial, add, archGeo, place, windowRow, ribDome, drum, semiDome, minaret } from './landmarks/common.js';


export const landmarkDoors = [];
// [T] üçgen sayısı (rapor/test için)
export function triCount(o) { let t = 0; o.traverse((m) => { if (m.isMesh) { const g = m.geometry; t += (g.index ? g.index.count : g.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : 1); } }); return Math.round(t); }

// Mahalle camisi üst yapısı (buildings.js 'dome' çatı): pencereli sekizgen kasnak, kaburgalı kurşun kubbe,
// köşe ağırlık kulecikleri, son cemaat yeri saçağı (ince sütunlar), tek şerefeli kalem minare, kurşun külah.
export function smallMosqueTop(b, wallHex = '#e8e4dc') {
  const g = new THREE.Group();
  const wall = MM('smWall' + wallHex, new THREE.Color(wallHex));
  const w = Math.min(b.x1 - b.x0, b.z1 - b.z0), cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, H = b.h;
  const R = w * 0.34, dh = Math.max(1.4, w * 0.09);
  add(g, new THREE.BoxGeometry(b.x1 - b.x0 + 0.5, 0.45, b.z1 - b.z0 + 0.5), wall, cx, H + 0.2, cz); // saçak silmesi
  drum(g, wall, cx, H + 0.4, cz, R, dh, 12);
  ribDome(g, cx, H + 0.4 + dh + 0.4, cz, R, { ribs: 16 });
  for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const x = cx + dx * R * 1.05, z = cz + dz * R * 1.05;
    add(g, new THREE.CylinderGeometry(0.45, 0.5, 1.6, 8), wall, x, H + 1.2, z);
    ribDome(g, x, H + 2.0, z, 0.45, { ribs: 6, alem: false });
  }
  // son cemaat yeri: kapı cephesinde 1.8 m derin saçak + 4 sütun + üç küçük kubbe
  const nz = (b.door && b.door.nz) || 1, fz = nz > 0 ? b.z1 : b.z0, pw = Math.min(b.x1 - b.x0 - 1, 10);
  add(g, new THREE.BoxGeometry(pw, 0.35, 2.0), wall, cx, 3.6, fz + nz * 1.0);
  for (let i = 0; i < 4; i++) add(g, new THREE.CylinderGeometry(0.14, 0.17, 3.4, 8), wall, cx - pw / 2 + 0.4 + (pw - 0.8) * i / 3, 1.85, fz + nz * 1.75);
  for (let i = 0; i < 3; i++) ribDome(g, cx + (i - 1) * pw / 3, 3.8, fz + nz * 1.0, Math.min(1.0, pw / 7), { ribs: 6, alem: false });
  const dummy = { add: () => null };
  minaret(g, dummy, b.x1 - 1.2, b.z0 + 1.2, Math.max(22, H + 16), wall, 0.72, 1);
  mergeByMaterial(g);
  g.userData.tris = triCount(g);
  return g;
}


function mosque(g, cols, cx, cz, S, opt) {
  const wall = opt.wall;
  const H = opt.H || S * 0.3;
  // kaide ve ana gövde
  add(g, new THREE.BoxGeometry(S + 3, 0.7, S + 3), wall, cx, 0.35, cz);
  add(g, new THREE.BoxGeometry(S, H, S), wall, cx, H / 2, cz);
  add(g, new THREE.BoxGeometry(S + 0.8, 0.6, S + 0.8), wall, cx, H - 0.1, cz); // saçak silmesi
  cols.add(cx - S / 2, cz - S / 2, cx + S / 2, cz + S / 2, 0, H + S * 0.3, 'mosque');
  // iki sıra kemerli pencere (alt sıra büyük, üst sıra küçük), dört cephe
  const n = Math.max(5, Math.round(S / 4.2));
  for (const side of [-1, 1]) for (const ax of [true, false]) {
    windowRow(g, cx, cz, S / 2, side, H * 0.14, n, 1.4, H * 0.28, ax);
    windowRow(g, cx, cz, S / 2, side, H * 0.56, n, 1.0, H * 0.22, ax);
  }
  // payandalar (dış duvar boyunca kademeli destek ayakları, üstü eğimli)
  const nb = Math.max(3, Math.round(S / 9));
  for (let i = 1; i < nb; i++) {
    const t = -S / 2 + (S / nb) * i;
    for (const sd of [-1, 1]) {
      add(g, new THREE.BoxGeometry(1.3, H * 0.92, 1.1), wall, cx + t, H * 0.46, cz + sd * (S / 2 + 0.5));
      add(g, new THREE.BoxGeometry(1.1, H * 0.92, 1.3), wall, cx + sd * (S / 2 + 0.5), H * 0.46, cz + t);
      add(g, new THREE.CylinderGeometry(0.05, 0.75, 1.2, 4).rotateY(Math.PI / 4), LEAD(), cx + t, H * 0.92 + 0.5, cz + sd * (S / 2 + 0.5), false);
      add(g, new THREE.CylinderGeometry(0.05, 0.75, 1.2, 4).rotateY(Math.PI / 4), LEAD(), cx + sd * (S / 2 + 0.5), H * 0.92 + 0.5, cz + t, false);
    }
  }
  cols.add(cx - S / 2 - 1.1, cz - S / 2 - 1.1, cx + S / 2 + 1.1, cz + S / 2 + 1.1, 0, H * 0.92, 'mosque'); // payandalar
  // ana kubbe: kasnak + kaburgalı kurşun kubbe
  const R = opt.domeR || S * 0.26, dh = S * 0.07;
  drum(g, wall, cx, H, cz, R, dh, opt.drumN || 24);
  const top = ribDome(g, cx, H + dh + 0.5, cz, R, { thetaMax: opt.shallow ? Math.PI * 0.36 : Math.PI / 2, ribs: opt.ribs || 24 });
  void top;
  // ağırlık kuleleri (kubbe köşelerinde sekizgen kulecikler + kubbecik)
  for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const x = cx + dx * R * 0.92, z = cz + dz * R * 0.92;
    add(g, new THREE.CylinderGeometry(S * 0.035, S * 0.04, S * 0.1, 8), wall, x, H + S * 0.05, z);
    ribDome(g, x, H + S * 0.1, z, S * 0.035, { ribs: 8, alem: true });
  }
  // yarım kubbeler
  for (const [dx, dz] of opt.semi || [[1, 0], [-1, 0], [0, 1], [0, -1]]) semiDome(g, cx + dx * R * 0.98, H, cz + dz * R * 0.98, R * 0.92, dx, dz);
  // köşe kubbecikleri (eksedra kademesi)
  for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const x = cx + dx * S * 0.37, z = cz + dz * S * 0.37;
    add(g, new THREE.CylinderGeometry(S * 0.085, S * 0.085, S * 0.05, 16), wall, x, H + S * 0.025, z);
    ribDome(g, x, H + S * 0.05, z, S * 0.08, { ribs: 12 });
  }
  // revaklı avlu
  if (opt.courtyard) {
    const cz2 = cz + opt.courtyard * (S * 0.5 + S * 0.36);
    const cw = S * 0.9, cd = S * 0.66;
    const fz = cz2 + opt.courtyard * cd / 2, gw = 3.4, sw = (cw - gw * 2) / 2;
    for (const [w, d, x, z] of [[sw, 1.4, cx - gw - sw / 2, fz], [sw, 1.4, cx + gw + sw / 2, fz], [1.4, cd, cx - cw / 2, cz2], [1.4, cd, cx + cw / 2, cz2]]) {
      add(g, new THREE.BoxGeometry(w, 6, d), wall, x, 3, z);
      cols.add(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0, 6, 'wall');
    }
    // avlu taç kapısı: yüksek portal, sivri kemerli geçit (içeri girilebilir), mukarnaslı saçak
    for (const sx of [-1, 1]) { add(g, new THREE.BoxGeometry(2.2, 9.5, 2.2), wall, cx + sx * (gw - 1.1 + 0.2), 4.75, fz); cols.add(cx + sx * (gw - 1.1 + 0.2) - 1.1, fz - 1.1, cx + sx * (gw - 1.1 + 0.2) + 1.1, fz + 1.1, 0, 9.5, 'wall'); }
    add(g, new THREE.BoxGeometry(gw * 2 + 0.4, 3.0, 2.2), wall, cx, 8.0, fz);
    add(g, new THREE.BoxGeometry(gw * 2 + 1.4, 0.5, 2.8), wall, cx, 9.75, fz);
    place(g, archGeo(gw * 2 - 0.6, 6.4, 0.1), M('gateDark', { color: 0x2a2620, roughness: 0.9 }), cx, 0, fz + opt.courtyard * 1.12, opt.courtyard > 0 ? Math.PI / 2 : -Math.PI / 2);
    ribDome(g, cx, 10.0, fz, 1.6, { ribs: 8 });
    // revak kubbecikleri ve sütunlar (üç kenar)
    const dg = 3.6;
    for (let i = 0; i < 9; i++) {
      const x = cx - cw / 2 + (cw / 9) * (i + 0.5), z = cz2 + opt.courtyard * (cd / 2 - dg / 2 - 0.7);
      ribDome(g, x, 6, z, dg * 0.48, { ribs: 8, alem: false });
      add(g, new THREE.CylinderGeometry(0.28, 0.32, 5.5, 10), wall, x, 2.75, z - opt.courtyard * dg / 2);
    }
    for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) {
      const z = cz2 - cd / 2 + (cd / 5) * (i + 0.5), x = cx + sx * (cw / 2 - dg / 2 - 0.7);
      ribDome(g, x, 6, z, dg * 0.48, { ribs: 8, alem: false });
      add(g, new THREE.CylinderGeometry(0.28, 0.32, 5.5, 10), wall, x - sx * dg / 2, 2.75, z);
    }
    // şadırvan: sekizgen gövde, geniş saçak, kubbe
    add(g, new THREE.CylinderGeometry(2.6, 2.6, 2.6, 8), wall, cx, 1.3, cz2);
    add(g, new THREE.CylinderGeometry(4.0, 3.2, 0.5, 8), LEAD(), cx, 3.4, cz2);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; add(g, new THREE.CylinderGeometry(0.15, 0.15, 1.0, 6), wall, cx + Math.cos(a) * 3.1, 2.9, cz2 + Math.sin(a) * 3.1); }
    ribDome(g, cx, 3.65, cz2, 2.0, { ribs: 8 });
    cols.add(cx - 2.6, cz2 - 2.6, cx + 2.6, cz2 + 2.6, 0, 4, 'fountain');
  }
  // minareler
  const mh = opt.minaretH || S * 0.95;
  for (const [mx, mz, ns] of opt.minarets) minaret(g, cols, cx + mx * S, cz + mz * S, ns === 2 ? mh * 0.86 : mh, opt.minaretMat || wall, opt.minaretR || 1.1, ns || 3);
  // [T] uzak siluet (LOD): gövde, kubbe, yarım kubbe yerine basık küre, minare gövde + külah, avlu duvarları
  const far = (geo, mat, x, y, z) => { const m = add(g, geo, mat, x, y, z, true); m.userData.far = true; return m; };
  far(new THREE.BoxGeometry(S, H, S), wall, cx, H / 2, cz);
  far(new THREE.CylinderGeometry(R * 1.05, R * 1.05, dh, 12), wall, cx, H + dh / 2, cz);
  far(new THREE.SphereGeometry(R, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, opt.shallow ? 0.55 : 1, 1), LEAD(), cx, H + dh + 0.5, cz);
  for (const [dx, dz] of opt.semi || [[1, 0], [-1, 0], [0, 1], [0, -1]]) far(new THREE.SphereGeometry(R * 0.92, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), LEAD(), cx + dx * R * 0.98, H, cz + dz * R * 0.98);
  for (const [mx, mz, ns] of opt.minarets) {
    const h2 = ns === 2 ? mh * 0.86 : mh, r2 = opt.minaretR || 1.1, x = cx + mx * S, z = cz + mz * S;
    far(new THREE.CylinderGeometry(r2 * 0.9, r2 * 1.1, h2, 6), opt.minaretMat || wall, x, h2 / 2, z);
    far(new THREE.ConeGeometry(r2 * 0.95, h2 * 0.2, 6), LEAD(), x, h2 * 1.1, z);
  }
  if (opt.courtyard) { const c2 = cz + opt.courtyard * (S * 0.86), cw = S * 0.9, cd = S * 0.66; far(new THREE.BoxGeometry(cw, 6, cd), wall, cx, 3, c2); }
  // taç kapı (pişmaniye kemerli portal)
  const ds = opt.doorSide || 1;
  const doorZ = cz + ds * (S / 2 + 0.1);
  add(g, new THREE.BoxGeometry(7, 9, 1.2), wall, cx, 4.5, cz + ds * (S / 2 + 0.5));
  place(g, archGeo(3.2, 5.5, 0.3), M('mdoor', { color: 0x3a2412, roughness: 0.7 }), cx, 0, cz + ds * (S / 2 + 1.15), ds > 0 ? Math.PI / 2 : -Math.PI / 2);
  landmarkDoors.push({ x: cx, z: doorZ + ds * 1.6, type: 'mosque', name: opt.name });
  // cami bahçesi: alçak taş duvar + demir parmaklık, dört kapı, servi ve çınarlar
  if (opt.block) {
    const ex = [{ x0: cx - S / 2 - 5, x1: cx + S / 2 + 5, z0: cz - S / 2 - 5, z1: cz + S / 2 + 5 }];
    if (opt.courtyard) { const c2 = cz + opt.courtyard * (S * 0.5 + S * 0.36); ex.push({ x0: cx - S * 0.45 - 4, x1: cx + S * 0.45 + 4, z0: c2 - S * 0.33 - 4, z1: c2 + S * 0.33 + 6 }); }
    for (const [mx, mz] of opt.minarets) ex.push({ x0: cx + mx * S - 5, x1: cx + mx * S + 5, z0: cz + mz * S - 5, z1: cz + mz * S + 5 });
    mosqueGarden(g, cols, opt.block, ex, opt.wall);
  }
}

// [T] Yerel çerçeve: fn(lg, lc, lb) yerel (0,0) merkezli kurar; sonra rot kadar döndürülüp blok merkezine taşınır.
// Çarpışma kutuları (eksen hizalı) ve ağaç/kapı istekleri de dönüştürülür. rot yalnız 0, ±π/2, π.
function inFrame(g, cols, b, rot, fn) {
  const c = Math.round(Math.cos(rot)), s = Math.round(Math.sin(rot)), cx = b.cx, cz = b.cz;
  const tr = (x, z) => [cx + x * c + z * s, cz - x * s + z * c];
  const hw = (b.x1 - b.x0) / 2, hd = (b.z1 - b.z0) / 2, sw = s !== 0;
  const lb = { x0: -(sw ? hd : hw), x1: sw ? hd : hw, z0: -(sw ? hw : hd), z1: sw ? hw : hd, cx: 0, cz: 0 };
  const lc = { add: (x0, z0, x1, z1, y0, y1, tag) => { const [ax, az] = tr(x0, z0), [bx, bz] = tr(x1, z1); cols.add(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), y0, y1, tag); }, addCircle: (x, z, r, y0, y1, tag) => { const [px, pz] = tr(x, z); cols.addCircle(px, pz, r, y0, y1, tag); }, boxes: cols.boxes };
  const nt = landmarkTrees.length, nd = landmarkDoors.length;
  const sub = new THREE.Group();
  fn(sub, lc, lb);
  sub.rotation.y = rot; sub.position.set(cx, 0, cz); sub.updateMatrixWorld(true);
  for (const o of [...sub.children]) { o.applyMatrix4(sub.matrixWorld); g.add(o); }
  for (let i = nt; i < landmarkTrees.length; i++) { const t = landmarkTrees[i]; [t[1], t[2]] = tr(t[1], t[2]); }
  for (let i = nd; i < landmarkDoors.length; i++) { const d = landmarkDoors[i]; [d.x, d.z] = tr(d.x, d.z); }
}

// Ağaç istekleri: simge yapılar bitki örtüsünden önce kurulur → city.buildParks bunları diker
export const landmarkTrees = [];
function mosqueGarden(g, cols, b, ex, wall) {
  const x0 = b.x0 + 0.6, x1 = b.x1 - 0.6, z0 = b.z0 + 0.6, z1 = b.z1 - 0.6, GW = 3.2;
  const iron = M('ironRail', { color: 0x1c1f22, metalness: 0.6, roughness: 0.45 });
  const seg = (ax, az, bx, bz) => {
    const L = Math.hypot(bx - ax, bz - az); if (L < 0.5) return;
    const hor = Math.abs(bz - az) < 0.01, mx = (ax + bx) / 2, mz = (az + bz) / 2;
    add(g, new THREE.BoxGeometry(hor ? L : 0.6, 0.7, hor ? 0.6 : L), wall, mx, 0.35, mz, false);
    add(g, new THREE.BoxGeometry(hor ? L : 0.7, 0.12, hor ? 0.7 : L), wall, mx, 0.76, mz, false);
    add(g, new THREE.BoxGeometry(hor ? L : 0.05, 0.05, hor ? 0.05 : L), iron, mx, 1.6, mz, false);
    const n = Math.floor(L / 0.25);
    const bars = [];
    for (let i = 0; i <= n; i++) { const t = i / n; bars.push(new THREE.CylinderGeometry(0.018, 0.018, 0.8, 4).translate(ax + (bx - ax) * t, 1.22, az + (bz - az) * t)); }
    add(g, mergeGeometries(bars), iron, 0, 0, 0, false);
    cols.add(Math.min(ax, bx) - 0.3, Math.min(az, bz) - 0.3, Math.max(ax, bx) + 0.3, Math.max(az, bz) + 0.3, 0, 1.65, 'gardenWall');
  };
  const mxc = (x0 + x1) / 2, mzc = (z0 + z1) / 2;
  seg(x0, z0, mxc - GW, z0); seg(mxc + GW, z0, x1, z0); seg(x0, z1, mxc - GW, z1); seg(mxc + GW, z1, x1, z1);
  seg(x0, z0, x0, mzc - GW); seg(x0, mzc + GW, x0, z1); seg(x1, z0, x1, mzc - GW); seg(x1, mzc + GW, x1, z1);
  // kapı babaları + kubbecikli taş ayaklar, iki yanında servi
  for (const [gx, gz, hor] of [[mxc, z0, 1], [mxc, z1, 1], [x0, mzc, 0], [x1, mzc, 0]]) for (const s of [-1, 1]) {
    const px = gx + (hor ? s * GW : 0), pz = gz + (hor ? 0 : s * GW);
    add(g, new THREE.BoxGeometry(0.9, 2.6, 0.9), wall, px, 1.3, pz);
    add(g, new THREE.ConeGeometry(0.62, 0.7, 4).rotateY(Math.PI / 4), LEAD(), px, 2.95, pz, false);
    cols.add(px - 0.45, pz - 0.45, px + 0.45, pz + 0.45, 0, 2.6, 'gatepost');
    landmarkTrees.push(['cypress', px + (hor ? s * 2.2 : 1.6 * (gx < mxc ? 1 : -1)), pz + (hor ? 1.6 * (gz < mzc ? 1 : -1) : s * 2.2), 1.1]);
  }
  const free = (x, z, r) => !ex.some((e) => x > e.x0 - r && x < e.x1 + r && z > e.z0 - r && z < e.z1 + r);
  // duvar boyunca servi dizisi
  let k = 0;
  for (let x = x0 + 4; x < x1 - 3; x += 8) for (const z of [z0 + 2.4, z1 - 2.4]) if (Math.abs(x - mxc) > GW + 4 && free(x, z, 1)) landmarkTrees.push(['cypress', x, z, 0.9 + ((k++ * 7) % 5) * 0.06]);
  for (let z = z0 + 4; z < z1 - 3; z += 8) for (const x of [x0 + 2.4, x1 - 2.4]) if (Math.abs(z - mzc) > GW + 4 && free(x, z, 1)) landmarkTrees.push(['cypress', x, z, 0.95]);
  // iç bahçe: ulu çınarlar
  for (let x = x0 + 9; x < x1 - 8; x += 15) for (let z = z0 + 9; z < z1 - 8; z += 15) {
    const jx = x + ((x * 13.1 + z * 7.3) % 3), jz = z + ((x * 5.7 + z * 3.1) % 3);
    if (free(jx, jz, 4) && Math.abs(jx - mxc) > 4 && Math.abs(jz - mzc) > 4) landmarkTrees.push(['plane', jx, jz, 1.25]);
  }
}

// Dolmabahçe Sarayı (yerel koordinatta: uzun eksen x, cephe +z; çağıran döndürür)
function buildPalace(g, cols, W, D) {
  const cx = 0, cz = 0;
  // Dolmabahçe Sarayı: beyaz mermer neo-barok cephe, iki kat kemerli pencere, çift plasterler, korniş + balüstrad,
  // öne çıkan orta bölüm alınlığı, Muayede Salonu kubbesi, saat kulesi.
  const pw = W * 0.92, pd = Math.min(D * 0.5, 30), H = 16;
  const marble = MM('palace', 0xf6f2ea), lead = LEAD();
  add(g, new THREE.BoxGeometry(pw, H, pd), marble, cx, H / 2, cz);
  cols.add(cx - pw / 2, cz - pd / 2, cx + pw / 2, cz + pd / 2, 0, H, 'palace');
  add(g, new THREE.BoxGeometry(pw + 0.6, 0.7, pd + 0.6), marble, cx, 7.6, cz); // kat silmesi
  add(g, new THREE.BoxGeometry(pw + 1.4, 1.0, pd + 1.4), marble, cx, H + 0.4, cz); // korniş
  // balüstrad + vazolar
  const bal = [];
  for (let x = cx - pw / 2 + 1; x < cx + pw / 2; x += 0.9) for (const zz of [cz - pd / 2 - 0.4, cz + pd / 2 + 0.4]) bal.push(new THREE.CylinderGeometry(0.12, 0.16, 0.9, 6).translate(x, H + 1.35, zz).toNonIndexed());
  for (const zz of [cz - pd / 2 - 0.4, cz + pd / 2 + 0.4]) bal.push(new THREE.BoxGeometry(pw, 0.2, 0.4).translate(cx, H + 1.9, zz).toNonIndexed());
  for (let x = cx - pw / 2 + 2; x < cx + pw / 2; x += 8) bal.push(new THREE.SphereGeometry(0.45, 8, 6).translate(x, H + 2.4, cz + pd / 2 + 0.4).toNonIndexed());
  add(g, mergeGeometries(bal.map((q) => { q.deleteAttribute('uv'); return q; })), marble, 0, 0, 0);
  // pencereler ve çift plasterler (ön ve arka cephe)
  const win = WIN(), w1 = archGeo(1.5, 3.6, 0.2), w2 = archGeo(1.4, 3.2, 0.2);
  const bays = Math.floor(pw / 4.2);
  for (let i = 0; i < bays; i++) {
    const x = cx - pw / 2 + (i + 0.5) * (pw / bays);
    for (const s of [-1, 1]) {
      const z = cz + s * (pd / 2 + 0.06), a = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      place(g, w1, win, x, 2.2, z, a); place(g, w2, win, x, 9.6, z, a);
      for (const o of [-1.45, -1.15]) add(g, new THREE.BoxGeometry(0.28, H - 1, 0.3), marble, x + o + (pw / bays) * 0, (H - 1) / 2 + 0.5, z + s * 0.12);
    }
  }
  // orta bölüm: öne çıkıntı, sütunlar, alınlık
  const cw = Math.min(30, pw * 0.25);
  add(g, new THREE.BoxGeometry(cw, H + 3, 3), marble, cx, (H + 3) / 2, cz + pd / 2 + 1.5);
  for (let i = 0; i < 8; i++) add(g, new THREE.CylinderGeometry(0.45, 0.5, H - 1, 12), marble, cx - cw / 2 + 1.6 + i * ((cw - 3.2) / 7), (H - 1) / 2 + 0.5, cz + pd / 2 + 3.4);
  add(g, new THREE.BoxGeometry(cw + 1, 1.2, 4), marble, cx, H + 3.6, cz + pd / 2 + 1.8);
  // Muayede Salonu kubbesi (kasnaklı, kaburgalı)
  const dR = Math.min(9, pd * 0.45);
  drum(g, marble, cx, H + 1, cz, dR, 3, 20);
  ribDome(g, cx, H + 4.5, cz, dR, { ribs: 24, mat: lead });
  // saat kulesi (neo-barok): kaide, saat kademesi (4 kadran), fener, külah
  const tx = cx - pw / 2 + 4, tz = cz + pd / 2 + 4;
  add(g, new THREE.BoxGeometry(5, 14, 5), marble, tx, 7, tz);
  add(g, new THREE.BoxGeometry(5.6, 0.6, 5.6), marble, tx, 14.3, tz);
  add(g, new THREE.BoxGeometry(4.4, 6, 4.4), marble, tx, 17.6, tz);
  const clock = nightGlowMaterial(0xf8f6ee, 0xfff4dc, 0.9, { rough: 0.5, metal: 0 });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; place(g, new THREE.CylinderGeometry(1.5, 1.5, 0.15, 24).rotateX(Math.PI / 2), clock, tx + Math.cos(a) * 2.25, 18, tz + Math.sin(a) * 2.25, a); }
  add(g, new THREE.BoxGeometry(5.0, 0.5, 5.0), marble, tx, 20.85, tz);
  add(g, new THREE.CylinderGeometry(1.6, 1.9, 3.2, 8), marble, tx, 22.7, tz);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39; place(g, archGeo(0.7, 1.8, 0.15), win, tx + Math.cos(a) * 1.75, 21.6, tz + Math.sin(a) * 1.75, a); }
  ribDome(g, tx, 24.3, tz, 1.9, { ribs: 8, mat: lead });
  windowRow(g, tx, tz, 2.5, 1, 4, 1, 1.2, 3, true);
  cols.add(tx - 2.5, tz - 2.5, tx + 2.5, tz + 2.5, 0, 26, 'clock');
  // [T] denize bakan rıhtım parmaklığı + yaldızlı iki saltanat kapısı (gerçekte Hazine ve Saltanat kapıları)
  const fz = D / 2 - 0.6, rail = M('dolRail', { color: 0x1c1f22, metalness: 0.6, roughness: 0.45 }), gold = GOLD();
  const gates = [-W * 0.27, W * 0.27], GW2 = 3.2;
  const edges = [-W / 2 + 0.5, ...gates.flatMap((x) => [x - GW2, x + GW2]), W / 2 - 0.5];
  for (let i = 0; i < edges.length; i += 2) {
    const a = edges[i], b2 = edges[i + 1], L = b2 - a, m = (a + b2) / 2;
    add(g, new THREE.BoxGeometry(L, 0.9, 0.6), marble, m, 0.45, fz);
    add(g, new THREE.BoxGeometry(L, 0.08, 0.08), gold, m, 2.3, fz, false);
    const bars = []; for (let x = a + 0.2; x < b2; x += 0.3) bars.push(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 4).translate(x, 1.6, fz).toNonIndexed());
    bars.forEach((q) => q.deleteAttribute('uv')); add(g, mergeGeometries(bars), rail, 0, 0, 0, false);
    for (let x = a; x <= b2 + 0.01; x += Math.max(4, L / Math.max(1, Math.round(L / 6)))) add(g, new THREE.BoxGeometry(0.7, 2.6, 0.7), marble, x, 1.3, fz);
    cols.add(a, fz - 0.35, b2, fz + 0.35, 0, 2.4, 'palaceFence');
  }
  for (const gx of gates) {
    for (const sx of [-1, 1]) { add(g, new THREE.BoxGeometry(1.6, 7, 1.6), marble, gx + sx * GW2, 3.5, fz); add(g, new THREE.SphereGeometry(0.5, 10, 8), gold, gx + sx * GW2, 7.5, fz, false); cols.add(gx + sx * GW2 - 0.8, fz - 0.8, gx + sx * GW2 + 0.8, fz + 0.8, 0, 7, 'palaceGate'); }
    add(g, new THREE.TorusGeometry(GW2 - 0.8, 0.22, 6, 18, Math.PI), gold, gx, 5.0, fz, false);
    add(g, new THREE.BoxGeometry(GW2 * 2 + 1.6, 0.6, 1.2), marble, gx, 7.0, fz);
    add(g, new THREE.CylinderGeometry(0.9, 0.9, 0.15, 16).rotateX(Math.PI / 2), gold, gx, 8.0, fz + 0.3, false); // tuğra madalyonu
  }
  return { doorZ: pd / 2 + 4.2 };
}

export function buildLandmark(type, b, cols) {
  const g = new THREE.Group();
  const cx = b.cx, cz = b.cz;
  const W = b.x1 - b.x0, D = b.z1 - b.z0;
  const S = Math.min(W, D);
  const stone = SM('stoneLm', '#c9bba0');
  const white = MM('whiteLm');
  const lead = LEAD();
  switch (type) {
    case 'galata': {
      const extra = buildGalata(g, cols, b, landmarkDoors); // [T] landmarks/galata.js
      mergeByMaterial(g);
      for (const m of extra) g.add(m);
      g.userData.tris = triCount(g); g.userData.landmark = type;
      return g;
    }
    case 'kizkulesi': buildKizKulesi(g, cols); return g; // [T] yalnız atölye; oyunda city.js kurar
    case 'topkapi': buildTopkapi(g, cols, b, landmarkDoors, landmarkTrees); break; // [T] landmarks/topkapi.js
    case 'ortakoy': buildOrtakoy(g, cols, b, landmarkDoors); break; // [T]
    case 'rumelihisari': buildRumeliHisari(g, cols, b, landmarkDoors, landmarkTrees); break; // [T] [YP] avlu ağaçları
    case 'balat': buildBalat(g, cols, b, landmarkDoors); break; // [T]
    case 'pierreloti': buildPierreLoti(g, cols, b, landmarkDoors, landmarkTrees); break; // [T]
    case 'taksim': buildTaksim(g, cols, b, landmarkDoors, landmarkTrees, mosque); break; // [T] landmarks/taksim.js
    case 'bluemosque': {
      // [T] Sultanahmet Camii: avlu batıda (At Meydanı), ana yapı doğuda. Yerel çerçevede avlu +z'de kurulur, -π/2 döndürülür.
      // Ölçek k = blok derinliği / gerçek (64 m): kubbe çapı 23,5·k, kubbe tepesi ≈ 43·k, minare 64·k (docs/simgeler.md).
      const k = Math.min(0.8, (D - 17) / 64), S2 = 64 * k;
      inFrame(g, cols, b, -Math.PI / 2, (lg, lc, lb) => {
        const mz = -(lb.z1 - lb.z0) / 2 + S2 / 2 + 4.6; // ana yapı merkezi (yerel z), avlu +z yönünde
        const cEnd = mz + S2 * 0.86 + S2 * 0.33; // avlu dış kenarı
        mosque(lg, lc, 0, mz, S2, {
          wall: SM('bmWall', '#ddd6c8', 0.45), drumN: 28, domeR: 11.75 * k, H: 19.5 * k / 0.75, courtyard: 1, doorSide: 1, name: 'Sultanahmet Camii', minaretH: 64 * k, minaretR: 1.0, block: lb,
          minarets: [[0.54, 0.54, 3], [-0.54, 0.54, 3], [0.54, -0.54, 3], [-0.54, -0.54, 3], [0.45, (cEnd - mz) / S2 - 0.02, 2], [-0.45, (cEnd - mz) / S2 - 0.02, 2]],
        });
      });
      break;
    }
    case 'suleymaniye':
      mosque(g, cols, cx, cz, S * 0.66, {
        wall: SM('sWall', '#e2dacb', 0.4), semi: [[0, 1], [0, -1]], drumN: 32,
        minarets: [[0.62, 0.62, 3], [-0.62, 0.62, 3], [0.62, -0.62, 2], [-0.62, -0.62, 2]], doorSide: 1, name: 'Süleymaniye Camii', minaretH: 62, block: b,
      });
      break;
    case 'mihrimah':
      mosque(g, cols, cx, cz, S * 0.5, {
        wall: SM('mWall', '#d9d0bc', 0.38), drumN: 20,
        minarets: [[0.6, -0.6, 1], [-0.6, -0.6, 1]], doorSide: -1, semi: [[0, 1]], name: 'Mihrimah Sultan Camii', minaretH: 40, block: b,
      });
      break;
    case 'ayasofya': buildAyasofya(g, cols, b, landmarkDoors, landmarkTrees); break; // [T] landmarks/ayasofya.js (+ Yerebatan köşkü)
    case 'bazaar': buildKapalicarsi(g, cols, b, landmarkDoors); break; // [T] landmarks/kapalicarsi.js (içi yürünebilir)
    case 'dolmabahce': {
      // saray Boğaz kıyısı boyunca (z ekseni) uzanır, cephesi suya (+x) bakar
      const sub = new THREE.Group();
      const lc = { add: (x0, z0, x1, z1, y0, y1, tag) => cols.add(cx + Math.min(z0, z1), cz - Math.max(x0, x1), cx + Math.max(z0, z1), cz - Math.min(x0, x1), y0, y1, tag) };
      const r = buildPalace(sub, lc, D, W);
      sub.rotation.y = Math.PI / 2; sub.position.set(cx, 0, cz); sub.updateMatrixWorld(true);
      for (const o of [...sub.children]) { o.applyMatrix4(sub.matrixWorld); g.add(o); }
      landmarkDoors.push({ x: cx + r.doorZ, z: cz, type: 'palace', name: 'Dolmabahçe Sarayı' });
      break;
    }
    case 'haydarpasa': {
      const hw = W * 0.8, hd = 22;
      const brick = SM('hay', '#c8a888', 0.3);
      add(g, new THREE.BoxGeometry(hw, 18, hd), brick, cx, 9, cz);
      cols.add(cx - hw / 2, cz - hd / 2, cx + hw / 2, cz + hd / 2, 0, 18, 'station');
      for (const sx of [-1, 1]) {
        add(g, new THREE.CylinderGeometry(4, 4, 26, 16), brick, cx + sx * hw / 2, 13, cz - hd / 2);
        add(g, new THREE.ConeGeometry(4.4, 9, 16), lead, cx + sx * hw / 2, 30.5, cz - hd / 2);
        cols.add(cx + sx * hw / 2 - 4, cz - hd / 2 - 4, cx + sx * hw / 2 + 4, cz - hd / 2 + 4, 0, 26, 'station');
      }
      add(g, new THREE.BoxGeometry(hw * 0.98, 1.4, hd * 1.05), M('hroof', { color: 0x5a6e78, metalness: 0.4 }), cx, 18.6, cz);
      for (const s of [-1, 1]) { windowRow(g, cx, cz, hd / 2, s, 3, Math.floor(hw / 4), 1.6, 4, true); windowRow(g, cx, cz, hd / 2, s, 10.5, Math.floor(hw / 4), 1.4, 3.6, true); }
      landmarkDoors.push({ x: cx, z: cz + hd / 2 + 1, type: 'station', name: 'Haydarpaşa Garı' });
      break;
    }
    case 'stadium': {
      const R = S * 0.45;
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 0.9, 18, 40, 1, true), M('stad', { color: 0xf0c000, roughness: 0.6, side: THREE.DoubleSide }));
      ring.position.set(cx, 9, cz); ring.castShadow = true; g.add(ring);
      const pitch = new THREE.Mesh(new THREE.PlaneGeometry(R * 1.1, R * 0.7), M('pitch', { color: 0x2f7a2f }));
      pitch.rotation.x = -Math.PI / 2; pitch.position.set(cx, 0.05, cz); g.add(pitch);
      for (let i = 0; i < 4; i++) {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.95 - i * 3, R * 0.95 - i * 3, 1.5, 40, 1, true), M('seats', { color: 0x1d3d8e, side: THREE.DoubleSide }));
        t.position.set(cx, 3 + i * 3.5, cz); g.add(t);
      }
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R;
        cols.add(x - 4, z - 4, x + 4, z + 4, 0, 18, 'stadium');
      }
      break;
    }
    default:
      return null;
  }
  mergeByMaterial(g);
  const farM = g.children.filter((o) => o.userData.far);
  if (farM.length && LOD_TYPES.has(type)) {
    // [T] uzak siluet: yakın grup + basit grup, blok merkezinde THREE.LOD (LOD_FAR m'den ötesi siluet)
    const near = new THREE.Group(), farG = new THREE.Group(), lod = new THREE.LOD();
    for (const o of [...g.children]) { if (o.userData.far) { o.userData.far = false; farG.add(o); } else near.add(o); }
    mergeByMaterial(farG);
    near.position.set(-b.cx, 0, -b.cz); farG.position.set(-b.cx, 0, -b.cz);
    const nw = new THREE.Group(), fw = new THREE.Group(); nw.add(near); fw.add(farG);
    lod.addLevel(nw, 0); lod.addLevel(fw, LOD_FAR); lod.position.set(b.cx, 0, b.cz);
    g.add(lod);
    g.userData.trisNear = triCount(near); g.userData.trisFar = triCount(farG);
  } else for (const o of farM) g.remove(o);
  g.userData.tris = g.userData.trisNear || triCount(g); g.userData.landmark = type;
  return g;
}
const LOD_TYPES = new Set(['bluemosque', 'suleymaniye', 'mihrimah']);
export const LOD_FAR = 380;
