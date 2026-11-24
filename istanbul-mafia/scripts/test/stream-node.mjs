// Ş0: hücre akışı zamanlayıcısı benzetimi (tarayıcısız, sanal saat).
//   node scripts/test/stream-node.mjs [km=6] [kmh=120]
// Hücre kurulum maliyeti ve belleği bugünkü şehirden ölçülen km² değerlerinden (sehir0-steps.js, docs/S3-sehir-olcum.md):
//   tam ayrıntı 1556 ms/km², 40,8 MB/km² geometri, 10,3 k fizik kutusu/km² → 250 m hücre: 97 ms, 2,55 MB, 643 kutu.
//   orta ayrıntı (birleşik kutu bina + yol) ≈ tamın %15'i; siluet ≈ %3.
// Kabul: 120 km/s köşegen sürüşte (a) akışın kare başına işi ≤ bütçe + en büyük dilim, (b) oyuncunun girdiği hücre
// her zaman tam ayrıntıda hazır, (c) en yüksek bellek tahmini.
import { CellStreamer, LOD } from '../../src/world/stream.js';

const KM = +(process.argv[2] || 6), KMH = +(process.argv[3] || 120);
const HALF = KM * 500;
let clock = 0;
const S = new CellStreamer({ x0: -HALF, z0: -HALF, x1: HALF, z1: HALF }, { budgetMs: 6, clock: () => clock, rNear: 1, rMid: 2, rFar: 99 });
const CK = 0.0625; // km² / hücre
const COST = { [LOD.NEAR]: 1556 * CK, [LOD.MID]: 1556 * CK * 0.15, [LOD.FAR]: 1556 * CK * 0.03 };
const MB = { [LOD.NEAR]: 40.8 * CK, [LOD.MID]: 40.8 * CK * 0.12, [LOD.FAR]: 40.8 * CK * 0.02 };
const SLICE = 2.5; // ms: tek bina sırası / tek yol parçası kadar iş
let maxSlice = 0;
S.addLayer({
  name: 'sentetik',
  *build(c, level) { let left = COST[level]; while (left > 0) { const s = Math.min(SLICE, left); clock += s; left -= s; maxSlice = Math.max(maxSlice, s); yield; } },
  dispose() { clock += 0.3; },
});
const memNow = () => { let m = 0; for (const c of S.cells) m += c.have ? MB[c.have] : 0; return m; };

// açılış: başlangıç hücreleri (yakın + orta) yükleme ekranında
const t0 = clock; S.warm(-HALF + 300, -HALF + 300); const warmMs = clock - t0;
const v = KMH / 3.6, dt = 1 / 60;
const dir = Math.SQRT1_2;
let x = -HALF + 300, z = -HALF + 300, notReady = 0, frames = 0, maxFrame = 0, over6 = 0, peakMem = 0, frameHist = [];
while (x < HALF - 300) {
  x += v * dir * dt; z += v * dir * dt;
  S.setFocus(x, z, v * dir, v * dir);
  const a = clock; S.update(); const ms = clock - a;
  frames++; if (ms > maxFrame) maxFrame = ms; if (ms > 6 + maxSlice) over6++;
  if (S.levelAt(x, z) !== LOD.NEAR) notReady++;
  // oyuncunun ±125 m çevresi (komşu hücre kenarı) de tam ayrıntı olmalı (ileri bakış)
  if (frames % 30 === 0) { peakMem = Math.max(peakMem, memNow()); frameHist.push(ms); }
}
const cn = S.counts();
const res = {
  world: `${KM}x${KM} km`, cells: S.cells.length, kmh: KMH, warmMs: Math.round(warmMs), frames, maxFrameMs: +maxFrame.toFixed(2), maxSliceMs: maxSlice,
  framesOverBudget: over6, notReadyFrames: notReady, pendingAtEnd: S.pending(), peakGeoMB: +peakMem.toFixed(1), endCounts: cn,
  fullBuildEquivMB: +(40.8 * KM * KM * 0.72).toFixed(0),
};
console.log('STREAM', JSON.stringify(res));
const ok = res.notReadyFrames === 0 && res.framesOverBudget === 0;
console.log(ok ? 'GEÇTİ' : 'KALDI');
process.exit(ok ? 0 : 1);
