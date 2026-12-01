// [Ş4] İstiklal Caddesi: yaya caddesi (araç grafiğinde yok, map.js makeIstiklal), taş döşeme, nostaljik tramvay (rayda
// Taksim ↔ Tünel gidip gelir, önünde biri varsa durur bekler, çarpışma kutusu taşınır), giriş/kavşak babaları (araç
// giremez; tramvay aralığı açık), Tünel istasyonu girişi (güney ucu), dükkân tabelaları ve tenteler, kalabalık yaya.
import * as THREE from 'three';
import { GeoBuilder } from './instancer.js';
import { ISTIKLAL as I, SIDEWALK } from './map.js';
import { SHAPE_OBB } from './physics.js';
import { SHOP_SIGNS } from './buildings.js';
import { BAR_NAMES } from './s4_signs.js';

const RED = 0x9e1d1d, CREAM = 0xefe2c0, DARK = 0x1c1c1c, BRASS = 0xb08a3c, STONE = 0xcfc4ae;
const TRAM = { len: 9.6, wid: 2.3, speed: 4.2, dwell: 9, accel: 0.9 };
const AWN = [0x7a1f1f, 0x1f4a2a, 0x2a3a6a, 0x6a4a1f, 0x3a3a3a, 0x7a1f4a];

function tramGeometry() {
  const g = new GeoBuilder(), L = TRAM.len, W = TRAM.wid;
  g.box(W, 1.3, L, { y: 0.4, color: RED, rough: 0.45, metal: 0.2 });
  g.box(W, 1.2, L, { y: 1.7, color: CREAM, rough: 0.5 });
  g.box(W + 0.2, 0.25, L + 0.4, { y: 2.9, color: RED, rough: 0.45 });
  g.box(1.6, 0.35, L - 3.6, { y: 3.15, color: CREAM, rough: 0.5 });
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) g.box(0.06, 0.9, 0.95, { x: s * (W / 2 + 0.01), y: 1.85, z: -3.9 + i * 1.3, color: 0x2a3440, rough: 0.1, metal: 0.4 });
  for (const s of [-1, 1]) { g.box(W * 0.8, 0.9, 0.06, { y: 1.85, z: s * (L / 2 + 0.01), color: 0x2a3440, rough: 0.1, metal: 0.4 }); g.box(0.5, 0.25, 0.1, { y: 1.0, z: s * (L / 2 + 0.03), color: 0xfff0c0, emis: 1.2 }); }
  for (const s of [-3, 3]) g.cyl(0.42, 0.42, 0.3, 10, { rz: Math.PI / 2, z: s, y: 0.42, color: DARK, metal: 0.5 });
  g.cyl(0.03, 0.03, 3.4, 4, { rx: -0.75, y: 3.2, z: 0.8, color: DARK, metal: 0.6 }); // troley kolu
  return g.build();
}

