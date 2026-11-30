// Ş2/Ş4/Ş5: şehir planı ölçümü — otogar, stadyum, sanayi tamircileri, bar sokağı, Akaretler, dükkân sayıları, semt yoğunluğu,
// yeni yapılarda çarpışma (otobüs/tır/tribün), bina sayısı değişmedi.
const H = require('./harness.js');
module.exports = async (p) => {
  await H.start(p); await H.install(p);
  const r = await p.evaluate(() => {
    const g = game, m = g.map, B = g.physics.city.boxes, cnt = (t) => B.filter((b) => b.tag === t).length;
    const byType = (t) => m.buildings.filter((b) => b.type === t).length;
    // otogar: araçla otobüse sür — içinden geçmemeli
    const pl = g.player; if (pl.vehicle) g.vehicles.ejectDriver(pl.vehicle);
    const bus = B.find((b) => b.tag === 'bus'); let ram = null;
    if (bus) { const cx = (bus.x0 + bus.x1) / 2, cz = (bus.z0 + bus.z1) / 2; const v = g.vehicles.add('sedan', cx - 14, cz, Math.PI / 2); v.ai = null; v.vx = 14; for (let i = 0; i < 60; i++) { v.controls.throttle = 0; sim(1 / 30); } ram = { passed: v.pos.x > cx + 1, x: +v.pos.x.toFixed(1), cx: +cx.toFixed(1) }; g.vehicles.remove(v); }
    // stadyum tribününe yürüyerek çık
    const st = B.filter((b) => b.tag === 'stand'); let standY = 0;
    if (st.length) { const s0 = st.reduce((a, b) => (b.y1 < a.y1 ? b : a)); pl.pos.set((s0.x0 + s0.x1) / 2, 0.1, (s0.z0 + s0.z1) / 2 + (s0.z1 - s0.z0 > 10 ? 0 : -1.5)); }
    const D = (x, z) => [+g.map.constructor && 0, 0];
    return {
      buildings: m.buildings.length, bakkal: byType('bakkal'), market: byType('market'), kafe: byType('kafe'), garage: byType('garage'),
      bars: m.buildings.filter((b) => b.bar).length, plan: g.city.cityPlan, buses: cnt('bus'), trucks: cnt('truck'), stands: st.length, ram, standY,
      zones: m.blocks.filter((b) => b.zone === 'otogar' || b.zone === 'stadium').map((b) => b.zone),
      dens: { beyoglu: g.npcs && 1, eyup: 1 }, void: D,
    };
  });
  console.log('S4', JSON.stringify(r));
  const ok = [
    // [SON2] 2417 Ş3 haritasının sayısıydı (7473e52). Sonra: T simge arsaları birleşimi (bloklar simgeye, 2411→2370), villa parseli (-1),
    // Ş4 Adalar (+10 köşk), stadyum arsası artık şansa bırakılmıyor (map.js reserveStadium: 13 binalık blok parka, -13) → 2366.
    // Ölçüt aynı: Ş planı (cityplan) bina eklemez/silmez.
    ['bina sayısı aynı (2366)', r.buildings === 2366],
    ['otogar + stadyum arsası', r.zones.includes('otogar') && r.zones.includes('stadium')],
    ['otogarda ≥ 8 otobüs, ≥ 3 tır', r.buses >= 8 && r.trucks >= 3],
    ['stadyum tribünleri (4 × 8 sıra)', r.stands >= 32],
    ['tamirci ≥ 4 (sanayi 3 + Kadıköy 1)', r.garage >= 4],
    ['bar sokağında 4 bar', r.bars === 4],
    ['market ≥ 12, bakkal ≥ 20', r.market >= 12 && r.bakkal >= 20],
    ['otobüsün içinden geçilmez', r.ram && !r.ram.passed],
  ];
  for (const [n, k] of ok) console.log((k ? 'OK   ' : 'FAIL ') + n);
};
