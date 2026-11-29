// [T] Pierre Loti Tepesi (Eyüp): Haliç'in batı ucuna bakan çimenli tepe (12 m), yamaçta Eyüp mezarlığı taşları ve
// serviler, tepede ahşap kahvehane + seyir terası (masalar, tente, fener), Haliç kıyısındaki alt istasyondan tepeye basit
// teleferik (iki istasyon, halat, iki kabin). Tepe çarpışması: 0,4 m'lik halka basamaklar (yürüyerek/koşarak çıkılır,
// fizik adım yüksekliği 0,45 m).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { grassPBR, woodTexture } from '../../core/textures.js';
import { pbrMaterial } from '../shaders.js';
import { M, SM, WIN, LAMP, add, mats } from './common.js';

export const LOTI = { hillH: 12, hillR: 35, topR: 11 };

export function buildPierreLoti(g, cols, b, landmarkDoors, landmarkTrees) {
  const { x0, x1, z0, z1 } = b;
  const hx = x0 + 36, hz = (z0 + z1) / 2, { hillH: Hh, hillR: Rb, topR: Rt } = LOTI;
  const N = Math.round(Hh / 0.4), hAt = (r) => (r <= Rt ? Hh : r >= Rb ? 0 : Hh * (1 - (r - Rt) / (Rb - Rt)));
  // ---- tepe: basamak halkalarıyla uyumlu düzgün koni-kubbe (görsel) + basamak çarpışması ----
  const prof = [];
  for (let i = 0; i <= 16; i++) { const r = Rb + 0.8 - (i / 16) * (Rb + 0.8); const h = r > Rb ? 0 : hAt(r) + 0.05; prof.push(new THREE.Vector2(Math.max(0.01, r), h)); }
  const hill = new THREE.LatheGeometry(prof, 40);
  if (!mats.lotiGrass) mats.lotiGrass = pbrMaterial(grassPBR(), { color: 0x7c9a5a, scale: 0.35, rough: 1, side: THREE.DoubleSide });
  add(g, hill, mats.lotiGrass, hx, 0, hz);
  for (let i = 0; i < N; i++) {
    const y1 = ((i + 1) / N) * Hh, r = Rt + (Rb - Rt) * (1 - (i + 1) / N) + 0.2;
    for (const [kx, kz] of [[1, 0.42], [0.42, 1], [0.72, 0.72]]) cols.add(hx - r * kx, hz - r * kz, hx + r * kx, hz + r * kz, 0, y1, 'lotiHill');
  }
  // ---- mezar taşları (yamaç) + serviler (etek) ----
  const stones = [];
  for (let i = 0; i < 90; i++) {
    const a = i * 2.399, r = Rt + 3 + ((i * 37) % 100) / 100 * (Rb - Rt - 5), x = hx + Math.cos(a) * r, z = hz + Math.sin(a) * r;
    if (Math.abs(Math.sin(a) - 0) < 0.12 && Math.cos(a) > 0) continue; // doğu yolu (teleferik altı) açık
    const s = new THREE.BoxGeometry(0.45, 1.1 + (i % 3) * 0.25, 0.12); s.rotateY(a); s.translate(x, hAt(r) + 0.5, z); s.deleteAttribute('uv'); stones.push(s.toNonIndexed());
    if (i % 4 === 0) { const t = new THREE.SphereGeometry(0.22, 6, 4).translate(x, hAt(r) + 1.25 + (i % 3) * 0.25, z); t.deleteAttribute('uv'); stones.push(t.toNonIndexed()); } // sarıklı taş başı
  }
  add(g, mergeGeometries(stones), SM('lotiStone', '#d8d2c4', 0.1), 0, 0, 0, false);
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + 0.2, r = Rb + 2; const x = hx + Math.cos(a) * r, z = hz + Math.sin(a) * r; if (x > x0 + 2 && x < x1 - 2 && z > z0 + 2 && z < z1 - 2 && !(Math.cos(a) > 0.9)) landmarkTrees.push(['cypress', x, z, 1.1]); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5, r = (Rt + Rb) / 2; landmarkTrees.push(['cypress', hx + Math.cos(a) * r, hz + Math.sin(a) * r, 0.9, hAt(r)]); }
  // ---- tepe kahvehanesi + teras ----
  if (!mats.lotiWood) { const t = woodTexture('#7a5232'); mats.lotiWood = M('lotiWood', { map: t, roughness: 0.8 }); }
  const wood = mats.lotiWood, cxh = hx - 2.5, Y = Hh;
  add(g, new THREE.BoxGeometry(7, 3.4, 5), wood, cxh, Y + 1.7, hz);
  add(g, new THREE.CylinderGeometry(0.01, Math.SQRT1_2, 1.6, 4, 1).rotateY(Math.PI / 4).scale(8.2, 1, 6.2), M('lotiRoof', { color: 0x9c5b3f, roughness: 0.85 }), cxh, Y + 4.2, hz);
  for (const o of [-2, 0, 2]) add(g, new THREE.BoxGeometry(1.1, 1.3, 0.08), WIN(), cxh + o, Y + 1.9, hz + 2.52, false);
  add(g, new THREE.BoxGeometry(1.2, 2.3, 0.1), M('lotiDoor', { color: 0x3a2412 }), cxh + 3.52, Y + 1.15, hz).rotation.y = Math.PI / 2;
  cols.add(cxh - 3.5, hz - 2.5, cxh + 3.5, hz + 2.5, Y, Y + 4, 'lotiCafe');
  // teras: tente + masalar (Haliç yönü, doğu)
  add(g, new THREE.BoxGeometry(4.5, 0.08, 6), M('lotiAwning', { color: 0xb8352c, roughness: 0.8 }), cxh + 5.8, Y + 2.7, hz, false);
  for (const s of [-1, 1]) { add(g, new THREE.CylinderGeometry(0.05, 0.05, 2.7, 6), wood, cxh + 7.9, Y + 1.35, hz + s * 2.8, false); }
  for (const [tx, tz] of [[cxh + 5, hz - 1.6], [cxh + 5, hz + 1.6], [cxh + 6.6, hz]]) {
    add(g, new THREE.CylinderGeometry(0.45, 0.45, 0.06, 12), wood, tx, Y + 0.75, tz, false);
    add(g, new THREE.CylinderGeometry(0.05, 0.05, 0.72, 6), wood, tx, Y + 0.36, tz, false);
    cols.add(tx - 0.45, tz - 0.45, tx + 0.45, tz + 0.45, Y, Y + 0.78, 'lotiTable');
  }
  for (const s of [-1, 1]) { add(g, new THREE.CylinderGeometry(0.05, 0.06, 2.4, 6), M('lotiPole', { color: 0x222222 }), cxh + s * 4, Y + 1.2, hz - 3.2, false); add(g, new THREE.SphereGeometry(0.2, 8, 6), LAMP(), cxh + s * 4, Y + 2.5, hz - 3.2, false); }
  // ---- teleferik: alt istasyon (Haliç tarafı, doğu kenarı) → üst istasyon ----
  const bx = x1 - 6, bz = z1 - 7, tx2 = hx + 5.5, tz2 = hz + 5.5;
  const station = (x, z, y) => {
    add(g, new THREE.BoxGeometry(5, 4, 4), SM('lotiSt', '#d9d3c7', 0.3), x, y + 2, z);
    add(g, new THREE.BoxGeometry(6, 0.4, 5), M('lotiStRoof', { color: 0x4a6f8a, metalness: 0.4, roughness: 0.4 }), x, y + 4.2, z);
    cols.add(x - 2.5, z - 2, x + 2.5, z + 2, y, y + 4.4, 'lotiStation');
  };
  station(bx, bz, 0); station(tx2, tz2, Hh);
  const p0 = new THREE.Vector3(bx, 4.0, bz), p1 = new THREE.Vector3(tx2, Hh + 4.0, tz2), L = p0.distanceTo(p1), mid = p0.clone().add(p1).multiplyScalar(0.5);
  const cable = M('lotiCable', { color: 0x202020, metalness: 0.6 });
  for (const o of [-0.8, 0.8]) {
    const c = add(g, new THREE.CylinderGeometry(0.04, 0.04, L, 4), cable, mid.x, mid.y, mid.z + o, false);
    c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
  }
  for (const t of [0.33, 0.7]) { // kabinler
    const p = p0.clone().lerp(p1, t);
    add(g, new THREE.CylinderGeometry(0.03, 0.03, 1.2, 4), cable, p.x, p.y - 0.6, p.z - 0.8, false);
    add(g, new THREE.BoxGeometry(1.8, 1.7, 1.6), M('lotiCab', { color: 0xc0392b, roughness: 0.5, metalness: 0.3 }), p.x, p.y - 2.0, p.z - 0.8, false);
    add(g, new THREE.BoxGeometry(1.82, 0.7, 1.3), WIN(), p.x, p.y - 1.8, p.z - 0.8, false);
  }
  void landmarkDoors;
}
