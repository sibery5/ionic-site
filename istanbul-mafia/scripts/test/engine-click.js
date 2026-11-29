// [AR] Sürüş sesi tıkırtı/kopma ölçümü (node): audio2-steps.js ONLY=drive_ ile yazılan .testout/audio/drive_*.wav
//   tık: 1 ms'lik pencerede ikinci farkın tepe değeri, çevresindeki 200 ms'nin ortanca ikinci fark RMS'inin > 12 katı
//   kopma: 10 ms RMS zarfı, önceki 60 ms ortalamasının 9 dB altına iner (motor sesi bir anda boşalır)
//   olay penceresi: vites/gaz kesme anlarının ±150 ms'si (renderDrive DRIVE_EV) ayrıca sayılır
//   node scripts/test/engine-click.js [--save x.json]
const fs = require('fs'), path = require('path');
const dir = path.join(process.cwd(), '.testout', 'audio');
const EV = [2.6, 4.4, 6.0, 7.4, 8.6];
function readWav(f) {
  const b = fs.readFileSync(f), sr = b.readUInt32LE(24);
  let o = 12; while (b.toString('ascii', o, o + 4) !== 'data') o += 8 + b.readUInt32LE(o + 4);
  const n = b.readUInt32LE(o + 4) / 2, x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = b.readInt16LE(o + 8 + i * 2) / 32768;
  return { x, sr };
}
const out = {};
for (const f of fs.readdirSync(dir).filter((f) => f.startsWith('drive_') && f.endsWith('.wav'))) {
  const { x, sr } = readWav(path.join(dir, f));
  const W = Math.floor(sr / 1000), nW = Math.floor(x.length / W), pk = new Float32Array(nW), rm = new Float32Array(nW);
  for (let w = 0; w < nW; w++) { let p = 0, q = 0; for (let i = w * W + 2; i < (w + 1) * W; i++) { const d = x[i] - 2 * x[i - 1] + x[i - 2]; p = Math.max(p, Math.abs(d)); q += d * d; } pk[w] = p; rm[w] = Math.sqrt(q / W); }
  let clicks = 0, clickEv = 0, worst = 0;
  const near = (t) => EV.some((e) => Math.abs(t - e) < 0.15);
  for (let w = 100; w < nW - 100; w++) {
    const a = Array.from(rm.subarray(w - 100, w + 100)).sort((p, q) => p - q), med = a[100] + 1e-6, r = pk[w] / med;
    if (r > worst) worst = r;
    if (r > 12) { clicks++; if (near(w / 1000)) clickEv++; w += 5; }
  }
  // kopma
  const E = [], W10 = Math.floor(sr / 100);
  for (let s = 0; s + W10 <= x.length; s += W10) { let q = 0; for (let i = s; i < s + W10; i++) q += x[i] * x[i]; E.push(Math.sqrt(q / W10)); }
  let drops = 0, maxDrop = 0;
  for (let i = 106; i < E.length; i++) { let m = 0; for (let k = 1; k <= 6; k++) m += E[i - k]; m /= 6; const dB = 20 * Math.log10((m + 1e-9) / (E[i] + 1e-9)); if (dB > maxDrop) maxDrop = dB; if (dB > 9) { drops++; i += 5; } }
  let peak = 0; for (const v of x) peak = Math.max(peak, Math.abs(v));
  out[f] = { clicks, clickEv, worstRatio: +worst.toFixed(1), drops, maxDropDb: +maxDrop.toFixed(1), peakDb: +(20 * Math.log10(peak)).toFixed(1) };
  console.log(f.padEnd(18), JSON.stringify(out[f]));
}
const si = process.argv.indexOf('--save'); if (si > 0) fs.writeFileSync(process.argv[si + 1], JSON.stringify(out, null, 1));
