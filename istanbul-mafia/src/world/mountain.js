// Aydos Dağı görselleri ve çarpışmaları (yükseklik alanı: terrain.js):
//  - arazi ağı (1.5 m ızgara) + dağ malzemesi: çim, toprak, iğne yaprak örtüsü, eğimde kaya (üç düzlemli),
//    yol kenarında çakıllı banket — eğim/yükseklik/gürültüye göre karışır
//  - virajlı dağ yolu: aşınmış asfalt şerit, kenar çizgileri, kesikli sarı orta çizgi
//  - uçurum tarafında çelik bariyer (W profil + dikmeler), yarma tarafında kaya şevi çarpışması
//  - batı kenarında (şehir caddesi) taş istinat duvarı
//  - çam ormanı, dağınık kaya ve iri kayalar, zirvedeki dağ evi
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FOREST } from './map.js';
import { MOUNTAIN, terrainHeight, roadDistance, initMountain } from './terrain.js';
import { SHARED, NAT_GRASS, pbrMaterial, markingMaterial } from './shaders.js';
import { asphaltPBR, grassPBR, ashlarPBR, steelPBR, noiseTexture, fbm, vnoise } from '../core/textures.js';
import { RNG } from '../core/util.js';
import { rangeHeight, farLayerHeight } from './mountain_range.js'; // [SON2]

// ---------- prosedürel kaya / çakıl dokuları ----------
function hI(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function dtex(d, S, srgb) {
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
function makeSet(S, k, fn) {
  const col = new Uint8Array(S * S * 4), nrm = new Uint8Array(S * S * 4), H = new Float32Array(S * S), o = [0, 0, 0, 0, 0];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    fn(x / S, y / S, o, x, y); const i = y * S + x;
    col[i * 4] = Math.min(255, Math.max(0, o[0] * 255)); col[i * 4 + 1] = Math.min(255, Math.max(0, o[1] * 255)); col[i * 4 + 2] = Math.min(255, Math.max(0, o[2] * 255)); col[i * 4 + 3] = Math.min(255, Math.max(0, o[4] * 255));
    H[i] = o[3];
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, dx = (H[y * S + ((x + 1) % S)] - H[y * S + ((x - 1 + S) % S)]) * k, dy = (H[((y + 1) % S) * S + x] - H[((y - 1 + S) % S) * S + x]) * k, l = Math.hypot(dx, dy, 1);
    nrm[i * 4] = (-dx / l * 0.5 + 0.5) * 255; nrm[i * 4 + 1] = (dy / l * 0.5 + 0.5) * 255; nrm[i * 4 + 2] = (1 / l * 0.5 + 0.5) * 255; nrm[i * 4 + 3] = H[i] * 255;
  }
  return { map: dtex(col, S, true), normalMap: dtex(nrm, S, false) };
}
let _rock = null, _grav = null;
// kaya: katmanlı kireçtaşı/granit — çatlaklar, tabakalanma, liken lekeleri
function rockSet(q) {
  return _rock || (_rock = makeSet(q === 'low' ? 256 : 512, 4, (u, v, o, x, y) => {
    const n = fbm(u, v, 6, 5, 201), m = fbm(u, v, 24, 3, 203);
    const strata = Math.abs(Math.sin((v * 9 + n * 2.2) * Math.PI));
    const crack = Math.min(1, Math.abs(vnoise(u * 14, v * 14, 14, 205) - 0.5) * 9);
    let c = 0.34 + n * 0.22 + m * 0.08 - (1 - crack) * 0.12 - (strata < 0.12 ? 0.06 : 0);
    const lich = fbm(u, v, 10, 3, 207) > 0.64 ? 1 : 0;
    o[0] = c * (lich ? 0.95 : 1.03); o[1] = c * (lich ? 1.04 : 1.0); o[2] = c * (lich ? 0.8 : 0.94);
    o[3] = n * 0.7 + m * 0.3 - (1 - crack) * 0.35; o[4] = 0.85 - m * 0.1;
  }));
}
// çakıl / toprak: yuvarlak taneler, ince toz
function gravelSet(q) {
  return _grav || (_grav = makeSet(q === 'low' ? 256 : 512, 3, (u, v, o, x, y) => {
    const N = 22, cu = u * N, cv = v * N, ix = Math.floor(cu), iy = Math.floor(cv);
    let f1 = 9, id = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const gx = ((ix + i) % N + N) % N, gy = ((iy + j) % N + N) % N;
      const d = Math.hypot(cu - (ix + i + hI(gx, gy, 1)), cv - (iy + j + hI(gx, gy, 2)));
      if (d < f1) { f1 = d; id = gx * 97 + gy; }
    }
    const peb = Math.max(0, 1 - f1 * 2.1), r = hI(id, 3, 4), dust = fbm(u, v, 8, 3, 211);
    const c = peb > 0.05 ? 0.38 + r * 0.25 : 0.3 + dust * 0.1;
    o[0] = c * 1.05; o[1] = c * 0.97; o[2] = c * 0.86;
    o[3] = Math.sqrt(peb) * 0.9; o[4] = 0.92;
  }));
}

