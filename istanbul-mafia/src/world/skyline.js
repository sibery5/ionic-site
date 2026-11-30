// [Ş4] Silüet ayrıntısı: imza kulelerin tepesi (iğne ya da taç), tepe adı (kurgusal, gece yanar) ve 30 kattan yüksek her
// kulede uçak ikaz ışığı (kırmızı, kendinden ışıklı; gerçek ışık kaynağı eklemez — ışık sayısı sabit kalır).
import * as THREE from 'three';
import { GeoBuilder } from './instancer.js';
import { signTexture } from '../core/textures.js';

export function buildSkyline(city) {
  const map = city.map, cols = city.physics.city, gb = new GeoBuilder();
  let lights = 0, crowns = 0;
  for (const b of map.buildings) {
    if (!b.tower || b.floors < 30) continue;
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, w = b.x1 - b.x0, d = b.z1 - b.z0;
    if (b.crown) {
      crowns++;
      if (b.crown.top === 'spire') {
        gb.box(w * 0.55, 3.5, d * 0.55, { x: cx, z: cz, y: b.h, color: 0x9aa6b0, metal: 0.6, rough: 0.3 });
        gb.cyl(0.25, 0.9, 26, 8, { x: cx, z: cz, y: b.h + 3.5, color: 0xc8ccd0, metal: 0.8, rough: 0.25 });
        cols.addCircle(cx, cz, 0.9, b.h, b.h + 29.5, 'spire');
        gb.box(0.6, 0.6, 0.6, { x: cx, z: cz, y: b.h + 29.4, color: 0xff2a1a, emis: 3 }); lights++;
      } else {
        // taç: üst üste daralan iki cam kat + aydınlık şerit
        gb.box(w * 0.8, 4, d * 0.8, { x: cx, z: cz, y: b.h, color: 0x6f8aa0, metal: 0.7, rough: 0.12 });
        gb.box(w * 0.5, 5, d * 0.5, { x: cx, z: cz, y: b.h + 4, color: 0x6f8aa0, metal: 0.7, rough: 0.12 });
        gb.box(w * 0.81, 0.35, d * 0.81, { x: cx, z: cz, y: b.h + 3.8, color: 0xfff0d0, emis: 1.6 });
        cols.add(cx - w * 0.4, cz - d * 0.4, cx + w * 0.4, cz + d * 0.4, b.h, b.h + 9, 'roof');
        gb.box(0.5, 0.5, 0.5, { x: cx, z: cz, y: b.h + 9, color: 0xff2a1a, emis: 3 }); lights++;
      }
      // tepe adı: iki karşı cephede, çatının 3 m altında
      const tex = signTexture(b.crown.name, '#0d1a2e', '#e8f4ff', 512, 96);
      const mat = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.55, roughness: 0.5 });
      const sw = Math.min(w - 1, 14), sh = sw * 96 / 512;
      for (const s of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), mat);
        m.position.set(cx, b.h - 3, cz + s * (d / 2 + 0.12)); m.rotation.y = s > 0 ? 0 : Math.PI; city.group.add(m);
      }
    } else {
      for (const [sx, sz] of [[-1, -1], [1, 1]]) { gb.box(0.4, 0.4, 0.4, { x: cx + sx * (w / 2 - 0.6), z: cz + sz * (d / 2 - 0.6), y: b.h + 0.2, color: 0xff2a1a, emis: 2.5 }); lights++; }
    }
  }
  if (!lights) return null;
  const mesh = new THREE.Mesh(gb.build(), city.propsMat2); mesh.castShadow = false; city.group.add(mesh);
  city.skyline = { lights, crowns };
  return city.skyline;
}
