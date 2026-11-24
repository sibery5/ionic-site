// [şehir] Ş0 — Hücre akışı çekirdeği (three.js bağımsız; node testinde de çalışır).
//
// Neden: bugünkü 2 × 2 km dünya açılışta tek seferde kuruluyor (≈ 4,5 sn şehir kurulumu, 1,8 M üçgen, 118 MB geometri,
// 30 k fizik kutusu). Doğrusal büyütmeyle 6 × 6 km ≈ 40 sn kurulum ve ≈ 1 GB geometri eder: kaldırmaz (docs/S3-sehir-olcum.md).
// Çözüm: dünya CELL (250 m) karelik hücrelere bölünür; her hücrenin bir AYRINTI DÜZEYİ vardır:
//   NEAR (kameraya Chebyshev uzaklığı ≤ R_NEAR hücre): tam ayrıntı + fizik + navgrid + trafik/yaya/kanun
//   MID  (≤ R_MID): düşük ayrıntı (birleşik kutu binalar, yol yüzeyi), fizik yok
//   FAR  (geri kalan, ≤ R_FAR): tek parça siluet (hücre başına 1 birleşik ağ); R_FAR ötesi hiç yok (sis)
// Katmanlar (bina, yol, sokak eşyası, otoyol...) `addLayer` ile kaydolur; her katman düzey başına bir ÜRETEÇ verir
// (function*): üreteç işi küçük dilimlere böler (`yield`), zamanlayıcı kare başına BUDGET_MS dolana dek dilim çalıştırır.
// Böylece hücre kurulumu karelere yayılır (kare başına ≤ 6 ms), açılışta yalnız başlangıç hücreleri beklenir (`warm`).
// Gidiş yönündeki hücreler önce kurulur (hıza göre ileri bakış), arkada kalanlar düzey düşürülerek yok edilir.

export const CELL = 250;
export const LOD = { NONE: 0, FAR: 1, MID: 2, NEAR: 3 };
const now = typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();