// ---------- dağ zemini malzemesi ----------
let _mmat = null;
export function mountainMaterial(q) {
  if (_mmat) return _mmat;
  const G = grassPBR(q), R = rockSet(q), S = gravelSet(q), nz = noiseTexture();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, normalMap: R.normalMap });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tGA: { value: G.map }, tGN: { value: G.normalMap }, tRA: { value: R.map }, tRN: { value: R.normalMap }, tSA: { value: S.map }, tSN: { value: S.normalMap }, tNoise: { value: nz }, uWet: SHARED.uWet, uMaxH: { value: Math.max(MOUNTAIN.maxH || 60, 175) } }); // [SON2] sıradağ 250 m'ye çıkıyor: çıplak zirve kuşağı mutlak ~125 m üstü
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aMt; varying vec2 vMt; varying vec3 vWP; varying vec3 vWN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vMt = aMt; vec4 wq = modelMatrix * vec4(transformed, 1.0); vWP = wq.xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vMt; varying vec3 vWP; varying vec3 vWN;
        uniform sampler2D tGA, tGN, tRA, tRN, tSA, tSN, tNoise; uniform float uWet, uMaxH;
        ${NAT_GRASS}
        vec3 mN; float mR;`)
      .replace('#include <map_fragment>', `
        vec3 wn = normalize(vWN); vec2 wp = vWP.xz;
        vec4 nzL = texture2D(tNoise, wp / 97.0), nzM = texture2D(tNoise, wp / 13.0), nzX = texture2D(tNoise, wp / 410.0);
        float slope = 1.0 - wn.y; // 0 düz · 0,1 ≈ 25° · 0,24 ≈ 40° · 0,5 = 60°
        // [YP] doku tekrarı belli olmasın: her doku iki ölçek + döndürülmüş ikinci örnek, geniş gürültüyle karışır
        vec2 wr = mat2(0.8, -0.6, 0.6, 0.8) * wp;
        float tb = smoothstep(0.3, 0.7, nzL.a);
        vec3 an = abs(wn); vec2 ruv = (an.x > an.z ? vec2(vWP.z, vWP.y) : vec2(vWP.x, vWP.y)) / 6.0;
        if (an.y > 0.75) ruv = wp / 6.0;
        vec4 rA = mix(texture2D(tRA, ruv), texture2D(tRA, ruv * 0.37 + 0.31), 0.35), rN = texture2D(tRN, ruv);
        vec4 gA = mix(texture2D(tGA, wp / 3.4), texture2D(tGA, wr / 7.9), tb), gN = mix(texture2D(tGN, wp / 3.4), texture2D(tGN, wr / 7.9), tb);
        vec4 sA = mix(texture2D(tSA, wp / 2.2), texture2D(tSA, wr / 5.3), tb), sN = texture2D(tSN, wp / 2.2);
        // [YP] eğim/yükseklik katmanları (geçişler gürültüyle bozulmuş, yumuşak):
        //   düz → çimen · orta eğim (≈ 22-38°) → toprak + çalı · dik (> ≈ 40°) → kaya · zirve kuşağı → çıplak kaya/çakıl
        float jit = (nzM.r - 0.5) * 0.1 + (nzL.g - 0.5) * 0.06;
        float hN = clamp(vWP.y / max(uMaxH, 1.0), 0.0, 1.5);
        float midW = smoothstep(0.07, 0.15, slope + jit);
        float rockW = smoothstep(0.2, 0.32, slope + jit + rN.a * 0.06);
        float peakW = smoothstep(0.72, 0.9, hN + (nzM.g - 0.5) * 0.12) * (0.55 + 0.45 * smoothstep(0.04, 0.12, slope));
        rockW = max(rockW, smoothstep(0.74, 0.82, nzL.b + nzM.g * 0.2) * 0.85); // kaya çıkıntıları
        float grav = vMt.x; // yol banketi
        float soil = clamp(smoothstep(0.55, 0.72, nzL.g + (nzM.b - 0.5) * 0.3) + vMt.y, 0.0, 1.0); // düzlükte toprak / iğne yaprak lekeleri
        // [A4] doğal yeşil; güneye bakan yamaçlar biraz daha kuru; geniş ölçekte ton değişimi (çayır lekeleri)
        vec3 cG = natGrass(gA.rgb, clamp(nzL.r * 0.5 + max(wn.z, 0.0) * 0.25 + (nzX.r - 0.5) * 0.4, 0.0, 1.0)) * (0.82 + nzM.a * 0.2 + (nzX.g - 0.5) * 0.12);
        vec3 cSoil = mix(vec3(0.21, 0.155, 0.1), vec3(0.3, 0.22, 0.14), nzM.r) * (0.75 + sA.r * 0.5);
        vec3 cNeedle = vec3(0.24, 0.16, 0.09) * (0.8 + gA.g * 0.6);
        // çalı: orta eğimde toprağın üstünde koyu yeşil-zeytin öbekler (küçük ölçekli gürültü maskesi)
        float shrub = smoothstep(0.45, 0.62, nzM.a + (gA.g - 0.4) * 0.6) * (1.0 - rockW);
        vec3 cShrub = mix(vec3(0.07, 0.1, 0.04), vec3(0.13, 0.15, 0.06), nzL.r) * (0.8 + gA.g * 0.5);
        vec3 cMid = mix(mix(cSoil, cG * 0.9, 0.25), cShrub, shrub);
        vec3 alb = mix(cG, mix(cSoil, cNeedle, step(0.5, nzM.b)), soil);
        alb = mix(alb, cMid, midW);
        // [SON2] harita dışı yamaçlar: ağaç sınırının altında çam ormanı örtüsü (taç lekeleri) — uzaktan koyu yeşil, sırtta kaya
        float forest = step(1000.5, vWP.x) * (1.0 - smoothstep(110.0, 150.0, vWP.y + (nzM.g - 0.5) * 40.0)) * smoothstep(0.25, 0.5, nzL.r + nzM.a * 0.45) * (1.0 - smoothstep(0.45, 0.65, slope));
        vec3 cFor = mix(vec3(0.045, 0.075, 0.03), vec3(0.085, 0.105, 0.045), nzM.r) * (0.75 + gA.g * 0.5);
        alb = mix(alb, cFor, forest);
        rockW *= 1.0 - forest * 0.85; // orman örtüsü orta-dik yamaçta kayayı örter (yalnız en dik yüzler çıplak)
        // kaya: sıcak kireçtaşı tonu (gölgede gökyüzü ışığıyla maviye kaymasın), dik yüzde de yer yer çalı/ot tutunur
        vec3 cR = rA.rgb * mix(vec3(1.62, 1.44, 1.14), vec3(1.72, 1.5, 1.16), nzL.g); // [SON2] açık kireçtaşı (gölgede koyu-mavi duvar gibi görünüyordu)
        // çalı lekeleri kaya yüzeyinin kendi izdüşümünde (yatay gürültü dik yüzde dikey çizgilere uzuyordu)
        vec4 nzR = texture2D(tNoise, ruv * 0.45);
        cR = mix(cR, cShrub * 1.15, smoothstep(0.62, 0.8, nzR.a + nzR.b * 0.25) * 0.45 * (1.0 - peakW)); // [SON2] seyrek, hafif (dik yarmada alaca desen gibiydi)
        vec3 cPeak = mix(cR * 1.08, sA.rgb * vec3(0.95, 0.93, 0.9), 0.35 * nzM.b);
        alb = mix(alb, cR, rockW);
        alb = mix(alb, cPeak, peakW * (1.0 - grav));
        alb = mix(alb, sA.rgb * vec3(1.0, 0.96, 0.9), grav);
        float rk = max(rockW, peakW);
        mR = mix(mix(mix(0.92, 0.96, midW), rA.a, rk), sA.a, grav);
        mN = mix(mix(gN.xyz, rN.xyz, rk), sN.xyz, grav);
        float wet = uWet * (1.0 - smoothstep(0.3, 0.6, slope) * 0.3);
        alb *= 1.0 - 0.35 * wet; mR = mix(mR, 0.35, wet * 0.7);
        // [YP] hava perspektifi: uzak yamaçlar hafifçe soluklaşır (doygunluk düşer, ton nötr-sıcak gri). 3.0'da %50'ye varan
        // maviye kaydırma dağın tamamını mavimsi gösteriyordu; mavi tonu zaten sis veriyor.
        float aD = smoothstep(300.0, 1600.0, distance(vWP, cameraPosition));
        alb = mix(alb, vec3(dot(alb, vec3(0.3, 0.59, 0.11))) * vec3(1.0, 0.99, 0.97), aD * 0.35);
        diffuseColor.rgb *= alb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mR;')
      // [SON2] gölgedeki yamaç yalnız gök ışığı alıp koyu-mavi duvar gibi görünüyordu (sahibin "mavimsi dağ" şikâyeti): güneşin
      // aydınlattığı karşı yamaçlardan sıcak geri yansıma (güneş renginin ~%18'i, yalnız güneşe sırtı dönük yüzlerde)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          float nlB = dot(normal, directionalLights[0].direction);
          reflectedLight.indirectDiffuse += BRDF_Lambert(diffuseColor.rgb) * directionalLights[0].color * vec3(0.2, 0.18, 0.14) * (1.0 - smoothstep(-0.25, 0.4, nlB));
        #endif`)
      .replace('#include <normal_fragment_maps>', 'vec3 mapN = mN * 2.0 - 1.0; mapN.xy *= normalScale; normal = normalize(tbn * mapN);')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.split('vNormalMapUv').join('(vWP.xz / 3.0)'));
  };
  mat.envMapIntensity = 0.3;
  mat.customProgramCacheKey = () => 'mountainGround';
  _mmat = mat;
  return mat;
}

