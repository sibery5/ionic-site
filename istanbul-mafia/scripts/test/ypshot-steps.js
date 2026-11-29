// [YP] Yapılar kareleri: sokak (balkon/tente), iç mekân camı, simge iç mekânları, dağ. Sayfa başına tek kare (V2 dersi).
//   YPS=sokak|ic:<tip>|lm:<simge>:<açı>|dag:<açı>|gunbatimi  SETTINGS='{"quality":"high"}' node scripts/test/play.js file://$PWD/app/index.html .testout/yp $PWD/scripts/test/ypshot-steps.js
const H = require('./harness.js');
module.exports = async (p, out) => {
  p.setDefaultTimeout(900000);
  await H.start(p); await H.install(p);
  const which = process.env.YPS || 'sokak';
  const r = await p.evaluate((which) => {
    const g = game, pl = g.player;
    g.settings.weatherMode = 'clear'; g.settings.timeFlow = false; g.applySettings(true);
    g.env.time = which === 'gunbatimi' ? 18.6 : 11;
    pl.god = true; g.vehicles.spawnT = 1e9;
    const [kind, a1, a2] = which.split(':');
    let look = null, info = {};
    const hideUI = () => { g.ui.closeAll(); const cv = g.renderer.domElement; for (const e of document.querySelectorAll('body *')) if (e !== cv && !e.contains(cv)) e.style.visibility = 'hidden'; };
    const free = (cx, cy, cz, tx, ty, tz) => () => { g.camera.position.set(cx, cy, cz); g.camera.lookAt(tx, ty, tz); g.camera.updateMatrixWorld(); };
    if (kind === 'sokak') {
      // birinci kat balkonu olan, tenteli dükkânın yakınındaki cephe: balkon örneğinden cephe yönü (matris z ekseni)
      const B = g.city.props.balcony, A = g.city.props.awning, n = B.M.length / 16;
      let best = null;
      for (let i = 0; i < n && !best; i++) {
        const e = B.M.subarray(i * 16, i * 16 + 16); if (Math.abs(e[13] - 3.72) > 0.05) continue;
        const x = e[12], z = e[14];
        for (let j = 0; j < A.M.length / 16; j++) if (Math.hypot(A.M[j * 16 + 12] - x, A.M[j * 16 + 14] - z) < 9) { best = { x, z, nx: e[8] / Math.hypot(e[8], e[10]), nz: e[10] / Math.hypot(e[8], e[10]) }; break; }
      }
      const tx = -best.nz, tz = best.nx; // cephe boyunca
      const cx = best.x + best.nx * 11 - tx * 16, cz = best.z + best.nz * 11 - tz * 16; // karşı kaldırımdan çapraz bakış
      pl.pos.set(cx, 0, cz); sim(4);
      look = free(cx, 1.7, cz, best.x + tx * 4, 3.4, best.z + tz * 4);
      info = { balkon: [Math.round(best.x), Math.round(best.z)] };
    } else if (kind === 'ic') {
      const bl = g.map.buildings.find((b) => b.type === a1 && b.door && !b.persist) || g.map.buildings.find((b) => b.type === a1);
      const door = g.city.doors.find((d) => d.building === bl);
      pl.pos.set(door.x, 0, door.z); sim(0.5);
      const t0 = performance.now(); const ctx = g.interiors.enter(door); g.render(); info.girisMs = Math.round(performance.now() - t0);
      sim(1);
      // iç kamera: odanın arka yarısından kapı duvarındaki camlara bakış (yerel çerçeve)
      const d = ctx.d || 10, w = ctx.w || 10;
      look = free(w / 4 - 1.2, 1.65, d / 2 - 4.2, w / 4 + 0.6, 1.75, d / 2);
      info.tip = a1; info.live = !!ctx.liveOut; info.w = w; info.d = d;
    } else if (kind === 'lm') {
      const blk = g.map.landmarkBlocks.find((b) => b.landmark === a1) || g.map.landmarkBlocks[0];
      const v = window.__ypView && window.__ypView(a1, +a2 || 0, blk);
      if (v && v.enter) {
        const door = g.city.doors.find((d) => d.building && (d.building.type === v.enter || d.building.landmark === a1));
        g.interiors.enter(door); sim(0.5);
      } else { pl.pos.set(blk.cx, 0, blk.cz); sim(1); }
      look = v ? free(...v.cam) : free(blk.cx - 20, 6, blk.cz - 20, blk.cx, 2, blk.cz);
      info.blok = [blk.cx, blk.cz];
    } else if (kind === 'dag' || kind === 'gunbatimi') {
      const T = window.__terrain, M = T.MOUNTAIN, s = M.summit, k = +(a1 || 0);
      const views = [[-60, 40, 0], [-150, 25, 1], [40, -120, 2], [-90, 30, 3]];
      const [dx, dz] = views[k % views.length];
      const cx = s.x + dx * (k === 1 ? 1.6 : 1), cz = s.z + dz * (k === 2 ? 1.4 : 1), cy = (T.terrainHeight(cx, cz) ?? 0) + (k === 1 ? 40 : 4);
      pl.pos.set(cx, (T.terrainHeight(cx, cz) ?? 0) + 0.2, cz); sim(1);
      look = free(cx, cy, cz, s.x, (T.terrainHeight(s.x, s.z) ?? 30) * (k === 1 ? 0.7 : 0.6), s.z);
    }
    hideUI();
    g.city.updateCamera && g.city.updateCamera(g.camera);
    window.__look = look; look();
    g.render(); look(); g.render();
    return info;
  }, which);
  console.log('YPSHOT ' + which + ' ' + JSON.stringify(r));
  await p.evaluate(() => { game.loop = () => {}; window.__look(); game.render(); });
  const name = which.replace(/:/g, '-');
  await p.screenshot({ path: `${out}/yp-${name}.jpg`, type: 'jpeg', quality: 70, timeout: 240000 });
};
