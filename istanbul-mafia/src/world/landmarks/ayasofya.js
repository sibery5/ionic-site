// [T] Ayasofya (+ Yerebatan Sarnıcı giriş köşkü). Gerçek ölçü × k (blok 72 × 60 m; gerçek 82 × 73 m → k ≈ 0,75):
// pandantifli basık ana kubbe (Ø 31,9 m, tepe 55,6 m) ve eteğinde 40 pencere, doğu-batı yarım kubbeleri ve eksedra
// yarım kubbecikleri, doğuda apsis, batıda iki katlı narteks (giriş), kuzey-güney cephelerinde dev payandalar, kubbe
// altı kemer duvarlarında (timpan) pencere ızgarası, dört minare (batıdaki ikisi kalın, güneydoğudaki tuğla).
// Renk: pembe-kiremit sıva, kurşun kubbeler.
import * as THREE from 'three';
import { brickPBR, signTexture } from '../../core/textures.js';
import { pbrMaterial } from '../shaders.js';
import { M, SM, MM, LEAD, WIN, add, archGeo, place, ribDome, drum, semiDome, minaret } from './common.js';
import { plotOf } from './plots.js';

const TAU = Math.PI * 2;

export function buildAyasofya(g, cols, b, landmarkDoors, landmarkTrees) {
  const cx = b.cx, cz = b.cz, W = b.x1 - b.x0, D = b.z1 - b.z0;
  const k = Math.min(0.8, (D - 6) / 73);
  const pink = MM('aya2', 0xd9a283), pinkD = MM('aya2d', 0xc78f70), lead = LEAD(), win = WIN();
  // ---- ana gövde (yan nefler) ----
  const L = 66 * k, Wd = 58 * k, H1 = 20 * k;
  add(g, new THREE.BoxGeometry(L, H1, Wd), pink, cx, H1 / 2, cz);
  add(g, new THREE.BoxGeometry(L + 0.6, 0.6, Wd + 0.6), pinkD, cx, H1, cz);
  for (const s of [-1, 1]) { windowRowZ(g, cx, cz + s * (Wd / 2 + 0.05), L * 0.8, 3.0 * k, 8, 1.5, 3.4 * k, s); windowRowZ(g, cx, cz + s * (Wd / 2 + 0.05), L * 0.8, 11 * k, 10, 1.3, 3.0 * k, s); }
  cols.add(cx - L / 2, cz - Wd / 2, cx + L / 2, cz + Wd / 2, 0, H1, 'ayasofya');
  // ---- orta nef: kubbe altı kare (timpan duvarları K-G), ana kubbe ----
  const R = 15.9 * k, Hc = 40 * k;
  add(g, new THREE.BoxGeometry(2 * R + 2, Hc, 2 * R + 2), pink, cx, Hc / 2, cz);
  for (const s of [-1, 1]) {
    // timpan: kemer + pencere ızgarası
    const tz = cz + s * (R + 1.05);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 7 - r * 2; i++) place(g, archGeo(1.3, 2.6, 0.15), win, cx - (6 - r * 2) * 1.6 + i * 3.2, H1 + 2 + r * 4.2, tz, s > 0 ? Math.PI / 2 : -Math.PI / 2);
    const arc = new THREE.TorusGeometry(R, 0.7, 6, 24, Math.PI); add(g, arc, pinkD, cx, Hc - R * 0.9, tz).rotation.y = 0;
  }
  drum(g, pink, cx, Hc, cz, R, 2.6 * k + 0.6, 40);
  ribDome(g, cx, Hc + 2.6 * k + 1.1, cz, R, { thetaMax: Math.PI * 0.3, ribs: 40, ribK: 0.008 });
  // ---- yarım kubbeler (doğu-batı) + eksedralar ----
  const Hs = Hc - 4 * k;
  for (const dx of [-1, 1]) {
    add(g, new THREE.BoxGeometry(R * 1.1, Hs - 2, 2 * R), pink, cx + dx * (R + R * 0.5), (Hs - 2) / 2, cz);
    semiDome(g, cx + dx * (R + 0.6), Hs, cz, R * 0.98, dx, 0, lead);
    for (const dz of [-1, 1]) {
      const ex = cx + dx * (R + R * 0.62), ez = cz + dz * R * 0.62;
      add(g, new THREE.CylinderGeometry(R * 0.4, R * 0.4, H1 + 2, 16, 1, false, 0, TAU), pink, ex, (H1 + 2) / 2, ez);
      ribDome(g, ex, H1 + 2, ez, R * 0.4, { ribs: 12, alem: false, thetaMax: Math.PI * 0.42 });
    }
  }
  // apsis (doğu)
  const ax = cx + L / 2;
  add(g, new THREE.CylinderGeometry(6 * k, 6 * k, H1 * 0.9, 16, 1, false, 0, Math.PI), pink, ax, H1 * 0.45, cz).rotation.y = Math.PI;
  ribDome(g, ax, H1 * 0.9, cz, 6 * k, { ribs: 8, alem: false, thetaMax: Math.PI / 2 });
  cols.add(ax, cz - 6 * k, ax + 6 * k, cz + 6 * k, 0, H1, 'ayasofya');
  // ---- narteks (batı, giriş) ----
  const nx0 = cx - L / 2 - 9 * k, nH = 13 * k;
  add(g, new THREE.BoxGeometry(9 * k, nH, Wd * 0.92), pink, nx0 + 4.5 * k, nH / 2, cz);
  add(g, new THREE.CylinderGeometry(0.01, Math.SQRT1_2, 2.4, 4, 1).rotateY(Math.PI / 4).scale(9 * k + 0.8, 1, Wd * 0.92 + 0.8), lead, nx0 + 4.5 * k, nH + 1.2, cz);
  for (let i = 0; i < 9; i++) place(g, archGeo(1.6, 3.6, 0.15), win, nx0 - 0.05, 4.2, cz - Wd * 0.4 + i * (Wd * 0.8 / 8), Math.PI);
  place(g, archGeo(3.4, 5.4, 0.3), M('mdoor', { color: 0x3a2412, roughness: 0.7 }), nx0 - 0.1, 0, cz, Math.PI);
  cols.add(nx0, cz - Wd * 0.46, nx0 + 9 * k, cz + Wd * 0.46, 0, nH + 2, 'ayasofya');
  landmarkDoors.push({ x: nx0 - 1.6, z: cz, type: 'mosque', name: 'Ayasofya' });
  // ---- dev payandalar (kuzey-güney) ----
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const px = cx + sx * (R + 0.5), pz = cz + sz * (Wd / 2 + 2.4 * k);
    add(g, new THREE.BoxGeometry(6 * k, Hc * 0.85, 5 * k), pinkD, px, Hc * 0.425, pz);
    add(g, new THREE.CylinderGeometry(0.01, Math.SQRT1_2, 3, 4, 1).rotateY(Math.PI / 4).scale(6 * k + 0.6, 1, 5 * k + 0.6), lead, px, Hc * 0.85 + 1.5, pz);
    cols.add(px - 3 * k, pz - 2.5 * k, px + 3 * k, pz + 2.5 * k, 0, Hc * 0.85, 'ayasofya');
  }
  // ---- minareler: batıda iki kalın (Sinan), kuzeydoğuda ince, güneydoğuda tuğla gövdeli ----
  const mx = W / 2 - 2.2, mzz = D / 2 - 2.2, mH = 60 * k;
  const minW = SM('ayaMin2', '#e8dfcf', 0.45);
  minaret(g, cols, cx - mx, cz - mzz, mH, minW, 1.35, 2);
  minaret(g, cols, cx - mx, cz + mzz, mH, minW, 1.35, 2);
  minaret(g, cols, cx + mx, cz - mzz, mH * 0.95, minW, 1.0, 1);
  minaret(g, cols, cx + mx, cz + mzz, mH * 0.9, pbrMaterial(brickPBR(), { color: 0xd08a70, scale: 0.6 }), 1.15, 1);
  // ---- bahçe ağaçları (güney ve batı kenarı) ----
  for (let i = 0; i < 6; i++) landmarkTrees.push(['plane', cx - W / 2 + 6 + i * (W - 12) / 5, cz + D / 2 - 1.2, 1.0]);
  buildYerebatan(g, cols, landmarkDoors);
}

