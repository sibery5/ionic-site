// [T] Topkapı Sarayı (Sarayburnu). Bab-üs Selam batıda, Ayasofya'ya bakar: iki sekizgen kule + sivri kurşun külah,
// mazgallı beden, içinden yürünebilir kemerli geçit. İçeride Divan Meydanı (ikinci avlu: servi yolu, çimen),
// kuzeyde Divan-ı Hümayun (Kubbealtı: geniş saçaklı revak, üç kubbe) ve Adalet Kulesi (kare taş gövde, pencereli köşk,
// sivri kurşun külah), güneyde mutfaklar (sıra kubbeler + bacalar), doğuda Bab-üs Saade (geniş saçaklı kapı) ve
// ardında Harem kubbeleri. Çevre: mazgallı sur.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { courtGround, COBBLE, EARTH, SLAB } from './courtyard.js'; // [YP]
import { M, SM, MM, LEAD, WIN, GOLD, add, archGeo, place, ribDome } from './common.js';

const TAU = Math.PI * 2;

// Mazgallı duvar parçası (eksen hizalı): (ax,az)-(bx,bz), yükseklik h, kalınlık t
export function wall(g, cols, mat, ax, az, bx, bz, h, t, merlons) {
  const L = Math.hypot(bx - ax, bz - az); if (L < 0.5) return;
  const hor = Math.abs(bz - az) < 0.01, mx = (ax + bx) / 2, mz = (az + bz) / 2;
  add(g, new THREE.BoxGeometry(hor ? L : t, h, hor ? t : L), mat, mx, h / 2, mz);
  const n = Math.floor(L / 1.6), mg = [];
  for (let i = 0; i < n; i++) {
    const u = -L / 2 + (i + 0.5) * (L / n);
    mg.push(new THREE.BoxGeometry(hor ? 0.8 : t, 1.0, hor ? t : 0.8).translate(mx + (hor ? u : 0), h + 0.5, mz + (hor ? 0 : u)).toNonIndexed());
  }
  if (merlons && mg.length) { mg.forEach((q) => q.deleteAttribute('uv')); add(g, mergeGeometries(mg), mat, 0, 0, 0); }
  cols.add(Math.min(ax, bx) - (hor ? 0 : t / 2), Math.min(az, bz) - (hor ? t / 2 : 0), Math.max(ax, bx) + (hor ? 0 : t / 2), Math.max(az, bz) + (hor ? t / 2 : 0), 0, h + 1, 'topkapi');
}

// Sekizgen kule + sivri kurşun külah (Bab-üs Selam kuleleri)
function octTower(g, cols, mat, x, z, r, h, capH) {
  add(g, new THREE.CylinderGeometry(r, r * 1.04, h, 8), mat, x, h / 2, z);
  add(g, new THREE.CylinderGeometry(r * 1.12, r * 1.12, 0.6, 8), mat, x, h + 0.3, z);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + TAU / 16; place(g, archGeo(0.6, 1.4, 0.12), WIN(), x + Math.cos(a) * r * 0.95, h - 3.2, z + Math.sin(a) * r * 0.95, a); }
  add(g, new THREE.ConeGeometry(r * 1.18, capH, 8), LEAD(), x, h + 0.6 + capH / 2, z);
  add(g, new THREE.CylinderGeometry(0.05, 0.08, 1.8, 5), GOLD(), x, h + 0.6 + capH + 0.9, z, false);
  cols.add(x - r, z - r, x + r, z + r, 0, h + capH, 'topkapi');
}

// Geniş saçaklı revaklı yapı (Kubbealtı, Bab-üs Saade): gövde + ince sütunlu revak + geniş kurşun saçak
function porchHall(g, cols, mat, x0, z0, x1, z1, h, porchSide, porchD) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
  add(g, new THREE.BoxGeometry(w, h, d), mat, cx, h / 2, cz);
  cols.add(x0, z0, x1, z1, 0, h + 2, 'topkapi');
  const pz = porchSide > 0 ? z1 + porchD / 2 : z0 - porchD / 2;
  add(g, new THREE.BoxGeometry(w + 2.4, 0.35, porchD + 1.6), LEAD(), cx, h + 0.2, pz + porchSide * 0.4); // geniş saçak
  const n = Math.max(3, Math.round(w / 3.2));
  for (let i = 0; i <= n; i++) add(g, new THREE.CylinderGeometry(0.22, 0.26, h, 10), MM('tkMarble', 0xf2eee6), x0 + (w * i) / n, h / 2, pz + porchSide * (porchD / 2 - 0.4));
  for (let i = 0; i < n; i++) place(g, archGeo(1.2, 2.4, 0.15), WIN(), x0 + (w * (i + 0.5)) / n, 1.0, porchSide > 0 ? z1 + 0.05 : z0 - 0.05, porchSide > 0 ? Math.PI / 2 : -Math.PI / 2);
  add(g, new THREE.CylinderGeometry(0.01, Math.SQRT1_2, 2.2, 4, 1).rotateY(Math.PI / 4).scale(w + 0.6, 1, d + 0.6), LEAD(), cx, h + 1.2, cz);
}

