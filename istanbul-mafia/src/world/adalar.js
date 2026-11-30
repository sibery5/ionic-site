// [Ş4] Adalar: Büyükada ve Heybeliada (Marmara'da, harita içi; ölçek küçük). Ada gövdesi (çimenli üst, kayalık kıyı),
// kuzeyde taş rıhtım (vapur iskelesi ships.js PIERS'te), rıhtımdan halka yaya yoluna çıkan yol (araç yok, fayton yok),
// köşkler (map.js addAdalar → bina sistemi çizer), çam/servi ağaçları, fenerler, banklar ve yürüyen ada halkı.
import * as THREE from 'three';
import { GeoBuilder } from './instancer.js';
import { ADALAR, onAda } from './map.js';
import { RNG } from '../core/util.js';

const GRASS = 0x6f8a4a, ROCK = 0x8f8676, PATH = 0xcbbd9f, QUAY = 0xa49a88;
export function buildAdalar(city) {
  const gb = new GeoBuilder(), cols = city.physics.city, P = city.props, rng = new RNG(1923);
  const benches = city.benches || (city.benches = []);
  const stats = { trees: 0, lamps: 0, kosks: 0 };
  for (const a of ADALAR) {
    // gövde: üst (y 0) + kıyı kayası (y 0 → −6, dışa açılır)
    gb.add(new THREE.CylinderGeometry(1, 1, 0.3, 48), { x: a.x, z: a.z, y: -0.15, sx: a.rx, sz: a.rz, color: GRASS, rough: 0.95 });
    gb.add(new THREE.CylinderGeometry(1, 1.22, 6, 48, 1, true), { x: a.x, z: a.z, y: -3.0, sx: a.rx, sz: a.rz, color: ROCK, rough: 0.9 });
    const q = a.quay;
    gb.box(q.x1 - q.x0, 6.2, q.z1 - q.z0, { x: (q.x0 + q.x1) / 2, z: (q.z0 + q.z1) / 2, y: -6.0, color: QUAY, rough: 0.8 });
    // yollar (yalnız görüntü: ada üstü yürünebilir): halka + rıhtım bağlantısı
    const ring = 0.8, N = 40;
    for (let i = 0; i < N; i++) {
      const t0 = (i / N) * Math.PI * 2, t1 = ((i + 1) / N) * Math.PI * 2;
      const x0 = a.x + Math.cos(t0) * a.rx * ring, z0 = a.z + Math.sin(t0) * a.rz * ring, x1 = a.x + Math.cos(t1) * a.rx * ring, z1 = a.z + Math.sin(t1) * a.rz * ring;
      const L = Math.hypot(x1 - x0, z1 - z0) + 0.4;
      gb.box(3, 0.04, L, { x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: 0.0, ry: Math.atan2(x1 - x0, z1 - z0), color: PATH, rough: 0.9 });
    }
    const zr = a.z - a.rz * ring;
    gb.box(4, 0.04, zr - q.z0, { x: a.x, z: (q.z0 + zr) / 2, y: 0.0, color: PATH, rough: 0.9 });
    // fenerler + banklar halka boyunca
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * Math.PI * 2 + 0.2, x = a.x + Math.cos(t) * (a.rx * ring + 2.2), z = a.z + Math.sin(t) * (a.rz * ring + 2.2);
      if (!freeAt(a, x, z, 2)) continue;
      P.lampClassic.addTRS(x, 0, z, 0); cols.addCircle(x, z, 0.25, 0, 4.9, 'lamp'); city.addLight(x, 4.75, z, 0xffc27a, 0.75, true, 0.02); stats.lamps++;
      if (i % 2) { const rot = Math.atan2(a.x - x, a.z - z) + Math.PI, bx = x + Math.sin(t) * 1.4, bz = z - Math.cos(t) * 1.4; P.bench.addTRS(bx, 0, bz, rot); cols.breakable(cols.addLocal(bx, bz, rot, 0, -0.04, 1.8, 0.56, 0, 0.9, 'bench'), 'bench', 70, P.bench, bx, 0, bz, rot); benches.push([bx, bz, rot, 0, 'ada']); }
    }
    // ağaçlar: çam (ağırlıklı) ve servi; köşk, yol ve rıhtımdan uzak
    const nT = Math.round(a.rx * a.rz / 95);
    for (let i = 0, tries = 0; i < nT && tries < nT * 12; tries++) {
      const t = rng.float(0, Math.PI * 2), r = Math.sqrt(rng.float(0.02, 0.88));
      const x = a.x + Math.cos(t) * a.rx * r, z = a.z + Math.sin(t) * a.rz * r;
      if (Math.abs(r - ring) < 0.07 || !freeAt(a, x, z, 3)) continue;
      city.addTree(rng.chance(0.7) ? 'pine' : 'cypress', x, z, rng.float(0.8, 1.25), 0.02); i++; stats.trees++;
    }
    // iskele binası: küçük saat kuleli bekleme salonu (rıhtımın kara ucu)
    const ix = a.x + 13, iz = q.z1 - 1.5;
    gb.box(7, 4, 5, { x: ix, z: iz, color: 0xe9e2d0, rough: 0.7 }); gb.box(7.6, 0.4, 5.6, { x: ix, z: iz, y: 4, color: 0x8a3a2a, rough: 0.7 });
    gb.box(1.6, 3, 1.6, { x: ix, z: iz, y: 4.4, color: 0xe9e2d0, rough: 0.7 }); gb.box(1.0, 0.05, 1.0, { x: ix, z: iz - 0.82, y: 6.0, rx: Math.PI / 2, color: 0xf4f0e0, emis: 0.5 });
    cols.add(ix - 3.5, iz - 2.5, ix + 3.5, iz + 2.5, 0, 7.4, 'zoneBuilding');
    stats.kosks += a.kosks ? a.kosks.length : 0;
  }
  const mesh = new THREE.Mesh(gb.build(), city.propsMat2); mesh.receiveShadow = true; mesh.castShadow = city.quality !== 'low'; city.group.add(mesh);
  const S = { stats, crowd: [], spawnT: 0, update: (dt, g) => update(S, dt, g) };
  city.adalar = S;
  return S;
}
function freeAt(a, x, z, m) {
  if (!onAda(x, z)) return false;
  const dx = (x - a.x) / a.rx, dz = (z - a.z) / a.rz; if (dx * dx + dz * dz > 0.86) return false;
  const q = a.quay; if (x > q.x0 - m && x < q.x1 + m && z < a.z - a.rz * 0.8 + m) return false;
  if (Math.abs(x - a.x) < 2 + m && z < a.z - a.rz * 0.6) return false; // rıhtım yolu
  for (const b of a.kosks || []) if (x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m) return false;
  return true;
}
// ada halkı: oyuncu adaya yakınken halka yolda yürüyen birkaç kişi
function update(S, dt, g) {
  if (!g || !g.npcs || !g.player) return;
  const p = g.player.pos;
  for (let i = S.crowd.length - 1; i >= 0; i--) { const n = S.crowd[i]; if (n.dead || n.removeMe || !g.npcs.list.includes(n)) S.crowd.splice(i, 1); }
  S.spawnT -= dt; if (S.spawnT > 0 || g.player.inInterior) return;
  S.spawnT = 1.0;
  for (const a of ADALAR) {
    if (Math.hypot(p.x - a.x, p.z - a.z) > a.rx + 130) continue;
    if (S.crowd.filter((n) => n.ada === a.id).length >= Math.round(a.rx / 10)) continue;
    const t = Math.random() * Math.PI * 2, R = 0.8, pt = (u) => ({ x: a.x + Math.cos(u) * a.rx * R, z: a.z + Math.sin(u) * a.rz * R });
    const s0 = pt(t); if (Math.hypot(s0.x - p.x, s0.z - p.z) < 20) continue;
    const n = g.npcs.add('civilian', s0.x, s0.z, null, { state: 'patrol' }); if (!n) continue;
    const dir = Math.random() < 0.5 ? 1 : -1; n.patrol = []; for (let k = 1; k <= 8; k++) n.patrol.push(pt(t + dir * k * Math.PI / 4));
    n.patrolIdx = 0; n.waitT = 0; n.ada = a.id; S.crowd.push(n);
  }
}
