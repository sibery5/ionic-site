// [A1/A3] 3B harita + ayarlar (hava/saat) testi.
//   SETTINGS='{"quality":"low"}' NOSHOT=1 node scripts/test/play.js file://$PWD/app/index.html .testout/map3d $PWD/scripts/test/map3d-steps.js
// Ölçer: harita sahnesi önceden hazır mı, ilk açılış süresi (≤ 150 ms), yeniden çizim süresi, döndürme/eğme, lejant gizle/göster,
// tık → rota; hava kilidi (sis anında, otomatikte geçiş yok), saat kaydırıcı, zaman dursun. MAPSHOT=1: harita görüntüsü (jpeg).
const H = require('./harness.js');
module.exports = async (p, out) => {
  p.setDefaultTimeout(600000);
  const res = [];
  const check = (ok, msg) => { res.push((ok ? 'GEÇTİ ' : 'KALDI ') + msg); console.log((ok ? 'GEÇTİ ' : 'KALDI ') + msg); };
  await H.start(p); await H.install(p);
  await p.waitForFunction(() => !!game._map3d, null, { timeout: 120000 });
  const pre = await p.evaluate(() => ({ baseMs: game._mapBaseMs, buildMs: game._map3d.buildMs, n: game.map.buildings.length, progs: game.renderer.info.programs.length }));
  check(true, 'Harita önceden hazır ' + JSON.stringify(pre));
  // 1) ilk açılış
  const op = await p.evaluate(() => {
    while (game.ui.modalStack.length) game.ui.closeModal();
    const pr0 = game.renderer.info.programs.length;
    const m = game.ui.mapScreen();
    const pr1 = game.renderer.info.programs.length;
    const t0 = performance.now(); for (let i = 0; i < 5; i++) m.redraw(); const ms = (performance.now() - t0) / 5;
    const t1 = performance.now(); for (let i = 0; i < 3; i++) { m.rotate(0.01, 0); m.redraw(); } const vms = (performance.now() - t1) / 3;
    m.rotate(-0.03, 0);
    return { openMs: m.openMs, newPrograms: pr1 - pr0, redrawMs: Math.round(ms * 10) / 10, viewChangeMs: Math.round(vms * 10) / 10, calls: game.renderer.info.render.calls, tris: game.renderer.info.render.triangles, legend: document.querySelectorAll('.bm-legend .li').length };
  });
  check(op.openMs <= 150, 'İlk harita açılışı ' + op.openMs + ' ms (≤ 150) ' + JSON.stringify(op));
  check(op.newPrograms === 0, 'Açılışta yeni gölgelendirici derlenmedi (' + op.newPrograms + ')');
  check(op.legend > 10, 'Lejant satırları ' + op.legend);
  // 2) döndür / eğ / yakınlaştır, oyuncu ekranda
  const rot = await p.evaluate(() => {
    const m = game.ui.topModal(); const v = m.view;
    const y0 = v.yaw, p0 = v.pitch, z0 = v.zoom;
    m.rotate(0.6, 10); m.zoomAt(1.5); m.redraw();
    const c = m.canvas.getBoundingClientRect();
    const w = m.toWorld(c.left + c.width / 2, c.top + c.height / 2);
    return { yaw: [y0, v.yaw], pitch: [p0, v.pitch], zoom: [z0, v.zoom], centerErr: Math.round(Math.hypot(w.x - v.cx, w.z - v.cz) * 10) / 10 };
  });
  check(rot.yaw[1] !== rot.yaw[0] && rot.pitch[1] > rot.pitch[0] && rot.zoom[1] > rot.zoom[0], 'Döndür/eğ/yakınlaştır ' + JSON.stringify(rot));
  check(rot.centerErr < 2, 'Ekran ortası = harita hedefi (zemin ışını) hata ' + rot.centerErr + ' m');
  // 3) lejant: kategori gizle/göster ve kalıcılık
  const lg = await p.evaluate(() => {
    const row = document.querySelector('.bm-legend .li[data-cat="dukkan"]');
    row.click(); const off = row.classList.contains('off'); const stored = localStorage.getItem('istanbul-mafia-maphidden');
    row.click(); return { off, on: !row.classList.contains('off'), stored };
  });
  check(lg.off && lg.on && /dukkan/.test(lg.stored || ''), 'Lejant: dükkânlar gizlendi/gösterildi, seçim kalıcı ' + JSON.stringify(lg));
  // 4) tık → rota
  await p.evaluate(() => game.setWaypoint(null));
  const box = await p.evaluate(() => { const m = game.ui.topModal(); m.rotate(-0.6, -10); m.redraw(); const r = m.canvas.getBoundingClientRect(); return { x: r.left + r.width * 0.42, y: r.top + r.height * 0.45 }; });
  await p.mouse.move(box.x, box.y); await p.mouse.down(); await p.mouse.up();
  const wp = await p.evaluate(() => ({ wp: game.waypoint, gps: !!game.gpsTarget }));
  check(!!wp.wp && wp.gps, 'Tık → rota işareti ' + JSON.stringify(wp));
  if (process.env.MAPSHOT) {
    await p.evaluate(() => { const m = game.ui.topModal(); m.view.zoom = 0.75; m.view.pitch = 52; m.view.yaw = 0.25; m.redraw(); });
    await p.screenshot({ path: out + '/a-harita3b.jpg', type: 'jpeg', quality: 62 });
  }
  await p.evaluate(() => game.ui.closeModal());
  // 5) ayarlar: hava kilidi, saat, zaman dursun
  const wx = await p.evaluate(() => {
    const g = game, s = g.settings, e = g.env;
    s.weatherMode = 'fog'; g.applySettings(true);
    const fog1 = { type: e.weatherType, lock: e.weatherLock };
    sim(2);
    fog1.far = Math.round(g.scene.fog.far);
    // kilitliyken uzun süre beklense de hava değişmez
    e.weatherTimer = 0; sim(1); fog1.after = e.weatherType;
    s.weatherMode = 'rain'; g.applySettings(true); sim(1);
    const rain = { type: e.weatherType, amt: +e.rainAmount.toFixed(2) };
    s.weatherMode = 'auto'; g.applySettings(true);
    const auto = e.weatherLock;
    // saat: dursun
    s.timeFlow = false; g.applySettings(true);
    e.time = 18.6; const t0 = e.time; sim(5); const t1 = e.time;
    s.timeFlow = true; g.applySettings(true); sim(5); const t2 = e.time;
    // ayar sekmesi açılıyor mu
    g.ui.settingsMenu('world');
    const rows = [...document.querySelectorAll('.settings .srow label')].map((l) => l.firstChild.textContent);
    const chips = document.querySelectorAll('.settings .srow[data-key="weatherMode"] .chip').length;
    g.ui.closeAll();
    return { fog1, rain, auto, t0, t1, t2: +t2.toFixed(3), rows, chips };
  });
  check(wx.fog1.type === 'fog' && wx.fog1.lock === 'fog' && wx.fog1.after === 'fog' && wx.fog1.far <= 260, 'Sis anında ve kilitli ' + JSON.stringify(wx.fog1));
  check(wx.rain.type === 'rain' && wx.rain.amt > 0.3, 'Yağmur anında ' + JSON.stringify(wx.rain));
  check(wx.auto === null, 'Otomatik hava kilidi kaldırır');
  check(wx.t1 === wx.t0 && wx.t2 > wx.t1, `Zaman dursun/aksın: ${wx.t0} → ${wx.t1} → ${wx.t2}`);
  check(wx.chips === 7 && wx.rows.includes('Saat') && wx.rows.includes('Zaman'), 'Hava ve saat sekmesi ' + JSON.stringify(wx.rows));
  const fails = res.filter((r) => r.startsWith('KALDI'));
  console.log(`SONUÇ: ${res.length - fails.length}/${res.length} geçti`);
};
