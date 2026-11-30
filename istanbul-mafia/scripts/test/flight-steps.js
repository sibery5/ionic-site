// [UÇ] Uçuş kontrolleri: savaş uçağı (kalkış, 360° dönüş, bırakınca düz uçuş, kontrolsüz düşme yok, iniş ve durma)
// ve helikopter (kalkış, asılı kalma, ileri uçuş, dönüş, fareyle dönüş, yumuşak iniş, devrilme yok).
//   SETTINGS='{"quality":"low"}' NOSHOT=1 SHOTS=0 node scripts/test/play.js file://$PWD/app/index.html .testout/flight $PWD/scripts/test/flight-steps.js
const H = require('./harness.js');
module.exports = async (p, out) => {
  await H.start(p); await H.install(p);
  let fail = 0;
  const check = (name, ok, info) => { console.log((ok ? 'OK   ' : 'FAIL ') + name, info !== undefined ? JSON.stringify(info) : ''); if (!ok) fail++; };
  await p.evaluate(() => {
    const g = game, pl = g.player; pl.god = true; g.wanted.reset && g.wanted.reset(); g.wanted.disabled = true;
    window.__keys = (ks) => { for (const k of ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE', 'Space', 'ControlLeft', 'ShiftLeft']) hold(k, ks.includes(k)); };
    window.__st = (v) => {
      const N = new THREE_V(0, 0, 1).applyQuaternion(v.mesh.quaternion), U = new THREE_V(0, 1, 0).applyQuaternion(v.mesh.quaternion), R = new THREE_V(-1, 0, 0).applyQuaternion(v.mesh.quaternion);
      return { bank: Math.atan2(-R.y, U.y), climb: Math.asin(Math.max(-1, Math.min(1, N.y))), agl: v.pos.y - (v.lastGround || 0), sp: Math.hypot(v.vx, v.vy, v.vz) };
    };
  });
  await p.evaluate(() => { window.__rc = (v) => { if (Math.abs(v.pos.x) > 900 || Math.abs(v.pos.z) > 900) { v.pos.x *= -0.8; v.pos.z *= -0.8; } };
    window.THREE_V = game.camera.position.constructor; });
  // ---------- 1) jet: kalkış ----------
  const j1 = await p.evaluate(() => {
    const g = game, rw = { x: 946, z: -430 };
    const v = g.aircraft.add('jet', rw.x, rw.z, Math.PI); window.__j = v;
    g.enterVehicle(v, true);
    __keys(['KeyW']);
    let t = 0, tOff = -1, t10 = -1, vr = 0;
    for (let i = 0; i < 900 && !(t10 > 0 && t > t10 + 0.5); i++) sim(1 / 30, () => { t += 1 / 30; if (tOff < 0 && !v.grounded && v.pos.y > 0.5) { tOff = t; vr = v.speedA; } if (t10 < 0 && __st(v).agl > 10) t10 = t; });
    const R = { tOff: +tOff.toFixed(1), vrKmh: Math.round(vr * 3.6), t10: +t10.toFixed(1), z: Math.round(v.pos.z), y: +v.pos.y.toFixed(1), destroyed: v.destroyed };
    v.pos.set(0, 300, 0); // şehir ortasında yüksekte (dünya sınırına çarpmasın)
    return R;
  });
  check('Jet: kalkış ≤ 25 sn (10 m irtifa), burun ~180 km/s civarında kalkar, pist içinde', j1.t10 > 0 && j1.t10 <= 25 && j1.vrKmh >= 150 && j1.vrKmh <= 230 && j1.z > -965 && !j1.destroyed, j1);
  // ---------- 2) tırman, sonra bırak: 5 sn içinde düz uçuş ----------
  const j2 = await p.evaluate(() => {
    const v = window.__j;
    __keys(['KeyW', 'Space']); sim(3, () => __rc(v)); __keys(['KeyW']); sim(6, () => __rc(v));
    // yatış + burun yukarı ver, sonra tüm tuşları bırak
    __keys(['KeyA', 'Space']); sim(1.2, () => __rc(v));
    const s0 = __st(v);
    __keys([]); let t = 0, tLvl = -1;
    sim(8, () => { __rc(v); t += 1 / 30; const s = __st(v); if (tLvl < 0 && Math.abs(s.bank) < 0.09 && Math.abs(s.climb) < 0.06) tLvl = t; });
    const s1 = __st(v);
    return { bank0: +s0.bank.toFixed(2), climb0: +s0.climb.toFixed(2), tLevel: +tLvl.toFixed(1), bank: +s1.bank.toFixed(3), climb: +s1.climb.toFixed(3), agl: Math.round(s1.agl), kmh: Math.round(s1.sp * 3.6) };
  });
  check('Jet: tuş bırakılınca 5 sn içinde düz uçuş (yatış < 5°, tırmanış < 3,5°)', j2.tLevel >= 0 && j2.tLevel <= 5 && Math.abs(j2.bank0) > 0.4, j2);
  // ---------- 3) 360° dönüş (yalnız A) ----------
  const j3 = await p.evaluate(() => {
    const v = window.__j; __keys(['KeyW', 'KeyA']); v.pos.x = 0; v.pos.z = 0;
    const y0 = v.pos.y; let acc = 0, h = v.heading, t = 0, t360 = -1, minAgl = 1e9;
    sim(20, () => { t += 1 / 30; let dh = v.heading - h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); acc += dh; h = v.heading; minAgl = Math.min(minAgl, __st(v).agl); if (t360 < 0 && Math.abs(acc) >= Math.PI * 2) { t360 = t; __keys(['KeyW']); } });
    return { t360: +t360.toFixed(1), dy: Math.round(v.pos.y - y0), minAgl: Math.round(minAgl), destroyed: v.destroyed };
  });
  check('Jet: 360° dönüş tuşla ≤ 12 sn, irtifa kaybı < 60 m', j3.t360 > 0 && j3.t360 <= 12 && j3.dy > -60 && !j3.destroyed, j3);
  // ---------- 4) kontrolsüz düşme yok: 40 sn eller serbest (gaz yarıda) ----------
  const j4 = await p.evaluate(() => {
    const v = window.__j; __keys([]); v.throttleLv = 0.5;
    const y0 = v.pos.y; let minAgl = 1e9, minSp = 1e9;
    sim(40, () => { __rc(v); const s = __st(v); minAgl = Math.min(minAgl, s.agl); minSp = Math.min(minSp, s.sp); });
    // gaz sıfır: süzülür, stall yumuşak (burun düşer, hız toparlanır), takla atmaz
    v.throttleLv = 0; const yB = v.pos.y; v.pos.y = 390; let maxBank = 0, minSp2 = 1e9; const yA = v.pos.y;
    sim(20, () => { __rc(v); const s = __st(v); maxBank = Math.max(maxBank, Math.abs(s.bank)); minSp2 = Math.min(minSp2, s.sp); v.throttleLv = 0; });
    return { dy: Math.round(yB - y0), minAgl: Math.round(minAgl), minKmh: Math.round(minSp * 3.6), glideDy: Math.round(v.pos.y - yA), maxBank: +maxBank.toFixed(2), minKmh2: Math.round(minSp2 * 3.6), destroyed: v.destroyed };
  });
  check('Jet: 40 sn eller serbest irtifa korunur; gazsız süzülüşte takla yok', !j4.destroyed && Math.abs(j4.dy) < 40 && j4.minAgl > 30 && j4.maxBank < 0.3, j4);
  // ---------- 5) iniş ve durma (test oto-pilotu: süzülüş + flare, sonra S fren) ----------
  const j5 = await p.evaluate(() => {
    const g = game, v = window.__j;
    // pistin güneyinde (kuzey yaklaşımında yüksek bina var), pist yönünde (0, +z), 55 m/s, süzülüş çizgisi üstünde, takım açık. Oto-pilot fareyle (orantılı) burun verir.
    v.q.setFromEuler(new v.mesh.rotation.constructor(0, 0, 0, 'YXZ')); v.rate.set(0, 0, 0);
    v.pos.set(946, 31, -1360); v.V.set(0, 0, 55); v.throttleLv = 0.3; v.grounded = false; v.gear = true; v.mousePitch = 0;
    const zTD = -920; let t = 0, tStop = -1, maxSink = 0, td = null; const tr = []; const d0 = { destroyed: v.destroyed, hp: Math.round(v.hp), drv: !!v.driver };
    sim(50, () => {
      t += 1 / 30; const s = __st(v); const k = [];
      g.input.mouse.dy = 0;
      if (!v.grounded) {
        const ht = Math.max(0, (zTD - v.pos.z) * 0.07);
        const vyD = s.agl < 5 ? -0.8 : Math.max(-5, Math.min(2, (ht - s.agl) * 0.4 - s.sp * 0.07));
        const gD = Math.asin(Math.max(-0.3, Math.min(0.3, vyD / Math.max(20, s.sp)))) + Math.max(-0.05, Math.min(0.05, (vyD - v.vy) * 0.01)); // hedef burun açısı
        g.input.mouse.dy = Math.max(-20, Math.min(20, (s.climb - gD) / 0.0022 * 0.3));
        if (s.sp < 54) k.push('KeyW'); else if (s.sp > 62) k.push('KeyS');
        maxSink = Math.max(maxSink, -v.vy);
      } else {
        if (!td) td = { z: Math.round(v.pos.z), kmh: Math.round(s.sp * 3.6), t: +t.toFixed(1), sink: +maxSink.toFixed(1) };
        k.push('KeyS'); if (tStop < 0 && v.speedA < 0.5) tStop = t;
      }
      if (tr.length < 12 && Math.round(t * 30) % 10 === 0) tr.push([+t.toFixed(1), +s.sp.toFixed(1), +s.climb.toFixed(2), +v.vy.toFixed(1), Math.round(s.agl), g.input.mouse.dy | 0, k.join('+')]);
      __keys(k);
    });
    g.input.mouse.dy = 0;
    __keys([]);
    return { d0, tr, td, tStop: +tStop.toFixed(1), stopZ: Math.round(v.pos.z), stopX: Math.round(v.pos.x), maxSink: +maxSink.toFixed(1), destroyed: v.destroyed, grounded: v.grounded, hp: Math.round(v.hp) };
  });
  check('Jet: iniş (takım açık, hasarsız) ve pistte durma', !j5.destroyed && j5.td && j5.tStop > 0 && j5.stopZ > -965 && j5.stopZ < -415 && Math.abs(j5.stopX - 946) < 16, j5);
  // ---------- 5b) [Ş4] iniş, güneyden (+z → −z): yaklaşma koridoru Üsküdar binalarının üstünden geçer ----------
  const j5b = await p.evaluate(() => {
    const g = game, v = window.__j;
    // şehrin üstünden (z = +250, Üsküdar), pist yönünde (0, −z), 55 m/s, süzülüş çizgisi üstünde, takım açık
    v.q.setFromEuler(new v.mesh.rotation.constructor(0, Math.PI, 0, 'YXZ')); v.rate.set(0, 0, 0);
    v.pos.set(946, 51, 250); v.V.set(0, 0, -55); v.throttleLv = 0.3; v.grounded = false; v.gear = true; v.mousePitch = 0; v.hp = v.def && v.def.hp || v.hp;
    const zTD = -480; let minClr = 1e9, minAt = null; let t = 0, tStop = -1, maxSink = 0, td = null; const tr = []; const d0 = { destroyed: v.destroyed, hp: Math.round(v.hp), drv: !!v.driver };
    sim(50, () => {
      t += 1 / 30; const s = __st(v); const k = [];
      g.input.mouse.dy = 0;
      if (!v.grounded) {
        const ht = Math.max(0, (v.pos.z - zTD) * 0.07);
        if (v.pos.z > -415 && s.agl < minClr) { minClr = s.agl; minAt = [Math.round(v.pos.z), Math.round(v.pos.y), Math.round(v.lastGround || 0)]; }
        const vyD = s.agl < 5 ? -0.8 : Math.max(-5, Math.min(2, (ht - s.agl) * 0.4 - s.sp * 0.07));
        const gD = Math.asin(Math.max(-0.3, Math.min(0.3, vyD / Math.max(20, s.sp)))) + Math.max(-0.05, Math.min(0.05, (vyD - v.vy) * 0.01)); // hedef burun açısı
        g.input.mouse.dy = Math.max(-20, Math.min(20, (s.climb - gD) / 0.0022 * 0.3));
        if (s.sp < 54) k.push('KeyW'); else if (s.sp > 62) k.push('KeyS');
        maxSink = Math.max(maxSink, -v.vy);
      } else {
        if (!td) td = { z: Math.round(v.pos.z), kmh: Math.round(s.sp * 3.6), t: +t.toFixed(1), sink: +maxSink.toFixed(1) };
        k.push('KeyS'); if (tStop < 0 && v.speedA < 0.5) tStop = t;
      }
      if (tr.length < 12 && Math.round(t * 30) % 10 === 0) tr.push([+t.toFixed(1), +s.sp.toFixed(1), +s.climb.toFixed(2), +v.vy.toFixed(1), Math.round(s.agl), g.input.mouse.dy | 0, k.join('+')]);
      __keys(k);
    });
    g.input.mouse.dy = 0;
    __keys([]);
    return { minClr: +minClr.toFixed(1), minAt, d0, tr, td, tStop: +tStop.toFixed(1), stopZ: Math.round(v.pos.z), stopX: Math.round(v.pos.x), maxSink: +maxSink.toFixed(1), destroyed: v.destroyed, grounded: v.grounded, hp: Math.round(v.hp) };
  });
  check('[Ş4] Jet: güneyden iniş (şehir üstünden, engele ≥ 2 m, hasarsız), pistte durma', !j5b.destroyed && j5b.td && j5b.td.z < -415 && j5b.tStop > 0 && j5b.stopZ > -965 && j5b.stopZ < -415 && Math.abs(j5b.stopX - 946) < 16 && j5b.minClr > 2 && j5b.hp === j5b.d0.hp, j5b);
  // ---------- 6) jet füzesi: burun konisinde 1 sn -> kilit, sağ tık -> güdümlü füze ----------
  const j6 = await p.evaluate(() => {
    const g = game, v = window.__j; v.grounded = false;
    const c = g.vehicles.add('sedan', 940, -560, 0); c.parked = true; c.owned = true; c.mission = 'prop'; // uzakta silinmesin
    const P = new THREE_V(940, 120, -860), hold1 = () => { v.pos.copy(P); v.V.set(0, 0, 0); const d = new THREE_V(c.pos.x - P.x, c.pos.y + 0.8 - P.y, c.pos.z - P.z).normalize(); v.q.setFromUnitVectors(new THREE_V(0, 0, 1), d); v.mesh.quaternion.copy(v.q); };
    let tLock = -1, t = 0;
    sim(2, () => { hold1(); t += 1 / 30; if (tLock < 0 && v.lock && v.lock.on === c) tLock = t; });
    const n0 = (v.guided || []).length; v.misT = 0;
    g.input.mouse.right = true; sim(1 / 30, hold1); g.input.mouse.right = false; sim(1 / 30, hold1);
    const nz = new THREE_V(0, 0, 1).applyQuaternion(v.mesh.quaternion); const R = { dbg: { lock: v.lock && { k: v.lock.k, cand: !!v.lock.cand, on: !!v.lock.on }, dot: +v.lockDot(c, v.pos, nz).toFixed(4), gr: v.grounded, drv: !!v.driver, des: v.destroyed, cp: c.pos.toArray().map(Math.round), inList: g.vehicles.list.includes(c) }, tLock: +tLock.toFixed(2), guided: (v.guided || []).length - n0, hud: g.combat.reticle.state.mode };
    g.vehicles.remove && g.vehicles.remove(c);
    return R;
  });
  check('Jet: burun kilidi ≤ 1,3 sn, sağ tık güdümlü füze, HUD jet modu', j6.tLock > 0 && j6.tLock <= 1.3 && j6.guided === 1 && j6.hud === 'jet', j6);
  // ---------- 7) helikopter senaryosu ----------
  const h = await p.evaluate(() => {
    const g = game, pl = g.player; g.vehicles.ejectDriver(window.__j);
    const v = g.aircraft.add('attackHeli', 946, -700, Math.PI); window.__hh = v;
    g.enterVehicle(v, true); sim(2.5); // rotor
    const R = {}; let maxRoll = 0, maxPitch = 0; const mon = () => { maxRoll = Math.max(maxRoll, Math.abs(v.rollA)); maxPitch = Math.max(maxPitch, Math.abs(v.pitchA)); };
    __keys(['Space']); sim(4, mon); R.up = Math.round(__st(v).agl);
    __keys([]); sim(3, mon); R.hover = { vy: +v.vy.toFixed(2), hs: +Math.hypot(v.vx, v.vz).toFixed(2) };
    const yH = v.pos.y; sim(3, mon); R.hoverDrift = +(v.pos.y - yH).toFixed(2);
    __keys(['KeyW']); sim(5, mon); R.fwd = +v.fs.toFixed(1);
    __keys([]); let tStop = -1, t = 0; sim(8, () => { mon(); t += 1 / 30; if (tStop < 0 && Math.hypot(v.vx, v.vz) < 1.5 && Math.abs(v.pitchA) < 0.03) tStop = t; }); R.tStop = +tStop.toFixed(1);
    const h0 = v.heading; __keys(['KeyQ']); sim(2, mon); __keys([]); sim(0.5, mon); R.yawQ = +(v.heading - h0).toFixed(2);
    const h1 = v.heading; sim(1, () => { g.input.mouse.dx = -40; mon(); }); g.input.mouse.dx = 0; sim(1, mon); R.yawMouse = +(v.heading - h1).toFixed(2);
    const h2 = v.heading; __keys(['KeyW', 'KeyD']); sim(3, mon); __keys([]); R.bankTurn = +(v.heading - h2).toFixed(2);
    sim(5, mon);
    // pistin üstüne geri (ileri uçuşta denize açılmış olabilir), sonra Ctrl ile in; çarpma hızı = yere değmeden önceki son karenin vy'si
    v.pos.x = 946; v.pos.z = -700; v.vx = v.vz = 0;
    __keys(['ControlLeft']); let minVy = 0, t2 = 0, tLand = -1; sim(20, () => { mon(); t2 += 1 / 30; if (!v.grounded) minVy = v.vy; else if (tLand < 0) tLand = t2; });
    __keys([]); sim(1, mon);
    R.land = { t: +tLand.toFixed(1), impactVy: +minVy.toFixed(2), grounded: v.grounded, hp: Math.round(v.hp), destroyed: v.destroyed };
    R.maxRoll = +maxRoll.toFixed(2); R.maxPitch = +maxPitch.toFixed(2);
    return R;
  });
  check('Heli: kalkış (4 sn Space ≥ 25 m)', h.up >= 25, h);
  check('Heli: bırakınca asılı kalır (|vy| < 0,3, yatay < 0,5, 3 sn kayma < 0,5 m)', Math.abs(h.hover.vy) < 0.3 && h.hover.hs < 0.5 && Math.abs(h.hoverDrift) < 0.5, h.hover);
  check('Heli: ileri uçuş (5 sn W ≥ 25 m/s) ve bırakınca ≤ 5 sn durup düzelir', h.fwd >= 25 && h.tStop > 0 && h.tStop <= 5, { fwd: h.fwd, tStop: h.tStop });
  check('Heli: dönüş Q, fare ve yatışlı (W+D)', h.yawQ > 1.5 && Math.abs(h.yawMouse) > 0.5 && h.bankTurn < -0.5, { q: h.yawQ, m: h.yawMouse, b: h.bankTurn });
  check('Heli: yumuşak iniş (çarpma ≥ -3 m/s, hasarsız), devrilme yok (yalpa ≤ 0,35)', h.land.grounded && !h.land.destroyed && h.land.impactVy > -3 && h.maxRoll <= 0.35, { land: h.land, roll: h.maxRoll, pitch: h.maxPitch });
  console.log('SONUÇ: ' + (fail ? 'FAIL ' + fail : 'OK'));
};
