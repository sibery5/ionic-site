// [T] Balat / Fener (Haliç güney kıyısı): Haliç'e bakan sırada renkli, cumbalı dar evler (3–4 kat, canlı boyalar),
// bloğun güneyinde Fener Rum Lisesi benzeri "Kırmızı Mektep": kırmızı tuğla, kale gibi uzun gövde, köşe kuleleri,
// ortada kubbeli gözlem kulesi. Evler arasında dar sokaklar. Çarpışma ev başına bir kutu.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { brickPBR, plasterPBR, roofTilePBR } from '../../core/textures.js';
import { pbrMaterial, floodMaterial, nightGlowMaterial } from '../shaders.js';
import { SM, WIN, add, archGeo, place, ribDome, mats } from './common.js';

const PAL = ['#c0392b', '#e1a32e', '#2e86c1', '#27ae60', '#8e44ad', '#e67e22', '#d35470', '#16a085', '#f1c40f', '#5d6d7e'];
const h1 = (i, k = 0) => { const s = Math.sin(i * 91.7 + k * 17.3) * 43758.5; return s - Math.floor(s); };

export function buildBalat(g, cols, b, landmarkDoors) {
  const { x0, x1, z0, z1, cx } = b;
  add(g, new THREE.BoxGeometry(x1 - x0, 0.12, z1 - z0), SM('balatCob', '#8b8173', 0.05), cx, 0.06, (z0 + z1) / 2, false);
  // ---- renkli cumbalı evler: kuzey (Haliç) sırası + batı/doğu kenarı ----
  const wallG = [], winG = [], roofG = [], col = new THREE.Color();
  const tint = (geo, hex) => { geo.deleteAttribute('uv'); const q = geo.toNonIndexed(); col.set(hex); const c = new Float32Array(q.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) { c[i] = col.r; c[i + 1] = col.g; c[i + 2] = col.b; } q.setAttribute('color', new THREE.BufferAttribute(c, 3)); wallG.push(q); };
  const house = (hx0, hz0, w, d, face, k) => {
    const fl = 3 + Math.floor(h1(k) * 2), H = fl * 3.0 + 0.5, hex = PAL[Math.floor(h1(k, 2) * PAL.length)], mx = hx0 + w / 2, mz = hz0 + d / 2;
    tint(new THREE.BoxGeometry(w - 0.1, H, d).translate(mx, H / 2, mz), hex);
    tint(new THREE.BoxGeometry(w + 0.2, 0.3, d + 0.3).translate(mx, H, mz), '#f2ede2');
    // cumba: ön yüzde 1. kattan itibaren 0,9 m dışarı taşan kutu
    const fz = face < 0 ? hz0 : hz0 + d;
    tint(new THREE.BoxGeometry(w * 0.6, H - 3.4, 0.9).translate(mx, 3.2 + (H - 3.4) / 2, fz + face * 0.45), hex);
    for (let f = 0; f < fl; f++) for (const o of f === 0 ? [-w * 0.25, w * 0.25] : [-w * 0.18, 0, w * 0.18]) {
      const zz = f === 0 ? fz + face * 0.03 : fz + face * 0.93;
      const q = new THREE.BoxGeometry(f === 0 ? 1.3 : 0.75, f === 0 ? 2.3 : 1.5, 0.08).translate(mx + o, f === 0 ? 1.2 : 1.6 + f * 3.0, zz);
      q.deleteAttribute('uv'); winG.push(q.toNonIndexed());
    }
    const rh = 1.5;
    const r = new THREE.CylinderGeometry(0.01, Math.SQRT1_2, rh, 4, 1).rotateY(Math.PI / 4).scale(w + 0.5, 1, d + 1.2).translate(mx, H + rh / 2, mz + face * 0.3);
    r.deleteAttribute('uv'); roofG.push(r.toNonIndexed());
    cols.add(hx0, Math.min(hz0, fz + face * 0.9), hx0 + w, Math.max(hz0 + d, fz + face * 0.9), 0, H, 'balatHouse');
  };
  let k = 0;
  const hw = 5.6, hd = 9;
  for (let x = x0 + 0.5; x + hw <= x1 - 0.5; x += hw) { if (Math.abs(x + hw / 2 - cx) < 3.5) { x += 0.5; continue; } house(x, z0 + 1.4, hw, hd, -1, k++); } // kuzey sırası (sokak ortada)
  for (let z = z0 + 14; z + hw <= z0 + 32; z += hw) { house(x0 + 0.5, z, hd, hw, 1, k++); house(x1 - 0.5 - hd, z, hd, hw, 1, k++); }
  if (!mats.balatH) mats.balatH = floodMaterial(plasterPBR(), { color: 0xffffff, scale: 0.45, rough: 0.85, flood: 0.12, floodTop: 16, vertexColors: true });
  const mh = new THREE.Mesh(mergeGeometries(wallG), mats.balatH); mh.castShadow = mh.receiveShadow = true; mh.userData.flag = true; g.add(mh);
  const mw = new THREE.Mesh(mergeGeometries(winG), nightGlowMaterial(0x232a31, 0xffc47a, 1.0)); mw.userData.flag = true; g.add(mw);
  if (!mats.balatR) mats.balatR = pbrMaterial(roofTilePBR(), { color: 0xb9654c, scale: 0.4, rough: 0.9 });
  const mr = new THREE.Mesh(mergeGeometries(roofG), mats.balatR); mr.castShadow = mr.receiveShadow = true; mr.userData.flag = true; g.add(mr);
  // ---- Kırmızı Mektep (güney yarı) ----
  const brick = mats.balatBrick || (mats.balatBrick = pbrMaterial(brickPBR(), { color: 0xc4573f, scale: 0.55, rough: 0.9 }));
  const trim = SM('balatTrim', '#e2d6c2', 0.35);
  const L = Math.min(44, x1 - x0 - 8), Dp = 14, H = 16, sz = z1 - 3 - Dp / 2;
  add(g, new THREE.BoxGeometry(L, H, Dp), brick, cx, H / 2, sz);
  for (const y of [5.4, 10.8]) add(g, new THREE.BoxGeometry(L + 0.3, 0.35, Dp + 0.3), trim, cx, y, sz);
  add(g, new THREE.BoxGeometry(L + 0.6, 0.8, Dp + 0.6), trim, cx, H + 0.2, sz);
  for (const s of [-1, 1]) { // köşe kuleleri (mazgallı)
    add(g, new THREE.BoxGeometry(7, H + 4, Dp + 1), brick, cx + s * (L / 2 - 3.5), (H + 4) / 2, sz);
    for (let i = 0; i < 4; i++) add(g, new THREE.BoxGeometry(1.1, 1.0, Dp + 1), trim, cx + s * (L / 2 - 3.5) - 2.6 + i * 1.75, H + 4.5, sz);
  }
  // orta gözlem kulesi + yeşil kubbe
  add(g, new THREE.BoxGeometry(9, H + 7, 9), brick, cx, (H + 7) / 2, sz - 1);
  add(g, new THREE.CylinderGeometry(3.6, 3.8, 3, 16), trim, cx, H + 8.5, sz - 1);
  ribDome(g, cx, H + 10, sz - 1, 3.6, { ribs: 16, mat: SM('balatDome', '#5f8f7a', 0.2) });
  const n = Math.floor(L / 3.2);
  for (let i = 0; i < n; i++) for (const y of [1.4, 6.6, 12]) place(g, archGeo(1.2, 2.6, 0.15), WIN(), cx - L / 2 + (i + 0.5) * (L / n), y, sz - Dp / 2 - 0.04, -Math.PI / 2);
  place(g, archGeo(2.6, 4, 0.3), SM('balatDoor', '#3a2412', 0.05), cx, 0, sz - Dp / 2 - 0.6, -Math.PI / 2);
  cols.add(cx - L / 2, sz - Dp / 2 - 0.5, cx + L / 2, sz + Dp / 2 + 0.5, 0, H + 7, 'balatSchool');
  void landmarkDoors; // iç mekân kurucusu yok (interiors.js bilinmeyen tipi apartmana çevirir): kapı kaydı yapılmaz
}
