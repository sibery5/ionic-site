// [T] Rumeli Hisarı (1452): Boğaz'ın en dar yerinde, Bebek'in kuzeyinde yamaçta. Kalın mazgallı surlar, üç büyük kule
// (Saruca Paşa: kara yönünde en yüksek silindir; Halil Paşa: kuzeyde kıyıya yakın on iki köşeli; Zağanos Paşa: güneyde
// silindir), surlar üstünde küçük burçlar, denize bakan sur kapısı (içi yürünebilir). [YP] Avlu: çimen + kapıdan arnavut kaldırımı yol,
// kulelere toprak yollar, kuzeyde basamaklı açık hava tiyatrosu, kuzey surunun iç yüzünde sur yoluna çıkan taş merdiven, ağaçlar;
// üç büyük kulenin avluya bakan kapısından kule içine girilir (interiors.js castle_tower).
// Taş: kaba moloz (geometri UV'li), külahlar kurşun. Gece projektörle aydınlanır.
import * as THREE from 'three';
import { ashlarPBR } from '../../core/textures.js';
import { M, SM, LEAD, GOLD, WIN, add, archGeo, place, uvS, uvFlood } from './common.js';
import { wall } from './topkapi.js';
import { courtGround, amphitheater, stairs, darkDoor, COBBLE, EARTH, SLAB } from './courtyard.js'; // [YP]

const TAU = Math.PI * 2;
function bigTower(g, cols, mat, x, z, R, H, sides, cap) {
  const body = new THREE.CylinderGeometry(R * 0.97, R, H, sides); uvS(body, (TAU * R) / 2.6, H / 2.6);
  add(g, body, mat, x, H / 2, z);
  // mazgallı taç
  const n = Math.max(8, Math.round((TAU * R) / 2.2));
  add(g, new THREE.CylinderGeometry(R + 0.35, R + 0.35, 0.8, sides), mat, x, H + 0.4, z);
  for (let i = 0; i < n; i += 1) if (i % 2 === 0) { const a = (i / n) * TAU; place(g, new THREE.BoxGeometry(1.2, 1.3, 0.8), mat, x + Math.cos(a) * (R + 0.1), H + 1.45, z + Math.sin(a) * (R + 0.1), a, true); }
  for (let k = 0; k < 4; k++) { const a = k * 1.7 + 0.4; place(g, archGeo(0.6, 1.4, 0.3), WIN(), x + Math.cos(a) * (R * 0.985), 4 + k * (H - 8) / 3, z + Math.sin(a) * (R * 0.985), a); }
  if (cap) { add(g, new THREE.ConeGeometry(R * 0.92, R * 1.25, sides), LEAD(), x, H + 0.8 + R * 0.625, z); add(g, new THREE.CylinderGeometry(0.06, 0.1, 2, 5), GOLD(), x, H + 0.8 + R * 1.25 + 1, z, false); }
  // daire çarpışması: üç kesişen kutu
  for (const [kx, kz] of [[1, 0.42], [0.42, 1], [0.72, 0.72]]) cols.add(x - R * kx, z - R * kz, x + R * kx, z + R * kz, 0, H + 2, 'rumelihisari');
}