export function buildIstiklal(city) {
  if (!I.ok) return null;
  const cols = city.physics.city, gb = new GeoBuilder();
  const X = I.x, hw = I.w / 2, Z0 = I.z0, Z1 = I.z1;
  const crossHW = 5.5; // ara sokak yarı genişliği (kavşak)
  // ---- raylar: kavşak dahil boydan boya; tramvay ekseni caddenin ortası ----
  const r0 = Z0 + 6, r1 = Z1 - 13;
  for (const o of [-0.72, 0.72]) {
    gb.box(0.09, 0.05, r1 - r0, { x: X + o, z: (r0 + r1) / 2, y: 0.0, color: 0x8a8c90, rough: 0.3, metal: 0.85 });
    gb.box(0.2, 0.012, r1 - r0, { x: X + o, z: (r0 + r1) / 2, y: 0.0, color: 0x3a3a38, rough: 0.9 });
  }
  // babalar: iki uçta ve her kavşağın iki yanında; tramvay şeridindeki iki baba gömülür (tramvay yaklaşınca iner, geçince kalkar)
  const pop = [];
  const post = (x, z) => {
    gb.cyl(0.11, 0.13, 0.95, 8, { x, z, color: DARK, metal: 0.4, rough: 0.5 });
    gb.cyl(0.13, 0.13, 0.08, 8, { x, z, y: 0.72, color: BRASS, metal: 0.8, rough: 0.3 });
    cols.addCircle(x, z, 0.14, 0, 0.95, 'bollard');
  };
  // zin: caddenin içi hangi yönde (+1: z büyür). [SON3] Sıra yalnız taşıt yolunu kapatıyordu; kavşak köşesindeki kaldırım karesi
  // (taşıt yolu kenarı ile bina köşesi arası, 3,2 × 2,6 m) açıktı: trafikte yana itilen araç kaldırımdan babaların yanından
  // caddeye giriyordu (s4 testi carZ −279). Sıra kaldırımı da keser, bina hattında köşeye dek döner (yaya aralığı ~1,2 m).
  const bollardRow = (z, zin) => {
    for (let x = X - hw + 0.4; x <= X + hw - 0.3; x += 1.45) {
      if (Math.abs(x - X) < 1.2) { pop.push({ x, z, b: cols.addCircle(x, z, 0.14, 0, 0.95, 'bollard') }); continue; }
      post(x, z);
    }
    for (const s of [-1, 1]) {
      for (let o = hw + 0.75; o < hw + SIDEWALK - 0.2; o += 1.45) post(X + s * o, z);
      for (let k = 1; k <= 2; k++) post(X + s * (hw + SIDEWALK - 0.35), z + zin * k * (SIDEWALK - 0.6) / 2);
    }
  };
  bollardRow(Z0 + crossHW + 0.6, 1);
  for (const zc of I.cross) { bollardRow(zc - crossHW - 0.6, -1); bollardRow(zc + crossHW + 0.6, 1); }
  bollardRow(Z1 - crossHW - 0.6, -1);
  // ---- Tünel istasyonu girişi (güney ucu, cadde üstünde; iki yanı yayaya açık) ----
  {
    const tz = Z1 - crossHW - 6.5, w = 5.6, d = 6, h = 4.6;
    gb.box(w, h, d, { x: X, z: tz, color: STONE, rough: 0.7 });
    gb.box(w + 0.6, 0.5, d + 0.6, { x: X, z: tz, y: h, color: 0xb8ab92, rough: 0.6 });
    gb.box(w * 0.5, 0.9, d * 0.5, { x: X, z: tz, y: h + 0.5, color: 0x6f7a6c, rough: 0.5, metal: 0.3 }); // bakır çatı feneri
    gb.box(2.2, 2.8, 0.1, { x: X, z: tz - d / 2 - 0.04, color: 0x161a1f, rough: 0.2 }); // kapı (kuzey yüzü: tramvay ucu)
    for (const s of [-1, 1]) gb.box(0.1, 1.6, 1.2, { x: X + s * (w / 2 + 0.04), z: tz, y: 1.4, color: 0x2a3440, rough: 0.1, metal: 0.4 });
    cols.add(X - w / 2, tz - d / 2, X + w / 2, tz + d / 2, 0, h + 1.4, 'tunel');
    city.addSign('sp:tunel', X, 3.5, tz - d / 2 - 0.08, Math.PI, 4.2, 0.8);
    I.tunel = { x: X, z: tz - d / 2 - 1.5 };
  }
  // ---- dükkân cepheleri: tabela + tente (cadde tarafı, zemin kat) ----
  let si = 0;
  for (const f of I.faces) {
    const b = f.b, len = b.z1 - b.z0; if (len < 6) continue;
    const nx = -f.side, fx = f.x + nx * 0.06, ry = nx > 0 ? Math.PI / 2 : -Math.PI / 2;
    for (let z = b.z0 + 4; z < b.z1 - 3; z += 9) {
      const k = (b.id * 31 + si++) % 997;
      const key = b.type !== 'apartment' ? null : 'shop:' + SHOP_SIGNS[k % SHOP_SIGNS.length];
      if (key) city.addSign(key, fx + nx * 0.02, 3.35, z, ry, 3.6, 0.7);
      gb.box(1.3, 0.08, 4.2, { x: fx + nx * 0.65, z, y: 2.75, rx: 0, rz: nx * 0.32, color: AWN[k % AWN.length], rough: 0.8 });
      gb.box(0.05, 2.4, 3.6, { x: fx + nx * 0.02, z, y: 0.2, color: 0x2a3440, rough: 0.1, metal: 0.4 }); // vitrin
    }
  }
  // gömülü babalar: tek ağ, her biri ayrı örnek (y ile iner/kalkar)
  const pg = new GeoBuilder(); pg.cyl(0.11, 0.13, 0.95, 8, { color: DARK, metal: 0.4, rough: 0.5 }); pg.cyl(0.135, 0.135, 0.1, 8, { y: 0.72, color: 0xd03020, emis: 0.6 });
  const popMesh = new THREE.InstancedMesh(pg.build(), city.propsMat2, Math.max(1, pop.length)); popMesh.frustumCulled = false; city.group.add(popMesh);
  const stat = new THREE.Mesh(gb.build(), city.propsMat2); stat.receiveShadow = true; stat.castShadow = city.quality !== 'low'; city.group.add(stat);
  // ---- tramvay ----
  const tm = new THREE.Mesh(tramGeometry(), city.propsMat); tm.castShadow = city.quality !== 'low'; city.group.add(tm);
  const zA = r0 + TRAM.len / 2 + 1, zB = r1 - TRAM.len / 2 - 1;
  const box = { shape: SHAPE_OBB, x0: X - 2, z0: r0 - 2, x1: X + 2, z1: r1 + 2, y0: 0, y1: 3.2, tag: 'tram', s: 0, rs: 0, cx: X, cz: zA, hx: TRAM.wid / 2, hz: TRAM.len / 2, ca: 1, sa: 0, noClimb: true, moving: true };
  cols._insert(box);
  const tram = { m: tm, z: zA, v: 0, dir: 1, dwell: 4, wait: 0, zA, zB, box };
  const crowd = [];
  const S = { tram, crowd, pop, popMesh, spawnT: 0, update: (dt, g) => update(S, dt, g), stats: { faces: I.faces.length, bollards: 0 } };
  place(tram);
  city.istiklal = S;
  return S;
}

