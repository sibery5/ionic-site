// [SON] Kız Kulesi kapısı + iç mekânı, Galata seyir balkonu (çıkılır, korkuluk, cam galeri duvarı, tabla yüksekliği).
//   SETTINGS='{"quality":"low"}' NOSHOT=1 SHOTS=0 node scripts/test/play.js file://$PWD/app/index.html .testout/sonlm $PWD/scripts/test/sonlm-steps.js
//   Kareler: LMSHOT=1 SETTINGS='{"quality":"high"}' (docs/galeri/son-*.jpg için .testout altına png)
const H = require('./harness.js');
const path = require('path');
module.exports = async (p, out) => {
  p.setDefaultTimeout(900000);
  await H.start(p); await H.install(p);
  await p.evaluate(() => { window.__render = game.render.bind(game); game.render = () => {}; game.loop = () => {}; game.suppressPause = true; game.input.lock = () => {}; game.player.god = true; game.env.time = 13; sim(0.5); });
  const fails = [];
  const T = async (name, fn, ok) => {
    let r; try { r = await p.evaluate(fn); } catch (e) { r = { err: String(e.message || e).slice(0, 300) }; }
    const pass = !r || r.err ? false : ok(r);
    console.log((pass ? 'OK  ' : 'FAIL') + ' ' + name, JSON.stringify(r)); if (!pass) fails.push(name); return r;
  };
  const shot = async (n, fn) => {
    if (!process.env.LMSHOT || (process.env.LMSHOT !== '1' && !n.includes(process.env.LMSHOT))) return;
    await p.evaluate(fn); await p.evaluate(() => { window.__render(); window.__render(); });
    await p.screenshot({ path: path.join(out, n), timeout: 240000 });
  };
  await T('Kız Kulesi kapısı ve iç mekân', () => {
    const g = game, pl = g.player;
    const door = g.city.doors.find((d) => d.building && d.building.type === 'maiden_tower');
    if (!door) return { door: false };
    pl.pos.set(door.x + 0.6, 0.2, door.z); pl.vy = 0; sim(0.5);
    const y0 = +pl.pos.y.toFixed(2), it = g.findInteraction(), label = it && it.label;
    const ctx = g.interiors.enter(door); sim(0.5);
    let n = 0; ctx.scene.traverse((o) => { if (o.isMesh) n++; });
    const o = { door: true, at: [+door.x.toFixed(1), +door.z.toFixed(1)], y0, label, type: ctx.type, name: ctx.name, meshes: n, cols: ctx.cols.boxes.length, inside: !!pl.inInterior, pos: pl.pos.toArray().map((v) => +v.toFixed(2)), rooms: ctx.interact.map((i) => i.label) };
    // içeride yürü: duvardan çıkmaz
    hold('KeyW', true); sim(3); hold('KeyW', false);
    o.walk = pl.pos.toArray().map((v) => +v.toFixed(2));
    window.__kz = { door };
    g.interiors.exit(); sim(0.3); o.out = !pl.inInterior; o.outPos = pl.pos.toArray().map((v) => +v.toFixed(1));
    return o;
  }, (r) => r.door && r.inside && r.type === 'maiden_tower' && r.meshes > 60 && r.out && Math.abs(r.walk[0]) < 3.5 && Math.abs(r.walk[2]) < 3.5 && /Kız Kulesi/.test(r.label || ''));
  await shot('son-kizkulesi-ic.png', () => {
    const g = game, pl = g.player; g.interiors.enter(window.__kz.door); sim(0.4);
    pl.pos.set(1.6, 0, 2.6); pl.heading = Math.PI * 1.15; pl.camYaw = pl.heading + Math.PI; pl.camPitch = 0.12; sim(0.4);
  });
  await shot('son-kizkulesi-ic2.png', () => {
    const g = game, pl = g.player; pl.pos.set(-1.4, 0, -2.2); pl.heading = 0.6; pl.camYaw = pl.heading + Math.PI; pl.camPitch = 0.05; sim(0.4);
  });
  await shot('son-kizkulesi-kapi.png', () => {
    const g = game, pl = g.player; if (pl.inInterior) g.interiors.exit(); sim(0.3); const d = window.__kz.door;
    pl.pos.set(d.x + 2.5, 0.2, d.z + 3); sim(0.5);
    g.camera.position.set(d.x + 9, 3.2, d.z + 7); g.camera.lookAt(d.x - 2, 4, d.z); g.camera.updateMatrixWorld();
  });
  await T('Galata seyir balkonu', () => {
    const g = game, pl = g.player, G = g.galata;
    if (pl.inInterior) g.interiors.exit();
    g.state.money += 100; g.goGalataTop(); sim(0.6);
    const o = { y: +pl.pos.y.toFixed(2), r: +Math.hypot(pl.pos.x - G.cx, pl.pos.z - G.cz).toFixed(2) };
    const it = g.findInteraction(); o.label = it && it.label;
    // 12 yönde dışa ve içe 3 sn yürü: tablada kalır (y ≈ 47,1), korkuluğu (R+1,2) ve cam duvarı (R−0,9) geçmez
    let minY = 99, maxR = 0, minR = 99;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, rr = G.deckR;
      for (const dir of [1, -1]) {
        pl.pos.set(G.cx + Math.sin(a) * rr, 47.2, G.cz + Math.cos(a) * rr); pl.vy = 0; sim(0.2);
        pl.heading = dir > 0 ? a : a + Math.PI; pl.camYaw = pl.heading + Math.PI;
        hold('KeyW', true); hold('ShiftLeft', true); sim(2.5, () => { pl.heading = dir > 0 ? a : a + Math.PI; pl.camYaw = pl.heading + Math.PI; }); hold('KeyW', false); hold('ShiftLeft', false); sim(0.3);
        const r = Math.hypot(pl.pos.x - G.cx, pl.pos.z - G.cz); minY = Math.min(minY, pl.pos.y); maxR = Math.max(maxR, r); minR = Math.min(minR, r);
        if (pl.pos.y < 46.9 || r > G.R + 1.2 || r < G.R - 0.9) (o.bad || (o.bad = [])).push([i, dir, +r.toFixed(2), +pl.pos.y.toFixed(1), pl.vault ? 'vault' : pl.mantle ? 'mantle' : '']);
      }
    }
    o.minY = +minY.toFixed(2); o.maxR = +maxR.toFixed(2); o.minR = +minR.toFixed(2); o.R = G.R;
    // asansörle in
    pl.pos.set(G.cx, 47.2, G.cz + G.deckR); sim(0.3); const it2 = g.findInteraction(); o.down = it2 && it2.label;
    if (it2 && /aşağı/.test(it2.label)) { it2.action(); sim(0.3); o.downY = +pl.pos.y.toFixed(1); }
    return o;
  }, (r) => Math.abs(r.y - 47.1) < 0.25 && r.minY > 46.9 && r.maxR < r.R + 1.2 && r.minR > r.R - 0.9 && /aşağı/.test(r.down || '') && r.downY < 1);
  await shot('son-galata-balkon.png', () => {
    const g = game, pl = g.player, G = g.galata; g.state.money += 100; g.goGalataTop(); sim(0.3);
    pl.pos.set(G.cx + 2.5, 47.2, G.cz + G.deckR); pl.heading = Math.PI / 2 + 0.5; pl.camYaw = pl.heading + Math.PI; pl.camPitch = 0.15; sim(0.6);
  });
  console.log(fails.length ? 'SONLM KALDI: ' + fails.join(', ') : 'SONLM GEÇTİ');
};
