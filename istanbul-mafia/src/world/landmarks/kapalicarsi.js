// [T] Kapalıçarşı: içi yürünebilir kubbeli çarşı. Kuzey-güney ana cadde (Kalpakçılar benzeri) ve doğu-batı ara cadde
// artı biçiminde kesişir; dört ucunda taç kapı (Nuruosmaniye kapısı benzeri: kemerli portal, tuğra levhası, tabela).
// Caddeler beşik tonozla örtülü (tonoz tepesinde ışık pencereleri), dört çeyrek bloğun üstü kurşun kubbecik ızgarası.
// Cadde boyunca dükkân vitrinleri (gece yanar), tonozdan sarkan kandiller. Çarpışma: yalnız çeyrek bloklar ve kapı ayakları.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { signTexture } from '../../core/textures.js';
import { nightGlowMaterial } from '../shaders.js';
import { M, SM, MM, LEAD, LAMP, add, archGeo, place, ribDome } from './common.js';

export function buildKapalicarsi(g, cols, b, landmarkDoors) {
  const { cx, cz } = b, x0 = b.x0 + 1, x1 = b.x1 - 1, z0 = b.z0 + 1, z1 = b.z1 - 1;
  const wall = SM('bz2Wall', '#d6c09a', 0.3), white = MM('bz2Wh', 0xefe6d4), lead = LEAD();
  const CW = 7, H = 7.5, VR = CW / 2; // cadde genişliği, duvar yüksekliği, tonoz yarıçapı
  // iç döşeme
  add(g, new THREE.BoxGeometry(x1 - x0, 0.12, CW), SM('bz2Floor', '#b8ab92', 0.05), cx, 0.06, cz, false);
  add(g, new THREE.BoxGeometry(CW, 0.12, z1 - z0), SM('bz2Floor', '#b8ab92', 0.05), cx, 0.06, cz, false);
  // ---- dört çeyrek blok ----
  const shopW = [], domes = [];
  const quads = [[x0, cx - CW / 2, z0, cz - CW / 2], [cx + CW / 2, x1, z0, cz - CW / 2], [x0, cx - CW / 2, cz + CW / 2, z1], [cx + CW / 2, x1, cz + CW / 2, z1]];
  for (const [ax, bx, az, bz] of quads) {
    const w = bx - ax, d = bz - az, mx = (ax + bx) / 2, mz = (az + bz) / 2;
    add(g, new THREE.BoxGeometry(w, H, d), wall, mx, H / 2, mz);
    add(g, new THREE.BoxGeometry(w + 0.3, 0.4, d + 0.3), white, mx, H + 0.2, mz);
    cols.add(ax, az, bx, bz, 0, H + 3, 'bazaar');
    const nx = Math.max(1, Math.round(w / 6.5)), nz = Math.max(1, Math.round(d / 6.5));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) domes.push([ax + (i + 0.5) * (w / nx), az + (j + 0.5) * (d / nz), Math.min(w / nx, d / nz) * 0.4]);
    // caddeye bakan dükkân vitrinleri (ana caddeye x yüzü, ara caddeye z yüzü)
    const fx = ax > cx ? ax - 0.03 : bx + 0.03, fz = az > cz ? az - 0.03 : bz + 0.03;
    for (let z = az + 1.6; z < bz - 1.2; z += 3.2) shopW.push(new THREE.BoxGeometry(0.1, 2.6, 2.5).translate(fx, 1.5, z).toNonIndexed());
    for (let x = ax + 1.6; x < bx - 1.2; x += 3.2) shopW.push(new THREE.BoxGeometry(2.5, 2.6, 0.1).translate(x, 1.5, fz).toNonIndexed());
  }
  shopW.forEach((q) => q.deleteAttribute('uv'));
  add(g, mergeGeometries(shopW), nightGlowMaterial(0x4a3a24, 0xffcf8a, 0.9, { rough: 0.4, metal: 0.1 }), 0, 0, 0, false);
  // kubbecikler: tek InstancedMesh yerine birleştirilmiş kurşun (mergeByMaterial ile aynı çizim)
  const dg = [];
  for (const [x, z, r] of domes) { const s = new THREE.SphereGeometry(r, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2); s.scale(1, 0.62, 1); s.translate(x, H + 0.4, z); s.deleteAttribute('uv'); dg.push(s.toNonIndexed()); }
  add(g, mergeGeometries(dg), lead, 0, 0, 0);
  // ---- caddeler: beşik tonoz (yarım silindir) + tonoz tepesinde ışık pencereleri + kandiller ----
  const vaultMat = MM('bz2Vault', 0xf2ead8);
  const vx = new THREE.CylinderGeometry(VR, VR, x1 - x0, 16, 1, true, -Math.PI / 2, Math.PI); vx.rotateX(-Math.PI / 2).rotateY(Math.PI / 2);
  const vmx = add(g, vx, vaultMat, cx, H, cz); vmx.material.side = THREE.DoubleSide;
  const vz = new THREE.CylinderGeometry(VR, VR, z1 - z0, 16, 1, true, -Math.PI / 2, Math.PI); vz.rotateX(-Math.PI / 2);
  add(g, vz, vaultMat, cx, H, cz);
  // tonoz dış kurşun kaplaması
  for (const [geo, lenX] of [[new THREE.CylinderGeometry(VR + 0.25, VR + 0.25, x1 - x0, 16, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), true], [new THREE.CylinderGeometry(VR + 0.25, VR + 0.25, z1 - z0, 16, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), false]]) { void lenX; add(g, geo, lead, cx, H, cz); }
  const lamps = [], sky = [];
  for (let t = -1; t <= 1; t += 2) {
    for (let u = CW; u < (x1 - x0) / 2 - 2; u += 6) { lamps.push(new THREE.SphereGeometry(0.28, 8, 6).translate(cx + t * u, H + VR - 1.6, cz).toNonIndexed()); sky.push(new THREE.BoxGeometry(1.4, 0.4, 1.6).translate(cx + t * u + 3, H + VR + 0.25, cz).toNonIndexed()); }
    for (let u = CW; u < (z1 - z0) / 2 - 2; u += 6) { lamps.push(new THREE.SphereGeometry(0.28, 8, 6).translate(cx, H + VR - 1.6, cz + t * u).toNonIndexed()); sky.push(new THREE.BoxGeometry(1.6, 0.4, 1.4).translate(cx, H + VR + 0.25, cz + t * u + 3).toNonIndexed()); }
  }
  [...lamps, ...sky].forEach((q) => q.deleteAttribute('uv'));
  add(g, mergeGeometries(lamps), LAMP(), 0, 0, 0, false);
  add(g, mergeGeometries(sky), white, 0, 0, 0);
  // kesişim kubbesi
  add(g, new THREE.BoxGeometry(CW + 1, 1.2, CW + 1), white, cx, H + VR + 0.1, cz);
  ribDome(g, cx, H + VR + 0.7, cz, CW / 2 + 0.3, { ribs: 12 });
  // ---- dört taç kapı ----
  const gateMat = MM('bz2Gate', 0xf3ecdd), dark = M('bz2Dark', { color: 0x2a2219, roughness: 0.9 });
  const sign = M('bz2Sign', { map: signTexture('KAPALIÇARŞI', '#1f3a5a', '#f2d58a', 512, 96) });
  for (const [px, pz, a] of [[cx, z0, -Math.PI / 2], [cx, z1, Math.PI / 2], [x0, cz, Math.PI], [x1, cz, 0]]) {
    const alongX = Math.abs(Math.sin(a)) < 0.5; // kapı yüzü x'e dik mi (doğu/batı kapısı)
    const w = CW + 5, h = H + VR + 2.2;
    for (const s of [-1, 1]) {
      const ox = alongX ? 0 : s * (CW / 2 + 1.2), oz = alongX ? s * (CW / 2 + 1.2) : 0;
      add(g, new THREE.BoxGeometry(alongX ? 2.6 : 2.4, h, alongX ? 2.4 : 2.6), gateMat, px + ox, h / 2, pz + oz);
      cols.add(px + ox - 1.3, pz + oz - 1.3, px + ox + 1.3, pz + oz + 1.3, 0, h, 'bazaarGate');
    }
    const fx = Math.cos(a) * 1.35, fz = Math.sin(a) * 1.35;
    add(g, new THREE.BoxGeometry(alongX ? 2.6 : w, 2.6, alongX ? w : 2.6), gateMat, px, h - 1.3, pz);
    place(g, new THREE.TorusGeometry(CW / 2, 0.45, 6, 16, Math.PI), gateMat, px + fx, h - 2.6, pz + fz, a, true); // kemer silmesi
    const sg = add(g, new THREE.PlaneGeometry(5.2, 1.0), sign, px + fx * 1.15, h - 1.3, pz + fz * 1.15, false);
    sg.rotation.y = Math.PI / 2 - a;
    add(g, new THREE.BoxGeometry(alongX ? 2.8 : w + 0.8, 0.5, alongX ? w + 0.8 : 2.8), lead, px, h + 0.25, pz);
    void dark;
    if (a > 1) landmarkDoors.push({ x: px + Math.cos(a) * 3, z: pz + Math.sin(a) * 3, type: 'bazaar', name: 'Kapalıçarşı' }); // dükkân arayüzü: güney kapısı
  }
}
