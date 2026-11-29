// Ş1/Ş3 görüntüleri (S1SHOT = VIEWS sırası): E-5 viyadüğü (batı rampası), viyadük altı, tünel portalı, yaya üst geçidi. Kare başına ayrı koşu (S1SHOT=0..3),
// yazılımsal çizicide ikinci tuval okuması tarayıcıyı düşürebildiği için (BEYIN V2).
const H = require('./harness.js');
const VIEWS = [
  ['e5', -905, 15, -441, -790, 6, -450],
  ['havalimani', 760, 70, -560, 900, 0, -700],
  ['terminal', 828, 2.2, -742, 846, 4.5, -706],
  ['otogar', -878, 28, -112, -923, 0, -158],
  ['stadyum', -28, 42, -286, -88, 0, -337],
  ['barsokagi', -92, 2.0, -583, -112, 2.5, -571],
  ['alti', -720, 1.7, -444, -620, 3.5, -452],
  ['tunel', -488, 3.5, -722, -500, 2.5, -660],
  ['ustgecit', -478, 2.2, -186, -500, 4, -160],
];
module.exports = async (p, out) => {
  await H.start(p); await H.install(p);
  const i = +(process.env.S1SHOT || 0), [name, x, y, z, tx, ty, tz] = VIEWS[i];
  await p.evaluate(({ x, y, z, tx, ty, tz }) => {
    game.env && game.env.setTime && game.env.setTime(14);
    game.player.pos.set(x, 0.15, z + 6); sim(0.5);
    const c = game.camera; game.cameraOverride = true;
    game.updateGame = ((u) => function (dt, t) { u.call(this, dt, t); c.position.set(x, y, z); c.lookAt(tx, ty, tz); })(game.updateGame);
    sim(0.2);
  }, { x, y, z, tx, ty, tz });
  const data = await p.evaluate(() => { game.render(); return game.renderer.domElement.toDataURL('image/jpeg', 0.72); });
  require('fs').writeFileSync(`${out}-${name}.jpg`, Buffer.from(data.split(',')[1], 'base64'));
  console.log('shot', name);
};
