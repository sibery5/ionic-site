// [SON] geçici teşhis
const H = require('./harness.js');
module.exports = async (p, out) => {
  p.setDefaultTimeout(900000);
  await H.start(p); await H.install(p);
  const r = await p.evaluate(() => {
    const g = game; game.render = () => {}; game.loop = () => {}; game.suppressPause = true; game.input.lock = () => {};
    g.player.god = true; g.env.time = 13; sim(0.5); window.THREE_V0 = g.camera.position.constructor;
    const pl = g.player, h = g.villa.helis[1];
    const o = { type: h.type, armed: h.def.armed, heli: h.heli, kind: h.kind };
    pl.pos.set(h.pos.x + 3, 0, h.pos.z); sim(0.2);
    g.enterVehicle(h, true); sim(0.1);
    o.veh = pl.vehicle === h; o.drv = !!h.driver; o.enabled = g.input.enabled;
    let calls = 0; const rw = h.weapons.bind(h); h.weapons = function (i, dt) { calls++; return rw(i, dt); };
    const rc = g.combat.rocket.bind(g.combat); let rk = 0; g.combat.rocket = function (...a) { rk++; return rc(...a); };
    const fwd = { x: Math.sin(h.heading), z: Math.cos(h.heading) };
    const tgt = g.vehicles.add('sedan', h.pos.x + fwd.x * 24, h.pos.z + fwd.z * 24, 0); tgt.mission = 'test'; o.hp0 = tgt.hp; o.tgt = tgt.pos.toArray().map((v) => +v.toFixed(1)); o.hpos = h.pos.toArray().map((v) => +v.toFixed(1));
    h.mesh.updateMatrixWorld(); const nz = new THREE_V0(0, 0, 1).applyQuaternion(h.mesh.quaternion); o.nose = nz.toArray().map((v) => +v.toFixed(2)); o.hd = h.heading; o.aim = pl.aimDir && pl.aimDir.toArray().map((v) => +v.toFixed(2));
    const n0 = g.combat.projectiles.length; const tr = [];
    const hs = g.combat.hitscan.bind(g.combat); const hits = []; g.combat.hitscan = function (a, oo, d, def, ...r) { const res = hs(a, oo, d, def, ...r); if (hits.length < 3) hits.push([oo.toArray().map((v) => +v.toFixed(1)), d.toArray().map((v) => +v.toFixed(2)), res && (res.t || res.dist || Object.keys(res).join(','))]); return res; };
    sim(2, (i) => { g.input.mouse.left = true; if (i % 20 === 0) press('KeyR'); const P = g.combat.projectiles; if (P.length > n0) tr.push(P[P.length - 1].pos.toArray().map((v) => +v.toFixed(1))); });
    o.tr = tr.filter((x, i) => i % 4 === 0).slice(0, 12); o.hp = tgt.hp; o.hits = hits;
    g.input.mouse.left = false;
    o.calls = calls; o.rk = rk; o.proj = g.combat.projectiles.length - n0; o.misT = h.misT; o.mode = g.mode;
    return o;
  });
  console.log(JSON.stringify(r));
};
