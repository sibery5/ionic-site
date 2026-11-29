// [T] Taksim Meydanı + İstiklal Caddesi başı. Granit meydan; Cumhuriyet Anıtı (~11 m: basamaklı kaide, iki yüzü kabartmalı
// kemerli taş gövde, iki yüzde bronz figür grupları, çevresinde alçak çit ve çiçeklik); doğuda AKM (cam cepheli uzun kutu,
// gece yanar); kuzeybatıda Taksim Camii (kubbe + iki minare); kuzeyde Gezi Parkı ağaçları; bayrak direği; güneybatı
// köşesinde nostaljik tramvay durağı: İstiklal'e uzanan ray çifti, kırmızı-krem tramvay arabası, durak saçağı.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { flagTexture, signTexture } from '../../core/textures.js';
import { nightGlowMaterial } from '../shaders.js';
import { M, SM, MM, WIN, add, archGeo, place } from './common.js';

export function buildTaksim(g, cols, b, landmarkDoors, landmarkTrees, mosque) {
  const { x0, x1, z0, z1, cx, cz } = b, W = x1 - x0, D = z1 - z0;
  add(g, new THREE.BoxGeometry(W, 0.12, D), SM('taksimFloor', '#b3aa9a', 0.05), cx, 0.06, cz, false);
  // ---- Cumhuriyet Anıtı ----
  const mx = cx + 4, mz = cz + 6, st = SM('taksimMon', '#bfb3a2', 0.5), bronze = M('bronze', { color: 0x5b4a32, metalness: 0.75, roughness: 0.45 });
  add(g, new THREE.BoxGeometry(14, 0.5, 10), st, mx, 0.25, mz);
  add(g, new THREE.BoxGeometry(11, 0.6, 7.5), st, mx, 0.8, mz);
  for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(2.6, 9.5, 4.2), st, mx + s * 2.9, 5.85, mz); // kemer ayakları
  add(g, new THREE.BoxGeometry(8.4, 2.2, 4.2), st, mx, 9.5, mz); // üst kütle
  add(g, new THREE.BoxGeometry(8.8, 0.5, 4.6), st, mx, 10.85, mz);
  add(g, new THREE.TorusGeometry(1.6, 0.3, 6, 12, Math.PI), st, mx, 6.9, mz + 2.15, false);
  add(g, new THREE.TorusGeometry(1.6, 0.3, 6, 12, Math.PI), st, mx, 6.9, mz - 2.15, false);
  // bronz figür grupları (iki yüz): gövde + baş kapsülleri
  const fig = [];
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const fx = mx - 3.2 + i * 1.6, fh = 2.2 + (i === 2 ? 0.6 : 0), fz = mz + s * 2.6;
    fig.push(new THREE.CylinderGeometry(0.32, 0.4, fh, 8).translate(fx, 1.1 + fh / 2, fz).toNonIndexed());
    fig.push(new THREE.SphereGeometry(0.24, 8, 6).translate(fx, 1.1 + fh + 0.25, fz).toNonIndexed());
  }
  fig.forEach((q) => q.deleteAttribute('uv'));
  add(g, mergeGeometries(fig), bronze, 0, 0, 0);
  cols.add(mx - 5.5, mz - 3.75, mx + 5.5, mz + 3.75, 0, 11, 'monument');
  // çiçeklik çemberi (alçak taş + çiçek)
  add(g, new THREE.TorusGeometry(10, 0.35, 4, 40).rotateX(Math.PI / 2), st, mx, 0.35, mz, false);
  // ---- bayrak ----
  add(g, new THREE.CylinderGeometry(0.15, 0.2, 24, 8), M('pole', { color: 0xdddddd, metalness: 0.7 }), mx - 14, 12, mz - 10);
  const flag = add(g, new THREE.PlaneGeometry(9, 6), M('flag', { map: flagTexture(), side: THREE.DoubleSide }), mx - 9.4, 20.5, mz - 10, false);
  flag.userData.flag = true; g.userData.flag = flag;
  cols.add(mx - 14.2, mz - 10.2, mx - 13.8, mz - 9.8, 0, 24, 'pole');
  // ---- AKM (doğu kenarı) ----
  const ad = 12, aL = D * 0.7, ax = x1 - 1 - ad / 2;
  add(g, new THREE.BoxGeometry(ad, 14, aL), M('akm', { color: 0x2b2b2b, roughness: 0.4, metalness: 0.4 }), ax, 7, cz - 4);
  add(g, new THREE.BoxGeometry(0.2, 10, aL * 0.98), nightGlowMaterial(0x223344, 0xffd8a0, 0.9), ax - ad / 2 - 0.1, 7, cz - 4, false);
  add(g, new THREE.BoxGeometry(ad + 3, 0.5, aL + 2), M('akmRoof', { color: 0xc8ccd0, roughness: 0.5, metalness: 0.5 }), ax, 14.2, cz - 4);
  cols.add(ax - ad / 2, cz - 4 - aL / 2, ax + ad / 2, cz - 4 + aL / 2, 0, 14.5, 'akm');
  // ---- Taksim Camii (kuzeybatı) ----
  mosque(g, cols, x0 + 15, z0 + 15, 20, {
    wall: SM('tkMosque', '#e9e2d4', 0.4), drumN: 16, minarets: [[0.62, 0.62, 2], [-0.62, 0.62, 2]], doorSide: 1, semi: [[0, -1]], name: 'Taksim Camii', minaretH: 34, minaretR: 0.75,
  });
  // ---- Gezi Parkı ağaçları (kuzey kenar, cami ile AKM arası) ----
  for (let x = x0 + 32; x < ax - 9; x += 7) for (const z of [z0 + 4, z0 + 11, z0 + 18]) landmarkTrees.push(['plane', x + ((z * 3) % 2), z, 1.05]);
  // ---- nostaljik tramvay: güney kenarında ray, durak, araba ----
  const tz = z1 - 5, rx0 = x0 + 1, rx1 = cx + 6;
  const railM = M('tramRail', { color: 0x6c6c6c, metalness: 0.8, roughness: 0.35 });
  for (const o of [-0.5, 0.5]) add(g, new THREE.BoxGeometry(rx1 - rx0, 0.06, 0.1), railM, (rx0 + rx1) / 2, 0.15, tz + o, false);
  const tx = x0 + 14, red = M('tramRed', { color: 0x9e1d1d, roughness: 0.45, metalness: 0.2 }), cream = M('tramCream', { color: 0xefe2c0, roughness: 0.5 });
  add(g, new THREE.BoxGeometry(9.5, 1.3, 2.3), red, tx, 1.05, tz);
  add(g, new THREE.BoxGeometry(9.5, 1.2, 2.3), cream, tx, 2.3, tz);
  add(g, new THREE.BoxGeometry(9.9, 0.25, 2.5), red, tx, 3.0, tz);
  add(g, new THREE.BoxGeometry(6, 0.35, 1.6), cream, tx, 3.3, tz);
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.95, 0.9, 0.06), WIN(), tx - 3.9 + i * 1.3, 2.3, tz + s * 1.17, false);
  add(g, new THREE.CylinderGeometry(0.03, 0.03, 3.2, 4).rotateZ(-0.9), M('tramPole', { color: 0x222222, metalness: 0.6 }), tx + 1.5, 4.4, tz, false); // troley kolu
  for (const s of [-3, 3]) add(g, new THREE.CylinderGeometry(0.4, 0.4, 2.2, 10).rotateX(Math.PI / 2), M('tramWheel', { color: 0x1a1a1a, metalness: 0.5 }), tx + s, 0.45, tz, false);
  cols.add(tx - 4.8, tz - 1.2, tx + 4.8, tz + 1.2, 0, 3.4, 'tram');
  // durak saçağı + tabela
  add(g, new THREE.BoxGeometry(10, 0.2, 2.8), M('tramShelter', { color: 0x3a4a3a, metalness: 0.4, roughness: 0.5 }), tx, 3.2, tz - 3.2);
  for (const s of [-4.6, 4.6]) { add(g, new THREE.CylinderGeometry(0.08, 0.08, 3.2, 6), railM, tx + s, 1.6, tz - 4.2); cols.add(tx + s - 0.15, tz - 4.35, tx + s + 0.15, tz - 4.05, 0, 3.2, 'tram'); }
  const sg = add(g, new THREE.PlaneGeometry(4, 0.7), M('tramSign', { map: signTexture('İSTİKLAL · TÜNEL', '#7a1414', '#f3e6c2', 512, 96) }), tx, 3.75, tz - 3.2, false);
  void sg; void place; void archGeo; void MM;
}
