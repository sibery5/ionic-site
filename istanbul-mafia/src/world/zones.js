// Havalimanı (pist, apron, hangarlar, terminal, kule, helipadlar), Bebek Marina (iskeleler, yat yerleri, kulüp)
// ve Boğaz kıyısındaki satılık yalı/villa parselleri (bahçe duvarı, havuz, palmiyeler).
import * as THREE from 'three';
import { AIRPORT as AP, MARINA as MR, VILLAS, WATER_Y } from './map.js';
import { GeoBuilder } from './instancer.js';
import { buildAirportWorld } from './airport.js'; // [şehir] Ş3

export const ZONE_PROP_DEFS = {
  ctower: () => {
    const g = new GeoBuilder();
    g.cyl(2.2, 2.8, 26, 14, { color: 0xe8e8e4, rough: 0.6 });
    g.cyl(4.2, 3.4, 4.0, 10, { y: 26, color: 0x1c2a34, rough: 0.05, metal: 0.6, emis: 0.2 });
    g.cyl(4.6, 4.6, 0.6, 10, { y: 30, color: 0xdddddd });
    g.cyl(0.08, 0.08, 6, 5, { y: 30.6, color: 0xcc2222, emis: 1.5 });
    return g.build();
  },
  windsock: () => {
    const g = new GeoBuilder();
    g.cyl(0.06, 0.08, 6, 6, { color: 0xdddddd, metal: 0.6 });
    const s = new THREE.CylinderGeometry(0.25, 0.45, 2.4, 10, 1, true); s.rotateZ(Math.PI / 2); s.translate(1.3, 0, 0);
    g.add(s, { y: 5.8, color: 0xff6a00, wind: 0.6, rough: 0.8 });
    return g.build();
  },
  rlight: () => new GeoBuilder().cyl(0.08, 0.1, 0.35, 6, { color: 0x666666, metal: 0.6 }).sphere(0.1, { y: 0.4, color: 0xffe8a0, emis: 3 }, 6, 4).build(),
  helipad: () => new GeoBuilder().add(new THREE.CircleGeometry(10, 32), { rx: -Math.PI / 2, y: 0.03, uv: 'helipad', rough: 0.7 }).build(),
  rwyNum: () => new GeoBuilder().add(new THREE.PlaneGeometry(14, 14), { rx: -Math.PI / 2, y: 0.02, uv: 'rwy36', rough: 0.6 }).build(),
  rwyNum2: () => new GeoBuilder().add(new THREE.PlaneGeometry(14, 14), { rx: -Math.PI / 2, y: 0.02, uv: 'rwy18', rough: 0.6 }).build(),
  yacht: () => {
    const g = new GeoBuilder();
    const hull = new THREE.CylinderGeometry(2.3, 1.4, 14, 12, 1, false); hull.rotateX(Math.PI / 2); hull.scale(1, 0.55, 1);
    const p = hull.attributes.position;
    for (let i = 0; i < p.count; i++) { const z = p.getZ(i); if (z > 4) { const k = 1 - (z - 4) / 3.2; p.setX(i, p.getX(i) * Math.max(0.05, k)); } }
    hull.computeVertexNormals();
    g.add(hull, { y: 0.9, color: 0xf4f4f0, rough: 0.25, metal: 0.1 });
    g.box(3.6, 0.15, 13, { y: 1.65, z: -0.6, uv: 'wood', rough: 0.6 });
    g.box(3.0, 1.4, 6, { y: 1.8, z: -1.5, color: 0xfafafa, rough: 0.3 });
    g.box(3.05, 0.6, 5.6, { y: 2.3, z: -1.5, color: 0x101820, rough: 0.05, metal: 0.6 });
    g.box(2.6, 1.0, 3.2, { y: 3.2, z: -2.0, color: 0xfafafa, rough: 0.3 });
    g.box(2.65, 0.45, 2.9, { y: 3.4, z: -2.0, color: 0x101820, rough: 0.05, metal: 0.6 });
    g.cyl(0.06, 0.06, 3, 5, { y: 4.2, z: -2.6, color: 0xdddddd, metal: 0.7 });
    g.box(3.7, 0.12, 0.12, { y: 1.1, z: 6.0, color: 0x1d3d6e });
    return g.build();
  },
  cleat: () => new GeoBuilder().cyl(0.12, 0.16, 0.45, 8, { color: 0x2a2a2a, metal: 0.6, rough: 0.4 }).build(),
  piling: () => new GeoBuilder().cyl(0.18, 0.18, 6.0, 7, { y: -5.5, uv: 'wood', rough: 0.9 }).build(),
  pool: () => new GeoBuilder().box(1, 0.4, 1, { color: 0xdcd6cc, rough: 0.6 }).box(0.9, 0.05, 0.9, { y: 0.33, color: 0x2aa0c8, rough: 0.03, emis: 0.15 }).build(),
  wallStone: () => new GeoBuilder().box(1, 1, 1, { color: 0xd6cdb8, rough: 0.85 }).box(1.04, 0.1, 1.15, { y: 1.0, color: 0xb8ae98 }).build(),
};
export const ZONE_PROP_OPTS = {
  ctower: { radius: 1200, shadow: true }, windsock: { radius: 300 }, rlight: { radius: 600 }, helipad: { radius: 700 }, rwyNum: { radius: 900 }, rwyNum2: { radius: 900 },
  yacht: { radius: 600, shadow: true }, cleat: { radius: 120 }, piling: { radius: 300 }, pool: { radius: 400 }, wallStone: { radius: 450, shadow: true },
};

