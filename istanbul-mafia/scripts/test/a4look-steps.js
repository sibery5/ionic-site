// [A4/A5] Dağ ve çimen görünümü + ışık: dağ yamacında ve parkta birer kare (jpeg), çimen öbeklerinin üçgen/çizim maliyeti.
//   SETTINGS='{"quality":"medium"}' NOSHOT=1 node scripts/test/play.js file://$PWD/app/index.html .testout/a4 $PWD/scripts/test/a4look-steps.js
// A4SHOT=dag|park|gunbatimi (varsayılan dag) — yazılımsal çizicide sayfa başına tek görüntü (V2 dersi)
const H = require('./harness.js');
module.exports = async (p, out) => {
  p.setDefaultTimeout(600000);
  await H.start(p); await H.install(p);
  const which = process.env.A4SHOT || 'dag';
  const r = await p.evaluate((which) => {
    const g = game, pl = g.player, M = window.__terrain.MOUNTAIN;
    g.settings.weatherMode = 'clear'; g.settings.timeFlow = false; g.applySettings(true);
    g.env.time = which === 'gunbatimi' ? 18.7 : 10.5;
    pl.god = true; g.vehicles.spawnT = 1e9;
    let x, z, yaw;
    if (which === 'park') { const pk = g.map.parks[0]; x = pk.x0 + 6; z = pk.z0 + 6; yaw = Math.atan2(pk.cx - x, pk.cz - z); }
    else { const a = M.road[Math.floor(M.road.length * 0.35)], s = M.summit; x = a.x + 9; z = a.z + 6; yaw = Math.atan2(s.x - x, s.z - z); }
    const y = window.__terrain.terrainHeight(x, z);
    pl.pos.set(x, y === null ? 0.2 : y, z); pl.vy = 0; pl.heading = yaw; pl.camYaw = yaw + Math.PI; pl.camPitch = 0.12;
    sim(1.5);
    // serbest kamera: yoldan uzak, düz bir yamaç noktasından zirveye/parka bakış; arayüz gizli
    const th = window.__terrain.terrainHeight;
    let cx = x, cz = z;
    if (which !== 'park') { let best = 0; for (let i = 0; i < 400; i++) { const qx = M.x0 + 20 + ((i * 37) % 97) / 97 * (980 - M.x0 - 40), qz = M.z0 + 20 + ((i * 61) % 89) / 89 * (M.z1 - M.z0 - 40); const d = window.__terrain.MOUNTAIN.near ? 0 : 0; const rd = (M.near[Math.round((qz - M.z0) / M.res) * M.nx + Math.round((qx - M.x0) / M.res)]); if (rd > best && th(qx, qz) !== null && th(qx, qz) > 6) { best = rd; cx = qx; cz = qz; } } }
    g.ui.closeAll(); for (const e of document.body.children) if (!e.contains(g.renderer.domElement)) e.style.visibility = 'hidden';
    const look = () => { const cy = (th(cx, cz) ?? 0.15) + (which === 'park' ? 1.7 : 3.5); g.camera.position.set(cx, cy, cz); g.camera.lookAt(cx + Math.sin(yaw) * 30, cy - (which === 'park' ? 3 : 7), cz + Math.cos(yaw) * 30); g.camera.updateMatrixWorld(); };
    if (which !== 'park') { const s = M.summit; cx = s.x - 6; cz = s.z + 14; yaw = Math.atan2(-0.55, 1); }
    g.city.updateCamera(g.camera); look();
    const gr = g.city.mountain && g.city.mountain.grass;
    const inf = g.renderer.info; inf.autoReset = false;
    const meas = () => { inf.reset(); look(); g.render(); return { calls: inf.render.calls, tris: inf.render.triangles }; };
    const a = meas();
    let b = null;
    if (gr && gr.visible) { gr.visible = false; const u = gr.userData.update; gr.userData.update = () => {}; b = meas(); gr.userData.update = u; gr.visible = true; }
    inf.autoReset = true; window.__look = look;
    // kare süresi (yazılımsal çizicide yalnız göreli karşılaştırma için): 5 çizimin ortalaması
    g.render(); const t0 = performance.now(); for (let i = 0; i < 5; i++) { look(); g.render(); } const renderMs = Math.round((performance.now() - t0) / 5);
    return { which, pos: [Math.round(cx), Math.round(cz)], grassN: gr ? gr.userData.N : 0, withGrass: a, noGrass: b, expo: +g.renderer.toneMappingExposure.toFixed(2), renderMs };
  }, which);
  console.log('A4: ' + JSON.stringify(r));
  await p.evaluate(() => { game.loop = () => {}; window.__look(); game.render(); });
  await p.screenshot({ path: `${out}/a-${which}.jpg`, type: 'jpeg', quality: 60, timeout: 240000 });
};
