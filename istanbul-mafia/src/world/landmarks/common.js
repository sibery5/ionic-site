// [T] Simge yapıların ortak yardımcıları: malzemeler, birleştirme, kemer, kubbe, kasnak, yarım kubbe, minare.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ashlarPBR, plasterPBR, leadPBR } from '../../core/textures.js';
import { pbrMaterial, floodMaterial, nightGlowMaterial, SHARED } from '../shaders.js';
import { ledMaterial } from '../bridges.js';

export const mats = {};
export function M(key, opts) {
  if (!mats[key]) mats[key] = new THREE.MeshStandardMaterial(opts);
  return mats[key];
}
// Kesme taş / mermer (gece projektörlü)
export function SM(key, hex, flood = 0.32) {
  if (!mats[key]) { const c = new THREE.Color(hex); c.multiplyScalar(1.05); mats[key] = floodMaterial(ashlarPBR(), { color: c, scale: 0.55, flood, floodTop: 70 }); }
  return mats[key];
}
export function MM(key, hex = 0xf4f0e8) {
  if (!mats[key]) mats[key] = floodMaterial(plasterPBR(), { color: hex, scale: 0.4, rough: 0.7, flood: 0.3, floodTop: 40 });
  return mats[key];
}
export function LEAD() { if (!mats.lead2) mats.lead2 = pbrMaterial(leadPBR(), { color: 0xc4cad0, scale: 0.45, rough: 0.6, metal: 0.12, wetK: 0.5 }); return mats.lead2; }
export function WIN() { if (!mats.win2) mats.win2 = nightGlowMaterial(0x1a1f26, 0xffc070, 1.25); return mats.win2; }
export function GOLD() { return M('gold', { color: 0xd4af37, metalness: 0.9, roughness: 0.3 }); }
export function LAMP() { if (!mats.lamp) mats.lamp = ledMaterial('warm'); return mats.lamp; }

// Simge yapı grubunu malzemeye göre birleştir (yüzlerce mesh yerine birkaç çizim çağrısı)
export function mergeByMaterial(g) {
  g.updateMatrixWorld(true);
  const buckets = new Map(), keep = [];
  for (const o of g.children) {
    if (!o.isMesh || o.isInstancedMesh || o.userData.flag || o.userData.far) { keep.push(o); continue; }
    let geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
    if (geo.index) geo = geo.toNonIndexed();
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') geo.deleteAttribute(k);
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    const key = o.material.uuid + (o.castShadow ? 's' : '');
    if (!buckets.has(key)) buckets.set(key, { mat: o.material, shadow: o.castShadow, list: [] });
    buckets.get(key).list.push(geo);
  }
  g.clear();
  for (const o of keep) g.add(o);
  for (const b of buckets.values()) {
    const m = new THREE.Mesh(mergeGeometries(b.list), b.mat);
    m.castShadow = b.shadow; m.receiveShadow = true;
    if (b.mat.userData && b.mat.userData.tick) m.onBeforeRender = () => b.mat.userData.tick();
    g.add(m);
  }
  return g;
}

export function add(g, geo, mat, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (shadow) { m.castShadow = true; m.receiveShadow = true; }
  g.add(m);
  return m;
}
// Kemerli pencere geometrisi (+z'ye bakar): dikdörtgen gövde + yarım daire tepe
export function archGeo(w, h, d) {
  const r = w / 2, hb = Math.max(0.05, h - r);
  const a = new THREE.BoxGeometry(w, hb, d); a.translate(0, hb / 2, 0);
  const t = new THREE.CylinderGeometry(r, r, d, 10, 1, false, Math.PI / 2, Math.PI); t.rotateX(Math.PI / 2); t.translate(0, hb, 0);
  return mergeGeometries([a.toNonIndexed(), t.toNonIndexed()].map((x) => { x.deleteAttribute('uv'); return x; }));
}
// (x,z) noktasına, dışa doğru normal açısı a (xz'de (cos a, sin a)) olan bir duvar parçası yerleştir
export function place(g, geo, mat, x, y, z, a, shadow = false) { const m = add(g, geo, mat, x, y, z, shadow); m.rotation.y = Math.PI / 2 - a; return m; }
// Düz duvar boyunca kemerli pencere sırası
export function windowRow(g, cx, cz, half, side, y, n, w, h, axisX) {
  const geo = archGeo(w, h, 0.2), win = WIN();
  for (let i = 0; i < n; i++) {
    const t = -half + ((i + 0.5) / n) * half * 2;
    if (axisX) place(g, geo, win, cx + t, y, cz + side * (half + 0.05), side > 0 ? Math.PI / 2 : -Math.PI / 2);
    else place(g, geo, win, cx + side * (half + 0.05), y, cz + t, side > 0 ? 0 : Math.PI);
  }
}

