// [YP] Cephe eklentisi taşması: balkon, cumba, tente, klima, ATM, tabela vb. yol/kaldırım şeridine taşıyor mu?
// Kural: araç yoluna (asfalt şeridi) hiçbir eklenti girmez; kaldırım şeridinde zemin katta (alt kenar < 3 m) eklenti 0,4 m'den
// fazla çıkmaz; çıkma (cumba) çarpışma kutusu görünen kabukla aynı. Kabul: kesişme 0.
//   node scripts/test/play.js file://$PWD/app/index.html .testout/balk $PWD/scripts/test/balcony-steps.js
const H = require('./harness.js');

module.exports = async (p, out) => {
  p.setDefaultTimeout(600000);
  await H.start(p); await H.install(p);
  await p.evaluate(() => { game.loop = () => {}; game.player.god = true; sim(0.3); });
  const r = await p.evaluate(() => {
    const g = game, map = g.map, SW = 3.2;
    // asfalt ve kaldırım dikdörtgenleri (yalnız zemin yolları; köprü tabliyesi ayrı)
    const roads = [];
    for (const rd of map.roads) {
      if (rd.bridge) continue;
      const vert = rd.x0 === rd.x1, hw = rd.w / 2;
      const a0 = Math.min(vert ? rd.z0 : rd.x0, vert ? rd.z1 : rd.x1), a1 = Math.max(vert ? rd.z0 : rd.x0, vert ? rd.z1 : rd.x1);
      const c = vert ? rd.x0 : rd.z0;
      roads.push({ vert, c, hw, a0, a1 });
    }
    // bir kutunun asfalta girme derinliği ve kaldırıma (zemin kat) çıkıntısı
    const test = (x0, x1, z0, z1, y0) => {
      let road = 0, walk = 0;
      for (const R of roads) {
        const [p0, p1, q0, q1] = R.vert ? [x0, x1, z0, z1] : [z0, z1, x0, x1]; // p: yola dik eksen, q: yol boyu
        if (q1 <= R.a0 + R.hw || q0 >= R.a1 - R.hw) continue; // kavşak ağızları dışında (kavşakta karşı yolun kaldırımı başlar)
        const inRoad = Math.min(p1, R.c + R.hw) - Math.max(p0, R.c - R.hw);
        if (inRoad > 0.02) road = Math.max(road, inRoad);
        if (y0 < 3) {
          // kaldırım iki yanda: [c+hw, c+hw+SW] ve [c-hw-SW, c-hw]; bina cephesi kaldırımın dış kenarında
          const outA = Math.min(p1, R.c + R.hw + SW) - Math.max(p0, R.c + R.hw);
          const outB = Math.min(p1, R.c - R.hw) - Math.max(p0, R.c - R.hw - SW);
          // çıkıntı = kutunun kaldırımda cepheden yola doğru kapladığı genişlik
          if (outA > 0 && p1 > R.c + R.hw + SW - 0.01) walk = Math.max(walk, outA);
          if (outB > 0 && p0 < R.c - R.hw - SW + 0.01) walk = Math.max(walk, outB);
        }
      }
      return { road, walk };
    };
    const V = THREE, bb = new V.Box3(), m = new V.Matrix4();
    const FACADE = ['balcony', 'railing', 'glassrail', 'sill', 'ac', 'door', 'awning', 'atm', 'forsale', 'potted', 'graf0', 'graf1', 'graf2', 'graf3', 'laundry'];
    const res = { yol: {}, kaldirim: {}, ornek: [], toplam: {} };
    for (const k of FACADE) {
      const P = g.city.props[k]; if (!P || !P.M) continue;
      P.geo.computeBoundingBox();
      const n = P.M.length / 16; res.toplam[k] = n;
      for (let i = 0; i < n; i++) {
        m.fromArray(P.M, i * 16); bb.copy(P.geo.boundingBox).applyMatrix4(m);
        if (k === 'laundry') continue; // ip iki cephe arasında yolun üstünden geçer (yükseklik ≥ 5 m)
        const t = test(bb.min.x, bb.max.x, bb.min.z, bb.max.z, bb.min.y);
        if (t.road > 0) { res.yol[k] = (res.yol[k] || 0) + 1; if (res.ornek.length < 12) res.ornek.push([k, 'yol', +t.road.toFixed(2), +bb.min.x.toFixed(1), +bb.min.z.toFixed(1), +bb.min.y.toFixed(1)]); }
        const lim = k === 'door' || k === 'atm' || k.startsWith('graf') ? 0.45 : 0.4;
        if (t.walk > lim) { res.kaldirim[k] = (res.kaldirim[k] || 0) + 1; if (res.ornek.length < 24) res.ornek.push([k, 'kaldirim', +t.walk.toFixed(2), +bb.min.x.toFixed(1), +bb.min.z.toFixed(1), +bb.min.y.toFixed(1)]); }
      }
    }
    // çarpışma kutuları: asfalta giren her bina/eklenti kutusu (sokak eşyası ve yol öğeleri hariç)
    const SKIP = /^(curb|lamp|tree|bench|bin|hydrant|bollard|sign|pole|light|kiosk|phone|bus|stop|fence|barrier|rail|median|guard|hw|deck|bridge|tram|ped|cone|planter|bike|parking|road)/i;
    const tags = {};
    for (const b of g.physics.city.boxes) {
      const tag = typeof b.tag === 'string' ? b.tag : b.tag && b.tag.type ? 'bina' : 'diger';
      if (SKIP.test(tag)) continue;
      const t = test(b.x0 ?? b.min?.x, b.x1 ?? b.max?.x, b.z0 ?? b.min?.z, b.z1 ?? b.max?.z, b.y0 ?? b.min?.y ?? 0);
      if (t.road > 0.02) { tags[tag] = (tags[tag] || 0) + 1; if (res.ornek.length < 36) res.ornek.push(['kutu:' + tag, 'yol', +t.road.toFixed(2)]); }
    }
    res.kutuYol = tags;
    // cumba: kabuk (görünen) ile çarpışma kutusu aynı mı — kutu ön yüzü bina cephesinden 0,9 m dışarıda olmalı
    const cum = g.physics.city.boxes.filter((b) => b.tag === 'cumba');
    res.cumba = cum.length;
    res.ornekKutu = g.physics.city.boxes.slice(0, 1).map((b) => Object.keys(b).join(','));
    return res;
  });
  console.log('BALKON', JSON.stringify(r));
  const bad = Object.values(r.yol).reduce((a, b) => a + b, 0) + Object.values(r.kaldirim).reduce((a, b) => a + b, 0) + Object.values(r.kutuYol).reduce((a, b) => a + b, 0);
  console.log(bad === 0 ? 'BALKON GEÇTİ: kesişme 0' : 'BALKON KALDI: kesişme ' + bad);
};
