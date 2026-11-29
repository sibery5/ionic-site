// [UÇ] Nişangâh ve uçuş HUD'u kareleri: 5 silah (tabanca, tüfek ateşte + isabet, pompalı, keskin nişancı dürbünü, roketatar)
// ve savaş uçağı HUD'u. UCSHOT=gunduz|gece (sayfa başına bir aydınlatma; yazılımsal çizicide bellek).
//   UCSHOT=gece SETTINGS='{"quality":"low"}' NOSHOT=1 node scripts/test/play.js file://$PWD/app/index.html .testout/uc $PWD/scripts/test/ucshots-steps.js
// Çıktı: <out>-<zaman>-<silah>.png (merkezden 180×180) ve <out>-<zaman>-jet.png (tam kare)
const H = require('./harness.js');
module.exports = async (p, out) => {
  p.setDefaultTimeout(600000);
  await H.start(p); await H.install(p);
  const when = process.env.UCSHOT || 'gunduz';
  const vp = p.viewportSize() || { width: 1280, height: 720 };
  const clip = { x: vp.width / 2 - 90, y: vp.height / 2 - 90, width: 180, height: 180 };
  await p.evaluate((when) => {
    const g = game, pl = g.player;
    g.settings.weatherMode = 'clear'; g.settings.timeFlow = false; g.applySettings(true);
    g.env.time = when === 'gece' ? 23 : 13; pl.god = true; g.wanted.disabled = true;
    if (g.bloom) g.bloom.enabled = false; g.renderer.shadowMap.enabled = false;
    g.ui.closeAll && g.ui.closeAll();
    // açık alan (pist): gündüz ufka/göğe (aydınlık zemin), gece pist ve terminale bakış; arayüz katmanları gizli (nişangâh tuvali hariç)
    pl.pos.set(940, 0.2, -640); pl.heading = Math.PI; pl.camYaw = when === 'gece' ? -Math.PI / 2 : Math.PI; pl.camPitch = when === 'gece' ? 0.08 : -0.12;
    sim(1);
    for (const e of document.body.children) if (!e.contains(g.renderer.domElement) && e.id !== 'reticle') e.style.visibility = 'hidden';
  }, when);
  const res = {};
  for (const w of ['ak', 'shotgun', 'sniper', 'rpg', 'pistol']) {
    res[w] = await p.evaluate((w) => {
      const g = game, pl = g.player, R = g.combat.reticle;
      pl.giveWeapon(w, 30); pl.setWeapon(w); g.input.mouse.right = true; sim(0.8);
      if (w === 'ak') { pl.wstate.mag = 30; sim(0.25, () => { const o = pl.pos.clone(); o.y += 1.45; if (pl.tryFire(o, pl.aimDir)) pl.camKick = Math.min(1, (pl.camKick || 0) + 0.25); R.update(); }); R.hit('kill'); R.hitAt = performance.now() + 60000; } // ekran görüntüsü yavaş: işaret solmasın
      R.key = ''; R.update(); g.render();
      return { mode: R.state.mode, gap: +R.state.gap.toFixed(1), hitA: +(R.state.hitA || 0).toFixed(2), hitK: R.hitK || null };
    }, w);
    await p.screenshot({ path: `${out}-${when}-${w}.png`, clip }).catch((e) => { res[w].err = String(e).slice(0, 80); });
    await p.evaluate(() => { game.input.mouse.right = false; sim(0.3); });
  }
  // savaş uçağı HUD'u: havada, hafif yatışlı, gaz %80
  res.jet = await p.evaluate(() => {
    const g = game, pl = g.player;
    const v = g.aircraft.add('jet', 0, 0, 0); g.enterVehicle(v, true);
    v.pos.set(200, 180, 0); v.grounded = false; v.V.set(0, 0, 120); v.throttleLv = 0.8; v.hintT = performance.now() - 3000;
    hold('KeyD', true); sim(0.5); hold('KeyD', false); sim(0.3);
    g.combat.reticle.key = ''; g.combat.reticle.update(); g.render();
    return { mode: g.combat.reticle.state.mode, kmh: g.combat.reticle.state.fly && g.combat.reticle.state.fly.kmh };
  });
  await p.screenshot({ path: `${out}-${when}-jet.png` }).catch(() => {});
  console.log('UÇ kareler', JSON.stringify(res));
};
