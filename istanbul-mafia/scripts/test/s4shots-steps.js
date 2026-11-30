// [Ş4] görüntüleri (S4SHOT = VIEWS sırası): İstiklal (tramvay, tabelalar), Adalar (Büyükada iskelesi), Levent silüeti, yaklaşma koridoru. Kare başına ayrı koşu.
const H = require('./harness.js');
const VIEWS = [
  ['istiklal', -219.5, 2.0, -168, -223, 2.5, -110],
  ['adalar', -560, 22, 840, -560, 2, 925],
  ['siluet', -260, 60, -560, -150, 60, -820],
  ['koridor', 946, 30, 120, 946, 0, -420],
];
module.exports = async (p, out) => {
  await H.start(p); await H.install(p);
  const i = +(process.env.S4SHOT || 0), [name, x, y, z, tx, ty, tz] = VIEWS[i];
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
