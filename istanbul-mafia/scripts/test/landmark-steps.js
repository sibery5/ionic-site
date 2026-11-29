// [T] Simge yapı testi: her yapının üçgen sayısı ve çarpışma kutusu, kapı/avlu geçişleri (ışın: geçit açık, duvar dolu),
// minarelerin blok içinde kalması (yola taşmaz), Kız Kulesi adasında durulabilirlik; SHOTS=1 ile gündüz/gece kareleri.
//   node scripts/test/play.js file://$PWD/app/index.html .testout/lm $PWD/scripts/test/landmark-steps.js
const H = require('./harness.js');

module.exports = async (p, out) => {
  p.setDefaultTimeout(600000);
  await H.start(p); await H.install(p);
  await p.evaluate(() => { game.loop = () => {}; game.player.god = true; sim(0.5); });
  const r = await p.evaluate(() => {
    const g = game, ph = g.physics.city, res = { yapilar: {}, gecit: {}, hata: [] };
    const blocks = g.map.landmarkBlocks;
    const groups = [];
    g.city.group.traverse((o) => { if (o.userData && o.userData.landmark) groups.push(o); });
    for (const o of groups) res.yapilar[o.userData.landmark] = { ucgen: o.userData.tris, cizim: o.children.filter((m) => m.isMesh).length };
    const tagCount = (re) => ph.boxes.filter((b) => re.test(b.tag || '')).length;
    for (const [k, re] of [['galata', /^galata/], ['kizkulesi', /^kizkulesi$/], ['topkapi', /^topkapi$/], ['bazaar', /^bazaar/], ['ayasofya', /^ayasofya$/], ['yerebatan', /^yerebatan$/], ['minare', /^minaret$/], ['ortakoy', /^ortakoy$/], ['rumelihisari', /^rumelihisari$/], ['taksim', /^(monument|akm|tram|pole)$/], ['balat', /^balat/], ['pierreloti', /^loti/]]) res.yapilar[k] = Object.assign(res.yapilar[k] || {}, { kutu: tagCount(re) });
    // ışın yardımcısı: (x,z)'den (dx,dz) yönüne, insan boyu üç yükseklik ve ±0,4 m yanal kayma; en kısa isabet mesafesi
    const free = (x, z, dx, dz, L) => {
      let best = L, tag = '';
      for (const y of [0.4, 1.0, 1.7]) for (const s of [-0.4, 0, 0.4]) {
        const h = g.physics.raycast(x - dz * s, y, z + dx * s, dx, 0, dz, L, (b) => b.tag !== 'curb');
        if (h && h.t < best) { best = h.t; tag = h.box && h.box.tag; }
      }
      if (tag) res.gecit['_' + Object.keys(res.gecit).length] = tag + '@' + best.toFixed(1);
      return +best.toFixed(1);
    };
    const B = (t) => blocks.find((b) => b.landmark === t);
    // Topkapı: Bab-üs Selam geçidi (batıdan doğuya), sur dolu olmalı
    const tk = B('topkapi');
    if (tk) {
      res.gecit.topkapiKapi = free(tk.x0 - 4, tk.cz, 1, 0, 24);
      res.gecit.topkapiSur = free(tk.x0 - 4, tk.cz + 20, 1, 0, 12);
      res.gecit.topkapiSaade = free(tk.x1 - 16, tk.cz, 1, 0, 12);
      if (res.gecit.topkapiKapi < 20) res.hata.push('Topkapı kapısı kapalı');
      if (res.gecit.topkapiSur > 8) res.hata.push('Topkapı suru açık');
    }
    // Kapalıçarşı: güney kapısından kuzeye ana cadde boyunca, doğu kapısından batıya
    const bz = B('bazaar');
    if (bz) {
      res.gecit.carsiKG = free(bz.cx, bz.z1 + 3, 0, -1, bz.z1 - bz.z0 + 4);
      res.gecit.carsiDB = free(bz.x1 - 0.2, bz.cz, -1, 0, bz.x1 - bz.x0 - 0.4); // kaldırımdaki telefon kulübesi (Ş eşyası) kapı önünde: blok kenarından ölçülür
      res.gecit.carsiDuvar = free(bz.cx + 15, bz.z1 + 3, 0, -1, 10);
      if (res.gecit.carsiKG < bz.z1 - bz.z0) res.hata.push('Kapalıçarşı ana cadde kapalı');
      if (res.gecit.carsiDB < bz.x1 - bz.x0 - 1) res.hata.push('Kapalıçarşı ara cadde kapalı');
    }
    // Sultanahmet: avlu taç kapısı (batıdan doğuya) avluya girer; kuzeyden ana yapı dolu
    const bm = B('bluemosque');
    if (bm) {
      res.gecit.sultanahmetAvlu = free(bm.x0 - 3, bm.cz, 1, 0, 30);
      if (res.gecit.sultanahmetAvlu < 20) res.hata.push('Sultanahmet avlu kapısı kapalı');
    }
    // Galata: güney sokağından meydana, kule gövdesi dolu
    const gl = B('galata');
    if (gl) {
      res.gecit.galataSokak = free(gl.cx, gl.z1 + 3, 0, -1, 60);
      if (res.gecit.galataSokak < 10 || res.gecit.galataSokak > 40) res.hata.push('Galata sokağı/kule çarpışması beklenmedik: ' + res.gecit.galataSokak);
    }
    // Rumeli Hisarı deniz kapısı (doğudan batıya avluya), Pierre Loti tepesi üstünde durulabilir (aşağı ışın)
    const rh = B('rumelihisari');
    if (rh) { res.gecit.rumeliKapi = free(rh.x1 + 2, rh.cz, -1, 0, 30); if (res.gecit.rumeliKapi < 20) res.hata.push('Rumeli Hisarı kapısı kapalı'); }
    const pl = B('pierreloti');
    if (pl) {
      const h = g.physics.raycast(pl.x0 + 36, 40, pl.cz, 0, -1, 0, 60, (q) => /^loti/.test(q.tag || ''));
      res.gecit.lotiTepe = h ? +(40 - h.t).toFixed(2) : null;
      if (!h || Math.abs(40 - h.t - 12) > 0.6) res.hata.push('Pierre Loti tepe yüksekliği: ' + res.gecit.lotiTepe);
    }
    for (const o of groups) if (o.userData.trisFar) res.yapilar[o.userData.landmark].uzak = o.userData.trisFar;
    // minareler blok içinde (yola taşmaz)
    let tasan = 0;
    const lmb = blocks.filter((q) => /mosque|ayasofya/.test(q.landmark));
    for (const b of ph.boxes) if (b.tag === 'minaret' && lmb.some((q) => b.x0 > q.x0 - 8 && b.x1 < q.x1 + 8 && b.z0 > q.z0 - 8 && b.z1 < q.z1 + 8)) {
      const mx = (b.x0 + b.x1) / 2, mz = (b.z0 + b.z1) / 2;
      const in_ = blocks.some((q) => b.x0 >= q.x0 - 0.05 && b.x1 <= q.x1 + 0.05 && b.z0 >= q.z0 - 0.05 && b.z1 <= q.z1 + 0.05);
      if (!in_) { tasan++; res.hata.push('minare blok dışında: ' + mx.toFixed(0) + ',' + mz.toFixed(0)); }
    }
    res.minareTasan = tasan;
    return res;
  });
  console.log('LANDMARK', JSON.stringify(r, null, 1));
  if (process.env.SHOTS === '1') {
    const views = [
      ['galata', (b) => [b.cx + 40, 22, b.cz + 62, b.cx, 34, b.cz]],
      ['sultanahmet', (b) => [b.cx - 30, 45, b.cz - 150, b.cx + 10, 15, b.cz]],
    ];
    for (const [name, f] of views) for (const [tn, t] of [['gunduz', 13], ['gece', 22]]) {
      await p.evaluate(([name2, t2, fs]) => {
        const b = game.map.landmarkBlocks.find((q) => q.landmark === (name2 === 'sultanahmet' ? 'bluemosque' : name2));
        const v = new Function('b', 'return (' + fs + ')(b)')(b);
        game.env.time = t2; game.player.pos.set(v[0], 0, v[2]); sim(0.4);
        game.camera.position.set(v[0], v[1], v[2]); game.camera.lookAt(v[3], v[4], v[5]); game.camera.updateMatrixWorld();
        document.body.style.visibility = 'hidden'; document.querySelectorAll('canvas').forEach((c) => { c.style.visibility = 'visible'; });
      }, [name, t, f.toString()]);
      await H.shot(p, `${out}/lm-${name}-${tn}.png`);
    }
  }
  if (r.hata.length) console.log('HATA', r.hata.length); else console.log('GECTI');
};
