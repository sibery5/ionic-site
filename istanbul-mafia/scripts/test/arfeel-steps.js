// [AR] 3.1 sürüş ölçümü (gerçek oyun, klavye): fren gecikmesi ve 100->0 mesafesi, S basılıyken dur-sonra-geri, geri azami hız,
// geri giderken direksiyon yönü, bırakınca durma ve sürünme, 60 km/s 90° viraj kayması, tekerlek-yol oturması (görsel teker alt noktası
// ile yol yüzeyi arası, cm; durgun / 60 km/s / tam fren), tekerlek dönüşü / araç hızı oranı.
//   SETTINGS='{"quality":"low"}' NOSHOT=1 SHOTS=0 node scripts/test/play.js file://$PWD/app/index.html .testout/arfeel $PWD/scripts/test/arfeel-steps.js
const H = require('./harness.js');
module.exports = async (p) => {
  p.setDefaultTimeout(900000);
  await H.start(p); await H.install(p);
  const r = await p.evaluate(() => {
    const g = game, pl = g.player;
    g.loop = () => {}; pl.god = true; g.vehicles.spawnT = 1e9;
    let E = null; for (const e of g.map.edges) if (e.width >= 16 && (!E || e.len > E.len)) E = e;
    const H0 = Math.atan2(E.b.x - E.a.x, E.b.z - E.a.z), X = E.a.x + Math.sin(H0) * 10, Z = E.a.z + Math.cos(H0) * 10;
    if (g.combat.surfaceAt) g.combat.surfaceAt = () => 'concrete';
    if (g.env) g.env.rainAmount = 0;
    const DT = 1 / 30, step = (n, fn) => { for (let i = 0; i < n; i++) { if (fn) fn(i); window.T += DT; g.dt = DT; g.updateGame(DT, window.T); g.input.endFrame(); } };
    const keys = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space'], off = () => { for (const k of keys) hold(k, false); };
    const fresh = (type, sp = 0) => {
      if (pl.vehicle) g.vehicles.ejectDriver(pl.vehicle);
      for (const v of g.vehicles.list.slice()) if (v.mission === 'ar') g.vehicles.remove(v);
      const v = g.vehicles.add(type, X, Z, H0); v.mission = 'ar'; v.noCollide = true; g.enterVehicle(v, true); off();
      step(3); v.pos.set(X, v.pos.y, Z); v.heading = H0; v.yawRate = v.spin = v.steerAng = 0;
      v.vx = Math.sin(H0) * sp; v.vz = Math.cos(H0) * sp; v.fs = sp; return v;
    };
    const kmh = (v) => Math.hypot(v.vx, v.vz) * 3.6;
    // yol yüzeyi: tekerin altındaki düz, alçak ağların (yükseklik < 0,35 m) üst yüzü; araç ve karakterler hariç
    const flats = []; g.scene.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || !o.geometry) return; let a = o; while (a) { if (a.userData && (a.userData.chassis || a.userData.template)) return; a = a.parent; }
      const gg = o.geometry; if (!gg.boundingBox) gg.computeBoundingBox(); const b = gg.boundingBox.clone().applyMatrix4(o.matrixWorld); if (b.max.y - b.min.y < 0.35 && b.max.y < 0.5 && b.max.y > -0.3) flats.push(b); });
    const roadY = (x, z) => { let y = null; for (const b of flats) if (x >= b.min.x && x <= b.max.x && z >= b.min.z && z <= b.max.z && (y === null || b.max.y < y)) y = b.max.y; return y === null ? 0 : y; };
    const fit = (v) => { // görsel teker alt noktası - yol yüzeyi (cm), en kötü teker
      const ud = v.mesh.userData; v.mesh.updateMatrixWorld(true); let worst = 0;
      const P = new (v.pos.constructor)();
      for (const w of ud.wheels) { const m = w.spin.children[0] || w.spin; m.getWorldPosition(P); const gg = (m.geometry || ud.wheels[0].spin.children[0].geometry); if (!gg.boundingSphere) gg.computeBoundingBox();
        const bb = gg.boundingBox || (gg.computeBoundingBox(), gg.boundingBox), rad = (bb.max.y - bb.min.y) / 2;
        const gap = (P.y - rad - (v.groundY || 0)) * 100; if (Math.abs(gap) > Math.abs(worst)) worst = gap; }
      return +worst.toFixed(1);
    };
    const R = {}, pl0 = { x: pl.pos.x + 4, z: pl.pos.z + 4 };
    for (const type of ['sedan', 'suv', 'gt', 'bus', 'motor']) {
      const o = {};
      // teker-yol: düz zeminde (oyuncu başlangıcı yanı, zemin 0; ölçüm yolu rampada: ön teker eğimle yükselir, karşılaştırma yanıltır)
      let v = fresh(type); v.pos.set(pl0.x, 0, pl0.z); step(30); o.fitRest = fit(v); o.roadOff = +((roadY(v.pos.x, v.pos.z) - (v.groundY || 0)) * 100).toFixed(1);
      v.vx = Math.sin(H0) * 60 / 3.6; v.vz = Math.cos(H0) * 60 / 3.6; v.fs = 60 / 3.6; step(15, () => hold('KeyW', v.fs < 60 / 3.6)); o.fit60 = v.groundY ? 'zemin≠0' : fit(v);
      hold('KeyW', false); hold('KeyS', true); let fb = 0; step(20, () => { if (!v.groundY) { const f = fit(v); if (Math.abs(f) > Math.abs(fb)) fb = f; } }); o.fitBrake = fb; off();
      // tekerlek dönüşü / hız (50 km/s sabit)
      v = fresh(type, 50 / 3.6); const w0 = v.mesh.userData.wheels[0]; let a0 = w0.spin.rotation.x, ds = 0;
      step(30, () => { hold('KeyW', v.fs < 50 / 3.6); ds += Math.abs(v.fs) * DT; });
      o.spinRatio = +((Math.abs(w0.spin.rotation.x - a0) * v.mesh.userData.wheelR) / ds).toFixed(3); off();
      // 100 -> 0 fren
      v = fresh(type, 100 / 3.6); hold('KeyS', true); const x0 = v.pos.x, z0 = v.pos.z; let t = 0, prev = v.fs, lag = -1;
      while (v.fs > 0.3 && t < 15) { step(1); t += DT; if (lag < 0 && (prev - v.fs) / DT > 0.8 * 9.81 * 0.85) lag = t; prev = v.fs; }
      o.brake100 = +Math.hypot(v.pos.x - x0, v.pos.z - z0).toFixed(1); o.brakeLag = +lag.toFixed(3); o.dive = +Math.abs(v.mesh.userData.chassis.rotation.x).toFixed(3);
      // S basılı kalır: duruş süresi, geri azami hız; sonra geri + sol direksiyon: yaw işareti (gerçek araç: fs<0 ve sola -> heading azalır)
      let still = 0, rv = 0; step(150, () => { if (Math.abs(v.fs) < 0.05) still += DT; rv = Math.min(rv, v.fs); });
      o.stopHold = +still.toFixed(2); o.revKmh = +(-rv * 3.6).toFixed(1);
      const h0 = v.heading; hold('KeyA', true); step(30); o.revYaw = +(v.heading - h0).toFixed(2); o.revSteerOk = (v.heading - h0) < 0; off();
      // bırakınca durma (10 km/s) ve 3 sn sürünme
      v = fresh(type, 10 / 3.6); t = 0; while (Math.abs(v.fs) > 0.02 && t < 10) { step(1); t += DT; } o.coastStop10 = +t.toFixed(2);
      const sx = v.pos.x, sz = v.pos.z; step(90); o.creep3s = +Math.hypot(v.pos.x - sx, v.pos.z - sz).toFixed(3);
      // 60 km/s'de 90° viraj (tam direksiyon, hız korunur)
      v = fresh(type, 60 / 3.6); hold('KeyA', true); let sm = 0; t = 0;
      while (Math.abs(((v.heading - H0 + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) < Math.PI / 2 && t < 6) { hold('KeyW', v.fs < 60 / 3.6); step(1); t += DT; sm = Math.max(sm, Math.atan2(Math.abs(v.ls), Math.max(1, Math.abs(v.fs))) * 57.3); }
      o.turn90slip = +sm.toFixed(1); o.turn90t = +t.toFixed(2); off();
      R[type] = o;
    }
    if (pl.vehicle) g.vehicles.ejectDriver(pl.vehicle);
    return R;
  });
  for (const [k, o] of Object.entries(r)) console.log('arfeel', k.padEnd(6), JSON.stringify(o));
  const bad = [];
  for (const [k, o] of Object.entries(r)) {
    if (k !== 'bus' && (o.brake100 < 38 || o.brake100 > 45)) bad.push(k + ' fren ' + o.brake100);
    if (o.brakeLag < 0 || o.brakeLag > 0.1) bad.push(k + ' gecikme ' + o.brakeLag);
    if (o.revKmh > 30.5) bad.push(k + ' geri ' + o.revKmh);
    if (!o.revSteerOk) bad.push(k + ' geri direksiyon');
    if (o.coastStop10 > 2 || o.creep3s > 0.05) bad.push(k + ' sürünme');
    if (Math.abs(o.fitRest) > 3 || Math.abs(o.fit60) > 3 || Math.abs(o.fitBrake) > 4) bad.push(k + ' teker-yol ' + [o.fitRest, o.fit60, o.fitBrake]);
    if (Math.abs(o.spinRatio - 1) > 0.05) bad.push(k + ' teker dönüşü ' + o.spinRatio);
    if (o.turn90slip > 6) bad.push(k + ' viraj kayması ' + o.turn90slip);
  }
  console.log(bad.length ? 'ARFEEL BASARISIZ: ' + bad.join(' | ') : 'ARFEEL TAMAM');
};
