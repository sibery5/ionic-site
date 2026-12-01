// [YK] Yokuşlu semt (Galata–Cihangir–Karaköy): oyuncu tepeye yürür/iner, merdivenden çıkar/iner, araç tepeye çıkar/iner
// (teker-zemin farkı ≤ 5 cm, havaya kalkma/gömülme yok), yokuşta yavaşlar/hızlanır, park eden araç kaymaz, araç merdivene
// giremez, yayalar ve trafik bölgede takılmadan döner, işaret ve Galata Kulesi zemine oturur. Kare: YKSHOT=0..2 (quality high).
//   SETTINGS='{"quality":"low"}' NOSHOT=1 SHOTS=0 node scripts/test/play.js file://$PWD/app/index.html .testout/yk $PWD/scripts/test/yokus-steps.js
const H = require('./harness.js');
const VIEWS = [
  // ad, kamera x y z, bakış x y z
  ['yokus', 186, 3.2, -104, 60, 14, -111], // Tophane kıyısından Cihangir yokuşu (z = −111 sokağı)
  ['merdiven', -29, 2.4, 58, -29, 9, -10], // Kamondo Yokuşu merdiveni, alttan
  ['galata', -29, 6.5, 18, -88, 14, 10], // Kamondo merdiveni ortasından Galata meydanı ve istinat duvarı
];
module.exports = async (p, out) => {
  p.setDefaultTimeout(900000);
  await H.start(p); await H.install(p);
  if (process.env.YKSHOT !== undefined) {
    const [name, x, y, z, tx, ty, tz] = VIEWS[+process.env.YKSHOT];
    await p.evaluate(({ x, y, z, tx, ty, tz }) => {
      game.env && game.env.setTime && game.env.setTime(15);
      game.player.pos.set(x - 3, window.__terrain.groundY(x - 3, z), z); sim(0.5);
      const c = game.camera; game.cameraOverride = true;
      game.updateGame = ((u) => function (dt, t) { u.call(this, dt, t); c.position.set(x, y + window.__terrain.groundY(x, z), z); c.lookAt(tx, ty, tz); })(game.updateGame);
      sim(1.5);
    }, { x, y, z, tx, ty, tz });
    const data = await p.evaluate(() => { game.render(); return game.renderer.domElement.toDataURL('image/jpeg', 0.7); });
    require('fs').writeFileSync(`${out}-${name}.jpg`, Buffer.from(data.split(',')[1], 'base64'));
    console.log('shot', name);
    return;
  }
  const r = await p.evaluate(async () => {
    const g = game, pl = g.player, { groundY, HILL } = window.__terrain;
    g.loop = () => {}; pl.god = true;
    const out = { top: +HILL.top.toFixed(1), terrace: HILL.terrace && HILL.terrace.y, stairs: HILL.stairs.length, city: g.city.yokus && g.city.yokus.stats };
    const inH = (x, z) => x > HILL.x0 && x < HILL.x1 && z > HILL.z0 && z < HILL.z1;
    const face = (x, z) => { pl.heading = pl.camYaw = Math.atan2(x - pl.pos.x, z - pl.pos.z); };
    // 1) oyuncu: Tophane kıyısından (x = 184) z = −111 sokağında tepeye yürür ve iner
    const walk = (tx, tz, sec) => {
      let maxErr = 0, air = 0;
      for (let k = 0; k < sec * 30; k++) {
        face(tx, tz); hold('KeyW', true); hold('ShiftLeft', true); sim(1 / 30);
        if (Math.hypot(tx - pl.pos.x, tz - pl.pos.z) < 1.5) break;
        const e = pl.pos.y - groundY(pl.pos.x, pl.pos.z); maxErr = Math.max(maxErr, Math.abs(e)); if (!pl.grounded) air++;
      }
      hold('KeyW', false); hold('ShiftLeft', false); sim(0.3);
      return { at: [+pl.pos.x.toFixed(1), +pl.pos.y.toFixed(2), +pl.pos.z.toFixed(1)], maxErr: +maxErr.toFixed(3), airFrames: air };
    };
    // trafik ve yaya kapalı (çarpışma ölçümü bozmasın); 6. adımda yeniden açılır. Yürüyüş yol ekseninde (sokak eşyası yok)
    g.vehicles.spawnT = 1e9; for (const c of g.vehicles.list.slice()) if (c.ai) g.vehicles.remove(c);
    const ZR = -111.13;
    pl.pos.set(184, 0, ZR); pl.vy = 0; sim(0.5);
    out.footUp = walk(40, ZR, 40);
    out.footDown = walk(184, ZR, 40);
    // 2) merdiven: Kamondo Yokuşu alttan üste, sonra aşağı
    const S = HILL.stairs[0];
    pl.pos.set(S.x, 0.1, S.z1 + 4); pl.vy = 0; sim(0.5);
    out.stairUp = walk(S.x, S.z0 - 1, 40);
    out.stairDown = walk(S.x, S.z1 + 4, 40);
    // 3) araç: z = −111 sokağında tepeye çık, in; teker-zemin farkı (4 teker, gövde dönüşüyle)
    const V3 = new pl.pos.constructor();
    const wheelErr = (v) => {
      v.mesh.position.copy(v.pos); v.sync(); v.mesh.updateMatrixWorld(true);
      let m = 0; const L = v.def.len * 0.45, W = v.def.wid * 0.45;
      for (const [lx, lz] of [[W, L], [-W, L], [W, -L], [-W, -L]]) { V3.set(lx, 0, lz).applyMatrix4(v.mesh.matrixWorld); m = Math.max(m, Math.abs(V3.y - groundY(V3.x, V3.z))); }
      return m;
    };
    const v = g.vehicles.add('sedan', 186, -108.5, -Math.PI / 2); g.enterVehicle(v, true); sim(0.5);
    const drive = (tx, sec, thr) => {
      let werr = 0, wAt = null, maxY = -1, minY = 99, vmax = 0, flat = null;
      for (let k = 0; k < sec * 30; k++) {
        const want = Math.atan2(tx - v.pos.x, (-108.5) - v.pos.z); let d = want - v.heading; d = Math.atan2(Math.sin(d), Math.cos(d));
        hold('KeyW', thr > 0); hold('KeyS', thr < 0); hold('KeyA', d > 0.04); hold('KeyD', d < -0.04);
        sim(1 / 30);
        if (inH(v.pos.x, v.pos.z) && v.pos.x < 176 && v.pos.x > 30) { const e = wheelErr(v); if (e > werr) { werr = e; wAt = [+v.pos.x.toFixed(1), +v.pos.z.toFixed(1), +(v.roadPitch || 0).toFixed(3), +(v.roadRoll || 0).toFixed(3), !!v.flip, Math.round(v.hp)]; } }
        maxY = Math.max(maxY, v.pos.y); minY = Math.min(minY, v.pos.y); vmax = Math.max(vmax, Math.hypot(v.vx, v.vz));
        if (Math.abs(v.pos.x - tx) < 4) break;
      }
      for (const k of ['KeyW', 'KeyS', 'KeyA', 'KeyD']) hold(k, false);
      return { x: +v.pos.x.toFixed(1), y: +v.pos.y.toFixed(2), maxY: +maxY.toFixed(1), wheelErrCm: +(werr * 100).toFixed(1), kmhMax: Math.round(vmax * 3.6), wAt, hp: Math.round(v.hp) };
    };
    out.carUp = drive(40, 40, 1);
    hold('KeyS', true); sim(3); hold('KeyS', false); sim(0.5); // dur
    v.heading += Math.PI; v.vx = v.vz = 0; v.fs = 0; sim(0.2);
    out.carDown = drive(184, 40, 1);
    // yokuş etkisi: aynı vitesten bırakınca yokuş aşağı hızlanır, yukarı yavaşlar; park edince kaymaz
    const coast = (x, heading, sec) => { v.pos.set(x, 0, -108.5); v.heading = heading; const s0 = 8; v.vx = Math.sin(heading) * s0; v.vz = Math.cos(heading) * s0; v.fs = s0; sim(sec); return +(Math.hypot(v.vx, v.vz) * Math.sign(v.vx * Math.sin(heading) + v.vz * Math.cos(heading))).toFixed(2); };
    out.coastUp = coast(150, -Math.PI / 2, 2); // batıya = yukarı
    out.coastDown = coast(90, Math.PI / 2, 2); // doğuya = aşağı
    out.coastFlat = (() => { v.pos.set(-300, 0, -108.5); v.heading = Math.PI / 2; v.vx = 8; v.vz = 0; v.fs = 8; sim(2); return +Math.hypot(v.vx, v.vz).toFixed(2); })();
    v.pos.set(120, 0, -108.5); v.heading = -Math.PI / 2; v.vx = v.vz = 0; v.fs = 0; sim(0.3);
    g.vehicles.ejectDriver(v); sim(0.5);
    const p0 = v.pos.clone(); sim(10);
    out.parkedSlideM = +Math.hypot(v.pos.x - p0.x, v.pos.z - p0.z).toFixed(3);
    out.parkedSlope = +(Math.tan(-(v.roadPitch || 0)) * 100).toFixed(1);
    // 4) araç merdivene giremez
    const v2 = g.vehicles.add('sedan', S.x, S.z1 + 6, Math.PI); g.enterVehicle(v2, true); sim(0.3);
    hold('KeyW', true); sim(6); hold('KeyW', false);
    out.carStairZ = +v2.pos.z.toFixed(1); out.stairMouth = +S.z1.toFixed(1);
    g.vehicles.ejectDriver(v2); sim(0.3);
    // 5) Galata Kulesi ve işaret zemine oturuyor
    const lm = g.map.landmarkBlocks.find((b) => b.landmark === 'galata');
    const gb = g.physics.city.boxes.find((b) => b.tag === 'galataB');
    out.galata = { ground: +groundY(lm.cx, lm.cz).toFixed(2), bodyY0: gb && +gb.y0.toFixed(2), terraceY: HILL.terrace.y };
    // bina tabanı: yokuştaki binaların çarpışma kutusu kapı kotunda başlar, kaidesi en alçak zemine iner
    let bErr = 0, bN = 0;
    for (const bx of g.physics.city.boxes) { const b = bx.tag; if (!b || typeof b !== 'object' || !b.yk) continue; bN++; bErr = Math.max(bErr, Math.abs(bx.y1 - (b.yk.base + b.h)), Math.max(0, bx.y0 - (b.yk.lo - 0.1))); }
    out.buildings = { n: bN, errM: +bErr.toFixed(2) };
    const ms = g.missions.story; ms.set([{ x: 100, z: -150, r: 3, color: 0xffcc00 }]); ms.update();
    out.marker = { y: +ms.meshes[0].position.y.toFixed(2), ground: +groundY(100, -150).toFixed(2) };
    ms.set([]);
    // 6) yaya ve trafik: oyuncu tepe yakınında, 60 sn; bölgedeki yaya/araç zemin farkı ve takılan araç
    pl.pos.set(20, groundY(20, -105), -105); pl.vy = 0; g.vehicles.spawnT = 0;
    const lm2 = lm; let pedBad = 0; const badList = [];
    const seen = new Map(); let pedErr = 0, carErr = 0, peds = 0, cars = 0;
    const t0 = performance.now();
    for (let s = 0; s < 60; s++) {
      sim(1);
      // [SON3] araçta yolcu (ambulans sağlıkçısı, ekip): koltuk kotunda oturur (sitting, passengerOf) — zemin ölçümü dışında
      for (const n of g.npcs.list) if (!n.dead && !n.vehicle && !n.inVehicle && !n.passengerOf && !n.cargoOf && inH(n.pos.x, n.pos.z) && !n.vault && !n.ragdoll && Math.hypot(n.pos.x - lm2.cx, n.pos.z - lm2.cz) > 12) { peds++; const e = Math.abs(n.pos.y - groundY(n.pos.x, n.pos.z)); if (e > 0.3) { pedBad++; if (badList.length < 8) badList.push([n.type || n.role, n.state, n.sitting ? 'sit' : '', +n.pos.x.toFixed(1), +n.pos.y.toFixed(2), +n.pos.z.toFixed(1), +groundY(n.pos.x, n.pos.z).toFixed(2), n.inInterior ? 'in' : '']); } pedErr = Math.max(pedErr, e); }
      for (const c of g.vehicles.list) if (c.ai && c.kind === 'car' && inH(c.pos.x, c.pos.z) && !c.destroyed) {
        cars++; carErr = Math.max(carErr, Math.abs(c.pos.y - groundY(c.pos.x, c.pos.z)));
        const k = seen.get(c) || { x: c.pos.x, z: c.pos.z, still: 0 };
        if (Math.hypot(c.pos.x - k.x, c.pos.z - k.z) < 0.5) k.still++; else { k.still = 0; k.x = c.pos.x; k.z = c.pos.z; }
        seen.set(c, k);
      }
    }
    let stuck = 0; for (const [c, k] of seen) if (k.still >= 25 && g.vehicles.list.includes(c) && !c.ai.empty) stuck++;
    out.life = { pedSamples: peds, pedBad, badList, stuckList: [...seen].filter(([c, k]) => k.still >= 25 && g.vehicles.list.includes(c)).map(([c]) => [c.type, +c.pos.x.toFixed(1), +c.pos.z.toFixed(1), c.ai && c.ai.state, c.ai && c.ai.empty]), pedErr: +pedErr.toFixed(2), carSamples: cars, carErr: +carErr.toFixed(2), aiCars: seen.size, stuck25s: stuck, simMsPerSec: Math.round((performance.now() - t0) / 60) };
    const nav = g.physics.nav.stats; out.nav = { built: nav.built, buildMs: Math.round(nav.buildMs) };
    return out;
  });
  console.log('yokus', JSON.stringify(r));
  const ok = r.top >= 22 && r.footUp.at[1] > 15 && r.footUp.maxErr < 0.2 && r.footDown.at[1] < 1 && r.stairUp.at[1] > 10 && r.stairDown.at[1] < 1
    && r.carUp.maxY > 15 && r.carUp.wheelErrCm <= 5 && r.carDown.wheelErrCm <= 5 && r.carDown.y < 1
    && r.coastUp < r.coastFlat && r.coastDown > r.coastFlat && r.parkedSlideM < 0.05 && r.carStairZ > r.stairMouth
    && Math.abs(r.galata.bodyY0 - r.galata.terraceY) < 0.3 && r.buildings.n > 50 && r.buildings.errM < 0.05 && Math.abs(r.marker.y - r.marker.ground) < 0.05 && r.life.pedBad <= r.life.pedSamples * 0.01 && r.life.carErr < 0.3;
  console.log(ok ? 'YOKUŞ TAMAM' : 'YOKUŞ KALDI');
};
