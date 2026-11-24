// Ş1: yol omurgası — E-5 viyadüğü (rampa → tabliye → rampa), viyadük altında zemin trafiği, trafik YZ'sinin otoyola girip çıkması,
// tüneller, yaya üst geçidi merdiveni, yapı altında sokak eşyası kalmaması.
// SETTINGS='{"quality":"low"}' NOSHOT=1 node scripts/test/play.js file://$PWD/app/index.html .testout/s1 $PWD/scripts/test/sehir1-steps.js
const H = require('./harness.js');
module.exports = async (p, out) => {
  await H.start(p); await H.install(p);
  const res = {};
  // 1) oyuncu aracı: batı rampasından çık, tabliyede ilerle, doğu rampasından in (sağ şerit z = -450 + 4.9)
  const drive = (sx, sz, h, axis, end, sec, lane) => p.evaluate(({ sx, sz, h, axis, end, sec, lane }) => {
    const pl = game.player;
    if (pl.vehicle) game.vehicles.ejectDriver(pl.vehicle);
    game.vehicles.clear(); game.vehicles.spawnT = 999;
    const v = game.vehicles.add('sedan', sx, sz, h); game.enterVehicle(v, true);
    let maxY = 0, minYmid = 99, reached = false, hp0 = v.hp, maxPitch = 0;
    hold('KeyW', true);
    sim(sec, () => {
      maxY = Math.max(maxY, v.pos.y); maxPitch = Math.max(maxPitch, Math.abs(v.roadPitch || 0));
      const c = axis === 'x' ? v.pos.x : v.pos.z;
      if (axis === 'x' && c > -800 && c < -100) minYmid = Math.min(minYmid, v.pos.y);
      if ((end > (axis === 'x' ? sx : sz)) ? c > end : c < end) reached = true;
      const lat = axis === 'x' ? -(v.pos.z - lane) : (v.pos.x - lane);
      v.controls.steer = Math.max(-1, Math.min(1, (axis === 'x' ? lat : lat) * 0.2 - Math.sin(v.heading - h) * 3));
      if (reached) hold('KeyW', false);
      if (Math.hypot(v.vx, v.vz) > 25) hold('KeyW', false); else if (!reached) hold('KeyW', true);
    });
    hold('KeyW', false);
    return { reached, maxY: +maxY.toFixed(2), minYmid: +minYmid.toFixed(2), end: [+v.pos.x.toFixed(0), +v.pos.y.toFixed(2), +v.pos.z.toFixed(0)], dmg: Math.round(hp0 - v.hp), maxPitchDeg: +(maxPitch * 57.3).toFixed(1) };
  }, { sx, sz, h, axis, end, sec, lane });
  res.e5 = await drive(-1000, -445.1, Math.PI / 2, 'x', 80, 60, -445.1);
  // 2) zemin: viyadük altında aynı aks boyunca (y 0'da kalmalı)
  res.under = await drive(-840, -446, Math.PI / 2, 'x', -60, 45, -446);
  // 3) tüneller: araçla uçtan uca
  res.tunnel1 = await drive(-502.1, -700, 0, 'z', -570, 20, -502.1);
  res.tunnel2 = await drive(-862.1, 270, 0, "z", 375, 20, -862.1);
  // 4) trafik YZ: rampa kenarına konan araç otoyola çıkıp doğu rampasından iner
  res.ai = await p.evaluate(() => {
    const pl = game.player; if (pl.vehicle) game.vehicles.ejectDriver(pl.vehicle);
    pl.pos.set(-600, 0, -300);
    game.vehicles.clear(); game.vehicles.spawnT = 999;
    const m = game.map, gW = m.nodeMap.get('-985,-450'), dW = m.hwNodes[0], dE = m.hwNodes[1];
    const v = game.vehicles.add('sedan', -980, -447.9, Math.PI / 2);
    v.ai = { mode: 'traffic', from: gW, to: dW, next: dE, cruise: 12, outer: false, laneCur: 1.9 };
    let maxY = 0, onDeckT = 0, maxSp = 0, exited = false;
    sim(90, () => { maxY = Math.max(maxY, v.pos.y); if (v.pos.y > 5.5) onDeckT += 1 / 30; maxSp = Math.max(maxSp, Math.hypot(v.vx, v.vz)); if (v.pos.x > 55 && v.pos.y < 0.2) exited = true; });
    return { maxY: +maxY.toFixed(2), onDeckSec: +onDeckT.toFixed(1), maxKmh: Math.round(maxSp * 3.6), exited, end: [+v.pos.x.toFixed(0), +v.pos.y.toFixed(2), +v.pos.z.toFixed(0)], hp: Math.round(v.hp) };
  });
  // 5) yaya üst geçidi: batı merdiveninin dibinden yukarı yürü, tabliyede karşıya geç
  res.foot = await p.evaluate(() => {
    const pl = game.player; if (pl.vehicle) game.vehicles.ejectDriver(pl.vehicle);
    game.vehicles.clear();
    const f = { x: -500, z: -160 }; // FOOTBRIDGES[0]
    const sx = f.x - 8 - 0.35 - 0.85, sz = f.z + 1.3 + 30 * 0.3 + 1.5;
    pl.pos.set(sx, 0.15, sz); pl.heading = Math.PI; // kuzeye (−z) yürü
    let maxY = 0;
    hold('KeyW', true);
    sim(9, () => { pl.heading = Math.PI; pl.camYaw = pl.heading + Math.PI; maxY = Math.max(maxY, pl.pos.y); if (pl.pos.z < f.z + 0.2) { pl.heading = Math.PI / 2; } });
    const top = { y: +pl.pos.y.toFixed(2), z: +pl.pos.z.toFixed(1) };
    sim(5, () => { pl.heading = Math.PI / 2; pl.camYaw = pl.heading + Math.PI; maxY = Math.max(maxY, pl.pos.y); });
    hold('KeyW', false);
    return { maxY: +maxY.toFixed(2), top, end: [+pl.pos.x.toFixed(1), +pl.pos.y.toFixed(2), +pl.pos.z.toFixed(1)] };
  });
  // 6) eşya ve ölçüm
  res.props = await p.evaluate(() => {
    const B = game.physics.city.boxes;
    const under = B.filter((b) => ['lamp', 'tree', 'pole', 'billboard', 'busstop', 'trampole'].includes(b.tag) && b.y0 < 1 && b.x0 > -975 && b.x1 < 50 && Math.abs((b.z0 + b.z1) / 2 + 450) < 10).length;
    return { underDeck: under, hw: game.city.highways, buildings: game.map.buildings.length, hwEdges: game.map.hwEdges.length };
  });
  console.log('S1', JSON.stringify(res));
  const ok = [
    ['E-5 rampadan tabliyeye çıkılıp doğuda inildi', res.e5.reached && res.e5.maxY > 5.8 && res.e5.minYmid > 5.8 && res.e5.end[1] < 0.3],
    ['viyadük altında zemin yolu y=0', res.under.reached && res.under.maxY < 0.3],
    ['tünel 1 geçildi', res.tunnel1.reached && res.tunnel1.dmg < 5],
    ['tünel 2 geçildi', res.tunnel2.reached && res.tunnel2.dmg < 5],
    ['trafik YZ otoyola çıkıp indi', res.ai.maxY > 5.8 && res.ai.onDeckSec > 10 && res.ai.exited],
    ['yaya üst geçit merdiveni çıkıldı', res.foot.maxY > 5.2],
    ['tabliye altında sokak eşyası yok', res.props.underDeck === 0],
  ];
  for (const [n, k] of ok) console.log((k ? 'OK   ' : 'FAIL ') + n);
};
