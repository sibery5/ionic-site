// [VL] Düşme hasarı: yükseklik eğrisi (≤ 4 m hasarsız, 4–8 m hafif, 8–15 m ağır, ≥ ~15 m ölüm) ve villa balkon/teras atlayışları.
// Gerçek girdiyle (W + Boşluk) korkuluk üstünden atlama + doğrudan bırakma. Kabul: villa balkon/terası canlı, 5 katlı çatıdan ölüm.
//   SETTINGS='{"quality":"low"}' NOSHOT=1 SHOTS=0 node scripts/test/play.js file://$PWD/app/index.html .testout/vlfall $PWD/scripts/test/vlfall-steps.js
const H = require('./harness.js');
module.exports = async (p) => {
  p.setDefaultTimeout(900000);
  await H.start(p); await H.install(p);
  await p.evaluate(() => {
    game.render = () => {}; game.loop = () => {}; game.suppressPause = true; game.input.lock = () => {}; game.requestLock = () => {};
    game.env.time = 13; sim(0.5);
    const pl = game.player;
    window.FALLS = [];
    const td = pl.takeDamage.bind(pl);
    pl.takeDamage = (a, at, kind, ...r) => { if (kind === 'fall') FALLS.push({ amt: Math.round(a), vy: +pl.vy.toFixed(1), y: +pl.pos.y.toFixed(2) }); return td(a, at, kind, ...r); };
    window.reset = () => {
      const g = game; if (pl.vehicle) g.vehicles.ejectDriver(pl.vehicle);
      if (pl.dead || g.mode === 'dead') { g.respawnAt('hospital'); sim(0.2); }
      pl.swimming = false; pl.kdT = 0; pl.downed = false; pl.god = false; pl.hp = pl.maxHp = 100; pl.armor = 0; pl.dead = false; pl.vy = 0; pl.vault = null; pl.vaultT = 0; FALLS.length = 0;
    };
    // durum: en yüksek y, en düşük y, iniş hızı, hasar, can
    window.track = (sec, keys) => {
      let top = pl.pos.y, low = 1e9, vmin = 0, deadAt = null;
      sim(sec, (i) => { if (keys) keys(i); top = Math.max(top, pl.pos.y); if (pl.grounded || pl.dead) low = Math.min(low, pl.pos.y); vmin = Math.min(vmin, pl.vy); if (pl.dead && deadAt === null) deadAt = i; });
      for (const k of ['KeyW', 'Space', 'ShiftLeft']) hold(k, false);
      return { mode: game.mode, blk: !!(game.ui.blocking && game.ui.blocking()), drop: +(top - low).toFixed(1), top: +top.toFixed(1), land: +low.toFixed(2), vmin: +vmin.toFixed(1), dmg: FALLS.reduce((s, f) => s + f.amt, 0), falls: FALLS.slice(), hp: Math.round(pl.hp), dead: !!pl.dead, pos: pl.pos.toArray().map((v) => +v.toFixed(1)) };
    };
    // gerçek girdi: verilen yöne bakarak koş ve zıpla (korkuluğa tırman/aş)
    window.jumpOff = (x, y, z, heading, sec = 5) => {
      reset(); pl.pos.set(x, y, z); pl.heading = heading; pl.camYaw = heading; pl.faceYaw = heading; sim(0.3);
      return track(sec, (i) => { pl.camYaw = heading; hold('KeyW', true); hold('ShiftLeft', i < 20); if (i % 12 === 0) press('Space'); });
    };
    window.drop = (x, y, z, vy = 0) => { reset(); pl.pos.set(x, y, z); pl.vy = vy; pl.grounded = false; return track(4); };
  });
  const fails = [];
  const T = async (name, fn, ok) => {
    let r;
    try { r = await p.evaluate(fn); } catch (e) { r = { err: String(e.message || e).slice(0, 300) }; }
    const pass = !!r && !r.err && ok(r);
    console.log((pass ? 'OK  ' : 'FAIL') + ' ' + name, JSON.stringify(r));
    if (!pass) fails.push(name);
    return r;
  };
  // villa: gerçek girdiyle atlayış (korkuluk üstünden)
  await T('villa teras kuzey (8,1 m → bahçe)', () => jumpOff(120, 8.1, -840.4, Math.PI), (r) => !r.dead && r.top > 7);
  await T('villa konsol balkon doğu (8,1 m)', () => jumpOff(133.6, 8.1, -830, Math.PI / 2), (r) => !r.dead && r.top > 7);
  await T('villa alt teras doğu (4,2 m)', () => jumpOff(138.6, 4.2, -830, Math.PI / 2), (r) => !r.dead && r.top > 3.5);
  await T('villa teras güney (8,1 m, giriş saçağı yanı)', () => jumpOff(110, 8.1, -819.6, 0), (r) => !r.dead && r.top > 7);
  await T('villa teras kuzey, 15 canla', () => { const r0 = (reset(), 0); void r0; const pl = game.player; const f = window.jumpOff; const o = reset; window.reset = () => { o(); pl.hp = 15; }; const r = f(120, 8.1, -840.4, Math.PI); window.reset = o; return r; }, (r) => !r.dead && r.dmg > 0);
  // korkuluk tepesinden zıplayarak bırakma (en kötü: ~10 m)
  await T('villa korkuluk tepesinden zıplama (kuzey)', () => drop(120, 9.3, -843.1, 6), (r) => !r.dead);
  // eğri: açık zeminde (villa bahçesi) bırakma
  const curve = {};
  for (const h of [3, 4, 6, 8, 10, 12, 15, 18]) {
    curve[h] = await T('eğri ' + h + ' m', `(() => { const r = drop(95, ${h}, -800); return { drop: r.drop, vmin: r.vmin, dmg: r.dmg, hp: r.hp, dead: r.dead, land: r.land }; })()`,
      (r) => (h <= 4 ? r.dmg === 0 : h <= 10 ? r.dmg > 0 && r.dmg <= 25 && !r.dead : h < 15 ? r.dmg > 25 && !r.dead : r.dead));
  }
  // 5 katlı çatı: şehirde düz çatılı 5 katlı bina, duvarın hemen dışından bırak
  await T('5 katlı çatı', () => {
    const B = game.map.buildings.filter((b) => b.floors >= 5 && b.floors <= 6 && b.h >= 15 && b.h <= 21 && !b.villa && !b.tower);
    for (const b of B) {
      const x = (b.x0 + b.x1) / 2, z = b.z1 + 0.8;
      if (game.physics.groundAt(x, z) > 0.5) continue;
      const r = drop(x, b.h + 0.3, z);
      if (r.land < 1) return { id: b.id, floors: b.floors, h: +b.h.toFixed(1), ...r, n: B.length };
    }
    return { err: 'bina yok ' + B.length };
  }, (r) => r.dead);
  console.log(fails.length ? 'VLFALL FAIL: ' + fails.join(', ') : 'VLFALL OK');
};
