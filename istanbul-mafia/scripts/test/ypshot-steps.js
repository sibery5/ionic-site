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
    const [kind, a1, a2, a3] = which.split(':'); // [SON2] dag:2:<yükseklik>:<yön°> (0 doğu, -40 kuzeydoğu, +40 güneydoğu)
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
      // simge avlusu: a1 blok kimliği (rumelihisari, topkapi), a2 açı
      const blk = g.map.landmarkBlocks.find((b) => b.landmark === a1);
      const k = +a2 || 0, { x0, x1, z0, z1, cx, cz } = blk;
      pl.pos.set(cx, 0, cz); sim(1.5);
      if (a1 === 'rumelihisari') look = k === 0 ? free(x1 - 6, 2.2, cz + 3, cx - 4, 1.5, z0 + 12) : free(x0 + 20, 11.5, z0 + 4.3, cx + 6, 0, cz + 6);
      else look = k === 0 ? free(x0 + 9, 2.0, cz + 6, x1 - 10, 1.5, cz - 4) : free(cx + 2, 2.0, z1 - 6, cx + 4, 2.5, z0 + 8);
      info.blok = [Math.round(cx), Math.round(cz)];
    } else if (kind === 'lmi') {
      // simge iç mekânı: a1 kapı adının parçası, a2 açı (0: girişten içeri, 1: içeriden kapıya/yukarı)
      const re = new RegExp(a1, 'i'), door = g.city.doors.find((d) => d.building && re.test(d.building.name || ''));
      pl.pos.set(door.x, 0, door.z); sim(0.5);
      const ctx = g.interiors.enter(door); sim(1);
      const d = ctx.d || 10, w = ctx.w || 10, k = +a2 || 0;
      look = k === 0 ? free(0.6, 1.7, d / 2 - 1.2, -0.3, k === 0 ? 2.4 : 1.6, -d / 2) : free(-w / 2 + 1.2, 1.6, -d / 2 + 1.5, w / 4, (ctx.h || 5) * 0.75, d / 4);
      info.ad = door.building.name; info.w = w; info.d = d;
    } else if (kind === 'dag' || kind === 'gunbatimi') {
      // 0: dağ yolundan zirveye · 1: şehirden dağa (uzak) · 2: zirveden doğuya, katmanlı sırtlara · gün batımı: 1 numaralı açı
      const T = window.__terrain, M = T.MOUNTAIN, s = M.summit, k = kind === 'gunbatimi' ? 1 : +(a1 || 0), th = (x, z) => T.terrainHeight(x, z) ?? 0;
      let cx, cz, cy, tx, ty, tz;
      if (k === 0) { const a = M.road[Math.floor(M.road.length * 0.3)]; cx = a.x; cz = a.z; cy = th(cx, cz) + 3.5; tx = s.x; tz = s.z; ty = th(s.x, s.z); }
      else if (k === 1) { cx = M.x0 - 260; cz = (M.z0 + M.z1) / 2 + 60; cy = 45; tx = s.x; tz = s.z; ty = th(s.x, s.z) * 0.6; }
      else { cx = s.x - 10; cz = s.z + 20; cy = th(cx, cz) + (+(a2 || 30)); const yw = (+(a3 || 0)) * Math.PI / 180; tx = s.x + 600 * Math.cos(yw) - 80 * Math.sin(yw); tz = s.z - 80 * Math.cos(yw) + 600 * Math.sin(yw); ty = cy + 25 - (+(a2 || 30)) * 0.5; } // [SON] eski +14 m: kamera tepe ağacının tacının içindeydi; a2 = zirveden yükseklik
      if (kind === 'gunbatimi') g.env.time = 17.7;
      pl.pos.set(cx, th(cx, cz) + 0.2, cz); sim(1);
      look = free(cx, cy, cz, tx, ty, tz);
      info = { cam: [cx, cy, cz].map(Math.round), hedef: [tx, ty, tz].map(Math.round), zirve: [s.x, th(s.x, s.z), s.z].map(Math.round), saat: g.env.time, gece: +g.env.nightFactor.toFixed(2) };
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
