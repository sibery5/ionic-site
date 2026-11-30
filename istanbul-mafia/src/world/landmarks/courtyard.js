// [YP] Simge avluları: düz renk çimen kutusu yerine gerçek zemin dokuları (CC0 Poly Haven çimen, arnavut kaldırımı, kesme taş;
// assets/tex/KAYNAK.md), taş döşeli ve toprak yollar, basamaklı açık hava tiyatrosu, sur içi merdivenler. Tümü çarpışmalı.
// Dokular dünya koordinatında örneklenir (pbrMaterial ölçeği): kutuların UV'si gerekmez, parçalar arasında dikiş olmaz.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { grassPBR, cobblePBR, ashlarPBR, pavementPBR, plasterPBR } from '../../core/textures.js';
import { pbrMaterial } from '../shaders.js';
import { mats, add } from './common.js';

export const GRASS = () => mats.ycGrass || (mats.ycGrass = pbrMaterial(grassPBR(), { color: 0x9fb07a, scale: 0.9, rough: 1 }));
export const COBBLE = () => mats.ycCob || (mats.ycCob = pbrMaterial(cobblePBR(), { color: 0xc8bfae, scale: 0.55, rough: 0.95 }));
export const SLAB = () => mats.ycSlab || (mats.ycSlab = pbrMaterial(pavementPBR(), { color: 0xd6cdb8, scale: 0.45, rough: 0.9 }));
export const STONE = () => mats.ycStone || (mats.ycStone = pbrMaterial(ashlarPBR(), { color: 0xb3a892, scale: 0.5, rough: 1 }));
export const EARTH = () => mats.ycEarth || (mats.ycEarth = pbrMaterial(plasterPBR(), { color: 0xa88762, scale: 0.35, rough: 1 })); // sıkışmış toprak yol (sıva dokusunun ince pürüzü, toprak tonu)

// Zemin: çimen tabanı + yol dikdörtgenleri [x0, z0, x1, z1, malzeme] (yollar çimenin 2-4 cm üstünde, z-çatışması yok)
export function courtGround(g, x0, z0, x1, z1, paths = []) {
  add(g, new THREE.BoxGeometry(x1 - x0, 0.1, z1 - z0), GRASS(), (x0 + x1) / 2, 0.05, (z0 + z1) / 2, false).receiveShadow = true;
  const by = new Map();
  for (const [a0, b0, a1, b1, m, y = 0.12] of paths) {
    const k = m(); if (!by.has(k)) by.set(k, []);
    const q = new THREE.BoxGeometry(a1 - a0, y, b1 - b0).translate((a0 + a1) / 2, y / 2, (b0 + b1) / 2).toNonIndexed(); q.deleteAttribute('uv'); by.get(k).push(q);
  }
  for (const [mat, list] of by) add(g, mergeGeometries(list), mat, 0, 0, 0, false).receiveShadow = true;
}

// Açık hava tiyatrosu: sahne (yarım daire taş platform) + sahneye bakan yarım halka basamaklar (yükselen oturma sıraları).
// (cx, cz) sahne merkezi, yaw: oturma sıralarının açıldığı yön (0 → +z). Çarpışma: her sıra yay boyunca kutu dizisi (0,4 m basamak).
export function amphitheater(g, cols, cx, cz, yaw, r0 = 4.5, tiers = 6, tag = 'amfi') {
  const rise = 0.4, run = 1.1, pts = [new THREE.Vector2(r0, 0)];
  for (let i = 0; i < tiers; i++) { const r = r0 + i * run, y = (i + 1) * rise; pts.push(new THREE.Vector2(r, y), new THREE.Vector2(r + run, y)); }
  pts.push(new THREE.Vector2(r0 + tiers * run, 0));
  const lathe = new THREE.LatheGeometry(pts, 28, 0, Math.PI); // yarım halka (yerel +x..−x, +z yarısı)
  lathe.rotateY(-Math.PI / 2 + yaw); // yay ortası yaw yönünde (yerel +x yarısı → +z)
  add(g, lathe, STONE(), cx, 0, cz);
  // sahne: alçak yarım daire + arka duvar parçası
  const stage = new THREE.CylinderGeometry(r0 - 0.6, r0 - 0.6, 0.5, 20, 1, false, 0, Math.PI); stage.rotateY(yaw + Math.PI / 2); // sahne sıraların karşı yarısında
  add(g, stage, SLAB(), cx, 0.25, cz);
  cols.add(cx - 0.5, cz - 0.5, cx + 0.5, cz + 0.5, 0, 0.5, tag); // sahne ortası (basamak gibi çıkılır)
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  for (let i = 0; i < tiers; i++) {
    const r = r0 + i * run + run / 2, y1 = (i + 1) * rise, n = 6 + i * 2;
    for (let k = 0; k < n; k++) {
      const a = -Math.PI / 2 + ((k + 0.5) / n) * Math.PI, lx = Math.sin(a) * r, lz = Math.cos(a) * r; // yerel: +z = açılma yönü
      const wx = cx + lx * cy + lz * sy, wz = cz - lx * sy + lz * cy;
      const seg = (Math.PI * r) / n;
      cols.addOBB(wx, wz, seg, run, yaw + a, 0, y1, tag);
    }
  }
}

// Düz merdiven: (x, z) alt basamağın ön kenar ortası, yön (dx, dz) birim eksen, genişlik w, toplam yükseklik H (0,4 m basamak, 0,5 m adım).
// Merdiven gövdesi dolu taş (yan yüzü duvar); her basamak ayrı çarpışma kutusu.
export function stairs(g, cols, x, z, dx, dz, w, H, mat = STONE(), tag = 'merdiven') {
  const n = Math.ceil(H / 0.4), rise = H / n, run = 0.5, list = [];
  for (let i = 0; i < n; i++) {
    const cxs = x + dx * (i + 0.5) * run, czs = z + dz * (i + 0.5) * run, top = (i + 1) * rise;
    const q = new THREE.BoxGeometry(dx ? run : w, top, dx ? w : run).translate(cxs, top / 2, czs).toNonIndexed(); q.deleteAttribute('uv'); list.push(q);
    const hx = dx ? run / 2 : w / 2, hz = dx ? w / 2 : run / 2;
    cols.add(cxs - hx, czs - hz, cxs + hx, czs + hz, 0, top, tag);
  }
  add(g, mergeGeometries(list), mat, 0, 0, 0);
  return { len: n * run, top: n * rise };
}

// Kule kapısı: sur/kule yüzünde koyu kemerli açıklık (içerisi iç mekân olarak açılır)
export function darkDoor(g, x, z, yaw, w = 2.2, h = 3.2) {
  const r = w / 2, hb = h - r;
  const a = new THREE.BoxGeometry(w, hb, 0.3).translate(0, hb / 2, 0).toNonIndexed(), t = new THREE.CylinderGeometry(r, r, 0.3, 12, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0, hb, 0).toNonIndexed();
  a.deleteAttribute('uv'); t.deleteAttribute('uv');
  const m = add(g, mergeGeometries([a, t]), mats.ycDark || (mats.ycDark = new THREE.MeshStandardMaterial({ color: 0x14110e, roughness: 1 })), x, 0, z, false);
  m.rotation.y = yaw;
  return m;
}