export function buildTopkapi(g, cols, b, landmarkDoors, landmarkTrees) {
  const { x0, x1, z0, z1, cx, cz } = b;
  const stone = SM('tkStone', '#cfc3aa', 0.4), white = MM('tkWhite', 0xf1ece2);
  // ---- zemin: avlu çimeni + taş yollar ----
  // [YP] düz renk çimen yerine: çimen dokusu, ortada kesme taş alay yolu (Bab-üs Selam → Bab-üs Saade), Kubbealtı ve mutfak
  // önlerine taş döşeli meydancıklar, servi sıralarının altında toprak yollar
  courtGround(g, x0 + 1, z0 + 1, x1 - 1, z1 - 1, [
    [x0 + 1, cz - 2, x1 - 1, cz + 2, SLAB, 0.14],
    [cx - 7, z0 + 14, cx + 15, z0 + 18, COBBLE], [cx - 7, z1 - 18, cx + 15, z1 - 14, COBBLE],
    [cx - 1, z0 + 18, cx + 1, cz - 2, EARTH], [cx + 9, cz + 2, cx + 11, z1 - 18, EARTH], [cx + 9, z0 + 18, cx + 11, cz - 2, EARTH], [cx - 1, cz + 2, cx + 1, z1 - 18, EARTH],
  ]);
  // ---- sur (batı duvarında kapı boşluğu) ----
  const wt = 1.6, wh = 7, gw = 13; // gw: Bab-üs Selam genişliği
  wall(g, cols, stone, x0 + 0.8, z0 + 0.8, x1 - 0.8, z0 + 0.8, wh, wt, true);
  wall(g, cols, stone, x0 + 0.8, z1 - 0.8, x1 - 0.8, z1 - 0.8, wh, wt, true);
  wall(g, cols, stone, x1 - 0.8, z0 + 0.8, x1 - 0.8, z1 - 0.8, wh, wt, true);
  wall(g, cols, stone, x0 + 0.8, z0 + 0.8, x0 + 0.8, cz - gw / 2, wh, wt, true);
  wall(g, cols, stone, x0 + 0.8, cz + gw / 2, x0 + 0.8, z1 - 0.8, wh, wt, true);
  // ---- Bab-üs Selam: kapı binası + iki sekizgen kule ----
  const gx = x0 + 4;
  add(g, new THREE.BoxGeometry(7, 11, gw - 4), stone, gx, 5.5, cz);
  add(g, new THREE.BoxGeometry(7.6, 0.6, gw - 3.4), stone, gx, 11.3, cz);
  for (let i = 0; i < 5; i++) add(g, new THREE.BoxGeometry(7.6, 1.1, 0.9), stone, gx, 12.15, cz - (gw - 4) / 2 + 0.6 + i * ((gw - 5.2) / 4));
  // geçit: iki yan ayak (çarpışma), üstte lento; ortası 4 m geniş, 5,6 m yüksek boş
  cols.add(gx - 3.5, cz - (gw - 4) / 2, gx + 3.5, cz - 2, 0, 12.6, 'topkapi');
  cols.add(gx - 3.5, cz + 2, gx + 3.5, cz + (gw - 4) / 2, 0, 12.6, 'topkapi');
  cols.add(gx - 3.5, cz - 2, gx + 3.5, cz + 2, 5.6, 12.6, 'topkapi');
  place(g, archGeo(4.8, 6.6, 0.4), stone, gx - 3.55, 0, cz, Math.PI, true); // kemer çerçevesi
  place(g, archGeo(4.0, 5.6, 0.6), M('tkPass', { color: 0x1d1a16, roughness: 1 }), gx - 3.6, 0, cz, Math.PI);
  const sign = add(g, new THREE.PlaneGeometry(4.4, 1.0), M('tkTug', { color: 0x2a4a3a, roughness: 0.6, metalness: 0.3 }), gx - 3.62, 7.4, cz, false);
  sign.rotation.y = -Math.PI / 2;
  for (const s of [-1, 1]) octTower(g, cols, stone, gx - 0.5, cz + s * (gw / 2 - 0.2), 2.7, 17, 9.5);
  landmarkDoors.push({ x: gx - 5.4, z: cz, type: 'palace', name: 'Topkapı Sarayı' });
  // ---- Divan-ı Hümayun (Kubbealtı) + Adalet Kulesi (kuzey kenar) ----
  const dx0 = cx - 6, dx1 = cx + 14, dz0 = z0 + 4, dz1 = z0 + 14;
  porchHall(g, cols, white, dx0, dz0, dx1, dz1, 5.5, 1, 4);
  for (let i = 0; i < 3; i++) ribDome(g, dx0 + 3.5 + i * 6.5, 7.6, (dz0 + dz1) / 2, 2.6, { ribs: 12 });
  const tx = dx0 - 4, tz = dz0 + 4;
  add(g, new THREE.BoxGeometry(6, 24, 6), stone, tx, 12, tz);
  add(g, new THREE.BoxGeometry(6.6, 0.6, 6.6), stone, tx, 24.2, tz);
  add(g, new THREE.BoxGeometry(5.2, 5, 5.2), white, tx, 27, tz); // pencereli köşk
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; for (const o of [-1.3, 0, 1.3]) place(g, archGeo(0.9, 2.6, 0.12), WIN(), tx + Math.cos(a) * 2.62 + (Math.abs(Math.sin(a)) > 0.5 ? o : 0), 25.6, tz + Math.sin(a) * 2.62 + (Math.abs(Math.cos(a)) > 0.5 ? o : 0), a); }
  add(g, new THREE.BoxGeometry(6.4, 0.5, 6.4), LEAD(), tx, 29.7, tz);
  add(g, new THREE.ConeGeometry(4.0, 10.5, 8).rotateY(TAU / 16), LEAD(), tx, 35.2, tz);
  add(g, new THREE.CylinderGeometry(0.06, 0.1, 2.4, 5), GOLD(), tx, 41.6, tz, false);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; place(g, archGeo(0.7, 1.6, 0.12), WIN(), tx + Math.cos(a) * 3.02, 9 + (i % 2) * 6, tz + Math.sin(a) * 3.02, a); }
  cols.add(tx - 3, tz - 3, tx + 3, tz + 3, 0, 41, 'topkapi');
  // ---- mutfaklar (güney kenar): uzun gövde, sıra kubbeler ve bacalar ----
  const kx0 = cx - 14, kx1 = x1 - 4, kz0 = z1 - 11, kz1 = z1 - 3;
  add(g, new THREE.BoxGeometry(kx1 - kx0, 6, kz1 - kz0), white, (kx0 + kx1) / 2, 3, (kz0 + kz1) / 2);
  cols.add(kx0, kz0, kx1, kz1, 0, 9, 'topkapi');
  const nk = Math.floor((kx1 - kx0) / 4.2);
  for (let i = 0; i < nk; i++) {
    const x = kx0 + (i + 0.5) * ((kx1 - kx0) / nk);
    ribDome(g, x, 6, (kz0 + kz1) / 2, 1.8, { ribs: 8, alem: false });
    add(g, new THREE.CylinderGeometry(0.45, 0.5, 2.6, 8), white, x, 8.6, (kz0 + kz1) / 2); // baca
    add(g, new THREE.ConeGeometry(0.6, 0.6, 8), LEAD(), x, 10.2, (kz0 + kz1) / 2, false);
  }
  for (let i = 0; i < nk; i++) place(g, archGeo(1.0, 1.8, 0.12), WIN(), kx0 + (i + 0.5) * ((kx1 - kx0) / nk), 1.2, kz0 - 0.05, -Math.PI / 2);
  // ---- Bab-üs Saade (doğu) + Harem kubbeleri ----
  const sx = x1 - 10;
  porchHall(g, cols, white, sx - 3, cz - 7, sx + 3, cz - 2.2, 6, 0, 0);
  porchHall(g, cols, white, sx - 3, cz + 2.2, sx + 3, cz + 7, 6, 0, 0);
  add(g, new THREE.BoxGeometry(9, 0.4, 20), LEAD(), sx - 1.5, 6.4, cz); // Saade saçağı (geçidi örter)
  cols.add(sx - 3, cz - 2.2, sx + 3, cz + 2.2, 4.5, 7, 'topkapi');
  place(g, archGeo(3.6, 4.4, 0.2), M('tkGold', { color: 0x8a6a2a, roughness: 0.5, metalness: 0.5 }), sx + 2.95, 0, cz, 0);
  for (const [hx, hz, r] of [[x1 - 5, z0 + 7, 2.8], [x1 - 11, z0 + 6, 2.2], [x1 - 5, z0 + 14, 2.0], [x1 - 6, cz + 12, 2.4]]) {
    add(g, new THREE.BoxGeometry(r * 2.4, 5, r * 2.4), white, hx, 2.5, hz);
    ribDome(g, hx, 5, hz, r, { ribs: 10 });
    cols.add(hx - r * 1.2, hz - r * 1.2, hx + r * 1.2, hz + r * 1.2, 0, 5 + r, 'topkapi');
  }
  // ---- Divan Meydanı servileri (giriş yolu boyunca) ve çınarlar ----
  for (let x = x0 + 12; x < sx - 6; x += 6) for (const s of [-1, 1]) landmarkTrees.push(['cypress', x, cz + s * 4.2, 1.0]);
  for (const [x, z] of [[cx - 8, cz + 14], [cx + 6, cz + 13], [cx - 14, cz - 12]]) landmarkTrees.push(['plane', x, z, 1.2]);
}
