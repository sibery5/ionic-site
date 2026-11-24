// Ş1 görüntüleri: E-5 viyadüğü (batı rampası), viyadük altı, tünel portalı, yaya üst geçidi. Kare başına ayrı koşu (S1SHOT=0..3),
// yazılımsal çizicide ikinci tuval okuması tarayıcıyı düşürebildiği için (BEYIN V2).
const H = require('./harness.js');
const VIEWS = [
  ['e5', -1010, 9, -418, -880, 4, -452],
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
