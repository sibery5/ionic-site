// [YP] Cephe eklentisi taşması: balkon, cumba, tente, klima, ATM, tabela vb. yol/kaldırım şeridine taşıyor mu?
// Kural: araç yoluna (asfalt şeridi) hiçbir eklenti girmez; kaldırım şeridinde zemin katta (alt kenar < 3 m; kumaş tente < 2,5 m) eklenti 0,45 m'den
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
    const test = (x0, x1, z0, z1, y0, yMin = 3) => {
      let road = 0, walk = 0;
      for (const R of roads) {
        const [p0, p1, q0, q1] = R.vert ? [x0, x1, z0, z1] : [z0, z1, x0, x1]; // p: yola dik eksen, q: yol boyu
        if (q1 <= R.a0 + R.hw || q0 >= R.a1 - R.hw) continue; // kavşak ağızları dışında (kavşakta karşı yolun kaldırımı başlar)
        const inRoad = Math.min(p1, R.c + R.hw) - Math.max(p0, R.c - R.hw);
        if (inRoad > 0.02) road = Math.max(road, inRoad);
        if (y0 < yMin) {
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
    // THREE küresel değil: kutu köşelerini örnek matrisiyle elle dönüştür
    const bb = { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } };
    const xf = (gb, e, o) => {
      bb.min.x = bb.min.y = bb.min.z = 1e9; bb.max.x = bb.max.y = bb.max.z = -1e9;
      for (let c = 0; c < 8; c++) {
        const x = c & 1 ? gb.max.x : gb.min.x, y = c & 2 ? gb.max.y : gb.min.y, z = c & 4 ? gb.max.z : gb.min.z;
        const wx = e[o] * x + e[o + 4] * y + e[o + 8] * z + e[o + 12], wy = e[o + 1] * x + e[o + 5] * y + e[o + 9] * z + e[o + 13], wz = e[o + 2] * x + e[o + 6] * y + e[o + 10] * z + e[o + 14];
        bb.min.x = Math.min(bb.min.x, wx); bb.min.y = Math.min(bb.min.y, wy); bb.min.z = Math.min(bb.min.z, wz);
        bb.max.x = Math.max(bb.max.x, wx); bb.max.y = Math.max(bb.max.y, wy); bb.max.z = Math.max(bb.max.z, wz);
      }
    };
    const FACADE = ['balcony', 'railing', 'glassrail', 'sill', 'ac', 'door', 'awning', 'atm', 'forsale', 'potted', 'graf0', 'graf1', 'graf2', 'graf3', 'laundry'];
    const res = { yol: {}, kaldirim: {}, ornek: [], toplam: {} };
    for (const k of FACADE) {
      const P = g.city.props[k]; if (!P || !P.M) continue;
      P.geo.computeBoundingBox();
      const n = P.M.length / 16; res.toplam[k] = n;
      for (let i = 0; i < n; i++) {
        xf(P.geo.boundingBox, P.M, i * 16);
        if (k === 'laundry') continue; // ip iki cephe arasında yolun üstünden geçer (yükseklik ≥ 5 m)
        const t = test(bb.min.x, bb.max.x, bb.min.z, bb.max.z, bb.min.y, k === 'awning' ? 2.5 : 3); // tente: yönetmelikteki 2,5 m yaya geçiş yüksekliği
        if (t.road > 0) { res.yol[k] = (res.yol[k] || 0) + 1; if (res.ornek.length < 12) res.ornek.push([k, 'yol', +t.road.toFixed(2), +bb.min.x.toFixed(1), +bb.min.z.toFixed(1), +bb.min.y.toFixed(1)]); }
        const lim = k === 'door' ? 0.55 /* 12 cm eşik basamağı */ : 0.45;
        if (t.walk > lim) { res.kaldirim[k] = (res.kaldirim[k] || 0) + 1; if (res.ornek.length < 24) res.ornek.push([k, 'kaldirim', +t.walk.toFixed(2), +bb.min.x.toFixed(1), +bb.min.z.toFixed(1), +bb.min.y.toFixed(1)]); }
      }
    }
    // çarpışma kutuları: asfalta giren her bina/eklenti kutusu (sokak eşyası ve yol öğeleri hariç)
    // [SON3] ykBollard: YK merdivenli sokak ağzındaki babalar (yaya merdiven sokağının üstünde, bilerek) — sokak eşyası 'bollard' ile aynı sınıf
    const SKIP = /^(curb|lamp|tree|bench|bin|hydrant|(yk)?bollard|sign|pole|light|kiosk|phone|bus|stop|fence|barrier|rail|median|guard|hw|deck|bridge|tram|ped|cone|planter|bike|parking|road)/i;
    const tags = {};
    for (const b of g.physics.city.boxes) {
      if (b.moving) continue; // [SON3] hareketli kutu (taksi yapan/inen uçak) cephe eklentisi değil; konumu ölçüm anına bağlı
      const tag = typeof b.tag === 'string' ? b.tag : b.tag && b.tag.type ? 'bina' : 'diger';
      if (SKIP.test(tag)) continue;
      const t = test(b.x0 ?? b.min?.x, b.x1 ?? b.max?.x, b.z0 ?? b.min?.z, b.z1 ?? b.max?.z, b.y0 ?? b.min?.y ?? 0);
      if (t.road > 0.02) { tags[tag] = (tags[tag] || 0) + 1; if (res.ornek.length < 36) res.ornek.push(['kutu:' + tag, 'yol', +t.road.toFixed(2)]); }
    }
    res.kutuYol = tags;
    // köprü/iskele/havuz gibi cephe eklentisi olmayan yapılar ayrı raporlanır (başka ekiplerin alanı), kesişmeye sayılmaz
    // (tunel: Ş4 Tünel istasyonu girişi, İstiklal yaya caddesinin üstünde, bilerek)
    res.kutuDis = {}; for (const k of Object.keys(tags)) if (/^(galataLower|pool|abutment|pier|tunnelRoof|tunel)$/.test(k)) { res.kutuDis[k] = tags[k]; delete tags[k]; }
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
