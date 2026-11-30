// [Ş4] Pist 1 yaklaşma koridorunda (x 920–972, eşikten güneye) süzülüş hattını aşan fizik kutularını listeler.
const H = require('./harness.js');
module.exports = async (p) => {
  await H.start(p); await H.install(p);
  const r = await p.evaluate(() => {
    const cols = game.physics.city, out = [], tan = Math.tan(3 * Math.PI / 180);
    for (const b of cols.boxes) {
      const x0 = b.x0 ?? (b.cx - (b.r || 0)), x1 = b.x1 ?? (b.cx + (b.r || 0)), z0 = b.z0 ?? (b.cz - (b.r || 0)), z1 = b.z1 ?? (b.cz + (b.r || 0));
      if (x1 < 915 || x0 > 977 || z1 < -415 || z0 > 600) continue;
      const lim = Math.max(0, z0 + 415) * tan;
      if (b.y1 > lim - 4) out.push({ tag: b.tag, x: [Math.round(x0), Math.round(x1)], z: [Math.round(z0), Math.round(z1)], y1: +(+b.y1).toFixed(1), lim: +lim.toFixed(1) });
    }
    out.sort((a, b) => (b.y1 - b.lim) - (a.y1 - a.lim));
    // görsel engel: aşağı ışın (fizik dışı ağlar için sahne ışını)

    return { n: out.length, top: out.slice(0, 30) };
  });
  console.log(JSON.stringify(r, null, 1));
};
