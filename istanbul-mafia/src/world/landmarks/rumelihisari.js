// [T] Rumeli Hisarı (1452): Boğaz'ın en dar yerinde, Bebek'in kuzeyinde yamaçta. Kalın mazgallı surlar, üç büyük kule
// (Saruca Paşa: kara yönünde en yüksek silindir; Halil Paşa: kuzeyde kıyıya yakın on iki köşeli; Zağanos Paşa: güneyde
// silindir), surlar üstünde küçük burçlar, denize bakan sur kapısı (içi yürünebilir), içeride çimenli avlu (içi boş, yürünebilir).
// Taş: kaba moloz (geometri UV'li), külahlar kurşun. Gece projektörle aydınlanır.
import * as THREE from 'three';
import { ashlarPBR } from '../../core/textures.js';
import { M, SM, LEAD, GOLD, WIN, add, archGeo, place, uvS, uvFlood } from './common.js';
import { wall } from './topkapi.js';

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

export function buildRumeliHisari(g, cols, b, landmarkDoors) {
  const { x0, x1, z0, z1, cx, cz } = b;
  const st = uvFlood('rhStone', ashlarPBR(), { color: 0x9d9382, rough: 1, flood: 0.5, floodCol: 0xffc888, floodTop: 35, normalScale: 1.5 });
  const stB = SM('rhStoneB', '#9d9382', 0.45);
  add(g, new THREE.BoxGeometry(x1 - x0 - 2, 0.1, z1 - z0 - 2), M('rhGrass', { color: 0x5f7d45, roughness: 1 }), cx, 0.05, cz, false);
  // ---- surlar (doğu duvarında deniz kapısı) ----
  const t = 3, h = 10, gw = 5, o = 1.5;
  wall(g, cols, stB, x0 + o, z0 + o, x1 - o, z0 + o, h, t, true);
  wall(g, cols, stB, x0 + o, z1 - o, x1 - o, z1 - o, h, t, true);
  wall(g, cols, stB, x0 + o, z0 + o, x0 + o, z1 - o, h + 3, t, true); // kara yönü yüksek (yamaç)
  wall(g, cols, stB, x1 - o, z0 + o, x1 - o, cz - gw / 2, h, t, true);
  wall(g, cols, stB, x1 - o, cz + gw / 2, x1 - o, z1 - o, h, t, true);
  add(g, new THREE.BoxGeometry(t + 0.4, h - 5.5, gw), stB, x1 - o, 5.5 + (h - 5.5) / 2, cz); // kapı lentosu
  cols.add(x1 - o - t / 2, cz - gw / 2, x1 - o + t / 2, cz + gw / 2, 5.5, h + 1, 'rumelihisari');
  place(g, new THREE.TorusGeometry(gw / 2, 0.35, 6, 14, Math.PI), stB, x1 - o + t / 2 + 0.05, 5.5 - gw / 2 + 0.3, cz, 0, true);
  void landmarkDoors; // iç mekân kurucusu yok (interiors.js bilinmeyen tipi apartmana çevirir): kapı kaydı yapılmaz
  // ---- üç büyük kule ----
  bigTower(g, cols, st, x0 + 13, cz + 2, 10, 28, 24, true); // Saruca Paşa
  bigTower(g, cols, st, x1 - 11, z0 + 10, 8.5, 22, 12, true); // Halil Paşa (on iki köşe)
  bigTower(g, cols, st, x1 - 10, z1 - 9.5, 8, 21, 24, true); // Zağanos Paşa
  // ---- sur burçları ----
  for (const [x, z] of [[cx, z0 + o], [cx, z1 - o], [x0 + o, z0 + 12], [x0 + o, z1 - 12], [cx + 12, z0 + o], [cx - 14, z1 - o]]) bigTower(g, cols, stB, x, z, 3.2, h + 3, 12, false);
}
