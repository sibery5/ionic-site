// [T] Kız Kulesi: Boğaz girişindeki adacık (map.js ISLAND, r 16 m). Kayalık + taş rıhtım (babalar, fener direkleri,
// denize inen basamaklar ve tekne yanaşma yeri doğuda, Salacak yönünde), kule (kare taş gövde, sekizgen pencereli kat,
// seyir balkonu, camlı fener odası, kurşun külah, bayrak direği) ve kuleye bitişik iki katlı beyaz yapı (kırma kurşun çatı).
// Gece: kule ve yapı projektörle, fener odası sıcak ışıkla yanar.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ashlarPBR } from '../../core/textures.js';
import { ISLAND, WATER_Y } from '../map.js';
import { landmarkDoors } from '../landmarks.js'; // [SON] kule kapısı -> iç mekân
import { M, SM, MM, LEAD, WIN, GOLD, LAMP, add, archGeo, place, uvS, uvFlood, mergeByMaterial } from './common.js';

const TAU = Math.PI * 2;
// Tekne yanaşma noktası (D ekibi tekne YZ'si/oyuncu teknesi için): suda, burnu adaya dönük
export const KIZKULESI = { x: ISLAND.x, z: ISLAND.z, r: ISLAND.r, berth: { x: ISLAND.x + ISLAND.r + 4, z: ISLAND.z + 4, heading: -Math.PI / 2 }, towerTop: 27 };

