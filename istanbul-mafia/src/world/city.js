// 3D şehir inşası: PBR zemin (maske + döşenen detay dokuları), yükseltilmiş kaldırımlar ve bordürler, su,
// rıhtımlar, binalar (buildings.js), sokak eşyası (streetprops.js), parklar ve bitki örtüsü (vegetation.js),
// emniyet yerleşkeleri, askeri üs, havalimanı, marina ve villalar. Görünürlük 400 m'lik parçalara bölünür;
// küçük ayrıntılar kameraya yakın örnekleyicilerle (NearInstancer) çizilir.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WATER_Y, BRIDGES, ISLAND, ADALAR, SIDEWALK, MARINA, MILITARY_BASE, AIRPORT, HARBOR, districtAt } from './map.js';
import { RNG } from '../core/util.js';
import { MOUNTAIN, initMountain } from './terrain.js';
import { paintCoast, buildCoast } from './coast.js';
import { buildSeats } from './seating.js';
import { oceanNormalTexture, makeCanvas, granitePBR, ashlarPBR, signAtlas, propAtlas, PROP_UV } from '../core/textures.js';
import { SHARED, OCEAN, oceanMaterial, oceanGeometry, oceanObstacle, terrainMaterial, pbrMaterial, markingMaterial, propsMaterial, facadeMaterial, roofMaterial, grassField } from './shaders.js';
import { NearInstancer, ChunkInstancer, ChunkMerger } from './instancer.js';
import { buildBuildings, FACADE_PROP_DEFS, FACADE_PROP_OPTS, signEntries, signMaterial, PALETTE as BPAL, SHOP_SIGNS as BSIGNS, SPECIAL_INFO as BINFO } from './buildings.js';
import { buildStreetProps, STREET_PROP_DEFS, STREET_PROP_OPTS } from './streetprops.js';
import { buildVegetation, PARK_PROP_DEFS, PARK_PROP_OPTS } from './vegetation.js';
import { buildPoliceStations, POLICE_PROP_DEFS, POLICE_PROP_OPTS } from './police_station.js';
import { buildMilitary, paintMilitary, MILITARY_PROP_DEFS, MILITARY_PROP_OPTS } from './military.js';
import { buildLandmark, landmarkTrees } from './landmarks.js';
import { buildKizKulesi } from './landmarks/kizkulesi.js'; // [T]
import { buildBridges, buildMaidensTower, hookLedMeshes } from './bridges.js';
import { buildPlayerVilla } from './villa.js'; // [villa]
import { buildAirport, buildMarina, buildVillas, paintAirport, paintVillas, ZONE_PROP_DEFS, ZONE_PROP_OPTS } from './zones.js';
import { buildHarbor, buildForest, paintLocations, LOCATION_PROP_DEFS, LOCATION_PROP_OPTS } from './locations.js';
import { buildHighways } from './highways.js'; // [şehir] Ş1
import { paintCityPlan, buildCityPlan } from './cityplan.js'; // [şehir] Ş2/Ş4
import { buildIstiklal } from './istiklal.js'; // [Ş4]
import { buildAdalar } from './adalar.js'; // [Ş4]
import { buildSkyline } from './skyline.js'; // [Ş4]
import { HILL, YK, initGround, inHill, hillH, liftAt } from './ground.js'; // [YK] yokuşlu semt
import { hillGroundParts, drapeGeometry, buildYokus, slopeQuat } from './yokus.js'; // [YK]
import { LADDER_GAPS } from './sea_ladders.js'; // [deniz] rıhtım merdiveni hizasında korkuluk boşluğu

export const PALETTE = BPAL;
export const SHOP_SIGNS = BSIGNS;
export const SPECIAL_INFO = BINFO;
export { facadeMaterial };

const FENCE_W = { chain: 4, ironfence: 2, razor: 4 };
const HISTORIC = new Set(['fatih', 'beyoglu']);

let currentCity = null;
export class City {
  constructor(scene, map, physics, uniforms, quality) {
    currentCity = this;
    initGround(map); // [YK] bina tabanları, Galata terası, merdivenler
    this.scene = scene;
    this.map = map;
    this.physics = physics;
    this.uniforms = uniforms;
    this.quality = quality;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.rng = new RNG(99);
    this.doors = []; // {x,z,building}
    this.lamps = [];
    this.lightSources = []; // {x,y,z,color,i,pool} — lights.js gerçek ışık atar, geri kalanlar ışık havuzu çıkartması
    this.searchlights = []; // {x,y,z,tx,tz} askeri kule projektörleri (lights.js + ışık konisi)
    // ortak uniform'ları oyunun uniform nesnesine bağla
    if (uniforms) {
      if (uniforms.uNight) SHARED.uNight = uniforms.uNight; else uniforms.uNight = SHARED.uNight;
      uniforms.uWet = SHARED.uWet; uniforms.uRain = SHARED.uRain; uniforms.uTime = SHARED.uTime;
    }
    this.propsMat = propsMaterial();
    this.propsMat2 = propsMaterial({ double: true });
    this.near = [];
    this.finalizeLater = [];
    this.props = {};
    const defs = [[FACADE_PROP_DEFS, FACADE_PROP_OPTS], [STREET_PROP_DEFS, STREET_PROP_OPTS], [PARK_PROP_DEFS, PARK_PROP_OPTS], [POLICE_PROP_DEFS, POLICE_PROP_OPTS], [MILITARY_PROP_DEFS, MILITARY_PROP_OPTS], [ZONE_PROP_DEFS, ZONE_PROP_OPTS], [LOCATION_PROP_DEFS, LOCATION_PROP_OPTS]];
    const lodK = quality === 'low' ? 0.6 : quality === 'high' ? 1.35 : 1;
    for (const [D, O] of defs) for (const k of Object.keys(D)) {
      const o = O[k] || {};
      this.props[k] = new NearInstancer(D[k](), o.double ? this.propsMat2 : this.propsMat, { radius: (o.radius || 200) * lodK, cell: 40, shadow: !!o.shadow && quality !== 'low' });
    }
    this.signAtlas = signAtlas(signEntries());
    this.zoneSigns = new ChunkInstancer(new THREE.PlaneGeometry(1, 1), signMaterial(this.signAtlas.tex), { shadow: false, attrs: { aUV: 4 }, chunk: 1000 });
    this.ads = new ChunkInstancer(new THREE.PlaneGeometry(1, 1), signMaterial(propAtlas()), { shadow: false, attrs: { aUV: 4 }, chunk: 1000 });
    this.zoneShells = new ChunkInstancer((() => { const b = new THREE.BoxGeometry(1, 1, 1); b.translate(0, 0.5, 0); return b; })(), facadeMaterial(quality), { attrs: { aStyle: 4, aInfo: 4 } });
    this.trim = new ChunkMerger();
    this.markList = [];
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(); this._up = new THREE.Vector3(0, 1, 0);
    this.camPos = new THREE.Vector3(-300, 2, -60);
  }

