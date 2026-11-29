// [VL] Tekne/gemi yansıması: gerçek oyun kamerasından (tekneyi süren oyuncunun kovalama kamerası) kare.
// 4 tekne tipi (marina) + kargo gemisi (Boğaz); koşul VLC=day|night|storm. Kalite SETTINGS ile (high/medium).
// Sayı: kameraya yakın tekne/gemi sayısı ve su gölgelendiricisinin gövde maskesine giren sayı (MAX_SHIPS).
//   SETTINGS='{"quality":"high"}' VLC=day NOSHOT=1 SHOTS=0 node scripts/test/play.js file://$PWD/app/index.html .testout/vlboat $PWD/scripts/test/vlboat-steps.js
const H = require('./harness.js');
const fs = require('fs');
module.exports = async (p, out) => {
  fs.mkdirSync(out, { recursive: true });
  p.setDefaultTimeout(900000);
  const C = process.env.VLC || 'day', Q = JSON.parse(process.env.SETTINGS || '{}').quality || 'medium';
  const ONLY = process.env.VLONLY ? process.env.VLONLY.split(',') : null;
  await H.start(p); await H.install(p);
  await p.evaluate((C) => {
    const g = game;
    g.loop = () => {}; g.suppressPause = true; g.input.lock = () => {}; g.player.god = true;
    g.env.time = C === 'night' ? 23 : 13;
    g.env.setWeather(C === 'storm' ? 'storm' : 'clear', true);
    window.OCEAN_P = () => g.city.waterMat.uniforms.uShipP.value; window.OCEAN_W = () => g.city.waterMat.uniforms.uWave.value;
    sim(0.5);
  }, C);
  const subjects = ['surat', 'balikci', 'yat', 'megayat', 'kargo'].filter((s) => !ONLY || ONLY.includes(s));
  for (const s of subjects) {
    const r = await p.evaluate((s) => {
      const g = game, pl = g.player;
      if (pl.vehicle) g.vehicles.ejectDriver(pl.vehicle);
      let v;
      if (s === 'kargo') {
        const D = (o) => Math.hypot(o.pos.x - 300, o.pos.z); const sh = g.ships.ships.filter((o) => o.kind === 'cargo').sort((a, b) => D(a) - D(b))[0];
        if (!sh) return { err: 'kargo yok' };
        // gemiye yandan 70 m, ona bakan sürat teknesi (kamera teknenin arkasında, gemiyi görür)
        const hx = Math.sin(sh.heading), hz = Math.cos(sh.heading), sx = hz, sz = -hx;
        const bx = sh.pos.x + sx * 70, bz = sh.pos.z + sz * 70;
        v = g.boats.add('surat', bx, bz, Math.atan2(sh.pos.x - bx, sh.pos.z - bz), '#e8e8e8');
        v.shipRef = sh;
      } else {
        const L = g.vehicles.list.filter((o) => o.kind === 'boat' && o.type === s && o.pos.x > 200 && o.pos.x < 260 && o.pos.z > -720 && o.pos.z < -540);
        v = L[0] || g.vehicles.list.find((o) => o.kind === 'boat' && o.type === s);
        if (!v) return { err: 'tekne yok ' + s };
      }
      g.enterVehicle(v, true);
      pl.camPitch = 0.22; pl.camYaw = v.heading + Math.PI;
      sim(1.6);
      if (v.shipRef) { const sh = v.shipRef; v.heading = Math.atan2(sh.pos.x - v.pos.x, sh.pos.z - v.pos.z); pl.camYaw = v.heading + Math.PI; sim(0.6); }
      const scr = v.shipRef ? v.shipRef.pos.clone().project(g.camera).toArray().map((x) => +x.toFixed(2)) : null;
      const cam = g.camera.position, P = OCEAN_P();
      // yakındaki tekne/gemi ve maskeye girenler
      const near = [];
      for (const o of g.vehicles.list) if (o.kind === 'boat') near.push([Math.hypot(o.pos.x - cam.x, o.pos.z - cam.z), o.pos.x, o.pos.z]);
      for (const o of g.ships.ships) near.push([Math.hypot(o.pos.x - cam.x, o.pos.z - cam.z), o.pos.x, o.pos.z]);
      const in200 = near.filter((e) => e[0] < 200);
      const masked = in200.filter((e) => P.some((q) => Math.abs(q.x - e[1]) < 0.5 && Math.abs(q.y - e[2]) < 0.5)).length;
      g.render();
      const url = g.renderer.domElement.toDataURL('image/jpeg', 0.82);
      return { s, type: v.type, pos: [Math.round(v.pos.x), Math.round(v.pos.z)], cam: [cam.x, cam.y, cam.z].map((x) => +x.toFixed(1)), in200: in200.length, masked, wave: +OCEAN_W().toFixed(2), scr, url };
    }, s).catch((e) => ({ err: String(e.message || e).slice(0, 200) }));
    if (r.url) { fs.writeFileSync(`${out}/${s}.jpg`, Buffer.from(r.url.split(',')[1], 'base64')); delete r.url; }
    console.log('VLBOAT', Q, C, JSON.stringify(r));
  }
};