export function buildRumeliHisari(g, cols, b, landmarkDoors, landmarkTrees = []) {
  const { x0, x1, z0, z1, cx, cz } = b;
  const st = uvFlood('rhStone', ashlarPBR(), { color: 0x9d9382, rough: 1, flood: 0.5, floodCol: 0xffc888, floodTop: 35, normalScale: 1.5 });
  const stB = SM('rhStoneB', '#9d9382', 0.45);
  // [YP] avlu zemini (eskiden düz yeşil kutu): çimen dokusu, kapıdan merkeze taş yol, kulelere toprak yollar, tiyatro önü taş döşeme
  courtGround(g, x0 + 1, z0 + 1, x1 - 1, z1 - 1, [
    [cx - 5, cz - 2, x1 - 1.5, cz + 2, COBBLE],
    [x0 + 22, cz - 1, cx - 5, cz + 1, EARTH], [x1 - 16.5, z0 + 17, x1 - 14.5, cz - 2, EARTH], [x1 - 15.5, cz + 2, x1 - 13.5, z1 - 16, EARTH],
    [cx - 8, z0 + 4, cx + 2, z0 + 11.2, SLAB], [cx - 4, z0 + 11.2, cx - 2, cz - 2, EARTH],
  ]);
  amphitheater(g, cols, cx - 3, z0 + 11, 0, 4.5, 6, 'rumelihisari');
  for (const [k, x, z, s] of [['plane', cx + 6, cz + 10, 1.0], ['plane', cx - 6, cz + 13, 0.9], ['plane', cx + 10, cz + 15, 1.05], ['cypress', cx - 15, z0 + 9, 1.0], ['cypress', cx + 10, z0 + 9, 1.0], ['cypress', cx + 3, cz + 4, 0.9], ['plane', cx + 13, cz - 6, 0.85]]) landmarkTrees.push([k, x, z, s]);
  // ---- surlar (doğu duvarında deniz kapısı) ----
  const t = 3, h = 10, gw = 5, o = 1.5;
  stairs(g, cols, x0 + 6.5, z0 + o + 1.5 + 1.25, 1, 0, 2.5, 10, undefined, 'rumelihisari'); // kuzey sur yoluna
  wall(g, cols, stB, x0 + o, z0 + o, x1 - o, z0 + o, h, t, true);
  wall(g, cols, stB, x0 + o, z1 - o, x1 - o, z1 - o, h, t, true);
  wall(g, cols, stB, x0 + o, z0 + o, x0 + o, z1 - o, h + 3, t, true); // kara yönü yüksek (yamaç)
  wall(g, cols, stB, x1 - o, z0 + o, x1 - o, cz - gw / 2, h, t, true);
  wall(g, cols, stB, x1 - o, cz + gw / 2, x1 - o, z1 - o, h, t, true);
  add(g, new THREE.BoxGeometry(t + 0.4, h - 5.5, gw), stB, x1 - o, 5.5 + (h - 5.5) / 2, cz); // kapı lentosu
  cols.add(x1 - o - t / 2, cz - gw / 2, x1 - o + t / 2, cz + gw / 2, 5.5, h + 1, 'rumelihisari');
  place(g, new THREE.TorusGeometry(gw / 2, 0.35, 6, 14, Math.PI), stB, x1 - o + t / 2 + 0.05, 5.5 - gw / 2 + 0.3, cz, 0, true);
  // ---- üç büyük kule ----
  bigTower(g, cols, st, x0 + 13, cz + 2, 10, 28, 24, true); // Saruca Paşa
  bigTower(g, cols, st, x1 - 11, z0 + 10, 8.5, 22, 12, true); // Halil Paşa (on iki köşe)
  bigTower(g, cols, st, x1 - 10, z1 - 9.5, 8, 21, 24, true); // Zağanos Paşa
  // [YP] kule kapıları (avluya bakar) → kule içi
  for (const [x, z, R, name] of [[x0 + 13, cz + 2, 10, 'Saruca Paşa Kulesi'], [x1 - 11, z0 + 10, 8.5, 'Halil Paşa Kulesi'], [x1 - 10, z1 - 9.5, 8, 'Zağanos Paşa Kulesi']]) {
    const dx = cx - x, dz = cz - z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
    darkDoor(g, x + ux * (R + 0.02), z + uz * (R + 0.02), Math.atan2(ux, uz));
    landmarkDoors.push({ x: x + ux * (R + 1.4), z: z + uz * (R + 1.4), type: 'castle_tower', name });
  }
  // ---- sur burçları ----
  for (const [x, z] of [[cx, z0 + o], [cx, z1 - o], [x0 + o, z0 + 12], [x0 + o, z1 - 12], [cx + 12, z0 + o], [cx - 14, z1 - o]]) bigTower(g, cols, stB, x, z, 3.2, h + 3, 12, false);
}
