// [SON] geçici teşhis: kafe girişi kare kare (U, npcs.add, gövde değişimi)
const H = require('./harness.js');
module.exports = async (p, out) => {
  p.setDefaultTimeout(900000);
  await H.start(p); await H.install(p);
  const r = await p.evaluate(() => {
    const g = game, pl = g.player; g.loop = () => {}; g.suppressPause = true; pl.god = true;
    { const q = g.audio._prewarm; while (q && q.length) { try { q.shift()(); } catch (e) { } } }
    let F = 0; const ev = [];
    const f = g.npcs.add; g.npcs.add = function (...a) { const t = performance.now(); const n = f.apply(this, a); ev.push([F, 'add', a[0], +(performance.now() - t).toFixed(1), !!(n.model && n.model.mhPending)]); return n; };
    const res = {};
    for (const type of ['kafe', 'bank']) {
      const door = g.city.doors.find((d) => d.building && d.building.type === type && !d.building.persist);
      pl.pos.set(door.x, 0, door.z); sim(0.3); g.render();
      const U = [];
      for (let i = 0; i < 40; i++) {
        F = i; let t = performance.now();
        if (i === 2) g.interiors.enter(door);
        window.T += 1 / 30; g.updateGame(1 / 30, window.T); g.input.endFrame();
        const u = performance.now() - t; t = performance.now(); g.render(); U.push([i, +u.toFixed(1), +(performance.now() - t).toFixed(1), g.npcs.list.filter((n) => n.model && n.model.mhPending).length]);
      }
      res[type] = { U: U.filter((x) => x[1] > 8 || x[2] > 15), ev: ev.splice(0) };
      g.interiors.exit(); sim(0.3);
    }
    return res;
  });
  console.log('SONDBG ' + JSON.stringify(r));
};