// Kaburgalı kubbe: yarım küre (ya da basık, thetaMax<pi/2), meridyen kaburgaları, alem
export function ribDome(g, cx, y0, cz, R, { ribs = 24, thetaMax = Math.PI / 2, mat = LEAD(), alem = true, ribK = 0.012 } = {}) {
  const Rs = R / Math.sin(thetaMax), cy = y0 - Rs * Math.cos(thetaMax);
  add(g, new THREE.SphereGeometry(Rs, 40, 14, 0, Math.PI * 2, 0, thetaMax), mat, cx, cy, cz);
  const rg = [];
  for (let i = 0; i < ribs; i++) {
    const phi = (i / ribs) * Math.PI * 2, pts = [];
    for (let k = 0; k <= 8; k++) { const th = thetaMax * (1 - k / 8) * 0.97; pts.push(new THREE.Vector3(Math.cos(phi) * Math.sin(th) * Rs * 1.006, Math.cos(th) * Rs * 1.006, Math.sin(phi) * Math.sin(th) * Rs * 1.006)); }
    const t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, Math.max(0.05, R * ribK), 4); t.deleteAttribute('uv'); rg.push(t.toNonIndexed());
  }
  add(g, mergeGeometries(rg), mat, cx, cy, cz);
  const top = cy + Rs;
  if (alem) {
    add(g, new THREE.CylinderGeometry(0.06, 0.1, R * 0.12 + 0.8, 5), GOLD(), cx, top + (R * 0.12 + 0.8) / 2, cz, false);
    add(g, new THREE.SphereGeometry(0.22 + R * 0.012, 8, 6), GOLD(), cx, top + R * 0.06 + 0.3, cz, false);
    const cr = add(g, new THREE.TorusGeometry(0.35 + R * 0.015, 0.07, 5, 12, Math.PI * 1.4), GOLD(), cx, top + R * 0.12 + 1.1, cz, false);
    cr.rotation.z = Math.PI * 0.8;
  }
  return top;
}
// Pencereli kasnak (kubbe altı silindir), aralarda payandalar
export function drum(g, mat, cx, y0, cz, R, h, n) {
  add(g, new THREE.CylinderGeometry(R * 1.02, R * 1.05, h, 40), mat, cx, y0 + h / 2, cz);
  const wgeo = archGeo(Math.min(1.6, (Math.PI * 2 * R) / n * 0.45), h * 0.72, 0.2), win = WIN();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    place(g, wgeo, win, cx + Math.cos(a) * R * 1.035, y0 + h * 0.12, cz + Math.sin(a) * R * 1.035, a);
    const b = (i + 0.5) / n * Math.PI * 2;
    place(g, new THREE.BoxGeometry(0.7, h * 0.95, 0.9), mat, cx + Math.cos(b) * R * 1.07, y0 + h * 0.48, cz + Math.sin(b) * R * 1.07, b, true);
  }
  // kasnak saçak silmesi
  add(g, new THREE.CylinderGeometry(R * 1.1, R * 1.06, 0.5, 40), mat, cx, y0 + h + 0.25, cz);
}
// Yarım kubbe: düz kesiti ana kubbeye bakar, yönü (dx,dz)
export function semiDome(g, cx, y0, cz, r, dx, dz, mat = LEAD()) {
  const geo = new THREE.SphereGeometry(r, 24, 10, Math.PI / 2, Math.PI, 0, Math.PI / 2);
  const m = add(g, geo, mat, cx, y0, cz);
  m.rotation.y = Math.atan2(-dz, dx);
  // kemer (düz yüzü kapatan yay duvar)
  const arch = new THREE.CylinderGeometry(r, r, 0.6, 20, 1, false, Math.PI / 2, Math.PI);
  arch.rotateX(Math.PI / 2);
  const am = add(g, arch, SM('stoneLm', '#d8d0c0'), cx, y0, cz);
  am.rotation.y = Math.atan2(dx, dz);
  // küçük pencereler (yarım kubbe eteği)
  const win = WIN(), wg = archGeo(0.8, 1.6, 0.15);
  for (let i = 0; i < 5; i++) {
    const a = Math.atan2(dz, dx) + (i - 2) * 0.45;
    place(g, wg, win, cx + Math.cos(a) * r * 0.99, y0 + 0.2, cz + Math.sin(a) * r * 0.99, a);
  }
}