export function buildKizKulesi(group, cols) {
  const g = new THREE.Group();
  const X = ISLAND.x, Z = ISLAND.z, R = ISLAND.r;
  const rock = SM('kzRock', '#8d8576', 0.05);
  const quay = SM('kzQuay', '#b3a68e', 0.2);
  const stone = uvFlood('kzStone', ashlarPBR(), { color: 0xd8cdb6, rough: 0.95, flood: 0.55, floodCol: 0xffd3a0, floodTop: 30 });
  const white = MM('kzWhite', 0xf3efe6);
  const win = WIN(), lead = LEAD();
  // ---- kayalık taban + rıhtım ----
  add(g, new THREE.CylinderGeometry(R + 0.2, R + 3, 3.4, 30), rock, X, WATER_Y + 0.5, Z);
  add(g, new THREE.CylinderGeometry(R, R + 0.15, 0.9, 40), quay, X, -0.45 + 0.02, Z);
  add(g, new THREE.TorusGeometry(R - 0.15, 0.18, 4, 48).rotateX(Math.PI / 2), quay, X, 0.08, Z, false); // rıhtım kenar taşı
  const rocks = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU + Math.sin(i * 3.1) * 0.12, r = R + 1.6 + (i % 3) * 0.6, s = 1.3 + ((i * 7) % 5) * 0.3;
    if (Math.abs(a - 0.25) < 0.35) continue; // basamak/yanaşma yeri açık
    const d = new THREE.DodecahedronGeometry(s, 0); d.scale(1, 0.7, 1.2); d.rotateY(i); d.translate(X + Math.cos(a) * r, WATER_Y + 0.4, Z + Math.sin(a) * r);
    d.deleteAttribute('uv'); rocks.push(d.toNonIndexed());
  }
  add(g, mergeGeometries(rocks), rock, 0, 0, 0);
  // doğu: denize inen basamaklar (tekne yanaşma)
  for (let k = 0; k < 4; k++) add(g, new THREE.BoxGeometry(1.0, 0.5, 5), quay, X + R + 0.4 + k * 0.9, -0.3 - k * 0.5, Z + 4);
  // babalar + fener direkleri
  const iron = M('kzIron', { color: 0x22262a, metalness: 0.6, roughness: 0.5 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + 0.1, x = X + Math.cos(a) * (R - 0.8), z = Z + Math.sin(a) * (R - 0.8);
    add(g, new THREE.CylinderGeometry(0.2, 0.26, 0.6, 8), iron, x, 0.3, z, false);
    if (i % 2 === 0) {
      add(g, new THREE.CylinderGeometry(0.07, 0.1, 3.4, 6), iron, x, 1.7, z, false);
      add(g, new THREE.SphereGeometry(0.26, 10, 8), LAMP(), x, 3.55, z, false);
      cols.add(x - 0.25, z - 0.25, x + 0.25, z + 0.25, 0, 3.4, 'kizkulesi');
    }
  }
  // ---- ek yapı: kuleye bitişik iki katlı beyaz bina (batı), kırma kurşun çatı ----
  const bx = X - 4.5, bz = Z, bw = 13, bd = 9, bh = 7.4;
  add(g, new THREE.BoxGeometry(bw, bh, bd), white, bx, bh / 2, bz);
  add(g, new THREE.BoxGeometry(bw + 0.5, 0.45, bd + 0.5), white, bx, bh + 0.1, bz);
  add(g, new THREE.BoxGeometry(bw + 0.2, 0.3, bd + 0.2), white, bx, 3.6, bz); // kat silmesi
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, new THREE.BoxGeometry(0.7, bh, 0.7), stone, bx + sx * bw / 2, bh / 2, bz + sz * bd / 2); // taş köşe
  add(g, new THREE.CylinderGeometry(0.01, Math.SQRT1_2, 2.6, 4, 1).rotateY(Math.PI / 4).scale(bw + 0.8, 1, bd + 0.8), lead, bx, bh + 1.6, bz);
  const wg = archGeo(1.0, 1.8, 0.15);
  for (let i = 0; i < 5; i++) for (const y of [0.9, 4.5]) for (const s of [-1, 1]) place(g, wg, win, bx - bw / 2 + 1.5 + i * 2.5, y, bz + s * (bd / 2 + 0.04), s > 0 ? Math.PI / 2 : -Math.PI / 2);
  for (let i = 0; i < 3; i++) for (const y of [0.9, 4.5]) place(g, wg, win, bx - bw / 2 - 0.04, y, bz - 2.8 + i * 2.8, Math.PI);
  place(g, archGeo(1.8, 2.8, 0.2), M('mdoor', { color: 0x3a2412, roughness: 0.7 }), bx + 1, 0, bz + bd / 2 + 0.1, Math.PI / 2);
  cols.add(bx - bw / 2, bz - bd / 2, bx + bw / 2, bz + bd / 2, 0, bh + 2.8, 'kizkulesi');
  // ---- kule: kare taş gövde (0–14 m), sekizgen pencereli kat, balkon, fener odası, külah ----
  const tx = X + 4.6, tz = Z, s = 7.4;
  const body = new THREE.BoxGeometry(s, 14, s); uvS(body, s / 2.2, 14 / 2.2);
  add(g, body, stone, tx, 7, tz);
  for (const y of [4.8, 9.6]) add(g, new THREE.BoxGeometry(s + 0.3, 0.3, s + 0.3), quay, tx, y, tz);
  add(g, new THREE.BoxGeometry(s + 0.6, 0.6, s + 0.6), quay, tx, 14.1, tz);
  const tw = archGeo(1.0, 2.2, 0.2);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    for (const y of [6.2, 10.8]) place(g, tw, win, tx + Math.cos(a) * (s / 2 + 0.04), y, tz + Math.sin(a) * (s / 2 + 0.04), a);
  }
  place(g, archGeo(1.6, 2.6, 0.2), M('mdoor', { color: 0x3a2412, roughness: 0.7 }), tx + s / 2 + 0.08, 0, tz, 0);
  // [SON] kapı kaydı (yalnız oyunda: atölye kapı listesini kullanmaz). Doğu yüzü, rıhtım üstünde; iç mekân landmark_interiors.kizKulesi
  if (!landmarkDoors.some((d) => d.type === 'maiden_tower')) landmarkDoors.push({ x: tx + s / 2 + 1.4, z: tz, type: 'maiden_tower', name: 'Kız Kulesi' });
  // sekizgen kat (14.4–18.6)
  const oc = new THREE.CylinderGeometry(2.9, 3.1, 4.2, 8); uvS(oc, (TAU * 3.1) / 2.2, 4.2 / 2.2);
  add(g, oc, stone, tx, 16.5, tz);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + TAU / 16; place(g, archGeo(0.9, 2.0, 0.15), win, tx + Math.cos(a) * 2.86, 15.4, tz + Math.sin(a) * 2.86, a); }
  // balkon + korkuluk
  add(g, new THREE.CylinderGeometry(3.7, 3.0, 0.5, 16), quay, tx, 18.85, tz);
  const rails = [];
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; rails.push(new THREE.BoxGeometry(0.08, 0.9, 0.08).translate(tx + Math.cos(a) * 3.55, 19.55, tz + Math.sin(a) * 3.55).toNonIndexed()); }
  rails.forEach((q) => q.deleteAttribute('uv'));
  add(g, mergeGeometries(rails), iron, 0, 0, 0, false);
  add(g, new THREE.TorusGeometry(3.55, 0.05, 4, 32).rotateX(Math.PI / 2), iron, tx, 20.0, tz, false);
  // camlı fener odası
  add(g, new THREE.CylinderGeometry(2.0, 2.0, 2.6, 12), win, tx, 20.4, tz, false);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; add(g, new THREE.BoxGeometry(0.18, 2.6, 0.18), white, tx + Math.cos(a) * 2.05, 20.4, tz + Math.sin(a) * 2.05, false); }
  add(g, new THREE.SphereGeometry(0.7, 12, 10), LAMP(), tx, 20.4, tz, false);
  add(g, new THREE.CylinderGeometry(2.45, 2.2, 0.35, 16), white, tx, 21.85, tz);
  // kurşun külah + alem + bayrak direği
  add(g, new THREE.ConeGeometry(2.3, 4.6, 16), lead, tx, 24.3, tz);
  add(g, new THREE.CylinderGeometry(0.05, 0.08, 2.2, 5), GOLD(), tx, 27.6, tz, false);
  add(g, new THREE.SphereGeometry(0.2, 8, 6), GOLD(), tx, 26.9, tz, false);
  cols.add(tx - s / 2, tz - s / 2, tx + s / 2, tz + s / 2, 0, 27, 'kizkulesi');
  mergeByMaterial(g);
  let t = 0; g.traverse((m) => { if (m.isMesh) t += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
  g.userData.tris = Math.round(t); g.userData.landmark = 'kizkulesi';
  group.add(g);
  return g;
}
