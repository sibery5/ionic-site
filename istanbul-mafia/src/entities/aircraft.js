// Hava araçları: helikopter ve özel uçak. Basit uçuş modelleri, çatıya/yere iniş, bina çarpışması, düşüş ve patlama.
// Kontroller (player.readInput üzerinden):
//   Helikopter: W/S ileri/geri eğim, A/D sapma (yaw), Space yüksel, Ctrl (veya X) alçal
//   Uçak:       W/S gaz artır/azalt, A/D yatış (dönüş), Space burun yukarı, Ctrl (veya X) burun aşağı
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Vehicle, colorize, lightize, prep, bx, rbx, cyl, beam, darkMat, chromeMat, glassMat, paintMat, makeLightsMat } from './vehicles.js';
import { isLand, WATER_Y } from '../world/map.js';
import { clamp, angleDiff } from '../core/util.js';
import { audio } from '../core/audio.js';

export const AIR_TYPES = {
  helikopter: { name: 'Helikopter', price: 2500000, maxSpeed: 45, accel: 11, len: 11.5, wid: 2.4, hei: 3.3, hp: 1500, climb: 9, colors: ['#1a1a1a', '#e8e8e8', '#8a1a1a', '#1d3d6e'], style: 'heli' },
  // askerî (fiyatsız; askerî üste / havalimanında durur). model: gövde türü, armed: silahlı
  attackHeli: { name: 'Akbaba TH-4 Taarruz Helikopteri', price: 0, maxSpeed: 62, accel: 14, len: 14, wid: 3.6, hei: 3.8, hp: 3200, climb: 11, colors: ['#3d4429'], style: 'heli', model: 'attack', armed: 'heli', rotorY: 3.25, rotorR: 6.2, tailPos: [0.18, 3.0, -7.9], matte: true },
  jet: { name: 'Şimşek AJ-24 Savaş Uçağı', price: 0, maxSpeed: 165, accel: 24, len: 15.2, wid: 3.4, hei: 5.0, span: 9.6, hp: 2600, stall: 50, colors: ['#7a8590'], style: 'plane', model: 'jet', armed: 'jet', agile: 1.9, ab: 1.7, matte: true },
  ucak: { name: 'Özel Uçak', price: 4000000, maxSpeed: 70, accel: 9, len: 8.4, wid: 2.2, hei: 2.8, span: 11, hp: 1200, stall: 24, colors: ['#f2f2f2', '#c81010', '#1d3d6e'], style: 'plane' },
};

// [deniz] D5: kaburga loft — kesitler [z, yMerkez, yarıGenişlik, yarıYükseklik, üs]; süper elips |x/a|^n + |y/b|^n = 1.
// a0..a1: yalnız bir yay (cam/şerit için, uç kapağı yok); cap: tam kesitte uçları kapat.
function loft(S, seg = 24, a0 = 0, a1 = Math.PI * 2, cap = true) {
  const full = a1 - a0 >= Math.PI * 2 - 1e-6, nA = full ? seg : seg + 1, pos = [], idx = [];
  for (const [z, yc, hw, hh, n] of S) for (let j = 0; j < nA; j++) {
    const a = a0 + (a1 - a0) * j / seg, c = Math.cos(a), sn = Math.sin(a), e = 2 / n;
    pos.push(Math.sign(c) * hw * Math.abs(c) ** e, yc + Math.sign(sn) * hh * Math.abs(sn) ** e, z);
  }
  for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * nA + j, b = i * nA + (full ? (j + 1) % seg : j + 1), c2 = a + nA, d2 = b + nA;
    idx.push(a, c2, b, b, c2, d2);
  }
  if (full && cap) for (const [i, fl] of [[0, false], [S.length - 1, true]]) {
    const ci = pos.length / 3; pos.push(0, S[i][1], S[i][0]);
    for (let j = 0; j < seg; j++) { const a = i * nA + j, b = i * nA + (j + 1) % seg; if (fl) idx.push(ci, b, a); else idx.push(ci, a, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const _bladeC = new Map();
function bladeGeo(rr) {
  if (_bladeC.has(rr)) return _bladeC.get(rr);
  const sh = new THREE.Shape(); // üstten: x kiriş, y açıklık (z'ye döner)
  sh.moveTo(-0.08, 0.12); sh.lineTo(0.08, 0.12); sh.lineTo(0.08, 0.42); sh.lineTo(0.15, 0.55); sh.lineTo(0.14, rr - 0.25); sh.lineTo(0.06, rr); sh.lineTo(-0.15, rr - 0.05); sh.lineTo(-0.15, 0.55); sh.lineTo(-0.08, 0.42); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1 });
  g.rotateX(Math.PI / 2); g.translate(0, 0.02, 0); // y açıklığı -> +z, kalınlık y
  _bladeC.set(rr, g);
  return g;
}
const HUB_GEO = (() => {
  const parts = [colorize(new THREE.CylinderGeometry(0.17, 0.2, 0.14, 16), 0x2a2a2a), colorize(new THREE.CylinderGeometry(0.06, 0.09, 0.12, 10).translate(0, 0.13, 0), 0x3a3a3a)];
  for (let i = 0; i < 4; i++) { const g = colorize(new THREE.BoxGeometry(0.11, 0.08, 0.36).translate(0, 0, 0.2), 0x4a4a4a); g.rotateY(i * Math.PI / 2); parts.push(g); }
  return mergeGeometries(parts);
})();

// ---- askerî: taarruz helikopteri (tandem kokpit, kanatçık, roket kovanı, burun topu) ----
function attackParts(d) {
  const paint = [], dark = [], chrome = [], glass = [], lights = [];
  const prof = new THREE.Shape();
  prof.moveTo(3.6, 1.25); prof.quadraticCurveTo(3.7, 1.7, 3.0, 1.95); prof.lineTo(0.6, 2.55); prof.lineTo(-1.6, 2.5); prof.quadraticCurveTo(-2.4, 2.2, -2.6, 1.7); prof.lineTo(-2.4, 0.95); prof.quadraticCurveTo(0.5, 0.85, 3.6, 1.25);
  const body = new THREE.ExtrudeGeometry(prof, { depth: 0.75, bevelEnabled: true, bevelThickness: 0.22, bevelSize: 0.2, bevelOffset: -0.2, bevelSegments: 3, curveSegments: 8 });
  body.rotateY(-Math.PI / 2); body.translate(0.375, 0, 0);
  paint.push(prep(body));
  paint.push(prep(beam(0, 1.85, -2.3, 0, 2.15, -7.6, 0.55, 0.42)));
  paint.push(prep(beam(0, 2.1, -7.2, 0, 3.6, -8.0, 0.1, 0.9)));
  paint.push(prep(rbx(2.0, 0.07, 0.55, 0.02, 0, 2.1, -6.6)));
  // motor yuvaları + egzoz susturucular, rotor göbeği
  for (const s of [1, -1]) {
    paint.push(prep(rbx(0.55, 0.55, 2.0, 0.2, s * 0.62, 2.55, -0.6)));
    dark.push(colorize(cyl(0.2, 0.24, 0.45, 10, 'z', s * 0.75, 2.6, -1.8), 0x1a1a1a));
  }
  dark.push(colorize(cyl(0.18, 0.25, 0.55, 10, 'y', 0, 2.95, 0), 0x1e1e1e));
  // kanatçıklar: roket kovanı (dış), füze rayları (iç)
  for (const s of [1, -1]) {
    paint.push(prep(rbx(1.7, 0.1, 0.8, 0.03, s * 1.15, 1.75, -0.5)));
    dark.push(colorize(cyl(0.22, 0.22, 1.5, 12, 'z', s * 1.75, 1.45, -0.45), 0x2a2e20));
    for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; dark.push(colorize(cyl(0.035, 0.035, 0.02, 6, 'z', s * 1.75 + Math.cos(a) * 0.12, 1.45 + Math.sin(a) * 0.12, 0.31), 0x050505)); }
    for (const dx of [-0.12, 0.12]) { dark.push(colorize(cyl(0.07, 0.07, 1.3, 8, 'z', s * (1.15 + dx), 1.5, -0.4), 0x8a8a7a)); dark.push(colorize(new THREE.ConeGeometry(0.07, 0.2, 8).rotateX(Math.PI / 2).translate(s * (1.15 + dx), 1.5, 0.35), 0x8a8a7a)); }
    // tekerlekli iniş takımı
    dark.push(colorize(beam(s * 0.4, 1.0, 0.8, s * 1.0, 0.3, 0.8, 0.08, 0.08, true), 0x222222));
    dark.push(colorize(cyl(0.3, 0.3, 0.16, 12, 'x', s * 1.0, 0.3, 0.8), 0x111111));
  }
  dark.push(colorize(cyl(0.2, 0.2, 0.12, 10, 'x', 0, 0.2, -6.6), 0x111111));
  // burun topu (döner taret)
  dark.push(colorize(new THREE.SphereGeometry(0.28, 12, 8).translate(0, 0.95, 2.9), 0x1a1a1a));
  dark.push(colorize(cyl(0.04, 0.04, 1.2, 8, 'z', 0, 0.9, 3.6), 0x111111));
  dark.push(colorize(new THREE.SphereGeometry(0.22, 10, 8).translate(0, 1.15, 3.55), 0x101010)); // nişan sensörü
  // tandem kanopi (iki basamak)
  for (const [z0, z1, y0, y1] of [[3.0, 1.6, 1.95, 2.35], [1.5, 0.1, 2.3, 2.7]]) {
    const cp = new THREE.Shape(); cp.moveTo(z0, y0); cp.lineTo(z1 + 0.3, y1); cp.lineTo(z1, y1 - 0.05); cp.lineTo(z1, y0 - 0.2); cp.lineTo(z0, y0);
    const cg = new THREE.ExtrudeGeometry(cp, { depth: 1.05, bevelEnabled: false }); cg.rotateY(-Math.PI / 2); cg.translate(0.525, 0, 0);
    glass.push(prep(cg));
  }
  lights.push(lightize(new THREE.SphereGeometry(0.08, 8, 6).translate(1.95, 1.8, -0.5), 0x501010, 0xff2020, 3));
  lights.push(lightize(new THREE.SphereGeometry(0.08, 8, 6).translate(-1.95, 1.8, -0.5), 0x105010, 0x20ff40, 3));
  lights.push(lightize(new THREE.SphereGeometry(0.1, 8, 6).translate(0, 3.65, -8.0), 0x601010, 0xff2020, 5));
  lights.push(lightize(cyl(0.1, 0.1, 0.05, 10, 'z', 0.3, 1.0, 3.4), 0xdfe6ea, 0xfff2d8, 0));
  void d; void chrome;
  return { paint, dark, chrome, glass, lights };
}
// ---- askerî: tek motorlu çok rollü savaş uçağı ----
function jetParts(d) {
  const paint = [], dark = [], chrome = [], glass = [], lights = [];
  const Y = 1.95;
  const prof = [[0, 7.6], [0.18, 7.2], [0.42, 6.2], [0.62, 4.8], [0.78, 3.2], [0.85, 1.0], [0.85, -3.5], [0.78, -5.6], [0.62, -7.0], [0.6, -7.2]].map(([r, z]) => new THREE.Vector2(r, z));
  const fus = new THREE.LatheGeometry(prof, 18); fus.rotateX(Math.PI / 2); fus.scale(1, 0.92, 1); fus.translate(0, Y, 0);
  paint.push(prep(fus));
  // gövde altı hava alığı ve sırt
  paint.push(prep(rbx(1.1, 0.75, 3.4, 0.25, 0, Y - 0.8, 1.6)));
  dark.push(colorize(rbx(0.95, 0.6, 0.06, 0.2, 0, Y - 0.8, 3.32), 0x050505));
  paint.push(prep(beam(0, Y + 0.6, 2.6, 0, Y + 0.55, -5.2, 0.6, 0.35, true)));
  // kanatlar, yatay ve dikey kuyruk (planform → ince kalıp)
  const plan = (pts, th) => { const s = new THREE.Shape(); pts.forEach(([x, z], i) => (i ? s.lineTo(x, z) : s.moveTo(x, z))); const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.03, bevelSegments: 1 }); g.rotateX(Math.PI / 2); return g; };
  const sp = d.span / 2;
  for (const s of [1, -1]) {
    const w = plan([[s * 0.7, 1.6], [s * sp, -2.3], [s * sp, -3.3], [s * 0.7, -3.6]], 0.1); w.translate(0, Y - 0.05, 0); paint.push(prep(w));
    const h = plan([[s * 0.6, -5.4], [s * 2.6, -6.9], [s * 2.6, -7.5], [s * 0.6, -7.3]], 0.07); h.translate(0, Y - 0.1, 0); paint.push(prep(h));
    // kanat ucu füzeleri + kanat altı füzeler ve depolar
    for (const [x, len] of [[s * (sp + 0.08), 2.6], [s * sp * 0.62, 2.9]]) {
      const y = x === s * (sp + 0.08) ? Y - 0.05 : Y - 0.35;
      dark.push(colorize(cyl(0.08, 0.08, len, 8, 'z', x, y, -2.4 + len * 0.15), 0xd8d8d0));
      dark.push(colorize(new THREE.ConeGeometry(0.08, 0.35, 8).rotateX(Math.PI / 2).translate(x, y, -2.4 + len * 0.65 + 0.17), 0x8a8a8a));
      for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.78; dark.push(colorize(bx(0.01, 0.16, 0.25, x + Math.cos(a) * 0.1, y + Math.sin(a) * 0.1, -2.4 - len * 0.3).rotateZ(0), 0x9a9a9a)); }
    }
    dark.push(colorize(cyl(0.3, 0.3, 3.0, 12, 'z', s * sp * 0.36, Y - 0.5, -1.0), 0x8a9098));
  }
  const fin = new THREE.Shape(); fin.moveTo(-4.2, Y + 0.6); fin.lineTo(-6.6, Y + 3.4); fin.lineTo(-7.3, Y + 3.4); fin.lineTo(-7.1, Y + 0.6); fin.lineTo(-4.2, Y + 0.6);
  const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.12, bevelEnabled: false }); fg.rotateY(-Math.PI / 2); fg.translate(0.06, 0, 0); paint.push(prep(fg));
  // egzoz lülesi
  dark.push(colorize(cyl(0.62, 0.56, 0.7, 16, 'z', 0, Y, -7.45, true), 0x3a3634));
  dark.push(colorize(cyl(0.5, 0.5, 0.05, 16, 'z', 0, Y, -7.2), 0x1a1210));
  // kokpit kanopisi
  const can = new THREE.SphereGeometry(0.55, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2); can.scale(0.9, 0.85, 3.2); can.translate(0, Y + 0.45, 4.2);
  glass.push(prep(can));
  dark.push(colorize(rbx(0.55, 0.5, 0.5, 0.1, 0, Y + 0.5, 3.2), 0x1a1a1a)); // koltuk
  // iniş takımı (yerde açık)
  dark.push(colorize(beam(0, Y - 0.6, 5.0, 0, 0.3, 5.1, 0.1, 0.1, true), 0x333333));
  dark.push(colorize(cyl(0.3, 0.3, 0.18, 12, 'x', 0, 0.3, 5.1), 0x111111));
  for (const s of [1, -1]) { dark.push(colorize(beam(s * 0.8, Y - 0.6, -1.4, s * 1.25, 0.38, -1.5, 0.12, 0.12, true), 0x333333)); dark.push(colorize(cyl(0.38, 0.38, 0.24, 12, 'x', s * 1.25, 0.38, -1.5), 0x111111)); }
  lights.push(lightize(new THREE.SphereGeometry(0.08, 8, 6).translate(sp, Y, -3.0), 0x501010, 0xff2020, 3));
  lights.push(lightize(new THREE.SphereGeometry(0.08, 8, 6).translate(-sp, Y, -3.0), 0x105010, 0x20ff40, 3));
  lights.push(lightize(new THREE.SphereGeometry(0.09, 8, 6).translate(0, Y + 3.45, -7.0), 0x601010, 0xff2020, 5));
  lights.push(lightize(cyl(0.09, 0.09, 0.05, 10, 'z', 0, 0.75, 5.2), 0xdfe6ea, 0xfff2d8, 0));
  void chrome;
  return { paint, dark, chrome, glass, lights };
}