export { paintAirport } from './airport.js'; // [şehir] Ş3
export function paintVillas(paint) {
  for (const v of VILLAS) {
    const p = v.plot;
    paint.rect(p.x0, p.z0, p.x1, p.z1, [0, 0, 255, 0]);
    const x0 = Math.min(v.gate.x, v.door.x), x1 = Math.max(v.gate.x, v.door.x);
    paint.rect(x0, v.z - 1.6, x1, v.z + 1.6, [0, 255, 0, 0]);
    paint.rect(v.pool.x - v.pool.w / 2 - 2, v.pool.z - v.pool.d / 2 - 2, v.pool.x + v.pool.w / 2 + 2, v.pool.z + v.pool.d / 2 + 2, [0, 255, 0, 0]);
    paint.rect(v.garage.x - 3, v.garage.z - 4, v.garage.x + 3, v.garage.z + 4, [0, 255, 0, 0]);
  }
}

// [şehir] Ş3: havalimanı airport.js'e taşındı (iki pist, yürünebilir terminal, kule, körükler, yolcu uçakları)
export function buildAirport(city) { buildAirportWorld(city); P_barrier(city); }
function P_barrier(city) { city.props.barrier.addTRS(AP.x0, 0, -520, Math.PI / 2); addBarrier(city, AP.x0, -520, Math.PI / 2, 0); }

// Bariyer: sabit direk + kırılabilir kol (araç çarpınca kırılır, yayalar üstünden atlar)
export function addBarrier(city, x, z, rot, y = 0.15) {
  const cols = city.physics.city;
  const post = cols.addCircle(x, z, 0.22, 0, 1.05, 'barrierPost');
  const arm = cols.breakable(cols.addLocal(x, z, rot, 2.6, 0, 4.8, 0.14, 0, 1.0, 'barrier'), 'barrier', 15, city.props.barrier, x, y, z, rot);
  arm.brk.extra = [post];
}

export function buildMarina(city) {
  const P = city.props, cols = city.physics.city;
  const gb = new GeoBuilder();
  for (const p of MR.piers) gb.box(p.x1 - p.x0, 0.4, p.z1 - p.z0, { x: (p.x0 + p.x1) / 2, y: -0.4, z: (p.z0 + p.z1) / 2, uv: 'wood', rough: 0.8 });
  const mesh = new THREE.Mesh(gb.build(), city.propsMat); mesh.receiveShadow = true; city.group.add(mesh);
  // kazıklar, babalar, lambalar
  for (const p of MR.piers) {
    const horiz = p.x1 - p.x0 > p.z1 - p.z0;
    if (horiz) for (let x = p.x0 + 2; x < p.x1; x += 6) for (const z of [p.z0 + 0.2, p.z1 - 0.2]) { P.piling.addTRS(x, 0, z, 0); cols.addCircle(x, z, 0.19, -6, 0.5, 'piling'); P.cleat.addTRS(x + 3, 0, z, 0); }
    else for (let z = p.z0 + 2; z < p.z1; z += 6) for (const x of [p.x0 + 0.2, p.x1 - 0.2]) { P.piling.addTRS(x, 0, z, 0); cols.addCircle(x, z, 0.19, -6, 0.5, 'piling'); }
    if (horiz) { P.lampClassic.addTRS(p.x1 - 1.2, 0, (p.z0 + p.z1) / 2, 0); cols.addCircle(p.x1 - 1.2, (p.z0 + p.z1) / 2, 0.25, 0, 4.9, 'lamp'); city.addLight(p.x1 - 1.2, 4.75, (p.z0 + p.z1) / 2, 0xffc27a, 0.75); }
  }
  for (let z = MR.z0 + 8; z < MR.z1; z += 22) { P.lampClassic.addTRS(203, 0, z, 0); cols.addCircle(203, z, 0.25, 0, 4.9, 'lamp'); city.addLight(203, 4.75, z, 0xffc27a, 0.75); }
  // kulüp binası (beyaz villa üslubu, kıyıya bakar)
  city.addZoneBuilding(209, -577, 226, -563, 7.0, 5, '#f4f2ec', 3, 0);
  city.addSign('marina', 208.8, 5.6, -570, -Math.PI / 2, 9, 0.9);
  // dekor yatlar (bazı yerler dolu), diğerleri yat satın alma/doğma noktası
  // [deniz] dekor yatlar kaldırıldı: marinadaki bağlı yatlar artık binilebilir araçlar (ships_moored.js spawnMooredFleet)
  P.flagpole.addTRS(205, 0, -578, 0); cols.addCircle(205, -578, 0.12, 0, 9, 'pole');
}

