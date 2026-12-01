// [Ş4] Şehrin eksikleri: yaklaşma koridoru engelsiz, hareket eden uçak çarpışması/bekleme, İstiklal (yaya caddesi,
// babalar, tramvay gidip gelir/bekler/çarpışır, kalabalık), adlı bar tabelaları.
//   SETTINGS='{"quality":"low"}' NOSHOT=1 SHOTS=0 node scripts/test/play.js file://$PWD/app/index.html .testout/s4 $PWD/scripts/test/s4-steps.js
const H = require('./harness.js');
module.exports = async (p) => {
  await H.start(p); await H.install(p);
  let fail = 0;
  const check = (name, ok, info) => { console.log((ok ? 'OK   ' : 'FAIL ') + name, info !== undefined ? JSON.stringify(info) : ''); if (!ok) fail++; };
  await p.evaluate(() => { const g = game; g.player.god = true; g.wanted.reset && g.wanted.reset(); g.wanted.disabled = true; });
  // ---- 1) yaklaşma koridoru: pist ekseni ±16 m, eşikten güneye; 3° süzülüş (teker koyma z −500, approach.js) altında kalmalı ----
  const a = await p.evaluate(() => {
    const cols = game.physics.city, over = [];
    for (const b of cols.boxes) {
      if (b.moving || b.x1 < 930 || b.x0 > 962 || b.z1 < -412 || b.z0 > 400) continue;
      const lim = (Math.max(b.z0, -412) + 500) * 0.052;
      if (b.y1 > lim - 1.5) over.push({ tag: b.tag, x: Math.round((b.x0 + b.x1) / 2), z: Math.round(b.z0), y1: +b.y1.toFixed(1), glide: +lim.toFixed(1) });
    }
    over.sort((p, q) => (q.y1 - q.glide) - (p.y1 - p.glide));
    return { n: over.length, top: over.slice(0, 8), capped: game.map.approachCapped };
  });
  check('Yaklaşma koridoru: süzülüş hattına 1,5 m\'den yakın engel yok', a.n === 0, a);
  // ---- 2) hareket eden uçak: önüne konan araçta durur, araç gidince devam eder; içinden geçilmez ----
  const f = await p.evaluate(() => {
    const g = game, AP = g.city.airport, F = AP.flyers[0], R = {};
    // uçağı pist 1 iniş koşusunun ortasına sar (yerde, −z yönünde): t ≈ 30 sn
    const m = F.m;
    for (let i = 0; i < 260 && !(m.visible && m.position.y < 0.05 && m.position.x > 940 && m.position.z < -500 && m.position.z > -650); i++) sim(0.5); R.start = [Math.round(m.position.x), +m.position.y.toFixed(1), Math.round(m.position.z)];
    const c = g.vehicles.add('sedan', 946, m.position.z - 35, 0); c.ai = null; c.parked = true; c.owned = true; c.mission = 'prop';
    sim(8); R.stopZ = Math.round(m.position.z); R.gap = Math.round(m.position.z - c.pos.z); R.wait = +F.wait.toFixed(1); R.carZ = Math.round(c.pos.z);
    // çarpışma: yandan araçla gövdeye sür
    const hx = m.position.x, hz = m.position.z;
    const v = g.vehicles.add('sedan', hx + 14, hz, -Math.PI / 2); v.ai = null; v.vx = -14; v.vz = 0;
    for (let i = 0; i < 60; i++) { v.controls.throttle = 0; sim(1 / 30); }
    R.ram = { x: +v.pos.x.toFixed(1), planeX: Math.round(hx), passed: v.pos.x < hx - 1 };
    g.vehicles.remove(v); g.vehicles.remove(c);
    sim(6); R.resumeZ = Math.round(m.position.z);
    return R;
  });
  check('Uçak: önündeki araçta durur (≥ 4 m boşluk, bekler)', f.gap > 4 && f.wait > 3 && f.stopZ > f.carZ, f);
  check('Uçak: yandan sürülen araç gövdeden geçmez', !f.ram.passed, f.ram);
  check('Uçak: yol açılınca devam eder', f.resumeZ < f.stopZ - 20, { stopZ: f.stopZ, resumeZ: f.resumeZ });
  // ---- 3) İstiklal ----
  const s = await p.evaluate(() => {
    const g = game, I = g.city.istiklal, map = g.map, pl = g.player, R = {};
    if (!I) return { none: true };
    const X = I.tram.m.position.x;
    R.edges = map.edges.filter((e) => Math.abs(e.a.x - X) < 1 && Math.abs(e.b.x - X) < 1 && Math.min(e.a.z, e.b.z) > -290 && Math.max(e.a.z, e.b.z) < -30).length;
    R.ped = map.roads.filter((r) => r.ped).length;
    // tramvay gidip gelir
    const T = I.tram; T.dwell = 0; const z0 = T.z; pl.pos.set(X + 30, 0, -150); sim(6); R.tramMove = +(T.z - z0).toFixed(1) * T.dir; R.blk0 = T.blocker; R.tz = [Math.round(z0), Math.round(T.z), T.dir, +T.dwell.toFixed(1)];
    // önünde oyuncu → durur
    pl.pos.set(X, 0, T.z + T.dir * 10.8); pl.vy = 0; sim(4); const zs = T.z; sim(3);
    R.tramWait = +T.wait.toFixed(1); R.tramStill = +Math.abs(T.z - zs).toFixed(2); R.gap = +((pl.pos.z - T.z) * T.dir - 4.8).toFixed(1);
    pl.pos.set(X + 4, 0, -150); sim(4); R.tramResume = +Math.abs(T.z - zs).toFixed(1);
    // içinden yürünmez: tramvaya doğru yürü (x ekseninde)
    T.dwell = 100; T.v = 0; sim(0.1);
    pl.pos.set(X + 4, 0, T.z); pl.vy = 0; sim(0.2); hold('KeyW', true); sim(3, () => { pl.camYaw = -Math.PI / 2; }); hold('KeyW', false);
    R.walkX = +(pl.pos.x - X).toFixed(2); T.dwell = 0;
    // babalar: araç caddeye giremez (kuzey ucundan güneye sür)
    const v = g.vehicles.add('sedan', X - 3, I.tram.zA - 30, 0); v.ai = null;
    pl.pos.set(X - 3, 0, I.tram.zA - 34); g.enterVehicle(v, true); hold('KeyW', true); sim(6); hold('KeyW', false);
    R.carZ = +v.pos.z.toFixed(1); R.bollardZ = +(I.tram.zA - I.tram.zA).toFixed(0); g.vehicles.ejectDriver(v); g.vehicles.remove(v);
    // [SON3] kavşak köşesindeki kaldırımdan (taşıt yolu dışı, iki yan) da girilemez — trafikte yana itilen araç buradan geçiyordu
    R.sideZ = [-7, 7].map((o) => { const w = g.vehicles.add('sedan', X + o, -286, 0); w.ai = null; pl.pos.set(X + o, 0, -290); g.enterVehicle(w, true); hold('KeyW', true); sim(6); hold('KeyW', false); const z = +w.pos.z.toFixed(1); g.vehicles.ejectDriver(w); g.vehicles.remove(w); return z; });
    // kalabalık
    pl.pos.set(X + 2, 0, -150); sim(25); R.crowd = I.crowd.length;
    R.onStreet = g.npcs.list.filter((n) => !n.dead && Math.abs(n.pos.x - X) < 5.5 && n.pos.z > -285 && n.pos.z < -40).length;
    R.faces = I.stats.faces;
    return R;
  });
  check('İstiklal: araç grafiğinde kenar yok, yol taş döşeme (ped)', !s.none && s.edges === 0 && s.ped >= 3, s);
  check('İstiklal: tramvay rayda gider', s.tramMove > 5, { m: s.tramMove });
  check('İstiklal: önündeki yayada durur bekler, yol açılınca sürer', s.tramWait > 2 && s.tramStill < 0.3 && s.gap > 0.5 && s.tramResume > 2, s);
  check('İstiklal: tramvayın içinden yürünmez', s.walkX > 1.0, { walkX: s.walkX });
  check('İstiklal: araç babaları geçemez', s.carZ < -287 + 6, { carZ: s.carZ });
  check('İstiklal: kaldırımdan da babaların yanından geçilemez', s.sideZ.every((z) => z < -287 + 6), { sideZ: s.sideZ });
  check('İstiklal: kalabalık (≥ 10 yaya caddede)', s.onStreet >= 10, { crowd: s.crowd, onStreet: s.onStreet });
  // ---- 4) Adalar: kara, köşk, araçsız, vapur hattı ----
  const d = await p.evaluate(() => {
    const g = game, pl = g.player, A = g.city.adalar, R = { stats: A && A.stats };
    const isl = [[-560, 935], [-265, 932]];
    R.ground = isl.map(([x, z]) => g.physics.groundAt(x, z));
    R.edges = g.map.edges.filter((e) => e.a.z > 860 || e.b.z > 860).length;
    R.kosk = g.map.buildings.filter((b) => b.island).length;
    // adada yürü (su değil, yere basar)
    pl.pos.set(-560, 0.2, 905); pl.vy = 0; sim(1); hold('KeyW', true); sim(3, () => { pl.camYaw = 0; }); hold('KeyW', false);
    R.walk = { y: +pl.pos.y.toFixed(2), swim: !!pl.swimming, water: g.physics.inWater(pl.pos.x, pl.pos.z) };
    sim(12); R.crowd = A ? A.crowd.length : 0;
    // vapur: Büyükada hattı (rotası 'buyukada' iskelesinde biter)
    const f = g.ships.list.find((s) => s.route && s.route.some((q) => q.dock === 'buyukada'));
    R.ferry = !!f;
    if (f) { const p0 = [f.pos.x, f.pos.z]; let grounds0 = g.ships.stats.groundings; sim(40); R.ferryMove = Math.round(Math.hypot(f.pos.x - p0[0], f.pos.z - p0[1])); R.ferryLand = g.physics.groundAt(f.pos.x, f.pos.z) === 0; R.ground0 = g.ships.stats.groundings - grounds0; }
    return R;
  });
  check('Adalar: iki ada kara (zemin 0), köşkler var, araç yolu yok', d.ground.every((y) => y === 0) && d.kosk >= 8 && d.edges === 0, d);
  check('Adalar: adada yürünür (yüzme yok)', !d.walk.swim && !d.walk.water && d.walk.y < 0.6, d.walk);
  check('Adalar: ada halkı yürür', d.crowd >= 3, { crowd: d.crowd });
  check('Adalar: vapur hattı çalışır (40 sn\'de ≥ 60 m, karaya oturmaz)', d.ferry && d.ferryMove >= 60 && !d.ferryLand, d);
  // ---- 5) tabelalar ----
  const t = await p.evaluate(() => {
    const bars = game.map.buildings.filter((b) => b.bar);
    const at = game.city.signAtlas;
    return { bars: bars.map((b) => [b.name, at.uv('nm:' + b.name)[2] > 0.01]), kafe: game.map.buildings.filter((b) => b.type === 'kafe' && !b.bar).map((b) => at.uv('nm:' + b.name)[2] > 0.01).filter(Boolean).length, tunel: at.uv('sp:tunel')[2] > 0.01 };
  });
  check('Tabela: bar sokağındaki her bar kendi adlı tabelasında', t.bars.length >= 3 && t.bars.every((b) => b[1]) && t.tunel, t);
  console.log('SONUÇ: ' + (fail ? 'FAIL ' + fail : 'OK'));
};