  build(progress = () => {}) {
    YK.active = true; // [YK] kurulum süresince örnekleyici/çarpışma kancaları yokuşa oturtur
    try { this.buildAll(progress); } finally { YK.active = false; YK.constLift = null; }
  }
  buildAll(progress) {
    progress(0.05, 'Zemin ve yollar çiziliyor');
    this.buildGround();
    progress(0.2, 'Boğaz suyu dolduruluyor');
    this.buildWater();
    this.buildShores();
    progress(0.35, 'Binalar inşa ediliyor');
    this.buildBuildings();
    progress(0.55, 'Sokak lambaları ve ağaçlar');
    this.buildStreetProps();
    progress(0.7, 'Tarihi yapılar');
    for (const b of this.map.landmarkBlocks) {
      // [YK] yokuştaki simge blok (Galata) düz terasta: tüm parçaları ve çarpışmaları teras kotunda
      const ty = this.terraceY(b);
      if (ty !== null) YK.constLift = ty;
      const g = buildLandmark(b.landmark, b, this.physics.city, this.uniforms);
      YK.constLift = null;
      if (g) { if (ty !== null) { g.position.y += ty; g.updateMatrixWorld(true); } this.group.add(g); }
    }
    buildBridgesAndIsland(this.group, this.physics.city, this.uniforms);
    progress(0.8, 'Parklar');
    this.buildParks();
  }

