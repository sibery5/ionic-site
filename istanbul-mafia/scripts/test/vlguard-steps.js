// [VL] Villa korumaları her zaman orada: 10 senaryoda villaya varınca 4–6 koruma (dünyadaki 4 + içerideki 2) yerinde.
// "Yerinde" = canlı, NPC listesinde, parselin içinde (+6 m). İçerideki iki koruma villaya girince sayılır.
//   SETTINGS='{"quality":"low"}' NOSHOT=1 SHOTS=0 node scripts/test/play.js file://$PWD/app/index.html .testout/vlguard $PWD/scripts/test/vlguard-steps.js
const H = require('./harness.js');
module.exports = async (p) => {
  p.setDefaultTimeout(900000);
  await H.start(p); await H.install(p);
  await p.evaluate(() => {
    game.render = () => {}; game.loop = () => {}; game.suppressPause = true; game.input.lock = () => {}; game.requestLock = () => {};
    game.player.god = true; game.env.time = 13; sim(0.5);
    const V = { x0: 77, x1: 177, z0: -873, z1: -773 };
    window.FAR = { x: game.player.pos.x, z: game.player.pos.z }; // başlangıç noktası (villadan uzak)
    window.goto = (x, z) => { const pl = game.player; if (pl.inInterior) game.interiors.exit(); if (pl.vehicle) game.vehicles.ejectDriver(pl.vehicle); pl.pos.set(x, 0, z); pl.vy = 0; pl.camInit = false; };
    window.arrive = () => { goto(122, -762); sim(3); };
    window.count = () => {
      const g = game, v = g.villa, L = g.npcs.list;
      const here = v.guards.filter((n) => n && !n.dead && L.indexOf(n) >= 0 && n.pos.x > V.x0 - 6 && n.pos.x < V.x1 + 6 && n.pos.z > V.z0 - 6 && n.pos.z < V.z1 + 6).length;
      return { here, slots: v.guards.length, dead: v.guards.filter((n) => n && n.dead).length, missing: v.guards.filter((n) => n && !n.dead && L.indexOf(n) < 0).length };
    };
    window.inside = () => { const g = game; g.interiors.enter(g.villa.frontDoor); sim(1.5); const N = (g.villa.insideNPCs || []).filter((n) => n && !n.dead && g.npcs.list.indexOf(n) >= 0).length; g.interiors.exit(); sim(1); return N; };
  });
  const fails = [];
  const T = async (name, fn) => {
    let r;
    try { r = await p.evaluate(fn); } catch (e) { r = { err: String(e.message || e).slice(0, 300) }; }
    const pass = r && !r.err && r.here >= 4 && r.here + (r.in || 0) <= 6 && (r.in === undefined || r.in >= 0);
    console.log((pass ? 'OK  ' : 'FAIL') + ' ' + name, JSON.stringify(r));
    if (!pass) fails.push(name);
  };
  await T('1 başlangıç', () => { arrive(); return { ...count(), in: inside() }; });
  await T('2 uzaktan dönüş', () => { goto(FAR.x, FAR.z); sim(25); arrive(); return count(); });
  await T('3 kayıt yükleme', () => {
    const g = game; goto(FAR.x, FAR.z); sim(2); g.serialize(); const s = JSON.parse(JSON.stringify(g.state));
    g.startWorld(s); g.render = () => {}; g.player.god = true; sim(1); arrive(); return count();
  });
  await T('4 3★ aranma, tutuklanma', () => {
    const g = game; goto(FAR.x, FAR.z); sim(1); g.wanted.set(3); sim(8); g.respawnAt('police'); sim(2); arrive(); return { ...count(), wanted: g.wanted.level };
  });
  await T('5 ölüm, hastane', () => { const g = game; goto(FAR.x, FAR.z); sim(1); g.respawnAt('hospital'); sim(2); arrive(); return count(); });
  await T('6 gece', () => { const g = game; g.env.time = 23.5; goto(FAR.x, FAR.z); sim(10); arrive(); const r = count(); g.env.time = 13; return { ...r, night: +g.env.nightFactor.toFixed(2) }; });
  await T('7 koruma ölümünden 3 dk sonra (yakında)', () => {
    const g = game, v = g.villa; goto(122, -745); sim(1);
    for (const n of v.guards) if (n && !n.dead) n.die(null, 'bullet');
    sim(2); const after = count().here; sim(181); arrive(); return { ...count(), justAfter: after };
  });
  await T('8 koruma ölümü, uzaktan dönüş (60 sn)', () => {
    const g = game, v = g.villa; arrive(); for (const n of v.guards) if (n && !n.dead) n.die(null, 'bullet');
    goto(FAR.x, FAR.z); sim(60); arrive(); return count();
  });
  await T('9 ışınlanma (görev yeniden denemesi)', () => { const g = game; g.missions.place(FAR.x, FAR.z); sim(5); g.missions.place(122, -762); sim(3); return count(); });
  await T('10 villaya gir-çık, uzaktan dönüş', () => { arrive(); const n = inside(); goto(FAR.x, FAR.z); sim(15); arrive(); return { ...count(), in: n }; });
  console.log(fails.length ? 'VLGUARD FAIL: ' + fails.join(', ') : 'VLGUARD OK (10/10)');
};
