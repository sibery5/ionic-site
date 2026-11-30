// [VL] geçici teşhis: balıkçı teknesi pruvası — normal / su gizli / gövde çift yüz / ikisi
const H = require('./harness.js');
const fs = require('fs');
module.exports = async (p, out) => {
  fs.mkdirSync(out, { recursive: true });
  p.setDefaultTimeout(900000);
  await H.start(p); await H.install(p);
  const r = await p.evaluate(() => {
    const g = game, pl = g.player; g.loop = () => {}; pl.god = true; g.env.time = 13; g.env.setWeather('clear', true); sim(0.5);
    const v = g.vehicles.list.find((o) => o.kind === 'boat' && o.type === 'balikci' && o.pos.x > 200 && o.pos.z > -720 && o.pos.z < -540);
    g.enterVehicle(v, true); pl.camPitch = 0.22; pl.camYaw = v.heading + Math.PI; sim(1.6);
    const mats = []; v.mesh.traverse((o) => { if (o.isMesh && o.material && !mats.includes(o.material)) mats.push(o.material); });
    const urls = [], info = { heading: +v.heading.toFixed(2), y: +v.pos.y.toFixed(2), camYaw: +pl.camYaw.toFixed(2), mats: mats.map((m) => [m.type, m.side, m.transparent, m.opacity, m.depthWrite]) };
    const W = g.city.water;
    for (const [wv, ds] of [[1, 0], [0, 0], [1, 1], [0, 1]]) {
      W.visible = !!wv; for (const m of mats) { m.side = ds ? 2 : 0; m.needsUpdate = true; }
      g.render(); urls.push(g.renderer.domElement.toDataURL('image/jpeg', 0.85));
    }
    W.visible = true; for (const m of mats) { m.side = 0; m.needsUpdate = true; }
    return { info, urls };
  });
  r.urls.forEach((u, i) => fs.writeFileSync(`${out}/d${i}.jpg`, Buffer.from(u.split(',')[1], 'base64')));
  console.log('DIAG', JSON.stringify(r.info));
};