// Kemerli pencere sırası (z yüzü), s: +1 güney, -1 kuzey
function windowRowZ(g, x, z, span, y, n, w, h, s) {
  const geo = archGeo(w, h, 0.2), win = WIN();
  for (let i = 0; i < n; i++) place(g, geo, win, x - span / 2 + (i + 0.5) * (span / n), y, z, s > 0 ? Math.PI / 2 : -Math.PI / 2);
}

// Yerebatan Sarnıcı giriş köşkü: kesme taş, kurşun kubbecikli, kapısı doğuya (Ayasofya'ya) bakan; tabela.
function buildYerebatan(g, cols, landmarkDoors) {
  const p = plotOf('yerebatan'), x = p.x, z = p.z, w = 10, d = 8, h = 5;
  const st = SM('yereb', '#cbbfa6', 0.35);
  add(g, new THREE.BoxGeometry(w, h, d), st, x, h / 2, z);
  add(g, new THREE.BoxGeometry(w + 0.5, 0.4, d + 0.5), st, x, h + 0.2, z);
  ribDome(g, x, h + 0.4, z, 2.6, { ribs: 12 });
  place(g, archGeo(2.4, 3.4, 0.2), M('yerebDoor', { color: 0x151210, roughness: 0.9 }), x + w / 2 + 0.06, 0, z, 0);
  for (const dz of [-2.8, 2.8]) place(g, archGeo(1.0, 2.0, 0.15), WIN(), x + w / 2 + 0.05, 1.4, z + dz, 0);
  const sign = add(g, new THREE.PlaneGeometry(4.2, 0.8), M('yerebSign', { map: signTexture('YEREBATAN SARNICI', '#2a3a4a', '#f2e6c4', 512, 96) }), x + w / 2 + 0.1, 3.9, z, false);
  sign.rotation.y = Math.PI / 2;
  cols.add(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0, h + 3, 'yerebatan');
  void landmarkDoors; // iç mekân kurucusu yok (interiors.js bilinmeyen tipi apartmana çevirir): kapı kaydı yapılmaz
}