// Yivli minare: kare kaide, pabuç, 16 yivli gövde, şerefeler (konsollu balkon + korkuluk + kandil), petek, külah, alem
export function minaret(g, cols, x, z, h, mat, r = 1.0, nSerefe = 3) {
  add(g, new THREE.BoxGeometry(r * 3, 5, r * 3), mat, x, 2.5, z);
  add(g, new THREE.CylinderGeometry(r * 1.15, r * 1.5, 3, 8), mat, x, 6.5, z);
  const shaft = new THREE.CylinderGeometry(r * 0.88, r * 1.02, h - 8, 16);
  // yivler: köşeleri dönüşümlü içe çek
  const p = shaft.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)); const k = 1 - 0.04 * (0.5 + 0.5 * Math.cos(a * 16)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  shaft.computeVertexNormals();
  add(g, shaft, mat, x, 8 + (h - 8) / 2, z);
  const lamp = LAMP();
  const fr = nSerefe === 3 ? [0.58, 0.76, 0.9] : nSerefe === 2 ? [0.68, 0.88] : [0.85];
  for (const f of fr) {
    const y = h * f;
    add(g, new THREE.CylinderGeometry(r * 1.65, r * 0.95, 1.4, 16), mat, x, y - 0.7, z); // mukarnas konsol
    add(g, new THREE.CylinderGeometry(r * 1.7, r * 1.7, 0.18, 16), mat, x, y + 0.05, z);
    add(g, new THREE.CylinderGeometry(r * 1.66, r * 1.66, 0.9, 16, 1, true), mat, x, y + 0.6, z, false); // korkuluk
    add(g, new THREE.TorusGeometry(r * 1.67, 0.08, 4, 20).rotateX(Math.PI / 2), lamp, x, y + 1.1, z, false); // kandiller
  }
  const topY = h * fr[fr.length - 1] + 1.0;
  add(g, new THREE.CylinderGeometry(r * 0.72, r * 0.8, h - topY + 1, 12), mat, x, (h + topY) / 2, z); // petek
  add(g, new THREE.ConeGeometry(r * 0.95, h * 0.2, 16), LEAD(), x, h + h * 0.1, z);
  add(g, new THREE.CylinderGeometry(0.05, 0.08, 2.4, 5), GOLD(), x, h + h * 0.2 + 1.2, z, false);
  add(g, new THREE.SphereGeometry(0.2, 8, 6), GOLD(), x, h + h * 0.2 + 0.6, z, false);
  cols.add(x - r * 1.5, z - r * 1.5, x + r * 1.5, z + r * 1.5, 0, h, 'minaret');
}

// [T] Geometri UV'sini metreye ölçekle (su, sv: m / döşeme). Silindir/koni için: su = 2πR / döşeme, sv = h / döşeme.
export function uvS(geo, su, sv) {
  const uv = geo.attributes.uv; if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return geo;
}
// [T] Eğri yüzeyler (kule gövdesi, kubbe kasnağı) için geometri UV'li taş: dünya izdüşümlü pbrMaterial yuvarlak gövdede
// 45°'lerde dokuyu gerip "düz çizgili silindir" görüntüsü veriyordu. Gece projektörü floodMaterial ile aynı formül.
// Doku albedo alfası pürüzlülüktür (pbrMaterial ile aynı paket).
export function uvFlood(key, set, { color = 0xffffff, rough = 0.95, flood = 0.3, floodCol = 0xffc890, floodTop = 60, normalScale = 1 } = {}) {
  if (mats[key]) return mats[key];
  const mat = new THREE.MeshStandardMaterial({ color, map: set.map, normalMap: set.normalMap, roughness: rough, metalness: 0 });
  mat.normalScale.set(normalScale, normalScale);
  const fc = new THREE.Color(floodCol).multiplyScalar(flood);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = SHARED.uNight; sh.uniforms.uFlood = { value: fc }; sh.uniforms.uFloodTop = { value: floodTop };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWY;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWY = (modelMatrix * vec4(transformed, 1.0)).y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWY; uniform float uNight; uniform vec3 uFlood; uniform float uFloodTop;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n float mapRough = sampledDiffuseColor.a; diffuseColor.a = 1.0;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * mapRough;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uFlood * uNight * (0.45 + 0.55 * (1.0 - smoothstep(0.0, uFloodTop, vWY)));');
  };
  mat.customProgramCacheKey = () => 'uvFlood';
  mats[key] = mat;
  return mat;
}