export class CellStreamer {
  // bounds: {x0,z0,x1,z1} dünya sınırı; opts: {cell, rNear, rMid, rFar, budgetMs, clock}
  constructor(bounds, opts = {}) {
    this.cell = opts.cell || CELL;
    this.b = bounds;
    this.nx = Math.ceil((bounds.x1 - bounds.x0) / this.cell);
    this.nz = Math.ceil((bounds.z1 - bounds.z0) / this.cell);
    this.rNear = opts.rNear ?? 1; this.rMid = opts.rMid ?? 2; this.rFar = opts.rFar ?? 99;
    this.budget = opts.budgetMs ?? 6;
    this.clock = opts.clock || now;
    this.layers = [];
    // hücre durumu: want (istenen düzey), have (kurulu düzey), job (çalışan üreteç), jobLevel
    this.cells = [];
    for (let iz = 0; iz < this.nz; iz++) for (let ix = 0; ix < this.nx; ix++) {
      this.cells.push({ ix, iz, i: iz * this.nx + ix, x0: bounds.x0 + ix * this.cell, z0: bounds.z0 + iz * this.cell, x1: bounds.x0 + (ix + 1) * this.cell, z1: bounds.z0 + (iz + 1) * this.cell, want: 0, have: 0, job: null, jobLevel: 0, data: {} });
    }
    this.queue = []; // bekleyen hücreler (öncelik update'te hesaplanır)
    this.stats = { frames: 0, maxFrameMs: 0, overBudget: 0, built: 0, disposed: 0, slices: 0 };
    this.cx = 1e9; this.cz = 1e9;
  }
  // layer: { name, build(cell, level) → üreteç ya da undefined, dispose(cell, level) }
  addLayer(layer) { this.layers.push(layer); return layer; }
  cellAt(x, z) {
    const ix = Math.floor((x - this.b.x0) / this.cell), iz = Math.floor((z - this.b.z0) / this.cell);
    if (ix < 0 || iz < 0 || ix >= this.nx || iz >= this.nz) return null;
    return this.cells[iz * this.nx + ix];
  }
  levelAt(x, z) { const c = this.cellAt(x, z); return c ? c.have : 0; }
  // Kamera/oyuncu konumu ve hızı (m/sn) — istenen düzeyleri yeniden hesapla. vx/vz ileri bakış için.
  setFocus(x, z, vx = 0, vz = 0) {
    // ileri bakış: 120 km/s'de ~1,5 sn sonraki konumun hücresi de "yakın" sayılır (gidilen yön önce hazır olsun)
    const ax = x + vx * 1.5, az = z + vz * 1.5;
    const fx = Math.floor((x - this.b.x0) / this.cell), fz = Math.floor((z - this.b.z0) / this.cell);
    const gx = Math.floor((ax - this.b.x0) / this.cell), gz = Math.floor((az - this.b.z0) / this.cell);
    if (fx === this.cx && fz === this.cz && gx === this.gx && gz === this.gz) return;
    this.cx = fx; this.cz = fz; this.gx = gx; this.gz = gz;
    this.queue.length = 0;
    for (const c of this.cells) {
      const d = Math.min(Math.max(Math.abs(c.ix - fx), Math.abs(c.iz - fz)), Math.max(Math.abs(c.ix - gx), Math.abs(c.iz - gz)));
      c.want = d <= this.rNear ? LOD.NEAR : d <= this.rMid ? LOD.MID : d <= this.rFar ? LOD.FAR : LOD.NONE;
      c.prio = d;
      if (c.want !== c.have || c.job) this.queue.push(c);
    }
    // önce yükseltilecek yakın hücreler, sonra düşürülecekler (düşürme ucuz, bellek açar), sonra uzaklar
    this.queue.sort((a, b) => a.prio - b.prio);
  }
  // Kare başına çağrılır: bütçe dolana dek iş dilimi çalıştırır. Dönen değer: bu karede harcanan ms.
  update() {
    const t0 = this.clock();
    let qi = 0;
    while (qi < this.queue.length) {
      const c = this.queue[qi];
      if (!c.job && c.want === c.have) { this.queue.splice(qi, 1); continue; }
      if (!c.job) {
        if (c.want < c.have) { this._dispose(c, c.have); c.have = c.want; if (c.want === LOD.NONE) { this.queue.splice(qi, 1); continue; } }
        // düzey değişimi: yeni düzeyi kur, bitince eski düzeyi yık (arada iki düzey birlikte görünür — boşluk yok)
        c.jobLevel = c.want; c.job = this._job(c, c.want);
      }
      let done = false;
      try { done = c.job.next().done; } catch (e) { console.error('akış: hücre kurulumu', c.ix, c.iz, e); done = true; }
      this.stats.slices++;
      if (done) {
        const old = c.have; c.job = null;
        if (old && old !== c.jobLevel) this._dispose(c, old);
        c.have = c.jobLevel; this.stats.built++;
        if (c.have === c.want) this.queue.splice(qi, 1);
      }
      if (this.clock() - t0 >= this.budget) break;
    }
    const ms = this.clock() - t0;
    this.stats.frames++;
    if (ms > this.stats.maxFrameMs) this.stats.maxFrameMs = ms;
    if (ms > this.budget * 1.5) this.stats.overBudget++;
    return ms;
  }
  // Yükleme ekranı: başlangıç hücrelerini (yakın + orta) bütçesiz kur
  warm(x, z) {
    // uzak siluetler beklenmez: geçici olarak R_FAR = R_MID, sonra asıl yarıçapla kuyruk yeniden kurulur (kare kare)
    const rf = this.rFar; this.rFar = this.rMid; this.cx = 1e9;
    this.setFocus(x, z);
    const b = this.budget; this.budget = 1e9;
    let guard = 0;
    while (this.queue.some((c) => c.want >= LOD.MID && (c.have !== c.want || c.job)) && guard++ < 100000) this.update();
    this.budget = b; this.rFar = rf; this.cx = 1e9;
    this.setFocus(x, z);
  }
  pending() { return this.queue.length; }
  *_job(c, level) {
    for (const L of this.layers) {
      const g = L.build && L.build(c, level);
      if (g && typeof g.next === 'function') yield* g;
      yield;
    }
  }
  _dispose(c, level) { for (const L of this.layers) if (L.dispose) L.dispose(c, level); this.stats.disposed++; }
  counts() { const n = [0, 0, 0, 0]; for (const c of this.cells) n[c.have]++; return { none: n[0], far: n[1], mid: n[2], near: n[3] }; }
}