const cache = new Map();
function airParts(type) {
  if (cache.has(type)) return cache.get(type);
  const d = AIR_TYPES[type];
  let paint = [], dark = [], chrome = [], glass = [], lights = [];
  if (d.model === 'attack' || d.model === 'jet') {
    ({ paint, dark, chrome, glass, lights } = d.model === 'jet' ? jetParts(d) : attackParts(d));
  } else if (d.style === 'heli') {
    // [deniz] D5: sivil hafif helikopter (kurgusal): süper elips kesitli gövde (kaburga loft), ayrı burun camı + tavan camı +
    // kapı camları, kapı çizgileri ve kolları, motor kaportası (hava girişi ızgarası, iki egzoz), rotor direği kaportası,
    // konik kuyruk bumu, süpürülmüş dikey dengeleyici + alt yüzgeç, uç plakalı yatay dengeleyici, kuyruk rotoru göbeği,
    // kavisli kızak boruları, basamak, iniş farı, anten; içeride iki koltuk, arka sıra, gösterge paneli, kumanda kolları.
    // Ölçüler eski modelle aynı zarf (burun z≈+2,6, tavan y≈2,2, kuyruk rotoru [0.18, 2.25, -5.9]): koltuk/rotor konumları korunur.
    const F = [ // z, yMerkez, yarıGenişlik, yarıYükseklik, üs (2 = elips, 4+ = köşeli)
      [2.62, 1.30, 0.10, 0.10, 2.2], [2.55, 1.32, 0.48, 0.42, 2.4], [2.35, 1.40, 0.78, 0.62, 2.8], [2.0, 1.45, 0.98, 0.72, 3.2],
      [1.5, 1.47, 1.08, 0.75, 3.8], [0.8, 1.48, 1.12, 0.76, 4.2], [0.0, 1.48, 1.12, 0.76, 4.2], [-0.8, 1.50, 1.08, 0.74, 4.0],
      [-1.4, 1.58, 0.92, 0.64, 3.4], [-1.85, 1.70, 0.62, 0.46, 2.8], [-2.1, 1.78, 0.42, 0.34, 2.4],
    ];
    paint.push(prep(loft(F, 28)));
    // kuyruk bumu (koni) ve kuyruk ucu
    paint.push(prep(loft([[-2.0, 1.78, 0.38, 0.32, 2], [-3.5, 1.9, 0.26, 0.24, 2], [-5.4, 2.05, 0.15, 0.15, 2], [-5.95, 2.1, 0.12, 0.13, 2]], 16)));
    // motor kaportası + rotor direği kaportası
    paint.push(prep(loft([[0.9, 2.18, 0.05, 0.02, 2], [0.75, 2.3, 0.42, 0.16, 3], [0.1, 2.42, 0.5, 0.24, 3.2], [-0.9, 2.42, 0.5, 0.24, 3.2], [-1.6, 2.32, 0.4, 0.18, 3], [-1.95, 2.2, 0.12, 0.06, 2]], 20)));
    paint.push(prep(cyl(0.2, 0.3, 0.3, 14, 'y', 0, 2.75, 0)));
    // dikey dengeleyici (süpürülmüş) + alt yüzgeç, yatay dengeleyici + uç plakaları
    const fin = (pts, t, x = 0) => { const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); for (const q of pts.slice(1)) sh.lineTo(q[0], q[1]); const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 }); g.rotateY(-Math.PI / 2); g.translate(x + t / 2, 0, 0); return g; };
    paint.push(prep(fin([[-5.2, 2.15], [-5.75, 3.05], [-6.15, 3.1], [-6.0, 2.1]], 0.08)));
    paint.push(prep(fin([[-5.4, 2.0], [-5.95, 1.55], [-6.12, 1.6], [-5.95, 2.05]], 0.07)));
    paint.push(prep(rbx(1.9, 0.05, 0.42, 0.02, 0, 1.98, -4.85)));
    for (const sx of [1, -1]) paint.push(prep(rbx(0.05, 0.42, 0.5, 0.02, sx * 0.95, 2.02, -4.88)));
    // camlar: burun/ön cam (gövde kesitinin üst yayı, 1,5 cm dışarıda), çene camı (alt burun), kapı camları
    glass.push(prep(loft(F.slice(1, 6).map((r) => [r[0], r[1], r[2] + 0.015, r[3] + 0.015, r[4]]), 28, Math.PI * 0.08, Math.PI * 0.92, false)));
    glass.push(prep(loft(F.slice(1, 3).map((r) => [r[0], r[1], r[2] + 0.016, r[3] + 0.016, r[4]]), 28, -Math.PI * 0.55, -Math.PI * 0.45, false)));
    for (const sx of [1, -1]) {
      glass.push(prep(rbx(0.02, 0.62, 0.9, 0.01, sx * 1.125, 1.72, 0.55)));
      glass.push(prep(rbx(0.02, 0.56, 0.8, 0.01, sx * 1.125, 1.72, -0.55)));
      // kapı çizgileri (koyu ince şerit) ve kollar
      for (const z of [1.08, 0.02, -1.08]) dark.push(colorize(bx(0.012, 1.18, 0.018, sx * 1.128, 1.45, z), 0x111111));
      dark.push(colorize(bx(0.012, 0.018, 2.16, sx * 1.128, 0.86, 0), 0x111111));
      for (const z of [0.2, -0.9]) chrome.push(prep(rbx(0.03, 0.035, 0.16, 0.012, sx * 1.14, 1.32, z)));
      // basamak
      dark.push(colorize(bx(0.2, 0.03, 0.7, sx * 1.15, 0.5, 0.25), 0x2a2a2a));
      // egzoz çıkışları (motorun iki yanında, geriye bakar)
      dark.push(colorize(cyl(0.085, 0.1, 0.32, 10, 'z', sx * 0.36, 2.42, -1.75, true), 0x3a3633));
      // hava girişi ızgarası
      for (let k = 0; k < 4; k++) dark.push(colorize(bx(0.012, 0.03, 0.42, sx * 0.505, 2.32 + k * 0.05, 0.05), 0x151515));
    }
    // gövde alt koyu bant (dikiş) ve burun ızgarası
    dark.push(colorize(loft(F.slice(2, 9).map((r) => [r[0], r[1], r[2] + 0.004, r[3] + 0.004, r[4]]), 28, -Math.PI * 0.62, -Math.PI * 0.38, false), 0x2a2d30));
    // rotor göbeği altı: eğik plaka + direk
    chrome.push(prep(cyl(0.18, 0.18, 0.06, 16, 'y', 0, 2.92, 0)));
    dark.push(colorize(cyl(0.07, 0.08, 0.32, 10, 'y', 0, 2.98, 0), 0x2a2a2a));
    // kızaklar: kavisli ön uç + iki çapraz boru
    for (const sx of [1, -1]) {
      dark.push(colorize(beam(sx * 1.05, 0.06, -1.6, sx * 1.05, 0.06, 1.75, 0.075, 0.075, true), 0x26282a));
      dark.push(colorize(beam(sx * 1.05, 0.06, 1.75, sx * 1.05, 0.14, 2.1, 0.075, 0.075, true), 0x26282a));
      dark.push(colorize(beam(sx * 1.05, 0.14, 2.1, sx * 1.05, 0.3, 2.28, 0.075, 0.075, true), 0x26282a));
      for (const z of [-0.95, 1.05]) {
        dark.push(colorize(beam(sx * 1.05, 0.06, z, sx * 1.0, 0.55, z, 0.07, 0.07, true), 0x26282a));
        dark.push(colorize(beam(sx * 1.0, 0.55, z, sx * 0.7, 0.8, z, 0.07, 0.07, true), 0x26282a));
      }
    }
    // iç mekân: iki ön koltuk + arka sıra, gösterge paneli (siper), kumanda kolları
    for (const sx of [0.45, -0.45]) { dark.push(colorize(rbx(0.5, 0.1, 0.5, 0.03, sx, 0.98, 0.55), 0x2b2a2c)); dark.push(colorize(rbx(0.48, 0.7, 0.1, 0.03, sx, 1.35, 0.27), 0x2b2a2c)); dark.push(colorize(cyl(0.012, 0.016, 0.45, 6, 'y', sx, 1.2, 0.95), 0x111111)); }
    dark.push(colorize(rbx(1.6, 0.1, 0.5, 0.03, 0, 0.98, -0.65), 0x2b2a2c)); dark.push(colorize(rbx(1.6, 0.65, 0.1, 0.03, 0, 1.33, -0.92), 0x2b2a2c));
    dark.push(colorize(rbx(1.3, 0.28, 0.4, 0.05, 0, 1.45, 1.55), 0x141516));
    // ışıklar: seyir (yeşil sağ/kırmızı sol), kuyruk ucu beyaz, dengeleyici ve gövde altında çakar, burun altı iniş farı
    lights.push(lightize(new THREE.SphereGeometry(0.06, 8, 6).translate(0.97, 2.05, -4.88), 0x105010, 0x20ff40, 3));
    lights.push(lightize(new THREE.SphereGeometry(0.06, 8, 6).translate(-0.97, 2.05, -4.88), 0x501010, 0xff2020, 3));
    lights.push(lightize(new THREE.SphereGeometry(0.08, 8, 6).translate(0, 3.15, -6.1), 0x601010, 0xff2020, 5));
    lights.push(lightize(new THREE.SphereGeometry(0.07, 8, 6).translate(0, 0.7, -0.6), 0x601010, 0xff2020, 5));
    lights.push(lightize(cyl(0.1, 0.1, 0.05, 12, 'z', 0, 0.86, 2.35), 0xdfe6ea, 0xfff2d8, 0));
    dark.push(colorize(cyl(0.012, 0.012, 0.5, 5, 'y', 0, 2.45, -2.4), 0x111111));
  } else {
    const prof = new THREE.Shape();
    prof.moveTo(3.4, 1.0); prof.quadraticCurveTo(3.5, 1.4, 2.8, 1.6); prof.lineTo(1.4, 2.25); prof.lineTo(-0.6, 2.2); prof.lineTo(-4.5, 1.7); prof.lineTo(-4.6, 1.45); prof.lineTo(-1.0, 0.75); prof.lineTo(2.5, 0.7); prof.quadraticCurveTo(3.3, 0.75, 3.4, 1.0);
    const body = new THREE.ExtrudeGeometry(prof, { depth: 0.9, bevelEnabled: true, bevelThickness: 0.2, bevelSize: 0.18, bevelOffset: -0.18, bevelSegments: 3, curveSegments: 8 });
    body.rotateY(-Math.PI / 2); body.translate(0.45, 0, 0);
    paint.push(prep(body));
    // kanatlar (üstten kanat)
    paint.push(prep(rbx(d.span, 0.12, 1.5, 0.05, 0, 2.25, 0.4)));
    for (const s of [1, -1]) dark.push(colorize(beam(s * 0.6, 1.05, 0.6, s * 2.6, 2.18, 0.5, 0.06, 0.06, true), 0x9a9a9a));
    // kuyruk
    paint.push(prep(rbx(3.2, 0.08, 0.9, 0.03, 0, 1.75, -4.1)));
    paint.push(prep(beam(0, 1.7, -3.6, 0, 3.0, -4.4, 0.9, 0.08)));
    // pervane burnu
    chrome.push(prep(new THREE.ConeGeometry(0.22, 0.45, 12).rotateX(Math.PI / 2).translate(0, 1.15, 3.65)));
    // iniş takımı
    for (const s of [1, -1]) { dark.push(colorize(beam(s * 0.4, 0.9, 0.2, s * 1.1, 0.35, 0.1, 0.06, 0.06, true), 0x333333)); dark.push(colorize(cyl(0.3, 0.3, 0.15, 12, 'x', s * 1.1, 0.3, 0.1), 0x151515)); }
    dark.push(colorize(beam(0, 0.85, 2.6, 0, 0.3, 2.7, 0.06, 0.06, true), 0x333333));
    dark.push(colorize(cyl(0.22, 0.22, 0.12, 12, 'x', 0, 0.22, 2.7), 0x151515));
    const cp = new THREE.Shape(); cp.moveTo(2.75, 1.62); cp.lineTo(1.4, 2.22); cp.lineTo(-0.5, 2.18); cp.lineTo(-0.6, 1.6); cp.lineTo(2.75, 1.62);
    const cg = new THREE.ExtrudeGeometry(cp, { depth: 1.32, bevelEnabled: false }); cg.rotateY(-Math.PI / 2); cg.translate(0.66, 0, 0);
    glass.push(prep(cg));
    lights.push(lightize(new THREE.SphereGeometry(0.1, 8, 6).translate(d.span / 2, 2.25, 0.4), 0x501010, 0xff2020, 3));
    lights.push(lightize(new THREE.SphereGeometry(0.1, 8, 6).translate(-d.span / 2, 2.25, 0.4), 0x105010, 0x20ff40, 3));
    lights.push(lightize(new THREE.SphereGeometry(0.1, 8, 6).translate(0, 3.05, -4.45), 0x601010, 0xff2020, 5));
    lights.push(lightize(cyl(0.1, 0.1, 0.05, 10, 'z', d.span * 0.3, 2.2, 1.17), 0xdfe6ea, 0xfff2d8, 0));
  }
  const P = {
    paint: mergeGeometries(paint), dark: mergeGeometries(dark),
    chrome: chrome.length ? mergeGeometries(chrome) : null, glass: mergeGeometries(glass), lights: mergeGeometries(lights),
  };
  cache.set(type, P);
  return P;
}