  // [YK] yokuştaki simge blok (Galata) terası: blok tamamen bu kotta kurulur (yoksa null)
  terraceY(b) { return HILL.terrace && HILL.terrace.block === b ? HILL.terrace.y : null; }
  // ---------- yardımcılar (diğer dünya modülleri kullanır) ----------
  // Gece ışık kaynağı: (x,y,z) lamba başı; pool: zemine ışık havuzu çıkartması (y0 zemini)
  addLight(x, y, z, color = 0xffc27a, i = 1, pool = true, y0 = null) {
    const s = { x, y, z, color, i, pool, y0: y0 === null ? (this.onSlab(x, z) ? 0.17 : 0.02) : y0 };
    if (YK.active) { const L = liftAt(x, z); s.y += L; s.y0 += L; } // [YK]
    this.lightSources.push(s);
    return s;
  }
  // Tüm ışık kaynaklarının altına tek örnekli (InstancedMesh) eklemeli ışık havuzu (gece görünür)
  buildLightPools() {
    const L = this.lightSources.filter((s) => s.pool);
    if (!L.length) return;
    const geo = new THREE.CircleGeometry(1, 20); geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, map: poolTexture(), polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: true });
    this.poolMat = mat;
    const mesh = new THREE.InstancedMesh(geo, mat, L.length);
    const m = new THREE.Matrix4(), c = new THREE.Color();
    L.forEach((s, i) => {
      const r = Math.max(4, Math.min(11, (s.y - s.y0) * 1.25)) * (0.85 + 0.15 * (s.i || 1));
      m.makeScale(r, 1, r); m.setPosition(s.x, s.y0, s.z);
      if (inHill(s.x, s.z)) m.compose(this._v.set(s.x, s.y0, s.z), slopeQuat(s.x, s.z, this._q), this._s.set(r, 1, r)); // [YK] yamaca yatık
      mesh.setMatrixAt(i, m); mesh.setColorAt(i, c.setHex(s.color));
    });
    mesh.instanceColor.needsUpdate = true;
    mesh.renderOrder = 2; mesh.computeBoundingSphere();
    this.group.add(mesh);
    this.pools = mesh;
  }
  addNear(inst) { if (inst.finalize(this.group)) this.near.push(inst); }
  mark(x, z, w, d, ry = 0, color = null, y = 0.004) { this.markList.push([x, y, z, w, d, ry, color]); }
  addSign(key, x, y, z, ry, w, h) {
    this._q.setFromAxisAngle(this._up, ry);
    this._m.compose(this._v.set(x, y, z), this._q, this._s.set(w, h, 1));
    this.zoneSigns.add(this._m, null, { aUV: this.signAtlas.uv(key) });
  }
  addAd(x, y, z, ry, idx, w, h, zoff = 0) {
    propAtlas();
    const r = PROP_UV['ad' + idx];
    this._q.setFromAxisAngle(this._up, ry);
    this._m.compose(this._v.set(x + Math.sin(ry) * zoff, y, z + Math.cos(ry) * zoff), this._q, this._s.set(w, h, 1));
    this.ads.add(this._m, null, { aUV: r });
  }
  addTrimBox(w, h, d, x, y, z, col = [0.85, 0.83, 0.78]) {
    const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z);
    this.trim.add(trimFinish(g, 1, col), x, z);
  }
  // Özel bölge binası (koğuş, terminal, kulüp): cephe şaderi + düz çatı parapeti + çarpışma
  addZoneBuilding(x0, z0, x1, z1, h, style, color, fcode = 0, flags = 0) {
    const c = new THREE.Color(color);
    this._m.compose(this._v.set((x0 + x1) / 2, 0, (z0 + z1) / 2), this._q.identity(), this._s.set(x1 - x0, h, z1 - z0));
    this.zoneShells.add(this._m, c, { aStyle: [style, ((x0 * 13.1 + z0 * 7.7) % 1 + 1) % 1, fcode, flags], aInfo: [0, 3.8, 3.2, 0.2] });
    this.physics.city.add(x0, z0, x1, z1, 0, h, 'zoneBuilding');
    const t = 0.25, ph = 0.8, pc = [Math.min(1, c.r + 0.1), Math.min(1, c.g + 0.1), Math.min(1, c.b + 0.1)];
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    this.addTrimBox(w, ph, t, cx, h, z0 + t / 2, pc); this.addTrimBox(w, ph, t, cx, h, z1 - t / 2, pc);
    this.addTrimBox(t, ph, d, x0 + t / 2, h, cz, pc); this.addTrimBox(t, ph, d, x1 - t / 2, h, cz, pc);
  }
  // Çit hattı: panel örnekleri + ince çarpışma kutusu
  fenceLine(x0, z0, x1, z1, kind, height = 2, topKind = null) {
    const L = Math.hypot(x1 - x0, z1 - z0);
    if (L < 0.3) return;
    const W = FENCE_W[kind] || 2, ry = Math.atan2(-(z1 - z0), x1 - x0);
    const dx = (x1 - x0) / L, dz = (z1 - z0) / L;
    const y0 = this.onSlab(x0, z0) ? 0.15 : 0;
    for (let s = 0; s < L - 0.05; s += W) {
      const seg = Math.min(W, L - s);
      const sy = kind === 'ironfence' ? height / 1.8 : height;
      this.props[kind].addTRS(x0 + dx * s, y0, z0 + dz * s, ry, seg / W, sy, 1);
      if (topKind) this.props[topKind].addTRS(x0 + dx * s, y0 + height, z0 + dz * s, ry, seg / (FENCE_W[topKind] || 4), 1, 1);
    }
    const th = 0.12;
    return this.physics.city.add(Math.min(x0, x1) - th, Math.min(z0, z1) - th, Math.max(x0, x1) + th, Math.max(z0, z1) + th, 0, height + (topKind ? 0.6 : 0), 'fence');
  }
  // Park yeri kavşak içinde mi (kesişen yolun şeridi) ya da kara dışında mı
  parkSpotBad(x, z) {
    const n = this.map.nearestNode(x, z);
    if (n) { let w = 0; for (const e of n.edges) w = Math.max(w, e.width / 2); if (Math.abs(x - n.x) < w + 3.5 && Math.abs(z - n.z) < w + 3.5) return true; }
    for (const b of this.map.buildings) if (x > b.x0 - 1 && x < b.x1 + 1 && z > b.z0 - 1 && z < b.z1 + 1) return true;
    return false;
  }
  onSlab(x, z) {
    for (const b of this.map.blocks) if (b.kind !== 'zone' && x >= b.x0 - SIDEWALK - 0.01 && x <= b.x1 + SIDEWALK + 0.01 && z >= b.z0 - SIDEWALK - 0.01 && z <= b.z1 + SIDEWALK + 0.01) return true;
    return false;
  }

  // ---------- Zemin: malzeme maskesi, PBR zemin, kaldırım tablaları ve bordürler ----------
  buildGround() {
    const S = this.quality === 'high' ? 4096 : this.quality === 'low' ? 1024 : 2048;
    const k = S / 2000;
    const mask = new Uint8Array(S * S * 4);
    const paint = {
      rect: (x0, z0, x1, z1, c) => {
        const ix0 = Math.max(0, Math.floor((Math.min(x0, x1) + 1000) * k)), ix1 = Math.min(S, Math.ceil((Math.max(x0, x1) + 1000) * k));
        const iz0 = Math.max(0, Math.floor((Math.min(z0, z1) + 1000) * k)), iz1 = Math.min(S, Math.ceil((Math.max(z0, z1) + 1000) * k));
        for (let z = iz0; z < iz1; z++) { let i = (z * S + ix0) * 4; for (let x = ix0; x < ix1; x++, i += 4) { mask[i] = c[0]; mask[i + 1] = c[1]; mask[i + 2] = c[2]; mask[i + 3] = c[3]; } }
      },
      seg: (ax, az, bx, bz, w, c) => {
        const x0 = Math.min(ax, bx) - w, x1 = Math.max(ax, bx) + w, z0 = Math.min(az, bz) - w, z1 = Math.max(az, bz) + w;
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
        for (let z = Math.floor((z0 + 1000) * k); z < Math.ceil((z1 + 1000) * k); z++) for (let x = Math.floor((x0 + 1000) * k); x < Math.ceil((x1 + 1000) * k); x++) {
          if (x < 0 || z < 0 || x >= S || z >= S) continue;
          const wx = x / k - 1000, wz = z / k - 1000;
          const t = Math.max(0, Math.min(1, ((wx - ax) * dx + (wz - az) * dz) / l2));
          if (Math.hypot(wx - ax - dx * t, wz - az - dz * t) > w) continue;
          const i = (z * S + x) * 4; mask[i] = c[0]; mask[i + 1] = c[1]; mask[i + 2] = c[2]; mask[i + 3] = c[3];
        }
      },
      ring: (cx, cz, r0, r1, c) => {
        for (let z = Math.floor((cz - r1 + 1000) * k); z < Math.ceil((cz + r1 + 1000) * k); z++) for (let x = Math.floor((cx - r1 + 1000) * k); x < Math.ceil((cx + r1 + 1000) * k); x++) {
          const d = Math.hypot(x / k - 1000 - cx, z / k - 1000 - cz);
          if (d < r0 || d > r1) continue;
          const i = (z * S + x) * 4; mask[i] = c[0]; mask[i + 1] = c[1]; mask[i + 2] = c[2]; mask[i + 3] = c[3];
        }
      },
    };
    const PAVE = [0, 255, 0, 0], ASPH = [255, 0, 0, 0], GRASS = [0, 0, 255, 0], COB = [0, 0, 0, 255];
    paint.rect(-1000, -1000, 1000, 1000, PAVE);
    for (const rd of this.map.roads) {
      const hw = rd.w / 2;
      const d = districtAt((rd.x0 + rd.x1) / 2, (rd.z0 + rd.z1) / 2);
      const cob = rd.ped || (!rd.bridge && rd.w < 16 && HISTORIC.has(d.id) && ((rd.x0 * 7 + rd.z0 * 3) % 5 + 5) % 5 < 2); // [Ş4] İstiklal taş döşeme
      paint.rect(Math.min(rd.x0, rd.x1) - hw, Math.min(rd.z0, rd.z1) - hw, Math.max(rd.x0, rd.x1) + hw, Math.max(rd.z0, rd.z1) + hw, cob ? COB : ASPH);
    }
    // kavşaklar her zaman asfalt
    for (const n of this.map.nodes) { let w = 0; for (const e of n.edges) w = Math.max(w, e.width / 2); paint.rect(n.x - w, n.z - w, n.x + w, n.z + w, ASPH); }
    for (const b of this.map.blocks) {
      if (b.kind === 'zone') continue;
      paint.rect(b.x0 - SIDEWALK, b.z0 - SIDEWALK, b.x1 + SIDEWALK, b.z1 + SIDEWALK, PAVE);
      if (b.kind === 'park') {
        paint.rect(b.x0, b.z0, b.x1, b.z1, GRASS);
        paint.seg(b.x0, b.z0, b.x1, b.z1, 1.6, PAVE); paint.seg(b.x1, b.z0, b.x0, b.z1, 1.6, PAVE);
        paint.ring(b.cx, b.cz, 0, 12.8, PAVE);
        paint.ring(b.cx, b.cz, 15.6, 17, PAVE);
      } else if (b.kind === 'landmark') {
        paint.rect(b.x0, b.z0, b.x1, b.z1, HISTORIC.has(b.district.id) || b.district.id === 'fatih' ? COB : PAVE);
        if (b.landmark === 'stadium' || b.landmark === 'dolmabahce') paint.rect(b.x0 + 4, b.z0 + 4, b.x1 - 4, b.z1 - 4, GRASS);
      }
    }
    paintVillas(paint);
    paintMilitary(paint);
    paintAirport(paint);
    paintLocations(paint);
    paintCityPlan(paint); // [şehir]
    paintCoast(paint);
    const maskTex = new THREE.DataTexture(mask, S, S, THREE.RGBAFormat);
    maskTex.magFilter = THREE.LinearFilter; maskTex.minFilter = THREE.LinearMipmapLinearFilter; maskTex.generateMipmaps = true; maskTex.anisotropy = 4;
    maskTex.needsUpdate = true;
    this.maskTex = maskTex;

    // zemin: yalnız kara parçaları (su altında zemin yok)
    // Anadolu yakası: dağ alanı (terrain.js) düz zeminden kesilir, kendi ağıyla çizilir
    initMountain();
    const MX = MOUNTAIN.ready ? MOUNTAIN.x0 : 1000, MZ0 = MOUNTAIN.ready ? MOUNTAIN.z0 : 820, MZ1 = MOUNTAIN.ready ? MOUNTAIN.z1 : 820;
    // [YK] yokuş alanı düz parçadan kesilir, kendi ızgarasıyla (hillGroundParts) çizilir
    const HX0 = HILL.x0, HX1 = HILL.x1, HZ0 = HILL.z0, HZ1 = HILL.z1;
    const lands = [[-1000, -1000, 200, HZ0], [-1000, HZ0, HX0, HZ1], [HX1, HZ0, 200, HZ1], [-1000, HZ1, 200, 70], [-1000, 70, -850, 190], [-1000, 190, 200, 820], [420, -1000, 1000, MZ0], [420, MZ0, MX, MZ1], [420, MZ1, 1000, 820]].filter(([x0, z0, x1, z1]) => x1 - x0 > 0.5 && z1 - z0 > 0.5);
    const parts = lands.map(([x0, z0, x1, z1]) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.max(1, Math.ceil((x1 - x0) / 100)), Math.max(1, Math.ceil((z1 - z0) / 100))); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2); return g; });
    parts.push(...hillGroundParts(this.quality)); // [YK]
    const ground = new THREE.Mesh(mergeGeometries(parts), terrainMaterial(maskTex, this.quality));
    ground.receiveShadow = true;
    ground.onBeforeRender = (r, s, cam) => { if (cam && cam.isPerspectiveCamera) this.camPos.copy(cam.position); };
    this.group.add(ground);
    this.ground = ground;

    // kaldırım tablaları (0.15 m) ve granit bordürler — parça başına birleşik
    const slabs = new ChunkMerger(), curbs = new ChunkMerger();
    const cols = this.physics.city;
    const RAD = 2.2;
    const rr = (x0, z0, x1, z1, r) => {
      const s = new THREE.Shape();
      // XY düzleminde (x, -z): rotateX(-90) sonrası z'ye döner
      const X0 = x0, X1 = x1, Y0 = -z1, Y1 = -z0;
      s.moveTo(X0 + r, Y0); s.lineTo(X1 - r, Y0); s.quadraticCurveTo(X1, Y0, X1, Y0 + r); s.lineTo(X1, Y1 - r); s.quadraticCurveTo(X1, Y1, X1 - r, Y1);
      s.lineTo(X0 + r, Y1); s.quadraticCurveTo(X0, Y1, X0, Y1 - r); s.lineTo(X0, Y0 + r); s.quadraticCurveTo(X0, Y0, X0 + r, Y0);
      return s;
    };
    const holeOf = (x0, z0, x1, z1, r) => { const p = new THREE.Path(); const sh = rr(x0, z0, x1, z1, r); p.curves = sh.curves; p.currentPoint = sh.currentPoint; return p; };
    for (const b of this.map.blocks) {
      if (b.kind === 'zone') continue;
      const ox0 = b.x0 - SIDEWALK, oz0 = b.z0 - SIDEWALK, ox1 = b.x1 + SIDEWALK, oz1 = b.z1 + SIDEWALK;
      const outer = rr(ox0, oz0, ox1, oz1, RAD);
      const ring = b.kind === 'landmark';
      const top = rr(ox0, oz0, ox1, oz1, RAD);
      if (ring) top.holes.push(holeOf(b.x0, b.z0, b.x1, b.z1, 0.4));
      let tg = new THREE.ShapeGeometry(top, 3); tg.rotateX(-Math.PI / 2); tg.translate(0, 0.15, 0);
      tg.deleteAttribute('uv');
      const hill = ox1 > HILL.x0 && ox0 < HILL.x1 && oz1 > HILL.z0 && oz0 < HILL.z1; // [YK] yamaca serilir
      if (hill) tg = drapeGeometry(tg, 3);
      slabs.add(tg, b.cx, b.cz);
      const cs = rr(ox0, oz0, ox1, oz1, RAD); cs.holes.push(holeOf(ox0 + 0.3, oz0 + 0.3, ox1 - 0.3, oz1 - 0.3, Math.max(0.2, RAD - 0.3)));
      const cg = new THREE.ExtrudeGeometry(cs, { depth: 0.165, bevelEnabled: false, curveSegments: 3 }); cg.rotateX(-Math.PI / 2);
      if (hill) { const p = cg.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.01) p.setY(i, -0.3); } // [YK] yokuşta bordür alttan derin: serme kirişinde boşluk kalmasın
      curbs.add(hill ? drapeGeometry(cleanGeo(cg), 3) : cleanGeo(cg), b.cx, b.cz);
      if (ring) {
        const is = rr(b.x0 - 0.3, b.z0 - 0.3, b.x1 + 0.3, b.z1 + 0.3, 0.6); is.holes.push(holeOf(b.x0, b.z0, b.x1, b.z1, 0.4));
        const ig = new THREE.ExtrudeGeometry(is, { depth: 0.165, bevelEnabled: false, curveSegments: 2 }); ig.rotateX(-Math.PI / 2);
        curbs.add(hill ? drapeGeometry(cleanGeo(ig), 3) : cleanGeo(ig), b.cx, b.cz);
        cols.add(ox0, oz0, ox1, b.z0, 0, 0.15, 'curb'); cols.add(ox0, b.z1, ox1, oz1, 0, 0.15, 'curb');
        cols.add(ox0, b.z0, b.x0, b.z1, 0, 0.15, 'curb'); cols.add(b.x1, b.z0, ox1, b.z1, 0, 0.15, 'curb');
      } else cols.add(ox0, oz0, ox1, oz1, 0, 0.15, 'curb');
      void outer;
    }
    this.slabMeshes = slabs.finalize(this.group, terrainMaterial(maskTex, this.quality, { slab: true }), { shadow: false });
    this.curbMat = pbrMaterial(granitePBR(this.quality), { color: 0xd8d6d0, scale: 1.0 });
    curbs.finalize(this.group, this.curbMat, { shadow: false });

    // mini harita için renkli kopya (UI)
    const CS = 2048, ck = CS / 2000, P = (v) => (v + 1000) * ck;
    const c = makeCanvas(CS, CS); const g = c.getContext('2d');
    g.fillStyle = '#9d978c'; g.fillRect(0, 0, CS, CS);
    for (const b of this.map.blocks) {
      g.fillStyle = b.kind === 'park' || b.kind === 'villa' ? '#4f7a3a' : b.kind === 'zone' ? (b.zone === 'military' ? '#6a6a4a' : '#5f7a4a') : b.kind === 'landmark' ? '#b7ab94' : '#8a857a';
      g.fillRect(P(b.x0), P(b.z0), (b.x1 - b.x0) * ck, (b.z1 - b.z0) * ck);
    }
    for (const rd of this.map.roads) {
      const hw = rd.w / 2;
      g.fillStyle = rd.ped ? '#a39a88' : '#38393b'; // [Ş4] yaya caddesi
      g.fillRect(P(Math.min(rd.x0, rd.x1) - hw), P(Math.min(rd.z0, rd.z1) - hw), (Math.abs(rd.x1 - rd.x0) + rd.w) * ck, (Math.abs(rd.z1 - rd.z0) + rd.w) * ck);
      if (rd.w >= 16) { g.fillStyle = '#e8c34a'; if (rd.z0 === rd.z1) g.fillRect(P(Math.min(rd.x0, rd.x1)), P(rd.z0) - 1, Math.abs(rd.x1 - rd.x0) * ck, 2); else g.fillRect(P(rd.x0) - 1, P(Math.min(rd.z0, rd.z1)), 2, Math.abs(rd.z1 - rd.z0) * ck); }
    }
    const AP = AIRPORT;
    g.fillStyle = '#38393b'; g.fillRect(P(AP.runway.x0), P(AP.runway.z0), (AP.runway.x1 - AP.runway.x0) * ck, (AP.runway.z1 - AP.runway.z0) * ck);
    g.fillRect(P(AP.apron.x0), P(AP.apron.z0), (AP.apron.x1 - AP.apron.x0) * ck, (AP.apron.z1 - AP.apron.z0) * ck);
    if (AP.runway2) g.fillRect(P(AP.runway2.x0), P(AP.runway2.z0), (AP.runway2.x1 - AP.runway2.x0) * ck, (AP.runway2.z1 - AP.runway2.z0) * ck); // [şehir] Ş3
    g.globalCompositeOperation = 'destination-out';
    for (const [x0, z0, x1, z1] of [[200, -1000, 420, 1000], [-850, 70, 200, 190], [-1000, 820, 1000, 1000]]) g.fillRect(P(x0), P(z0), (x1 - x0) * ck, (z1 - z0) * ck);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#8a857a'; for (const p of HARBOR.piers) g.fillRect(P(p.x0), P(p.z0), Math.max(1, (p.x1 - p.x0) * ck), Math.max(1, (p.z1 - p.z0) * ck));
    g.fillStyle = '#7a6a50'; for (const p of MARINA.piers) g.fillRect(P(p.x0), P(p.z0), Math.max(1, (p.x1 - p.x0) * ck), Math.max(1, (p.z1 - p.z0) * ck));
    for (const b of BRIDGES) { g.fillStyle = '#38393b'; g.fillRect(P(b.x0), P(b.z0), (b.x1 - b.x0) * ck, (b.z1 - b.z0) * ck); }
    g.fillStyle = '#a49884'; g.beginPath(); g.arc(P(ISLAND.x), P(ISLAND.z), ISLAND.r * ck, 0, Math.PI * 2); g.fill();
    for (const a of ADALAR) { g.fillStyle = '#5f7a4a'; g.beginPath(); g.ellipse(P(a.x), P(a.z), a.rx * ck, a.rz * ck, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#8a857a'; g.fillRect(P(a.quay.x0), P(a.quay.z0), (a.quay.x1 - a.quay.x0) * ck, (a.quay.z1 - a.quay.z0) * ck); } // [Ş4]
    this.groundCanvas = c;
    const mc = makeCanvas(1024, 1024);
    const mg = mc.getContext('2d');
    mg.fillStyle = '#0f2a3d'; mg.fillRect(0, 0, 1024, 1024);
    mg.drawImage(c, 0, 0, 1024, 1024);
    const mk = 1024 / 2000;
    for (const b of this.map.buildings) {
      mg.fillStyle = b.type === 'apartment' ? '#59554e' : '#7a6a40';
      mg.fillRect((b.x0 + 1000) * mk, (b.z0 + 1000) * mk, (b.x1 - b.x0) * mk, (b.z1 - b.z0) * mk);
    }
    mg.strokeStyle = '#c84a3a'; mg.lineWidth = 2; mg.strokeRect((MILITARY_BASE.x0 + 1000) * mk, (MILITARY_BASE.z0 + 1000) * mk, (MILITARY_BASE.x1 - MILITARY_BASE.x0) * mk, (MILITARY_BASE.z1 - MILITARY_BASE.z0) * mk);
    this.minimapCanvas = mc;
  }

  // Deniz: kamerayı izleyen kutupsal ızgara + okyanus şaderi (shaders.js oceanMaterial), tek çizim çağrısı
  buildWater() {
    OCEAN.tOceanN.value = oceanNormalTexture();
    const mat = oceanMaterial(this.quality);
    this.waterMat = mat;
    const geo = this.quality === 'low' ? oceanGeometry(110, 220) : oceanGeometry(150, 320);
    const w = new THREE.Mesh(geo, mat);
    w.position.y = WATER_Y;
    w.frustumCulled = false;
    w.renderOrder = -2;
    // ızgara merkezi kameraya 2 m adımlarla kilitlenir (dalgalar dünya koordinatında, kaymaz)
    w.onBeforeRender = (r, s, cam) => { OCEAN.uCenter.value.set(Math.round(cam.position.x / 2) * 2, Math.round(cam.position.z / 2) * 2); };
    this.group.add(w);
    this.water = w;
    // sudaki engeller (köpük): marina iskeleleri
    for (const p of MARINA.piers) if (p.x0 >= 205) oceanObstacle((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2, (p.x1 - p.x0) / 2, (p.z1 - p.z0) / 2);
  }

  update(dt, t) {
    SHARED.uTime.value = t;
    if (this._extCam) this.camPos.copy(this._extCam.position);
    SHARED.uCam.value.copy(this.camPos);
    const cx = this.camPos.x, cz = this.camPos.z;
    for (const n of this.near) n.update(cx, cz);
    if (this.grass) this.grass.userData.update(this.camPos);
    if (this.airport) this.airport.update(dt, t); // [şehir] Ş3: iniş/kalkış yapan uçaklar, yürüyen merdiven
    if (dt > 0 && (this.istiklal || this.adalar)) { const g = typeof window !== 'undefined' ? window.game : null; if (this.istiklal) this.istiklal.update(dt, g); if (this.adalar) this.adalar.update(dt, g); } // [Ş4] tramvay, kalabalık, ada halkı
  }
  // İsteğe bağlı: ana döngü kamerayı doğrudan bildirebilir (yoksa zemin çiziminden yakalanır)
  updateCamera(cam) { this._extCam = cam; this.update(0, SHARED.uTime.value); }

  buildShores() {
    const cols = this.physics.city;
    const stone = pbrMaterial(ashlarPBR(this.quality), { color: 0xb8ae9a, scale: 0.5, wetK: 0 });
    const segs = [];
    const gapsZ = [[-461, -439]];
    const gapsX = [[-160, -140], [-510, -490]];
    const split = (a, b, gaps) => {
      let parts = [[a, b]];
      for (const [g0, g1] of gaps) parts = parts.flatMap(([p0, p1]) => (g1 <= p0 || g0 >= p1 ? [[p0, p1]] : [[p0, g0], [g1, p1]].filter(([q0, q1]) => q1 - q0 > 0.5)));
      return parts;
    };
    for (const [z0, z1] of split(-1000, 70, gapsZ)) segs.push({ axis: 'z', v: 200, a: z0, b: z1, side: -1 });
    for (const [z0, z1] of split(190, 820, [])) segs.push({ axis: 'z', v: 200, a: z0, b: z1, side: -1 });
    for (const [z0, z1] of split(-1000, 820, gapsZ)) segs.push({ axis: 'z', v: 420, a: z0, b: z1, side: 1 });
    for (const [x0, x1] of split(-850, 200, gapsX)) { segs.push({ axis: 'x', v: 70, a: x0, b: x1, side: -1 }); segs.push({ axis: 'x', v: 190, a: x0, b: x1, side: 1 }); }
    segs.push({ axis: 'z', v: -850, a: 70, b: 190, side: -1 });
    segs.push({ axis: 'x', v: 820, a: -1000, b: 200, side: -1 });
    segs.push({ axis: 'x', v: 820, a: 420, b: 1000, side: -1 });
    const walls = [], railGeo = [];
    const postGeo = new THREE.BoxGeometry(0.1, 1.0, 0.1); postGeo.translate(0, 0.5, 0);
    const posts = [];
    const marinaGaps = MARINA.entrances.map((e) => [e.z0, e.z1]);
    const harborGaps = HARBOR.piers.map((p) => [p.x0, p.x1]); // liman rıhtımına kara bağlantısı
    for (const s of segs) {
      const len = s.b - s.a, mid = (s.a + s.b) / 2;
      const off = s.side * 0.6;
      const wg = new THREE.BoxGeometry(s.axis === 'z' ? 1.2 : len, 4.2, s.axis === 'z' ? len : 1.2);
      if (s.axis === 'z') wg.translate(s.v + off, -2.1, mid); else wg.translate(mid, -2.1, s.v + off);
      walls.push(wg);
      const railParts0 = s.axis === 'z' && s.v === 200 ? split(s.a, s.b, marinaGaps) : s.axis === 'x' && s.v === 820 && s.a >= 420 ? split(s.a, s.b, harborGaps) : [[s.a, s.b]];
      const railParts = railParts0.flatMap(([a, b]) => split(a, b, LADDER_GAPS[s.axis + s.v] || [])); // [deniz]
      for (const [ra, rb] of railParts) {
        const rl = rb - ra, rm = (ra + rb) / 2;
        const rx = s.axis === 'z' ? s.v + s.side * 0.4 : rm, rz = s.axis === 'z' ? rm : s.v + s.side * 0.4;
        const rail = new THREE.BoxGeometry(s.axis === 'z' ? 0.07 : rl, 0.07, s.axis === 'z' ? rl : 0.07);
        rail.translate(rx, 1.0, rz); railGeo.push(rail);
        const rail2 = rail.clone(); rail2.translate(0, -0.45, 0); railGeo.push(rail2);
        for (let t = ra; t <= rb; t += 2.5) posts.push(s.axis === 'z' ? [rx, t] : [t, rz]);
        if (s.axis === 'z') cols.add(rx - 0.15, ra, rx + 0.15, rb, 0, 1.05, 'rail');
        else cols.add(ra, rz - 0.15, rb, rz + 0.15, 0, 1.05, 'rail');
      }
    }
    const wm = new THREE.Mesh(mergeGeometries(walls), stone); wm.receiveShadow = true; this.group.add(wm);
    const railMat = new THREE.MeshStandardMaterial({ color: 0x2b3a40, metalness: 0.7, roughness: 0.35 });
    this.group.add(new THREE.Mesh(mergeGeometries(railGeo), railMat));
    const pm = new THREE.InstancedMesh(postGeo, railMat, posts.length);
    const m = new THREE.Matrix4();
    posts.forEach(([x, z], i) => { m.makeTranslation(x, 0, z); pm.setMatrixAt(i, m); });
    this.group.add(pm);
  }

  buildBuildings() { buildBuildings(this); }
  buildStreetProps() { buildStreetProps(this); }

  buildParks() {
    buildVegetation(this);
    for (const [k, x, z, s, y] of landmarkTrees) this.addTree(k, x, z, s, y ?? 0.02); // cami bahçeleri ([T] y: tepe yamacı)
    landmarkTrees.length = 0;
    buildPoliceStations(this);
    buildMilitary(this);
    buildAirport(this);
    buildMarina(this);
    buildVillas(this);
    this.playerVilla = buildPlayerVilla(this); // [villa] oyuncunun malikânesi
    buildHarbor(this);
    buildForest(this);
    buildHighways(this); // [şehir] Ş1: E-5 viyadüğü, tüneller, yaya üst geçitleri
    buildCityPlan(this); // [şehir] Ş4: otogar, stadyum, sanayi sitesi, panolar
    buildIstiklal(this); // [Ş4] İstiklal: tramvay, babalar, Tünel, dükkân cepheleri
    buildAdalar(this); // [Ş4] Büyükada, Heybeliada
    buildSkyline(this); // [Ş4] imza kule tepeleri, ikaz ışıkları
    buildYokus(this); // [YK] Galata istinat duvarı, merdivenli sokaklar, babalar
    this.coast = buildCoast(this);
    buildSeats(this); // tüm banklar → oturma yerleri (city.seats)
    this.buildLightPools();
    // çim (kamera çevresi)
    if (this.quality !== 'low') { this.grass = grassField(this.maskTex, this.quality === 'high' ? 42 : 32, this.quality === 'high' ? 0.45 : 0.55); this.group.add(this.grass); }
    // yol çizgileri: tek örnekli mesh
    const ml = this.markList;
    const mg = new THREE.PlaneGeometry(1, 1); mg.rotateX(-Math.PI / 2);
    const mm = new THREE.InstancedMesh(mg, markingMaterial(), ml.length);
    const m = this._m, q = this._q, v = this._v, s = this._s, c = new THREE.Color();
    // [YK] yokuştaki çizgiler yamaca yatırılır; 2,5 m'den uzunlar parçalanır (eğri yüzeyde gömülmesin)
    for (let i = ml.length - 1; i >= 0; i--) {
      const [x, y, z, w, d, ry, col] = ml[i];
      if (!inHill(x, z, Math.max(w, d))) continue;
      const along = w >= d ? 'w' : 'd', L = Math.max(w, d), n = Math.max(1, Math.ceil(L / 2.5));
      const parts = [];
      for (let k = 0; k < n; k++) {
        const o = -L / 2 + (k + 0.5) * L / n, px = x + (along === 'w' ? Math.cos(ry) * o : Math.sin(ry) * o), pz = z + (along === 'w' ? -Math.sin(ry) * o : Math.cos(ry) * o);
        parts.push([px, y + hillH(px, pz) + 0.01, pz, along === 'w' ? L / n : w, along === 'd' ? L / n : d, ry, col, true]);
      }
      ml.splice(i, 1, ...parts);
    }
    const qs = new THREE.Quaternion();
    ml.forEach(([x, y, z, w, d, ry, col, tilt], i) => { q.setFromAxisAngle(this._up, ry); if (tilt) q.premultiply(slopeQuat(x, z, qs)); m.compose(v.set(x, y, z), q, s.set(w, 1, d)); mm.setMatrixAt(i, m); mm.setColorAt(i, col || c.set(0xf2f2ea)); });
    if (ml.length) mm.instanceColor.needsUpdate = true;
    mm.receiveShadow = true; mm.renderOrder = 1;
    mm.computeBoundingSphere();
    this.group.add(mm);
    this.markList = [];
    // bekleyen tüm örnekleyicileri sonlandır
    for (const f of this.finalizeLater) f();
    for (const k in this.props) this.addNear(this.props[k]);
    this.zoneSigns.finalize(this.group);
    this.ads.finalize(this.group);
    this.zoneShells.finalize(this.group);
    this.trim.finalize(this.group, roofMaterial(this.quality), { shadow: true });
    for (const n of this.near) n.update(this.camPos.x, this.camPos.z, true);
  }

  setNight(n) {
    if (this.haloMat) this.haloMat.opacity = n * 0.85;
    // gerçek ışıklar yakındakileri aydınlatır; havuz çıkartması uzaktakiler için (ıslak zeminde daha parlak)
    if (this.poolMat) this.poolMat.opacity = n * (0.42 + SHARED.uWet.value * 0.25);
    if (this.beamMat) this.beamMat.opacity = n * 0.09; // projektör konisi: hafif (sis gibi beyaz hale yapmasın)
  }
}


function poolTexture() {
  const c = makeCanvas(64, 64); const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.45)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function cleanGeo(g) {
  const n = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
  return n;
}
function trimFinish(g, kind, col) {
  const n = g.index ? g.toNonIndexed() : g;
  if (n.attributes.uv) n.deleteAttribute('uv');
  const cnt = n.attributes.position.count;
  const c = new Float32Array(cnt * 3), kk = new Float32Array(cnt);
  for (let i = 0; i < cnt; i++) { c.set(col, i * 3); kk[i] = kind; }
  n.setAttribute('color', new THREE.BufferAttribute(c, 3));
  n.setAttribute('aKind', new THREE.BufferAttribute(kk, 1));
  return n;
}

// Köprüler (bridges.js: 15 Temmuz asma köprü, iki katlı Galata, Unkapanı) ve Kız Kulesi.
// main.js bu fonksiyonu (group, cols, uniforms) ile çağırır; şehir nesnesi (zemin maskesi, sokak eşyası) son kurulan City'den alınır.
export function buildBridgesAndIsland(group, cols, uniforms, city = currentCity) {
  void uniforms;
  const q = city ? city.quality : 'medium';
  const bo = buildBridges(group, cols, city, q);
  if (city) city.bridgeBarriers = bo.barriers;
  buildKizKulesi(group, cols); // [T] landmarks/kizkulesi.js (eski: buildMaidensTower)
  hookLedMeshes(group);
}
