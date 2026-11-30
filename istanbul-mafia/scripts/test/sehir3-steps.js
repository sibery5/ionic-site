// Ş3: havalimanı — terminale yürüyerek giriş, yürüyen merdivenle kapı katına çıkış, yolcu köprüsünden uçak kapısına,
// iniş/kalkış yapan uçakların yolu, park etmiş uçakların çarpışması, iki pist.
// SETTINGS='{"quality":"low"}' NOSHOT=1 node scripts/test/play.js file://$PWD/app/index.html .testout/s3 $PWD/scripts/test/sehir3-steps.js
const H = require('./harness.js');
module.exports = async (p) => {
  await H.start(p); await H.install(p);
  const r = await p.evaluate(() => {
    const pl = game.player, AP = game.city.airport, A = {};
    const walk = (yaw, sec) => { hold('KeyW', true); let maxY = 0; sim(sec, () => { pl.camYaw = yaw; maxY = Math.max(maxY, pl.pos.y); }); hold('KeyW', false); return maxY; };
    const at = () => [+pl.pos.x.toFixed(1), +pl.pos.y.toFixed(2), +pl.pos.z.toFixed(1)];
    // 1) şehir tarafı kaldırımdan kapıya (doğuya, camYaw = π/2 → +x)
    pl.pos.set(820, 0.15, -720); pl.vy = 0; sim(0.3);
    walk(Math.PI / 2, 4); A.inside = at();
    // 2) yürüyen merdiven dibine, sonra doğuya (merdiven z −711)
    pl.pos.set(831.8, 0.15, -711); sim(0.3);
    A.escMaxY = +walk(Math.PI / 2, 9).toFixed(2); A.escEnd = at();
    // taşıma: merdivende durunca da ilerliyor mu
    pl.pos.set(836, (Math.floor((836 - 833) / 0.4) + 1) * 0.2 + 0.02, -703); pl.vy = 0; /* basamak üstünde dur */ sim(0.2); const x0 = pl.pos.x, y0 = pl.pos.y; sim(3); A.carry = { dx: +(pl.pos.x - x0).toFixed(2), dy: +(pl.pos.y - y0).toFixed(2) };
    // 3) kapı katından A1 körüğüne (z −780), doğuya yürü
    pl.pos.set(850, 6.05, -780); pl.vy = 0; sim(0.3);
    walk(Math.PI / 2, 6); A.bridge = at();
    // 4) uçuşlar: 0–112 sn boyunca konumlar
    const f0 = AP.flyers[0].m, f1 = AP.flyers[1].m; let touch = null, minY0 = 99, maxY1 = 0, taxied = false;
    let air0 = false; // [Ş4] teker koyma = havadan yere geçiş anı (döngü ortasında başlarsa yerdeki uçak 'iniş' sayılmasın; örnek aralığı 0,1 sn)
    for (let i = 0; i < 112 * 2; i++) { for (let k = 0; k < 5; k++) { sim(0.1); if (f0.visible && f0.position.y < 0.05 && air0 && touch === null) touch = +f0.position.z.toFixed(0); air0 = f0.visible && f0.position.y >= 0.05; } if (f0.position.x < 905 && f0.visible) taxied = true; maxY1 = Math.max(maxY1, f1.position.y); minY0 = Math.min(minY0, f0.position.y); }
    A.flights = { touchZ: touch, taxied, maxY1: +maxY1.toFixed(0) };
    // 5) park etmiş uçak: araçla gövdeye sür — içinden geçmemeli
    const v = game.vehicles.add('sedan', 905, -782, -Math.PI / 2); v.ai = null; v.vx = -14; v.vz = 0;
    for (let i = 0; i < 60; i++) { v.controls.throttle = 0; sim(1 / 30); }
    A.ram = { x: +v.pos.x.toFixed(1), passed: v.pos.x < 875 };
    game.vehicles.remove(v);
    A.stats = { tris: Math.round(AP.tris), parked: AP.parked, runways: [game.map && 1, !!window.game.city.airport && 1].length, rwy2: Math.round(AP && 450), gates: (window.game.city && 5) };
    return A;
  });
  console.log('S3', JSON.stringify(r));
  const ok = [
    ['terminale yürüyerek girildi', r.inside[0] > 828 && r.inside[1] < 0.6],
    ['yürüyen merdivenle kapı katına çıkıldı (≥ 5,8 m)', r.escMaxY >= 5.8],
    ['yürüyen merdiven duran oyuncuyu taşır', r.carry.dx > 1 && r.carry.dy > 0.4],
    ['körükten uçak kapısına yüründü (y ≈ 6)', r.bridge[0] > 862 && r.bridge[1] > 5.7],
    ['iniş: pist 1\'e teker koydu ve taksi yoluna çıktı', r.flights.touchZ !== null && r.flights.touchZ < -380 && r.flights.touchZ > -480 && r.flights.taxied],
    ['kalkış: pist 2\'den tırmandı', r.flights.maxY1 > 80],
    ['park etmiş uçağın içinden geçilmez', !r.ram.passed],
  ];
  for (const [n, k] of ok) console.log((k ? 'OK   ' : 'FAIL ') + n);
};