export function buildAircraftModel(type, color) {
  const d = AIR_TYPES[type];
  const P = airParts(type);
  const root = new THREE.Group(); root.rotation.order = 'YXZ';
  const chassis = new THREE.Group(); root.add(chassis);
  const body = new THREE.Mesh(P.paint, paintMat(color || d.colors[0], !!d.matte)); body.castShadow = true; chassis.add(body);
  chassis.add(new THREE.Mesh(P.dark, darkMat));
  if (P.chrome) chassis.add(new THREE.Mesh(P.chrome, chromeMat));
  const gm = new THREE.Mesh(P.glass, glassMat); chassis.add(gm);
  const lm = makeLightsMat(); chassis.add(new THREE.Mesh(P.lights, lm));
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.5 });
  const discMat = new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  let rotor, tail, disc;
  if (d.style === 'heli') {
    const ry = d.rotorY || 3.02, rr = d.rotorR || 5.6, tp = d.tailPos || [0.18, 2.25, -5.9];
    rotor = new THREE.Group(); rotor.position.set(0, ry, 0);
    // [deniz] D5: pal (kökten uca hafif incelen, ucu süpürülmüş), pal kökü tutucusu, göbek
    const bg = bladeGeo(rr);
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(bg, bladeMat); b.rotation.y = (i * Math.PI) / 2; rotor.add(b); }
    rotor.add(new THREE.Mesh(HUB_GEO, darkMat));
    disc = new THREE.Mesh(new THREE.CircleGeometry(rr, 32).rotateX(-Math.PI / 2), discMat); disc.position.y = ry;
    tail = new THREE.Group(); tail.position.set(tp[0], tp[1], tp[2]);
    for (let i = 0; i < 2; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.3, 0.14), bladeMat); b.rotation.x = (i * Math.PI) / 2; tail.add(b); }
    chassis.add(rotor, disc, tail);
  } else {
    rotor = new THREE.Group(); rotor.position.set(0, 1.15, 3.75);
    for (let i = 0; i < 2; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.9, 0.04), bladeMat); b.rotation.z = (i * Math.PI) / 2; rotor.add(b); }
    disc = new THREE.Mesh(new THREE.CircleGeometry(0.95, 24), discMat); disc.position.set(0, 1.15, 3.78);
    chassis.add(rotor, disc);
  }
  let flame = null;
  if (d.model === 'jet') {
    rotor.visible = false; disc.visible = false;
    flame = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1, 14, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff8a30, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    flame.position.set(0, 1.95, -7.75); chassis.add(flame);
  }
  const drv = new THREE.Mesh(colorize(new THREE.BoxGeometry(0.4, 0.6, 0.25).translate(0, 0.3, 0), 0x333333), darkMat);
  drv.position.set(d.model === 'jet' ? 0 : d.model === 'attack' ? 0 : d.style === 'heli' ? 0.45 : 0.3, d.model === 'jet' ? 2.1 : d.model === 'attack' ? 1.85 : d.style === 'heli' ? 1.0 : 1.2, d.model === 'jet' ? 3.2 : d.model === 'attack' ? 0.9 : d.style === 'heli' ? 1.2 : 0.8); drv.visible = false; chassis.add(drv);
  const pool = new THREE.Object3D();
  Object.assign(root.userData, { bodyMesh: body, glassMesh: gm, chassis, wheels: [], wheelR: 1, lights: lm.userData, lightsMat: lm, driverDummy: drv, driverTorso: drv, pool, rotor, tail, disc, flame, siren: false });
  return root;
}

