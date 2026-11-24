// Ş0: şehir ölçek/bellek ölçümü. Bugünkü dünyanın km² başına kurulum süresi, üçgen, çizim çağrısı, geometri/doku belleği,
// JS yığını, fizik kutusu sayısı; birkaç kamera noktasında kare başına çizim çağrısı ve üçgen. Sonuç `S0 {...}` satırı.
// Kullanım: SETTINGS='{"quality":"low"}' NOSHOT=1 node scripts/test/play.js file://$PWD/app/index.html .testout/s0 $PWD/scripts/test/sehir0-steps.js
const H = require('./harness.js');
module.exports = async (p) => {
  const boot = await p.evaluate(() => window.__boot);
  await H.start(p); await H.install(p);
  await p.evaluate(() => sim(2));
  const r = await p.evaluate(() => {
    const g = game, R = g.renderer;
    // sahne taraması: şehir grubu ve tüm sahne ayrı ayrı (geometri belleği = öznitelik + indeks baytı, örnek matrisleri dahil)
    const seenG = new Set(), seenT = new Set();
    const scan = (root) => {
      const o = { meshes: 0, inst: 0, tris: 0, geoBytes: 0, texBytes: 0 };
      root.traverse((m) => {
        if (!m.isMesh && !m.isPoints && !m.isLine) return;
        o.meshes++;
        const geo = m.geometry; if (!geo) return;
        const n = m.isInstancedMesh ? m.count : 1; if (m.isInstancedMesh) o.inst += n;
        const idx = geo.index ? geo.index.count : (geo.attributes.position ? geo.attributes.position.count : 0);
        if (m.isMesh) o.tris += (idx / 3) * n;
        if (!seenG.has(geo.uuid)) { seenG.add(geo.uuid); for (const k in geo.attributes) { const a = geo.attributes[k]; if (a.array) o.geoBytes += a.array.byteLength; } if (geo.index) o.geoBytes += geo.index.array.byteLength; }
        if (m.isInstancedMesh) { o.geoBytes += m.instanceMatrix.array.byteLength; if (m.instanceColor) o.geoBytes += m.instanceColor.array.byteLength; }
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mt of mats) if (mt) for (const k in mt) { const t = mt[k]; if (t && t.isTexture && !seenT.has(t.uuid)) { seenT.add(t.uuid); const im = t.image; const w = (im && (im.width || (im.data && Math.sqrt(im.data.length / 4)))) || 0, h = (im && im.height) || w; o.texBytes += w * h * 4 * (t.generateMipmaps !== false ? 1.33 : 1); } }
      });
      return o;
    };
    const city = scan(g.city.group), all = scan(g.scene);
    const cols = g.physics.city;
    const views = [];
    const cam = g.camera;
    const spots = [['Beyoğlu sokak', -300, 2, -60, 0], ['Levent kuleleri', -300, 2, -800, Math.PI], ['Boğaz yukarıdan', 300, 120, -200, Math.PI / 2], ['Kadıköy', 650, 2, 500, 0]];
    for (const [name, x, y, z, yaw] of spots) {
      g.player.pos.set(x, 0, z); sim(0.2);
      cam.position.set(x, y, z); cam.lookAt(x + Math.sin(yaw) * 100, y > 10 ? 0 : 2, z + Math.cos(yaw) * 100); cam.updateMatrixWorld();
      g.city.updateCamera(cam);
      R.info.autoReset = false; R.info.reset();
      const t0 = performance.now(); R.render(g.scene, cam); const ms = performance.now() - t0;
      views.push({ name, calls: R.info.render.calls, tris: R.info.render.triangles, cpuMs: Math.round(ms) });
      R.info.autoReset = true;
    }
    const mem = performance.memory ? { heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576), totalMB: Math.round(performance.memory.totalJSHeapSize / 1048576) } : null;
    const m = g.map;
    return {
      map: { buildings: m.buildings.length, blocks: m.blocks.length, roads: m.roads.length, nodes: m.nodes.length, edges: m.edges.length },
      physBoxes: cols.boxes.length,
      city: { meshes: city.meshes, instances: city.inst, trisK: Math.round(city.tris / 1000), geoMB: +(city.geoBytes / 1048576).toFixed(1), texMB: +(city.texBytes / 1048576).toFixed(1) },
      scene: { meshes: all.meshes, trisK: Math.round(all.tris / 1000), geoMB: +(all.geoBytes / 1048576).toFixed(1), texMB: +(all.texBytes / 1048576).toFixed(1) },
      gl: { geometries: R.info.memory.geometries, textures: R.info.memory.textures, programs: R.info.programs ? R.info.programs.length : -1 },
      mem, views,
    };
  });
  // kurulum aşamaları (ms): şehirle ilgili olanlar
  r.boot = { phases: boot.phases, readyMs: boot.ready, jsMs: boot.js };
  const cityMs = boot.phases.filter(([l]) => /Sokaklar|Boğaz suyu|bina|Sokak lambaları|Galata, Sultanahmet|haritası/.test(l)).reduce((s, [, ms]) => s + ms, 0);
  r.cityBuildMs = cityMs;
  // km²: kara alanı (dünya 4 km², Boğaz/Haliç/Marmara çıkınca ≈ 2,9 km² kara)
  const LAND = 2.9;
  r.perKm2 = { buildMs: Math.round(cityMs / LAND), trisK: Math.round(r.city.trisK / LAND), geoMB: +(r.city.geoMB / LAND).toFixed(1), physBoxes: Math.round(r.physBoxes / LAND), buildings: Math.round(r.map.buildings / LAND) };
  // 36 km² (≈ 26 km² kara) tam kurulum doğrusal tahmini
  const L36 = 26;
  r.full36 = { buildMs: r.perKm2.buildMs * L36, trisK: r.perKm2.trisK * L36, geoMB: +(r.perKm2.geoMB * L36).toFixed(0), physBoxes: r.perKm2.physBoxes * L36, buildings: r.perKm2.buildings * L36 };
  console.log('S0', JSON.stringify(r));
};
