// [YP] İç mekân girişi + canlı cam görünümü: 5 farklı iç mekâna ilk giriş/çıkışta kare kare güncelleme + çizim süresi,
// iç mekânın dünyaya bağlanışı (kapı duvarının dış yüzü bina cephesinde mi), içerideyken olağan çizim süresi (şehirle kıyas).
//   SETTINGS='{"quality":"low"}' NOSHOT=1 SHOTS=0 node scripts/test/play.js file://$PWD/app/index.html .testout/ic $PWD/scripts/test/interior-steps.js
// Kabul: her girişte "sıçrama" (kare − olağan çizim ortancası, villaenter ile aynı tanım) ≤ 50 ms; cephe kayması ≤ 0,05 m.
const H = require('./harness.js');
module.exports = async (p) => {
  p.setDefaultTimeout(1800000);
  await H.start(p); await H.install(p);
  const r = await p.evaluate(() => {
    const g = game, pl = g.player, out = { tipler: {} };
    g.loop = () => {}; g.suppressPause = true; pl.god = true;
    { const q = g.audio._prewarm; while (q && q.length) { try { q.shift()(); } catch (e) { /* devam */ } } }
    const frames = (n, fn) => {
      const U = [], D = [];
      for (let i = 0; i < n; i++) {
        let t = performance.now();
        if (fn) fn(i);
        window.T += 1 / 30; g.dt = 1 / 30; g.updateGame(1 / 30, window.T); g.input.endFrame(); U.push(performance.now() - t);
        t = performance.now(); g.render(); D.push(performance.now() - t);
      }
      return { U, D };
    };
    const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
    // sarmalayıcı: giriş karesinin kalemleri (BEYIN 1.11)
    const prof = {};
    const wrap = (obj, name, label) => { if (!obj || typeof obj[name] !== 'function') return; const f = obj[name]; obj[name] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { prof[label] = (prof[label] || 0) + performance.now() - t; } }; };
    wrap(g.interiors, 'prepare', 'prepare'); wrap(g.npcs, 'add', 'npcs.add'); wrap(g.missions, 'onEnter', 'missions.onEnter'); wrap(g.ui, 'locationBanner', 'ui.banner');
    wrap(g.npcs, 'stash', 'npcs.stash'); wrap(g.physics, 'setInterior', 'physics.setInterior');
    const TYPES = ['apartment', 'kafe', 'police', 'bank', 'clothes', 'gun', 'bakkal'];
    let done = 0;
    for (const type of TYPES) {
      if (done >= 5) break;
      const door = g.city.doors.find((d) => d.building && d.building.type === type && !d.building.persist);
      if (!door) { out.tipler[type] = 'kapı yok'; continue; }
      pl.pos.set(door.x, 0, door.z); pl.vy = 0; pl.heading = Math.atan2(-(door.building.door.nx || 0), -(door.building.door.nz || 0)); pl.camYaw = pl.heading + Math.PI;
      frames(15); const base = med(frames(8).D);
      let ctx = null;
      const R = g.renderer, p0 = R.info.programs.length, ids0 = new Set(R.info.programs.map((x) => x.id));
      for (const k in prof) delete prof[k];
      const F = frames(30, (i) => { if (i === 2) ctx = g.interiors.enter(door); });
      const kalem = Object.entries(prof).map(([k, v]) => k + ' ' + v.toFixed(1)).join(', ');
      const yeniProgram = R.info.programs.length - p0;
      if (!out.ornekProgram) out.ornekProgram = R.info.programs.filter((x) => !ids0.has(x.id)).map((x) => (x.name || '') + '|' + (x.cacheKey || '').slice(0, 160)).slice(0, 4);
      const isik = {}; ctx.scene.traverse((o) => { if (o.isLight) isik[o.type] = (isik[o.type] || 0) + 1; });
      const inMed = med(F.D.slice(15));
      const spike = F.D.map((d, i) => F.U[i] + Math.max(0, d - Math.max(base, inMed)));
      // bağlantı: yerel kapı duvarı dış yüzü (0,0,d/2+0,3) → dünya; binanın kapı cephesi düzlemine uzaklık
      let kayma = null;
      if (ctx && ctx.liveOut && ctx.liveOut.q) {
        const L = ctx.liveOut, v = pl.pos.clone().set(0, 0, ctx.d / 2 + 0.3).applyQuaternion(L.q).add(L.off), bd = door.building.door;
        kayma = +Math.abs((v.x - bd.x) * (bd.nx || 0) + (v.z - bd.z) * (bd.nz || 0)).toFixed(3);
      }
      const E = frames(20, (i) => { if (i === 2) g.interiors.exit(); });
      const spikeE = E.D.map((d, i) => E.U[i] + Math.max(0, d - base));
      out.tipler[type] = {
        canli: !!(ctx && ctx.liveOut), kayma, yeniProgram, kalem, isik: Object.entries(isik).map(([k, v]) => k.replace('Light', '') + v).join(','), sehirCizim: +base.toFixed(1), icCizim: +inMed.toFixed(1),
        girisSicrama: +Math.max(...spike).toFixed(1), girisGuncelleme: +Math.max(...F.U).toFixed(1), cikisSicrama: +Math.max(...spikeE).toFixed(1), disari: !pl.inInterior,
      };
      done++;
    }
    const all = Object.values(out.tipler).filter((x) => typeof x === 'object');
    out.enKotuGiris = Math.max(...all.map((x) => x.girisSicrama));
    out.enKotuCikis = Math.max(...all.map((x) => x.cikisSicrama));
    out.hata = all.filter((x) => !x.canli || x.kayma > 0.05 || x.girisSicrama > 50 || !x.disari).length;
    out.n = all.length;
    return out;
  });
  console.log('ICMEKAN ' + JSON.stringify(r));
  console.log(r.hata === 0 && r.n >= 5 ? `ICMEKAN GEÇTİ: ${r.n} iç mekân canlı, en kötü giriş ${r.enKotuGiris} ms` : `ICMEKAN KALDI: hata ${r.hata}, n ${r.n}`);
};