// ---------- [A4] dağ çimeni: kameranın çevresinde örneklenmiş öbekler, tek çizim çağrısı ----------
// Yükseklik ve çim maskesi (eğim < ~0,3, yol/banket ve dağ evi dışı) bir kez yarım-float dokuya yazılır; öbekler ızgaraya
// gölgelendiricide oturur (karede CPU işi yok). Uzaklıkla küçülerek kaybolur (saydamlık yok, sıralama maliyeti yok).
function mountainGrass(M, q) {
  const nx = M.nx, nz = M.nz, H = M.h, data = new Uint16Array(nx * nz * 4), toH = THREE.DataUtils.toHalfFloat;
  const cab = M.cabin;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, x = M.x0 + i * M.res, z = M.z0 + j * M.res;
    const gx = (H[j * nx + Math.min(nx - 1, i + 1)] - H[j * nx + Math.max(0, i - 1)]) / (2 * M.res);
    const gz = (H[Math.min(nz - 1, j + 1) * nx + i] - H[Math.max(0, j - 1) * nx + i]) / (2 * M.res);
    const slope = 1 - 1 / Math.sqrt(1 + gx * gx + gz * gz);
    let m = 1 - THREE.MathUtils.smoothstep(slope, 0.16, 0.3);
    m *= THREE.MathUtils.smoothstep(M.near[k], M.hw + M.shoulder + 0.8, M.hw + M.shoulder + 2.5);
    m *= THREE.MathUtils.smoothstep(Math.hypot(x - cab.x, z - cab.z), 9, 13);
    data[k * 4] = toH(H[k]); data[k * 4 + 1] = toH(m); data[k * 4 + 2] = 0; data[k * 4 + 3] = toH(1);
  }
  const tex = new THREE.DataTexture(data, nx, nz, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const radius = q === 'high' ? 40 : 30, spacing = q === 'high' ? 0.5 : 0.6, N = Math.ceil((radius * 2) / spacing);
  // öbek: 5 ince sivri yaprak (üçgen), tabanda koyu, uçta açık
  const pos = [], nrm = [], tip = [];
  for (let b = 0; b < 5; b++) {
    const a = b * 2.4, r = 0.05 + (b % 2) * 0.06, ox = Math.cos(a) * r, oz = Math.sin(a) * r, w = 0.035, h = 0.26 + (b % 3) * 0.07;
    const lx = Math.cos(a) * 0.09, lz = Math.sin(a) * 0.09, px = -Math.sin(a) * w, pz = Math.cos(a) * w;
    pos.push(ox - px, 0, oz - pz, ox + px, 0, oz + pz, ox + lx, h, oz + lz);
    nrm.push(0, 1, 0, 0, 1, 0, 0, 1, 0); tip.push(0, 0, 1);
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1));
  const grid = new Float32Array(N * N * 2);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { grid[(j * N + i) * 2] = i; grid[(j * N + i) * 2 + 1] = j; }
  geo.setAttribute('aGrid', new THREE.InstancedBufferAttribute(grid, 2));
  geo.instanceCount = N * N;
  const uOrigin = { value: new THREE.Vector2() };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.92 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tHM: { value: tex }, uOrigin, uSpacing: { value: spacing }, uRadius: { value: radius }, uTime: SHARED.uTime, uCam: SHARED.uCam,
      uM: { value: new THREE.Vector4(M.x0, M.z0, 1 / (M.res * nx), 1 / (M.res * nz)) }, uHalf: { value: new THREE.Vector2(0.5 / nx, 0.5 / nz) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec2 aGrid; attribute float aTip; uniform sampler2D tHM; uniform vec2 uOrigin, uHalf; uniform vec4 uM; uniform float uSpacing, uRadius, uTime; uniform vec3 uCam;
        varying float vTip; varying vec3 vGC;
        float gh(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }`)
      .replace('#include <begin_vertex>', `
        vec2 cell = uOrigin + aGrid * uSpacing;
        float rr = gh(cell * 1.31);
        vec2 wpos = cell + (vec2(gh(cell + 1.3), gh(cell + 7.1)) - 0.5) * uSpacing * 1.4;
        vec2 huv = (wpos - uM.xy) * uM.zw;
        vec4 hm = texture2D(tHM, huv + uHalf);
        // [YP] dağ alanı dışında öbek yok: kenarda kenetlenen doku yükseklik/maskeyi şehrin üstüne taşıyor, öbekler havada çıkıyordu
        hm.g *= step(0.0, huv.x) * step(huv.x, 1.0) * step(0.0, huv.y) * step(huv.y, 1.0);
        float dist = length(wpos - uCam.xz);
        // [YP] yakında yoğun (boşluksuz çayır), uzaklaştıkça öbekli
        float patchy = mix(1.0, smoothstep(0.25, 0.6, gh(floor(wpos / 3.0)) * 0.6 + hm.g * 0.5), smoothstep(6.0, 22.0, dist));
        float s = smoothstep(0.35, 0.8, hm.g) * patchy * (1.0 - smoothstep(uRadius * 0.5, uRadius, dist)) * (0.7 + rr * 0.6);
        float ang = rr * 6.2831; float ca = cos(ang), sa = sin(ang);
        vec3 transformed = vec3(position.x * ca - position.z * sa, position.y * (0.8 + gh(cell + 3.3) * 0.6), position.x * sa + position.z * ca) * s;
        transformed.xz += sin(uTime * vec2(1.9, 1.4) + wpos * vec2(0.35, 0.27)) * 0.06 * aTip * s;
        transformed += vec3(wpos.x, hm.r - 0.03, wpos.y);
        vTip = aTip;
        vGC = mix(vec3(0.075, 0.15, 0.03), vec3(0.12, 0.17, 0.045), gh(cell + 5.7));`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTip; varying vec3 vGC;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= vGC * mix(0.45, 1.25, vTip);')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '')); // arka yüz de yukarı bakar
  };
  mat.envMapIntensity = 0.3;
  mat.customProgramCacheKey = () => 'mountainGrass';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = 'mountainGrass';
  mesh.visible = false;
  // city.near öğesi gibi: her karede kamera konumuyla çağrılır
  mesh.userData.update = (cx, cz) => {
    const on = cx > M.x0 - radius && cx < M.x1 + radius && cz > M.z0 - radius && cz < M.z1 + radius;
    mesh.visible = on;
    if (on) uOrigin.value.set(Math.floor((cx - radius) / spacing) * spacing, Math.floor((cz - radius) / spacing) * spacing);
  };
  mesh.userData.N = N;
  return mesh;
}

// ---------- kurulum ----------
export function buildMountainWorld(city) {
  if (!initMountain()) return null;
  const M = MOUNTAIN, q = city.quality, cols = city.physics.city, P = city.props;
  const out = { meshes: [], guardrails: [], rockcuts: [], walls: [] };
  // ---- arazi ağı ----
  const step = 1.5, nx = Math.ceil((M.x1 - M.x0) / step), nz = Math.ceil((M.z1 - M.z0) / step);
  const g = new THREE.PlaneGeometry(nx * step, nz * step, nx, nz); g.rotateX(-Math.PI / 2);
  g.translate(M.x0 + nx * step / 2, 0, M.z0 + nz * step / 2);
  const pp = g.attributes.position, mt = new Float32Array(pp.count * 2);
  const cab = M.cabin;
  for (let i = 0; i < pp.count; i++) {
    const x = Math.min(M.x1, pp.getX(i)), z = Math.min(M.z1, pp.getZ(i));
    pp.setX(i, x); pp.setZ(i, z);
    pp.setY(i, terrainHeight(x, z) ?? 0);
    const rd = roadDistance(x, z);
    mt[i * 2] = 1 - THREE.MathUtils.smoothstep(rd, M.hw + M.shoulder - 0.3, M.hw + M.shoulder + 2.2);
    mt[i * 2 + 1] = 1 - THREE.MathUtils.smoothstep(Math.hypot(x - cab.x, z - cab.z), 8, 14);
  }
  g.setAttribute('aMt', new THREE.BufferAttribute(mt, 2));
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  const ground = new THREE.Mesh(g, mountainMaterial(q));
  ground.receiveShadow = true; ground.name = 'mountainGround';
  city.group.add(ground); out.meshes.push(ground);

  // ---- yol şeridi (asfalt) + çizgiler ----
  const R = M.road, hw = M.hw;
  const hAt = (x, z) => terrainHeight(x, z) ?? 0;
  const ribbon = (o0, o1, dy, filter) => {
    const pos = [], idx = [];
    let n = 0;
    for (let i = 0; i < R.length; i++) {
      const p = R[i], rx = -p.dz, rz = p.dx;
      const keep = !filter || filter(i);
      for (const o of [o0, o1]) { const x = p.x + rx * o, z = p.z + rz * o; pos.push(x, hAt(x, z) + dy, z); }
      if (i > 0 && keep && (!filter || filter(i - 1))) { const a = n - 2, b = n - 1, c = n, d = n + 1; idx.push(a, c, b, b, c, d); }
      n += 2;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    // ön yüz yukarı baksın: sarım ters ise üçgenleri çevir (arka yüz aydınlatması yolu siyah gösteriyordu)
    const nn = geo.attributes.normal; let sy = 0; for (let i = 0; i < nn.count; i++) sy += nn.getY(i);
    if (sy < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } geo.setIndex(idx); geo.computeVertexNormals(); }
    return geo;
  };
  const inside = (i) => { const p = R[i]; return p.x >= M.x0 - 6 && p.z >= M.z0 - 16 && p.z <= M.z1 + 16; };
  const asph = pbrMaterial(asphaltPBR(q), { color: 0xd8d8d8, scale: 0.2, rough: 1 });
  asph.polygonOffset = true; asph.polygonOffsetFactor = -1; asph.polygonOffsetUnits = -1;
  const road = new THREE.Mesh(ribbon(-hw, hw, 0.05, inside), asph); road.receiveShadow = true; road.name = 'mountainRoad';
  city.group.add(road); out.meshes.push(road);
  const white = markingMaterial(), yellow = markingMaterial(); yellow.color.set(0xe8b830);
  const edgeG = mergeGeometries([ribbon(-hw + 0.2, -hw + 0.34, 0.065, inside), ribbon(hw - 0.34, hw - 0.2, 0.065, inside)]);
  const wl = new THREE.Mesh(edgeG, white); wl.renderOrder = 1; city.group.add(wl);
  const yl = new THREE.Mesh(ribbon(-0.07, 0.07, 0.065, (i) => inside(i) && (i % 3) !== 2), yellow); yl.renderOrder = 1; city.group.add(yl);

  // ---- bariyerler (uçurum tarafı) ve yarma şevi çarpışması ----
  const railG = [], postG = [];
  const _q = new THREE.Quaternion(), _u = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
  const beam = (ax, ay, az, bx, by, bz, w, h) => {
    _d.set(bx - ax, by - ay, bz - az); const L = _d.length(); if (L < 0.01) return null;
    const geo = new THREE.BoxGeometry(w, h, L); _q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _d.normalize());
    geo.applyQuaternion(_q); geo.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); return geo;
  };
  const OFF = hw + M.shoulder - 0.25;
  for (const s of [-1, 1]) {
    let run = null;
    const flush = () => { if (run && run.length > 1) out.guardrails.push(run); run = null; };
    for (let i = 0; i < R.length; i++) {
      const p = R[i];
      if (!inside(i) || p.y < 1.2) { flush(); continue; }
      const rx = -p.dz * s, rz = p.dx * s;
      const ex = p.x + rx * OFF, ez = p.z + rz * OFF;
      const ey = hAt(ex, ez);
      const far = terrainHeight(p.x + rx * (OFF + 5), p.z + rz * (OFF + 5));
      const up = terrainHeight(p.x + rx * (OFF + 3), p.z + rz * (OFF + 3));
      if (far !== null && far < ey - 1.6) {
        (run || (run = [])).push({ x: ex, y: ey, z: ez, i });
      } else flush();
      // yarma: şev hızla yükseliyorsa araç/yaya yamaca tırmanamaz (görünür kaya şevinin önünde)
      if (up !== null && up > ey + 1.4 && i > 0) {
        const q2 = R[i - 1], qx = q2.x + (-q2.dz * s) * (OFF + 0.9), qz = q2.z + (q2.dx * s) * (OFF + 0.9);
        out.rockcuts.push(cols.addSegment(qx, qz, p.x + rx * (OFF + 0.9), p.z + rz * (OFF + 0.9), 0.5, ey - 0.6, ey + 2.6, 'rockcut'));
      }
    }
    flush();
  }
  for (const run of out.guardrails) {
    for (let k = 1; k < run.length; k++) {
      const a = run[k - 1], b = run[k];
      if (b.i - a.i > 1) continue;
      railG.push(beam(a.x, a.y + 0.62, a.z, b.x, b.y + 0.62, b.z, 0.06, 0.32));
      cols.addSegment(a.x, a.z, b.x, b.z, 0.3, Math.min(a.y, b.y) - 0.5, Math.max(a.y, b.y) + 0.95, 'guardrail');
      if (k % 2 === 0) postG.push(new THREE.BoxGeometry(0.12, 0.85, 0.1).translate(b.x, b.y + 0.4, b.z));
    }
  }
  const stripG = (arr) => mergeGeometries(arr.filter(Boolean).map((x) => { const n = x.index ? x.toNonIndexed() : x; for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k); return n; }));
  const steel = pbrMaterial(steelPBR(q), { color: 0xc4c8cc, scale: 0.6, rough: 0.5, metal: 0.6, wetK: 0 });
  if (railG.length) { const m = new THREE.Mesh(stripG(railG.concat(postG)), steel); m.castShadow = q !== 'low'; m.receiveShadow = true; city.group.add(m); out.meshes.push(m); }

  // ---- batı kenarı taş istinat duvarı (şehir caddesi tarafı) ----
  const wallG = [];
  for (let z = M.z0; z < M.z1 - 0.01; z += 2) {
    const z2 = Math.min(M.z1, z + 2);
    let h = 0; for (let t = z; t <= z2; t += 0.5) h = Math.max(h, terrainHeight(M.x0 + 0.4, t) ?? 0, terrainHeight(M.x0 + 1.2, t) ?? 0);
    if (h < 0.3 || roadDistance(M.x0 + 1, (z + z2) / 2) < 8) continue;
    const top = h + 0.9;
    wallG.push(new THREE.BoxGeometry(0.7, top + 0.2, z2 - z).translate(M.x0 - 0.35, (top - 0.2) / 2, (z + z2) / 2));
    wallG.push(new THREE.BoxGeometry(0.9, 0.18, z2 - z).translate(M.x0 - 0.35, top, (z + z2) / 2));
    const b = cols.add(M.x0 - 0.7, z, M.x0 + 0.05, z2, 0, top + 0.1, 'retainWall');
    out.walls.push(b);
  }
  if (wallG.length) {
    const wm = new THREE.Mesh(stripG(wallG), pbrMaterial(ashlarPBR(q), { color: 0xa89c88, scale: 0.55 }));
    wm.receiveShadow = true; wm.castShadow = q !== 'low'; city.group.add(wm); out.meshes.push(wm);
  }

  // ---- orman, kayalar, dağ evi ----
  const rng = new RNG(1923);
  const slopeAt = (x, z) => { const a = hAt(x + 0.8, z) - hAt(x - 0.8, z), b = hAt(x, z + 0.8) - hAt(x, z - 0.8); return Math.hypot(a, b) / 1.6; };
  FOREST.trees.length = 0;
  for (let x = M.x0 + 3; x < 999; x += 5.8) for (let z = M.z0 + 3; z < M.z1 - 1; z += 5.8) {
    const tx = x + rng.float(-2.4, 2.4), tz = z + rng.float(-2.4, 2.4);
    if (tx > 999 || roadDistance(tx, tz) < M.hw + M.shoulder + 2 || Math.hypot(tx - cab.x, tz - cab.z) < 15) continue;
    const sl = slopeAt(tx, tz);
    if (sl > 1.1 && rng.chance(0.7)) continue; // kayalık dik yamaçta seyrek
    const k = rng.next(), y = hAt(tx, tz) - 0.15;
    if (city.addTree) city.addTree(k < 0.7 ? 'pine' : k < 0.86 ? 'cypress' : 'plane', tx, tz, rng.float(0.85, 1.5), y);
    FOREST.trees.push(tx, tz);
  }
  for (let i = 0; i < 160; i++) {
    const x = rng.float(M.x0 + 2, 998), z = rng.float(M.z0 + 2, M.z1 - 2);
    if (roadDistance(x, z) < M.hw + M.shoulder + 1 || Math.hypot(x - cab.x, z - cab.z) < 13) continue;
    const sl = slopeAt(x, z);
    const s = sl > 0.7 ? rng.float(1.2, 3.2) : rng.float(0.4, 1.4); // dik yamaçta iri kayalar
    const y = hAt(x, z) - 0.25 * s;
    P.rock.addTRS(x, y, z, rng.float(0, 6.28), s, s * rng.float(0.7, 1.2), s);
    cols.addCircle(x, z, 0.8 * s, y, y + 0.9 * s + 0.25, 'rock');
  }
  const cy = cab.y;
  P.cabin.addTRS(cab.x, cy, cab.z, 0);
  cols.add(cab.x - 4.9, cab.z - 3.7, cab.x + 4.9, cab.z + 3.7, cy, cy + 4.6, 'cabin');
  for (const x of [-4.5, -1.5, 1.5, 4.5]) cols.addCircle(cab.x + x, cab.z + 6.0, 0.12, cy, cy + 2.9, 'cabinPost');
  cols.add(cab.x - 4.0, cab.z - 2.0, cab.x - 3.2, cab.z - 1.0, cy, cy + 6.8, 'chimney');
  city.addLight(cab.x - 0.3, cy + 2.6, cab.z + 6.2, 0xffb060, 0.8, true, cy + 0.03);
  // [A4] yakın çimen öbekleri (yalnız dağdayken görünür; düşük kalitede yok)
  if (q !== 'low') { const gr = mountainGrass(M, q); city.group.add(gr); city.near.push(gr.userData); out.grass = gr; }
  return out;
}

// [SON2] Harita dışındaki sıradağlar (eski locations.js buildMountains + silhouetteHeight yerine).
// Yakın sıradağ (x 999..1800): dağ zemin malzemesiyle (çim/toprak/kaya/orman), haritadaki yamaca dikişsiz bağlanır.
// Uzak katmanlar (x 1800..3700): düşük çokgen, sise tam gömülmez (soluk ama okunur siluet: hava perspektifi).
export function buildMountainRange(city) {
  if (!initMountain()) return null;
  const mk = (X0, X1, Z0, Z1, nx, nz, fn) => {
    const g = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((X0 + X1) / 2, 0, (Z0 + Z1) / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, fn(p.getX(i), p.getZ(i)));
    g.deleteAttribute('uv'); g.computeVertexNormals();
    return g;
  };
  const q = city.quality, lo = q === 'low';
  // ~6 m ızgara (düşükte ~9 m): sırt ve dere oluklarını taşıyacak kadar sık
  const near = mk(999, 1800, -160, 1220, lo ? 90 : 135, lo ? 150 : 230, rangeHeight);
  near.setAttribute('aMt', new THREE.BufferAttribute(new Float32Array(near.attributes.position.count * 2), 2));
  const m = new THREE.Mesh(near, mountainMaterial(q));
  m.receiveShadow = true; m.name = 'mountains';
  city.group.add(m);
  const far = mk(1780, 3700, -1300, 2500, lo ? 60 : 96, lo ? 90 : 150, farLayerHeight);
  const fm = new THREE.Mesh(far, farRangeMaterial());
  fm.name = 'mountainsFar';
  city.group.add(fm);
  return { near: m, far: fm };
}

// uzak sıradağ malzemesi: eğime göre koyu orman / kaya; sis üst sınırla karışır (uzaklık arttıkça daha soluk ama kaybolmaz)
let _fmat = null;
function farRangeMaterial() {
  if (_fmat) return _fmat;
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP2; varying vec3 vWN2;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP2 = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN2 = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP2; varying vec3 vWN2;')
      .replace('#include <map_fragment>', `
        float sl = 1.0 - normalize(vWN2).y;
        vec3 cF = vec3(0.075, 0.1, 0.055), cR = vec3(0.36, 0.33, 0.29);
        diffuseColor.rgb *= mix(cF, cR, smoothstep(0.18, 0.4, sl) * 0.8 + smoothstep(260.0, 420.0, vWP2.y) * 0.4);`)
      .replace('#include <fog_fragment>', `
        #ifdef USE_FOG
          float fF = smoothstep(fogNear, fogFar, vFogDepth);
          // katman derinliği: en öndeki ~%55, en arkadaki ~%82 soluk; sisli havada tamamen gömülebilir (fogFar küçük)
          float cap = mix(0.55, 0.82, smoothstep(1400.0, 3200.0, vFogDepth));
          cap = mix(cap, 1.0, smoothstep(1200.0, 400.0, fogFar));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, min(fF, cap));
        #endif`);
  };
  mat.customProgramCacheKey = () => 'mountainFar';
  _fmat = mat;
  return mat;
}
