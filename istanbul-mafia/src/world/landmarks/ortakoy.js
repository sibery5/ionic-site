// [T] Ortaköy Camii (Büyük Mecidiye, 1856, neo-barok): köprü ayağının güneyinde kıyıda. Kare harim (iri kemerli
// iki sıra pencere, köşe plasterleri, korniş), pencereli kasnak + kurşun kubbe (tepe ~25 m), köşe kulecikleri, kara
// yönünde iki katlı hünkâr kasrı (giriş), iki yanında ince tek şerefeli minare; meydan döşemesi, denize bakan korkuluk.
import * as THREE from 'three';
import { M, SM, MM, WIN, add, archGeo, place, ribDome, drum, minaret } from './common.js';

export function buildOrtakoy(g, cols, b, landmarkDoors) {
  const { x0, x1, z0, z1, cz } = b;
  const marble = MM('ortWall', 0xf5f1ea), trim = MM('ortTrim', 0xe6dfd2), win = WIN();
  add(g, new THREE.BoxGeometry(x1 - x0, 0.12, z1 - z0), SM('ortPlaza', '#b9b0a0', 0.05), (x0 + x1) / 2, 0.06, cz, false);
  // ---- harim: 16 × 16 m, 13 m ----
  const S = Math.min(16, x1 - x0 - 10), H = 13, hx = x1 - 1.5 - S / 2;
  add(g, new THREE.BoxGeometry(S, H, S), marble, hx, H / 2, cz);
  add(g, new THREE.BoxGeometry(S + 0.8, 0.7, S + 0.8), trim, hx, H + 0.1, cz);
  add(g, new THREE.BoxGeometry(S + 0.5, 0.4, S + 0.5), trim, hx, 6.4, cz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, new THREE.BoxGeometry(1.1, H, 1.1), trim, hx + sx * S / 2, H / 2, cz + sz * S / 2);
  const wBig = archGeo(2.2, 4.6, 0.2), wTop = archGeo(1.8, 3.6, 0.2);
  for (let i = 0; i < 3; i++) {
    const t = -S / 3 + i * (S / 3);
    for (const [y, geo] of [[1.2, wBig], [7.2, wTop]]) {
      place(g, geo, win, hx + t, y, cz + S / 2 + 0.04, Math.PI / 2); place(g, geo, win, hx + t, y, cz - S / 2 - 0.04, -Math.PI / 2);
      place(g, geo, win, hx + S / 2 + 0.04, y, cz + t, 0);
    }
  }
  cols.add(hx - S / 2, cz - S / 2, hx + S / 2, cz + S / 2, 0, H + 12, 'ortakoy');
  // ---- kasnak + kubbe, köşe kulecikleri ----
  const R = S * 0.4;
  drum(g, marble, hx, H + 0.4, cz, R, 3.4, 16);
  ribDome(g, hx, H + 4.3, cz, R, { ribs: 16 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = hx + sx * (S / 2 - 0.6), z = cz + sz * (S / 2 - 0.6);
    add(g, new THREE.CylinderGeometry(0.6, 0.7, 2.6, 8), trim, x, H + 1.6, z);
    ribDome(g, x, H + 2.9, z, 0.65, { ribs: 6, alem: false });
  }
  // ---- hünkâr kasrı (kara yönü, giriş) ----
  const kw = 7, kx = hx - S / 2 - kw / 2, kd = S - 2, kh = 9;
  add(g, new THREE.BoxGeometry(kw, kh, kd), marble, kx, kh / 2, cz);
  add(g, new THREE.BoxGeometry(kw + 0.6, 0.5, kd + 0.6), trim, kx, kh + 0.1, cz);
  add(g, new THREE.CylinderGeometry(0.01, Math.SQRT1_2, 1.8, 4, 1).rotateY(Math.PI / 4).scale(kw + 0.6, 1, kd + 0.6), M('ortLead', { color: 0x8d969e, roughness: 0.6, metalness: 0.3 }), kx, kh + 1.0, cz);
  for (let i = 0; i < 4; i++) for (const y of [1.0, 5.2]) place(g, archGeo(1.3, 2.8, 0.15), win, kx - kw / 2 - 0.04, y, cz - kd / 2 + 1.6 + i * ((kd - 3.2) / 3), Math.PI);
  place(g, archGeo(2.2, 3.6, 0.3), M('mdoor', { color: 0x3a2412, roughness: 0.7 }), kx - kw / 2 - 0.12, 0, cz, Math.PI);
  cols.add(kx - kw / 2, cz - kd / 2, kx + kw / 2, cz + kd / 2, 0, kh + 2, 'ortakoy');
  landmarkDoors.push({ x: kx - kw / 2 - 1.5, z: cz, type: 'mosque', name: 'Ortaköy Camii' });
  // ---- iki ince minare (kasrın iki yanında) ----
  for (const sz of [-1, 1]) minaret(g, cols, kx + kw / 2 - 0.2, cz + sz * (kd / 2 + 1.3), 32, marble, 0.62, 1);
  // ---- denize bakan korkuluk (blok doğu kenarı) ----
  const rail = M('ortRail', { color: 0x1d2124, metalness: 0.6, roughness: 0.45 });
  add(g, new THREE.BoxGeometry(0.5, 0.8, z1 - z0 - 1), trim, x1 - 0.3, 0.4, cz);
  add(g, new THREE.BoxGeometry(0.08, 0.9, z1 - z0 - 1), rail, x1 - 0.3, 1.25, cz, false);
  cols.add(x1 - 0.55, z0 + 0.5, x1 - 0.05, z1 - 0.5, 0, 1.7, 'ortakoy');
}