export function buildVillas(city) {
  const P = city.props, cols = city.physics.city;
  for (const v of VILLAS) {
    const p = v.plot;
    const wall = (x0, z0, x1, z1) => {
      const w = Math.max(0.4, x1 - x0), d = Math.max(0.4, z1 - z0);
      P.wallStone.addTRS((x0 + x1) / 2, 0.15, (z0 + z1) / 2, 0, w, 1.9, d);
      cols.add(x0, z0, x1, z1, 0, 2.1, 'villaWall');
    };
    const t = 0.4, gx = v.gate.x, gz = v.z;
    // deniz tarafı duvarında kapı boşluğu
    const seaLeft = gx <= p.x0 + 1;
    const sx = seaLeft ? p.x0 : p.x1 - t;
    wall(sx, p.z0, sx + t, gz - 2.5); wall(sx, gz + 2.5, sx + t, p.z1);
    const ox = seaLeft ? p.x1 - t : p.x0;
    wall(ox, p.z0, ox + t, p.z1);
    wall(p.x0, p.z0, p.x1, p.z0 + t); wall(p.x0, p.z1 - t, p.x1, p.z1);
    for (const z of [gz - 2.7, gz + 2.7]) { P.gatepost.addTRS(sx + t / 2, 0.15, z, 0); cols.add(sx + t / 2 - 0.36, z - 0.36, sx + t / 2 + 0.36, z + 0.36, 0, 2.75, 'gatepost'); }
    city.addSign('villa', sx + (seaLeft ? -0.05 : t + 0.05), 1.3, gz - 4.2, seaLeft ? -Math.PI / 2 : Math.PI / 2, 2.2, 0.55);
    // havuz, ağaçlar, çit
    // [SON] havuz ev ile kara duvarı arasındaki şeride sığdırılır: dar parselde (Avrupa yakası x≈143 caddesi) havuz kara
    // duvarını aşıp kaldırıma ve 1,8 m caddeye taşıyordu (0,4 m'lik çarpışma kutusu: kenardaki araç/park yeri takılır).
    const bl = city.map && city.map.buildings[v.buildingId];
    if (bl) {
      const lo = seaLeft ? bl.x1 : p.x0 + t, hi = seaLeft ? p.x1 - t : bl.x0, room = hi - lo;
      const w = Math.max(2.5, Math.min(v.pool.w, room - 2));
      v.pool.w = w; v.pool.x = Math.min(Math.max(v.pool.x, lo + 1 + w / 2), hi - 1 - w / 2);
      v.poolNarrow = room < w + 7; // ağaçlar yanlara sığmaz: havuzun iki ucuna
    }
    P.pool.addTRS(v.pool.x, 0.15, v.pool.z, 0, v.pool.w, 1, v.pool.d);
    cols.add(v.pool.x - v.pool.w / 2, v.pool.z - v.pool.d / 2, v.pool.x + v.pool.w / 2, v.pool.z + v.pool.d / 2, 0, 0.4, 'pool');
    for (let i = 0; i < 4; i++) {
      if (v.poolNarrow) city.addTree(i % 2 ? 'palm' : 'cypress', v.pool.x + (i < 2 ? -1 : 1) * Math.min(1.2, v.pool.w / 2), v.pool.z + (i % 2 ? -1 : 1) * (v.pool.d / 2 + 1.6), 0.9 + i * 0.05);
      else city.addTree(i % 2 ? 'palm' : 'cypress', v.pool.x + (i < 2 ? -1 : 1) * (v.pool.w / 2 + 2.5), v.pool.z + (i % 2 ? -1 : 1) * (v.pool.d / 2 - 1), 0.9 + i * 0.05);
    }
    for (const z of [p.z0 + 3, p.z1 - 3]) city.addTree('pine', (p.x0 + p.x1) / 2, z, 0.9);
    city.addBed(v.x + (seaLeft ? -15 : 15) * 0, v.z + (v.z > (p.z0 + p.z1) / 2 ? -11 : 11), 6, 1.6, 0);
  }
}