const _p = { x: 0, z: 0 };
const _fN = new THREE.Vector3(), _fU = new THREE.Vector3(), _fR = new THREE.Vector3(), _fV = new THREE.Vector3(), _fY = new THREE.Vector3();
const _cm = new THREE.Matrix4(), _cq = new THREE.Quaternion(), _cq2 = new THREE.Quaternion(), _cq3 = new THREE.Quaternion(), _cT = new THREE.Vector3();
const _cqY = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const _fQ = new THREE.Quaternion(), _fQ2 = new THREE.Quaternion(), _fE = new THREE.Euler();
const _dir = new THREE.Vector3(), _d2 = new THREE.Vector3(), _o = new THREE.Vector3();
const GUN_HELI = { name: 'Burun Topu', type: 'rifle', range: 420, dmg: 55, sound: 'ak', flash: 2.5, shell: false };
const GUN_JET = { name: 'Uçak Topu', type: 'rifle', range: 650, dmg: 60, sound: 'm4', flash: 3, shell: false };
const ROCKET_HELI = { name: 'Roket', type: 'launcher', dmg: 220, radius: 7 };
const MISSILE_HELI = { name: 'Güdümlü Füze', type: 'launcher', dmg: 260, radius: 7 };
// [C2] füze kilidi: hedef nişangâh konisinde LOCK_T sn tutulunca kilit; füze dönüş hızı sınırlı (sert manevrayla kaçılabilir)
export const LOCK_T = 1.5, LOCK_CONE = 0.9985, LOCK_KEEP = 0.995, LOCK_RANGE = 650, MIS_TURN = 1.7, MIS_SPEED = 75;
// [UÇ] uçak kilidi: burun konisi ~7° (uçakla nişan almak taretten zordur), 1 sn
export const JET_CONE = 0.9925, JET_LOCK_T = 1.0;
const _lt = new THREE.Vector3(), _ld = new THREE.Vector3(), _lq = new THREE.Quaternion(), _lq0 = new THREE.Quaternion();
// hedefin dünya konumu (araç gövde ortası / hava hedefi) ve hızı
function lockPos(T, out) { const P = T.pos; out.set(P.x, P.y + (T.r ? 0 : T.kind === 'air' ? 0.5 : 0.8), P.z); return out; }
function lockAlive(T) { return T && !T.dead && !T.destroyed && !(T.sinking > 0); }
const MISSILE_JET = { name: 'Füze', type: 'launcher', dmg: 380, radius: 10 };
export class Aircraft extends Vehicle {
  constructor(game, type, x, z, heading, color) {
    const def = AIR_TYPES[type];
    super(game, type, x, z, heading, color, { def, kind: 'air', mesh: buildAircraftModel(type, color || def.colors[0]) });
    this.external = true;
    this.heli = def.style === 'heli';
    this.rotorSpd = 0;
    this.lift = 0;
    this.throttleLv = 0;
    this.pitchA = 0; this.rollA = 0;
    this.grounded = true;
    this.radius = this.heli ? 2.0 : 2.2;
    if (!this.heli) this.planeInit();
    const sup = game.physics.resolveCircle({ x, z }, 1, 50, 2, 100).support;
    this.pos.y = Math.max(0, sup);
  }
  // oyuncu girişi (player.updateDriving içinden çağrılır; W/S = controls.throttle, A/D = controls.steer)
  // [UÇ] tür standardı düzen:
  //   Helikopter: W/S burun ileri/geri (hız), A/D yalpa (yana kayma, hızda yatışlı dönüş), Q/E ve fare dönüş,
  //               Space/Shift yüksel, Ctrl/X alçal; tuş bırakılınca kendini düzeltir ve havada asılı kalır.
  //   Uçak:       W/S gaz (S yerde fren; geri itiş yok), A/D yalpa (roll), fare ↑↓ / Num8-Num5 / Space-Ctrl yunuslama,
  //               Q/E dümen (yaw), G iniş takımı, Shift art yakıcı; boşta yavaşça düz uçuşa döner (yardımlı mod).
  readInput(input, dt = 1 / 60) {
    const D = (k) => input.down(k);
    const up = D('Space') || (this.heli && (D('ShiftLeft') || D('ShiftRight'))) ? 1 : 0;
    const dn = D('ControlLeft') || D('ControlRight') || D('KeyX') ? 1 : 0;
    this.lift = up - dn;
    this.yawIn = (D('KeyQ') || D('Numpad4') ? 1 : 0) - (D('KeyE') || D('Numpad6') ? 1 : 0);
    const s = this.game.settings || {}, pl = this.driver;
    const sens = 0.0022 * (s.sensitivity || 1);
    const m = input.mouse;
    if (this.heli) {
      // fare yatayı helikopteri çevirir (nişan kamerasında çevirmez: taret serbest bakar)
      if (!(pl && pl.heliAim)) this.mouseYaw = clamp((this.mouseYaw || 0) - m.dx * sens, -1.2, 1.2);
    } else {
      // yunuslama: tuşlar (+1 burun yukarı) ve fare dikeyi (doğrudan açı; yukarı = burun yukarı, "Y ters" ayarı çevirir)
      this.pitchKey = (up || D('Numpad5') ? 1 : 0) - (dn || D('Numpad8') ? 1 : 0);
      this.mousePitch = clamp((this.mousePitch || 0) - m.dy * sens * (s.invertY ? -1 : 1), -0.6, 0.6);
      if (input.hit('KeyG')) this.toggleGear();
      this.lookYaw = (this.lookYaw || 0) - m.dx * sens; // uçakta fare yatayı yalnız bakış (bırakınca geri döner)
      if (Math.abs(m.dx) > 0) this.lookIdle = 0;
    }
    this.controls.handbrake = false;
    this.ab = !this.heli && !!this.def.ab && (D('ShiftLeft') || D('ShiftRight')) && this.throttleLv > 0.85;
    this.flightHint();
    if (this.def.armed && !this.destroyed) this.weapons(input, dt);
  }
  // [UÇ] iniş takımı: yalnız havada toplanır (yerde açık kalır)
  toggleGear() {
    if (this.grounded && this.gear) return;
    this.gear = !this.gear;
    audio.tone && audio.tone({ freq: this.gear ? 240 : 320, dur: 0.18, type: 'square', gain: 0.05 });
    if (this.game.ui && this.game.ui.notify) this.game.ui.notify(this.gear ? 'İniş takımı açık' : 'İniş takımı kapalı', 'info');
  }
  // [UÇ] ilk binişte kısa kontrol ipucu (tür başına bir kez; kayıtta tutulur). Çizimi reticle.js uçuş HUD'u yapar.
  flightHint() {
    const st = this.game.state; if (!st) return;
    const seen = st.flightHints || (st.flightHints = {});
    const key = this.heli ? 'heli' : 'plane';
    if (this._hintFor === this.driver) return;
    this._hintFor = this.driver;
    if (seen[key]) return;
    seen[key] = 1;
    this.hintT = performance.now();
  }
  // Silahlar: sol tık top; helikopter: sağ tık nişan kamerası, R roket/füze; uçak: sağ tık güdümlü füze (burun konisinde kilit)
  weapons(input, dt) {
    const g = this.game, pl = this.driver, m = input.mouse;
    this.gunT = (this.gunT || 0) - dt; this.misT = (this.misT || 0) - dt;
    if (!g.combat || !pl) return;
    this.mesh.updateMatrixWorld();
    const q = this.mesh.quaternion;
    const nose = _dir.set(0, 0, 1).applyQuaternion(q);
    // [C2] helikopter: sağ tık nişan kamerası (player.heliAim); sol tık her durumda burun topu (sağ tıkta tabanca ateşi yok)
    if (this.heli) this.updateLock(pl, dt, pl.heliAim ? pl.aimDir : null, LOCK_CONE, LOCK_T);
    else this.updateLock(pl, dt, this.grounded ? null : nose, JET_CONE, JET_LOCK_T); // [UÇ] uçak: burun konisi
    if (m.left && this.gunT <= 0) {
      this.gunT = this.heli ? 0.09 : 0.05;
      const o = this.mesh.localToWorld(_o.set(0, this.heli ? 0.9 : 2.1, this.heli ? 4.2 : 6.5));
      const d = _d2.copy(this.heli && pl.aimDir ? pl.aimDir : nose);
      if (this.heli && d.dot(nose) < 0.2) d.copy(nose);
      d.x += (Math.random() - 0.5) * 0.012; d.y += (Math.random() - 0.5) * 0.012; d.z += (Math.random() - 0.5) * 0.012; d.normalize();
      const def = this.heli ? GUN_HELI : GUN_JET;
      if (g.combat.muzzleFlash) g.combat.muzzleFlash(pl, o, d, def);
      g.combat.hitscan(pl, o, d, def, o);
      audio.gunshot(this.heli ? 'ak' : 'm4', o.x, o.z);
    }
    const rNow = !!m.right, rHit = rNow && !this._rPrev; this._rPrev = rNow;
    if ((input.hit('KeyR') || (!this.heli && rHit)) && this.misT <= 0) {
      this.misT = this.heli ? 0.35 : 1.1;
      this.side = -(this.side || 1);
      const o = this.mesh.localToWorld(_o.set(this.side * (this.heli ? 1.75 : this.def.span * 0.31), this.heli ? 1.45 : 1.6, this.heli ? 0.6 : -0.5));
      const d = _d2.copy(nose);
      const lk = this.lock && this.lock.on && lockAlive(this.lock.on) ? this.lock.on : null;
      // nişanda roket nişangâha gider (burun yönüne yakınsa tam, değilse yarı); kilitliyken füze hedefe döner
      if (this.heli && pl.aimDir && (pl.heliAim || lk) && pl.aimDir.dot(nose) > 0.5) d.copy(pl.aimDir);
      else if (this.heli && pl.aimDir && pl.aimDir.dot(nose) > 0.8) d.lerp(pl.aimDir, 0.5).normalize();
      g.combat.rocket(pl, o.clone(), d.clone(), this.heli ? (lk ? MISSILE_HELI : ROCKET_HELI) : MISSILE_JET);
      // [araç silahı] füze hızı = platform hızı + itki (combat.rocket sabit 55 m/s verir)
      const pr = g.combat.projectiles && g.combat.projectiles[g.combat.projectiles.length - 1];
      const ps = this.heli ? (lk ? MIS_SPEED : 80) : 130;
      if (pr && pr.vel) { pr.vel.copy(d).multiplyScalar(ps); pr.vel.x += this.vx; pr.vel.y += this.vy; pr.vel.z += this.vz; pr.life = 6; }
      if (pr && lk) {
        const sp0 = pr.vel.length();
        (this.guided || (this.guided = [])).push({ pr, T: lk, cap: this.heli ? MIS_SPEED * 1.4 : sp0 * 1.15, turn: this.heli ? MIS_TURN : 2.4 });
        if (g.ui && g.ui.notify) g.ui.notify('Füze ateşlendi — hedef kilitli', 'info');
      }
      audio.gunshot('rpg', o.x, o.z);
      if (g.particles.backblast) g.particles.backblast(o, _d2.copy(d).negate());
    }
  }
  // [C2] kilit: nişandayken konideki en yakın hedef LOCK_T sn tutulursa kilitlenir. lock.k 0..1 ilerleme, lock.on kilitli hedef
  // [UÇ] a: arama yönü (helikopterde nişan bakışı, uçakta burun); yoksa kilit düşer
  updateLock(pl, dt, a, cone = LOCK_CONE, lockT = LOCK_T) {
    const L = this.lock || (this.lock = { cand: null, on: null, t: 0, lost: 0, beep: 0, k: 0 });
    const g = this.game;
    if (!a) { L.cand = null; L.on = null; L.t = 0; L.k = 0; return; }
    const o = this.pos, keep = 1 - (1 - cone) * 3.3;
    // kilitli hedef konide kalıyor mu (biraz daha geniş koni)
    if (L.on) {
      const ok = lockAlive(L.on) && this.lockDot(L.on, o, a) > keep;
      L.lost = ok ? 0 : L.lost + dt;
      if (L.lost > 0.6) { L.on = null; L.t = 0; L.k = 0; }
      return;
    }
    let best = null, bd = cone;
    const scan = (T) => { if (T === this || !lockAlive(T)) return; const k = this.lockDot(T, o, a); if (k > bd) { bd = k; best = T; } };
    for (const v of g.vehicles.list) scan(v);
    if (g.combat.targets) for (const T of g.combat.targets) if (T.owner !== pl && T.pos) scan(T);
    if (best && best === L.cand) L.t += dt;
    else if (best) { L.cand = best; L.t = 0; }
    else { L.t = Math.max(0, L.t - dt * 2); if (L.t <= 0) L.cand = null; }
    L.k = Math.min(1, L.t / lockT);
    L.beep -= dt;
    if (L.cand && L.k < 1 && L.beep <= 0) { L.beep = 0.32 - 0.2 * L.k; audio.tone && audio.tone({ freq: 880, dur: 0.06, type: 'square', gain: 0.07 }); }
    if (L.cand && L.k >= 1) { L.on = L.cand; L.lost = 0; audio.tone && audio.tone({ freq: 1320, dur: 0.35, type: 'square', gain: 0.09 }); }
  }
  lockDot(T, o, a) {
    lockPos(T, _lt).sub(o);
    const d = _lt.length();
    if (d < 15 || d > LOCK_RANGE) return -1;
    return _lt.dot(a) / d;
  }
  // [C2] güdüm: füze hedefe (öngörülü) döner, dönüş hızı MIS_TURN rad/s ile sınırlı; 3 m yakınlık tapası
  updateGuided(dt) {
    const G = this.guided, P = this.game.combat && this.game.combat.projectiles;
    if (!G || !G.length || !P) return;
    for (let i = G.length - 1; i >= 0; i--) {
      const m = G[i], pr = m.pr;
      if (P.indexOf(pr) < 0 || !lockAlive(m.T)) { G.splice(i, 1); continue; }
      if (m.fused) continue; // tapa attı: mermi bu kare patlar, kayıt bir kare kalır (yakınlık okunabilsin)
      const sp = pr.vel.length();
      lockPos(m.T, _lt);
      const dist = _lt.distanceTo(pr.pos);
      if (dist < 3) { pr.life = 0; pr.vel.set(0, 0, 0); m.dist = dist; m.fused = true; continue; }
      const tgo = Math.min(2, dist / Math.max(20, sp));
      _lt.x += (m.T.vx || 0) * tgo; _lt.y += (m.T.vy || 0) * tgo; _lt.z += (m.T.vz || 0) * tgo;
      _ld.copy(_lt).sub(pr.pos).normalize();
      _lt.copy(pr.vel).divideScalar(sp || 1);
      const ang = Math.acos(clamp(_lt.dot(_ld), -1, 1));
      if (ang > 1e-4) {
        _lq.setFromUnitVectors(_lt, _ld);
        _lq0.identity().slerp(_lq, Math.min(1, (m.turn || MIS_TURN) * dt / ang));
        _lt.applyQuaternion(_lq0);
      }
      pr.vel.copy(_lt).multiplyScalar(Math.min(m.cap || MIS_SPEED * 1.4, sp + 12 * dt));
      pr.mesh.lookAt(pr.pos.x + _lt.x, pr.pos.y + _lt.y, pr.pos.z + _lt.z);
      m.dist = dist;
      // yakınlık tapası bu karenin yolu boyunca: ~100 m/s'de kare başı ~3,3 m; yalnız kare başında bakınca füze hedefin 3 m'sine
      // girdiği karede yere/hedefin yanına çarpıp patlıyor (ya da yanından geçiyordu). Yol üstündeki en yakın noktada patlar.
      lockPos(m.T, _ld);
      const vx = pr.vel.x * dt, vy = pr.vel.y * dt, vz = pr.vel.z * dt, L2 = vx * vx + vy * vy + vz * vz;
      if (L2 > 1e-6) {
        const u = clamp(((_ld.x - pr.pos.x) * vx + (_ld.y - pr.pos.y) * vy + (_ld.z - pr.pos.z) * vz) / L2, 0, 1);
        const cx = pr.pos.x + vx * u, cy = pr.pos.y + vy * u, cz = pr.pos.z + vz * u;
        const dc = Math.hypot(_ld.x - cx, _ld.y - cy, _ld.z - cz);
        if (dc < 3 && u < 1) {
          const h = this.game.physics.raycast(pr.pos.x, pr.pos.y, pr.pos.z, vx / Math.sqrt(L2), vy / Math.sqrt(L2), vz / Math.sqrt(L2), Math.sqrt(L2) * u);
          if (!h) { pr.pos.set(cx, cy, cz); pr.life = 0; pr.vel.set(0, 0, 0); m.dist = dc; m.fused = true; }
        }
      }
    }
  }
  update(dt) {
    const g = this.game, d = this.def, ud = this.mesh.userData, phys = g.physics;
    this.updateFire(dt);
    this.updateGuided(dt);
    const c = this.controls;
    const live = !!this.driver && !this.destroyed && this.sinking <= 0;
    const isPlayer = live && this.driver.isPlayer;
    if (!isPlayer) this.lift = 0;
    this.rotorSpd = clamp(this.rotorSpd + (live ? 0.45 : -0.18) * dt, 0, 1);
    if (this.heli) this.updateHeli(dt, c, live); else this.updatePlane(dt, c, live);
    // çarpışma: binalar (yatay itme), zemin/çatı
    _p.x = this.pos.x; _p.z = this.pos.z;
    const r = phys.resolveCircle(_p, this.radius, this.pos.y, 2.6, 0.8);
    const push = Math.hypot(_p.x - this.pos.x, _p.z - this.pos.z);
    const hs = Math.hypot(this.vx, this.vz);
    if (push > 1e-3) {
      this.pos.x = _p.x; this.pos.z = _p.z;
      if (hs > 9 && !this.destroyed) { this.damage(hs * hs * 2.5, null); audio.crash(this.pos.x, this.pos.z, 1.4); g.particles.sparks({ x: this.pos.x, y: this.pos.y + 2, z: this.pos.z }, 14); }
      this.vx *= -0.2; this.vz *= -0.2;
      if (this.V) { this.V.x = this.vx; this.V.z = this.vz; }
    }
    const water = !isLand(this.pos.x, this.pos.z) && r.support <= 0;
    const ground = water ? WATER_Y : r.support;
    if (this.pos.y <= ground) {
      const vy = this.vy;
      this.pos.y = ground;
      if (water && !this.destroyed) {
        if (this.sinking === 0) { audio.splash(this.pos.x, this.pos.z); g.particles.splash({ x: this.pos.x, y: WATER_Y, z: this.pos.z }); }
        this.sinking += dt; this.pos.y = WATER_Y - this.sinking * 0.5;
        if (this.sinking > 1.5 && this.driver) { const dr = this.driver; g.vehicles.ejectDriver(this); if (dr.isPlayer) dr.pos.y = -1.2; }
        if (this.sinking > 10) { this.destroyed = true; this.wreckT = 0; }
      } else if (!this.heli) this.planeContact(vy, hs); // [UÇ]
      else {
        const hard = -vy > 7 || Math.abs(this.rollA) > 0.6;
        if (hard && !this.destroyed && (Math.abs(vy) > 3 || hs > 10)) { this.damage(this.hp + 1, null); this.burnT = 0.05; }
        this.vy = Math.max(0, this.vy);
        this.grounded = true;
        this.vx *= Math.exp(-6 * dt); this.vz *= Math.exp(-6 * dt);
      }
    } else this.grounded = this.pos.y - ground < 0.05;
    this.lastGround = ground;
    this.pos.x = clamp(this.pos.x, -1400, 1400); this.pos.z = clamp(this.pos.z, -1400, 1400);
    this.pos.y = Math.min(this.pos.y, 420);
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    this.fs = this.vx * fx + this.vz * fz;
    // görseller
    ud.rotor.rotation[this.heli ? 'y' : 'z'] += this.rotorSpd * dt * (this.heli ? 28 : 60);
    if (ud.tail) ud.tail.rotation.x += this.rotorSpd * dt * 60;
    ud.disc.material.opacity = Math.max(0, this.rotorSpd - 0.5) * 0.35;
    const night = g.env ? g.env.nightFactor : 0;
    const blink = Math.sin(this.phaseT = (this.phaseT || 0) + dt * 6) > 0.6;
    ud.lights.uA.value.set(live ? 0.5 + night * 3 : 0, 0, 0, 1.5 + night * 2);
    ud.lights.uB.value.set(0, live && blink ? 6 : 0, 0, 0);
    if (ud.flame) {
      const k = live ? this.throttleLv * this.rotorSpd : 0, ab = this.ab ? 1 : 0;
      ud.flame.material.opacity = Math.min(0.9, k * 0.35 + ab * 0.55) * (0.85 + Math.random() * 0.15);
      ud.flame.scale.set(0.8 + ab * 0.3, 0.8 + ab * 0.3, 0.5 + k * 1.5 + ab * 3.5 * (0.9 + Math.random() * 0.2));
      ud.flame.material.color.setHex(ab ? 0xffa050 : 0xff6a20);
    }
    if (isPlayer && g.audio && g.audio.setEngine) {
      const o = this._snd || (this._snd = {});
      o.kind = this.heli ? 'heli' : d.model === 'jet' ? 'jet' : 'prop'; o.throttle = this.heli ? Math.abs(this.lift) : this.throttleLv; o.speed = Math.hypot(this.vx, this.vz); o.boost = this.ab ? 1 : 0; o.rotor = this.rotorSpd; o.rpm01 = this.rotorSpd;
      g.audio.setEngine(!this.destroyed, this.heli ? 0.15 + this.rotorSpd * 0.35 + Math.abs(this.lift) * 0.12 : 0.2 + this.throttleLv * 0.9, 0.08 + this.rotorSpd * 0.08, undefined, o);
    }
    ud.driverDummy.visible = !!this.driver;
    this.mesh.position.copy(this.pos);
    if (this.q) this.mesh.quaternion.copy(this.q); else this.mesh.rotation.set(this.pitchA, this.heading, this.rollA);
  }
  // [UÇ] takip kamerası (player.updateCamera çağırır; helikopter nişan kamerası hariç). Arkadan, hızla hafif uzaklaşır;
  // yönelimi gecikmeli izler (üstel yumuşatma: sarsıntısız), uçakta yatışın yalnız bir kısmını alır (ufuk okunur kalır).
  // Fare yatayı bakış ofsetidir, bırakınca 1 sn sonra geri döner. Döndürür: görüş açısı.
  chaseCam(pl, cam, dt, fov) {
    const C = this._cam || (this._cam = { q: new THREE.Quaternion(), init: false, look: 0, pitch: 0 });
    const d = this.def, sp = Math.hypot(this.vx, this.vy, this.vz);
    if (pl._camAir !== this) { C.init = false; pl._camAir = this; }
    let tq;
    if (this.q) {
      // uçak: burun yönü + yatışın %35'i
      const N = _fN.set(0, 0, 1).applyQuaternion(this.q), U = _fU.set(0, 1, 0).applyQuaternion(this.q);
      U.lerp(_fY.set(0, 1, 0), 0.65).normalize();
      _cm.lookAt(_fV.set(0, 0, 0), N, U); // lookAt(göz, hedef, üst): -Z hedefe bakar; bizim +Z için ters çevir
      tq = _cq.setFromRotationMatrix(_cm).multiply(_cqY);
      this.lookIdle = (this.lookIdle || 0) + dt;
      if (this.lookIdle > 1) this.lookYaw = (this.lookYaw || 0) * Math.exp(-3 * dt);
    } else {
      // helikopter: yönelim yalnız baş açısı; fare dikeyi kamera eğimi (oyuncunun camPitch'i)
      C.pitch = clamp(pl.camPitch, -0.35, 1.0);
      tq = _cq.setFromEuler(_fE.set(0, this.heading, 0, 'YXZ'));
      this.lookYaw = 0;
    }
    if (!C.init) { C.q.copy(tq); C.init = true; }
    else C.q.slerp(tq, 1 - Math.exp(-(this.q ? 3.6 : 4.5) * dt));
    // ofset (kamera çerçevesinde): arkada, biraz yukarıda; helikopterde eğim kadar yukarı kalkar
    const dist = (this.q ? d.len * 1.15 + 7 : d.len * 1.05 + 6) + Math.min(this.q ? 10 : 5, sp * (this.q ? 0.06 : 0.08));
    const look = this.lookYaw || 0, pc = this.q ? 0.12 : 0.1 + C.pitch * 0.8;
    _cq2.setFromEuler(_fE.set(pc, look, 0, 'YXZ'));
    const Q = _cq3.copy(C.q).multiply(_cq2);
    const tgt = _cT.set(0, d.hei * 0.75 + (this.q ? 1.2 : 0.8), 0).applyQuaternion(C.q).add(this.pos);
    const back = _fV.set(0, 0, -1).applyQuaternion(Q);
    // bina/zemin çarpışması: hedeften geriye tek ışın
    const hit = this.game.physics.raycast(tgt.x, tgt.y, tgt.z, back.x, back.y, back.z, dist + 0.3);
    const free = hit ? Math.max(1.5, hit.t - 0.4) : dist;
    C.boom = C.boom === undefined || free < C.boom ? free : C.boom + (free - C.boom) * (1 - Math.exp(-2.5 * dt));
    cam.position.copy(tgt).addScaledVector(back, C.boom);
    cam.position.y = Math.max(cam.position.y, (this.lastGround || 0) + 0.6);
    const fwd = _fN.set(0, 0, 1).applyQuaternion(Q);
    cam.up.set(0, 1, 0).applyQuaternion(Q);
    cam.lookAt(tgt.x + fwd.x * 30, tgt.y + fwd.y * 30, tgt.z + fwd.z * 30);
    cam.up.set(0, 1, 0);
    // oyuncu bakışı kameraya eşitlenir (nişana/inişe geçince sıçrama olmasın)
    pl.camYaw = this.heading + look; if (this.q) pl.camPitch = 0.12;
    pl.camDistNow = C.boom; pl.camInit = false;
    return fov + Math.min(this.q ? 14 : 8, Math.max(0, sp - 8) * (this.q ? 0.09 : 0.12));
  }
  // [UÇ] helikopter: eğim -> ivme; tuş bırakılınca eğim sıfıra döner, yatay hız frenlenir (havada asılı kalır),
  // dikey hız hedefi 0 (irtifa tutulur). Yere yakın alçalış yumuşar (yer etkisi), sert iniş olmaz.
  updateHeli(dt, c, live) {
    const d = this.def;
    const pw = this.rotorSpd;
    const thr = live ? c.throttle : 0, st = live ? c.steer : 0;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const flying = !this.grounded || this.lift > 0;
    const hs = Math.hypot(this.vx, this.vz);
    const fwd = this.vx * fx + this.vz * fz, side = this.vx * fz - this.vz * fx; // side > 0: sola
    const kt = 1 - Math.exp(-3.2 * dt);
    // eğim hedefi: tuşla ileri/geri; boşta, giden yöne karşı hafif burun kaldırarak frenler (görsel)
    const pT = flying ? (thr ? thr * 0.3 : clamp(-fwd * 0.006, -0.12, 0.12) * (hs > 1 ? 1 : 0)) : 0;
    const rT = flying ? (st ? -st * 0.26 : clamp(side * 0.008, -0.1, 0.1) * (hs > 1 ? 1 : 0)) : 0;
    this.pitchA += (pT - this.pitchA) * kt;
    this.rollA += (rT - this.rollA) * kt;
    // dönüş: Q/E + fare; ileri hızda yatış dönüşe katkı verir (alışılmış yatışlı dönüş)
    let yawT = live ? (this.yawIn || 0) * 1.3 : 0;
    if (live && this.mouseYaw) { const mr = clamp(this.mouseYaw * 5, -1.6, 1.6); yawT += mr; this.mouseYaw -= mr * dt; if (Math.abs(this.mouseYaw) < 1e-4) this.mouseYaw = 0; }
    if (!(flying || pw > 0.6)) { yawT = 0; this.mouseYaw = 0; }
    yawT += -this.rollA * Math.min(1, Math.max(0, fwd) / 25) * 2.4;
    this.yawRate += (yawT - this.yawRate) * Math.min(1, dt * 4);
    this.heading += this.yawRate * dt;
    if (flying && pw > 0.85) {
      // ivme: burun eğimi ileri/geri, yalpa yana (hızda yalpa daha çok dönüşe gider)
      const aF = d.accel * (this.pitchA / 0.3) * (thr ? 1 : 0);
      const aS = d.accel * 0.7 * (-this.rollA / 0.26) * (st ? 1 : 0) * (1 - Math.min(0.7, Math.max(0, fwd) / 40));
      const lx = fz, lz = -fx; // sol
      this.vx += (fx * aF + lx * aS) * dt; this.vz += (fz * aF + lz * aS) * dt;
    }
    const drag = d.accel / d.maxSpeed;
    // boşta güçlü fren (asılı kalma); yerde sürtünme
    const brake = flying ? (thr || st ? drag : drag + 0.75) : drag * 3;
    const kd = Math.exp(-brake * dt);
    this.vx *= kd; this.vz *= kd;
    // dikey: tuşla tırmanma/alçalma, boşta 0 (irtifa tutulur)
    let vyT = this.lift * d.climb;
    const agl = this.pos.y - (this.lastGround || 0);
    const cush = vyT < 0 && agl < 22 && pw >= 0.85 && !this.destroyed;
    if (cush) vyT = Math.max(vyT, -1.0 - agl * 0.42); // yer etkisi: yere yaklaşınca alçalış yumuşar (teker ~1 m/sn ile değer)
    if (pw < 0.85 || this.destroyed) vyT = -14 * (1 - pw * 0.6);
    this.vy += (vyT - this.vy) * Math.min(1, dt * (pw < 0.85 ? 0.8 : cush ? 5 : 2.6));
    this.pos.x += this.vx * dt; this.pos.z += this.vz * dt; this.pos.y += this.vy * dt;
  }
  // [UÇ] uçak: yönelim dördey (quaternion), gövde eksenlerinde dönüş hızları. Hız vektörü burna doğru hizalanır (taşıma
  // ile orantılı); taşıma yalnız çok yavaşta kaybolur (yumuşak stall: burun hız yönüne düşer, hız kazanınca toparlanır).
  // Yatış koordineli dönüş verir (A/D tek başına uçağı çevirir); yardımlı mod boşta kanatları ve burnu yavaşça düzeltir.
  planeInit() {
    if (this.q) return;
    this.q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitchA, this.heading, this.rollA, 'YXZ'));
    this.V = new THREE.Vector3(this.vx, this.vy, this.vz);
    this.rate = new THREE.Vector3(); // gövde: x yunuslama (+ burun aşağı), y dümen (+ sola), z yalpa (+ sağa yatış)
    this.gear = true; this.gp = 0;
  }
  updatePlane(dt, c, live) {
    const d = this.def, g = 9.81, V = this.V, q = this.q;
    const assist = !(this.game.settings && this.game.settings.flightAssist === false);
    const thrIn = live ? c.throttle : 0;
    if (thrIn > 0) this.throttleLv = Math.min(1, this.throttleLv + thrIn * 0.6 * dt);
    if (thrIn < 0) this.throttleLv = Math.max(0, this.throttleLv + thrIn * 0.6 * dt);
    if (!live) this.throttleLv = Math.max(0, this.throttleLv - dt * 0.3);
    const N = _fN.set(0, 0, 1).applyQuaternion(q), U = _fU.set(0, 1, 0).applyQuaternion(q), R = _fR.set(-1, 0, 0).applyQuaternion(q);
    const thrust = (this.destroyed ? 0 : this.throttleLv * d.accel * (this.ab ? d.ab : 1) * this.rotorSpd);
    const cd = d.accel / (d.maxSpeed * d.maxSpeed);
    let s = V.length();
    const rollIn = live ? c.steer : 0; // +1 = A = sola
    let pitchIn = live ? (this.pitchKey || 0) : 0; // +1 = burun yukarı
    const mp = live ? (this.mousePitch || 0) : 0;
    const rot = d.agile ? [1.35, 3.3, 0.5] : [0.85, 1.7, 0.35]; // yunuslama, yalpa, dümen (rad/sn)
    if (this.grounded) {
      // ---- yerde: burun tekeriyle dönüş, S fren, kalkış hızında burun kalkar ----
      const hd = this.heading;
      s = V.x * Math.sin(hd) + V.z * Math.cos(hd);
      const brake = thrIn < 0 ? 9 : 0.5 + (this.gear ? 0 : 6);
      s += (thrust - cd * s * Math.abs(s) - Math.sign(s) * Math.min(Math.abs(s) / dt, brake)) * dt;
      s = Math.max(0, s);
      const steer = live ? clamp(rollIn + (this.yawIn || 0), -1, 1) : 0;
      this.yawRate = steer * 0.7 * Math.min(1, s / 4) / (1 + s / 22);
      this.heading += this.yawRate * dt;
      this.mousePitch = 0;
      // kalkış: dönüş hızına (stall) yaklaşınca burun kalkar; burun yukarı girdisi erken kaldırır
      const vr = d.stall;
      // kendiliğinden kalkış yalnız gaz açıkken (inişte frenlerken burun kalkmaz)
      const go = thrIn >= 0 && this.throttleLv > 0.55;
      const want = s > vr * 0.8 && (pitchIn > 0 || mp > 0.01) ? 0.16 : go && s > vr * 0.88 ? 0.12 : 0;
      this.gp += (want - this.gp) * Math.min(1, dt * 2.2);
      if (this.gp < 0.003) this.gp = 0;
      q.setFromEuler(_fE.set(-this.gp, this.heading, 0, 'YXZ'));
      N.set(0, 0, 1).applyQuaternion(q);
      V.set(Math.sin(this.heading) * s, 0, Math.cos(this.heading) * s);
      if (s > vr * 0.95 && this.gp > 0.08 && (go || pitchIn > 0 || mp > 0.01)) { this.grounded = false; this.climbOut = 5; V.copy(N).multiplyScalar(s); this.pos.y += 0.25; this.rate.set(0, 0, 0); }
      this.speedA = s;
    } else {
      // ---- havada ----
      // taşıma: kalkış hızının %42'sinde sıfır, kalkış hızında tam (jet: 21 -> 50 m/s); altında hız vektörü sarkar (süzülüş/yumuşak stall)
      const lift = clamp((s - d.stall * 0.42) / (d.stall * 0.58), 0, 1) * (this.destroyed ? 0 : 1);
      const auth = 0.3 + 0.7 * clamp(s / (d.stall * 1.1), 0, 1);
      const bank = Math.atan2(-R.y, U.y); // + sağa yatış
      const climb = Math.asin(clamp(N.y, -1, 1));
      // hedef gövde hızları
      let tp = -pitchIn * rot[0] * auth, tr = -rollIn * rot[1] * auth, ty = (live ? this.yawIn || 0 : 0) * rot[2] * auth;
      if (assist || !live) {
        // yardımlı: A/D yatışı ~75°'de tutar (dönüş), bırakınca kanatlar düzelir; boşta burun ufka (kalkıştan sonra 5 sn hafif tırmanış)
        if (!rollIn) tr = clamp(-bank * 1.9, -rot[1] * 0.55, rot[1] * 0.55);
        else tr = clamp((-rollIn * 1.3 - bank) * 3, -rot[1] * auth, rot[1] * auth);
        const cT = this.climbOut > 0 ? 0.14 : 0;
        if (!pitchIn && !mp && Math.abs(bank) < 1.2) tp = clamp((climb - cT) * 1.1 * Math.cos(bank), -rot[0] * 0.5, rot[0] * 0.5);
      }
      this.climbOut = (this.climbOut || 0) - dt;
      const kr = 1 - Math.exp(-7 * dt);
      this.rate.x += (tp - this.rate.x) * kr; this.rate.y += (ty - this.rate.y) * kr; this.rate.z += (tr - this.rate.z) * kr;
      // fare dikeyi: doğrudan açı (yunuslama sınırıyla), her karede tüketilir
      let mx = 0;
      if (mp) { mx = clamp(mp, -rot[0] * 1.6 * auth * dt, rot[0] * 1.6 * auth * dt); this.mousePitch -= mx; }
      this.mousePitch *= Math.exp(-10 * dt);
      _fQ.setFromEuler(_fE.set(this.rate.x * dt - mx, this.rate.y * dt, this.rate.z * dt, 'YXZ'));
      q.multiply(_fQ);
      // koordineli dönüş: yatış dünya dikeyi etrafında çevirir (çekmeden de döner)
      const turnK = (d.agile ? 0.7 : 0.45) * lift * auth;
      _fQ.setFromAxisAngle(_fY.set(0, 1, 0), -Math.sin(bank) * Math.abs(Math.cos(bank) > 0 ? 1 : 0.3) * turnK * dt);
      q.premultiply(_fQ);
      // stall: hız yönüne doğru burun düşer (rüzgâr gülü)
      N.set(0, 0, 1).applyQuaternion(q);
      if (lift < 1 && s > 1) {
        _fV.copy(V).divideScalar(s);
        const ang = Math.acos(clamp(N.dot(_fV), -1, 1));
        if (ang > 1e-3) { _fQ.setFromUnitVectors(N, _fV); _fQ2.identity().slerp(_fQ, Math.min(1, (1 - lift) * 1.4 * dt)); q.premultiply(_fQ2); }
      }
      q.normalize();
      N.set(0, 0, 1).applyQuaternion(q); U.set(0, 1, 0).applyQuaternion(q);
      // kuvvetler: itki burun boyunca, sürükleme, yerçekimi (hız yönündeki bileşen enerjiyi değiştirir, dik bileşeni taşıma karşılar)
      const vd = s > 0.5 ? _fV.copy(V).divideScalar(s) : _fV.copy(N);
      const carry = lift * clamp(U.y * 1.2 + 0.3, 0, 1);
      V.addScaledVector(N, thrust * dt);
      V.addScaledVector(V, -cd * s * dt * (this.gear ? 1.25 : 1));
      V.y -= g * dt;
      V.y += carry * g * dt; V.addScaledVector(vd, -carry * g * vd.y * dt); // dik bileşeni taşıma karşılar
      // hizalama: hız vektörü burna döner (taşıma ile)
      s = V.length();
      if (s > 0.5) {
        vd.copy(V).divideScalar(s);
        const a = Math.acos(clamp(vd.dot(N), -1, 1));
        if (a > 1e-4) { vd.lerp(N, 1 - Math.exp(-3.5 * lift * dt)).normalize(); V.copy(vd).multiplyScalar(s); }
      }
      s = Math.min(s, d.maxSpeed * 1.3); V.setLength(Math.max(s, 1e-3));
      this.speedA = s;
    }
    this.vx = V.x; this.vy = V.y; this.vz = V.z;
    if (this.destroyed) this.vy = Math.min(this.vy, -10);
    this.pos.x += this.vx * dt; this.pos.z += this.vz * dt; this.pos.y += this.vy * dt;
    // eski alanlar (kamera, mini harita, ses): türetilir
    N.set(0, 0, 1).applyQuaternion(q); R.set(-1, 0, 0).applyQuaternion(q); U.set(0, 1, 0).applyQuaternion(q);
    if (Math.abs(N.y) < 0.999) this.heading = Math.atan2(N.x, N.z);
    this.pitchA = -Math.asin(clamp(N.y, -1, 1));
    this.rollA = Math.atan2(-R.y, U.y);
  }
  // [UÇ] uçak yere değdi: takım açık, alçalış ≤ 6,5 m/s, kanat düz (≤ ~20°), burun -7°…+20° -> iniş; değilse çarpma
  planeContact(vy, hs) {
    if (!this.q) return;
    const N = _fN.set(0, 0, 1).applyQuaternion(this.q), U = _fU.set(0, 1, 0).applyQuaternion(this.q);
    if (!this.grounded) {
      const ok = this.gear && -vy < 7.5 && U.y > 0.93 && N.y > -0.12 && N.y < 0.34;
      if (!ok && !this.destroyed && (hs > 14 || -vy > 4)) { this.damage(this.hp + 1, null); this.burnT = 0.05; }
      else if (!this.destroyed) {
        if (-vy > 1.5) { audio.crash && audio.crash(this.pos.x, this.pos.z, 0.25); this.game.particles.sparks && !this.gear && this.game.particles.sparks({ x: this.pos.x, y: this.pos.y, z: this.pos.z }, 6); }
        this.heading = Math.atan2(N.x, N.z); this.gp = Math.max(0, Math.asin(clamp(N.y, -1, 1)));
        const sp = Math.hypot(this.V.x, this.V.z);
        this.V.set(Math.sin(this.heading) * sp, 0, Math.cos(this.heading) * sp);
      }
    }
    this.V.y = Math.max(0, this.V.y);
    this.grounded = true;
  }
}

export class AircraftManager {
  constructor(game) { this.game = game; }
  get list() { return this.game.vehicles.list.filter((v) => v.kind === 'air'); }
  get types() { return AIR_TYPES; }
  add(type, x, z, heading = 0, color) {
    const v = new Aircraft(this.game, type, x, z, heading, color);
    this.game.vehicles.addVehicle(v);
    return v;
  }
  remove(v) { this.game.vehicles.remove(v); }
  nearestEnterable(x, z, maxD = 3) {
    let best = null, bd = maxD;
    for (const v of this.game.vehicles.list) {
      if (v.kind !== 'air' || v.destroyed) continue;
      const d = Math.hypot(v.pos.x - x, v.pos.z - z) - v.def.len * 0.35;
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }
  update(dt) {
    const L = this.game.vehicles.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const v = L[i];
      if (v.kind !== 'air') continue;
      v.update(dt);
      if (v.destroyed && v.wreckT <= 0 && v.sinking > 0) this.game.vehicles.remove(v);
    }
  }
}