function place(T) {
  T.m.position.set(I.x, 0, T.z); T.m.rotation.y = T.dir > 0 ? 0 : Math.PI;
  const b = T.box; b.cz = T.z; b.z0 = T.z - TRAM.len / 2; b.z1 = T.z + TRAM.len / 2; b.x0 = I.x - TRAM.wid / 2; b.x1 = I.x + TRAM.wid / 2;
}
// Tramvayın önünde (gidiş yönünde 2–14 m, ray ekseninden 1,9 m içinde) biri ya da bir araç var mı?
// Yayalar rayı boşaltır: tramvayın önündeki yaya yana adım atar (yakın yan kaldırıma doğru); tramvay yalnız çok yakındaki
// (≤ 4 m) yaya, oyuncu ya da araç için durur.
function blocked(T, g, dt) {
  const fz = T.z + T.dir * TRAM.len / 2;
  const test = (p) => { const a = (p.z - fz) * T.dir; return a > -0.5 && a < 12 && Math.abs(p.x - I.x) < 1.7 && p.y < 3; };
  const pl = g.player; if (pl && !pl.vehicle && test(pl.pos)) { T.blocker = 'player'; return true; }
  const vl = g.vehicles && g.vehicles.list; if (vl) for (let i = 0; i < vl.length; i++) if (!vl[i].destroyed && test(vl[i].pos)) { T.blocker = 'veh:' + vl[i].type; return true; }
  const nl = g.npcs && g.npcs.list;
  if (nl) for (let i = 0; i < nl.length; i++) {
    const n = nl[i]; if (n.dead || n.vehicle || !test(n.pos)) continue;
    const a = (n.pos.z - fz) * T.dir;
    if (n.kind === 'civilian' && n.state !== 'flee' && !n.mission) { n.pos.x += (n.pos.x >= I.x ? 1 : -1) * 2.2 * dt; if (a > 4) continue; } // yana çekil
    T.blocker = 'npc:' + n.kind + ':' + n.state; return true;
  }
  T.blocker = null; return false;
}
const CROWD_MAX = 16;
const _m4 = new THREE.Matrix4();
function update(S, dt, g) {
  const T = S.tram;
  if (T.dwell > 0) { T.dwell -= dt; T.v = 0; }
  else {
    const goal = T.dir > 0 ? T.zB : T.zA, left = (goal - T.z) * T.dir;
    const blk = g && blocked(T, g, dt);
    T.wait = blk ? T.wait + dt : 0;
    const vMax = blk ? 0 : Math.min(TRAM.speed, Math.sqrt(Math.max(0, 2 * TRAM.accel * left)));
    T.v = vMax < T.v ? Math.max(vMax, T.v - 2.5 * dt) : Math.min(vMax, T.v + TRAM.accel * dt);
    T.z += T.dir * T.v * dt;
    if (left < 0.05 && !blk) { T.z = goal; T.dir = -T.dir; T.dwell = TRAM.dwell; T.v = 0; }
  }
  place(T);
  // gömülü babalar: tramvay 14 m'ye gelince iner (0,9 m/sn), uzaklaşınca kalkar; inikken çarpışma yok
  for (let i = 0; i < S.pop.length; i++) {
    const q = S.pop[i], near = Math.abs(q.z - T.z) < TRAM.len / 2 + 14;
    q.h = Math.max(0, Math.min(1, (q.h ?? 1) + (near ? -1.2 : 0.9) * dt));
    q.b.y1 = q.h > 0.3 ? 0.95 * q.h : 0;
    _m4.makeTranslation(q.x, -0.95 * (1 - q.h), q.z); S.popMesh.setMatrixAt(i, _m4);
  }
  S.popMesh.instanceMatrix.needsUpdate = true;
  if (!g || !g.npcs || !g.player) return;
  // ---- kalabalık: oyuncu yakındayken caddede yürüyen yayalar (iki uç arasında devriye gibi gidip gelir) ----
  const p = g.player.pos, near = Math.abs(p.x - I.x) < 160 && p.z > I.z0 - 140 && p.z < I.z1 + 140;
  for (let i = S.crowd.length - 1; i >= 0; i--) { const n = S.crowd[i]; if (n.dead || n.removeMe || !g.npcs.list.includes(n)) S.crowd.splice(i, 1); }
  S.spawnT -= dt;
  if (!near || S.spawnT > 0 || S.crowd.length >= CROWD_MAX || g.player.inInterior) return;
  S.spawnT = 0.6;
  const sd = Math.random() < 0.5 ? -1 : 1, lane = () => I.x + sd * (2.5 + Math.random() * (I.w / 2 - 2.3)); // kişi kendi yanında yürür
  let z = I.z0 + 8 + Math.random() * (I.z1 - I.z0 - 16);
  if (Math.abs(z - p.z) < 25 && Math.abs(lane() - p.x) < 25) z = z < p.z ? Math.max(I.z0 + 8, z - 30) : Math.min(I.z1 - 16, z + 30); // gözün önünde belirmesin
  const x = lane();
  const n = g.npcs.add('civilian', x, z, null, { state: 'patrol' });
  if (!n) return;
  const zb = Math.random() < 0.5 ? I.z0 + 9 : I.z1 - 17;
  n.patrol = [{ x: lane(), z: zb }, { x: lane(), z: zb === I.z0 + 9 ? I.z1 - 17 : I.z0 + 9 }];
  n.patrolIdx = 0; n.waitT = 0;
  S.crowd.push(n);
}
