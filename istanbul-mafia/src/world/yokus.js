// [YK] Yokuşlu semt görüntüsü: yamaç zemin ağı, kaldırım/bordür serme, Galata terası istinat duvarları,
// merdivenli sokak basamakları ve baba sıraları. Yükseklikler ground.js'ten (tek kaynak).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HILL, YK, hillH, hillNatural, hillSurface, hillSlope, inHill } from './ground.js';
import { STAIRS } from './map.js';
import { pbrMaterial } from './shaders.js';
import { ashlarPBR, granitePBR } from '../core/textures.js';

const _n = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _qa = new THREE.Quaternion();
// Yamaç yüzey normali → yukarı ekseni normale çeviren dönüş (çıkartma, ışık havuzu)
export function slopeQuat(x, z, out = _qa) {
  const s = hillSlope(x, z);
  _n.set(-s.x, 1, -s.z).normalize();
  return out.setFromUnitVectors(_up, _n);
}

// Geometriyi xz'de en çok maxLen kenarlı üçgenlere böl, her köşeyi yamaca ser (y += hillH). Düz üst yüzlerin normali yamaç normali olur.
export function drapeGeometry(geo, maxLen = 3) {
  const wasIndexed = !!geo.index;
  const g = geo.index ? geo.toNonIndexed() : geo;
  const names = Object.keys(g.attributes), A = names.map((n) => g.attributes[n]), sz = A.map((a) => a.itemSize);
  const tris = [];
  const vtx = (i) => A.map((a, k) => Array.from(a.array.subarray(i * sz[k], i * sz[k] + sz[k])));
  const P = names.indexOf('position'), N = names.indexOf('normal');
  for (let i = 0; i < g.attributes.position.count; i += 3) tris.push([vtx(i), vtx(i + 1), vtx(i + 2)]);
  const out = [];
  const L2 = maxLen * maxLen;
  const mid = (a, b) => a.map((v, k) => v.map((x, j) => (x + b[k][j]) / 2));
  while (tris.length) {
    const t = tris.pop();
    let best = -1, bl = L2;
    for (let e = 0; e < 3; e++) {
      const p = t[e][P], q = t[(e + 1) % 3][P], l = (p[0] - q[0]) ** 2 + (p[2] - q[2]) ** 2;
      if (l > bl) { bl = l; best = e; }
    }
    if (best < 0 || out.length > 400000) { out.push(t); continue; }
    const a = t[best], b = t[(best + 1) % 3], c = t[(best + 2) % 3], m = mid(a, b);
    tris.push([a, m, c], [m, b, c]);
  }
  const res = new THREE.BufferGeometry();
  names.forEach((n, k) => {
    const arr = new Float32Array(out.length * 3 * sz[k]);
    let o = 0;
    for (const t of out) for (const v of t) { arr.set(v[k], o); o += sz[k]; }
    res.setAttribute(n, new THREE.BufferAttribute(arr, sz[k]));
  });
  const pos = res.attributes.position, nor = N >= 0 ? res.attributes.normal : null;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, pos.getY(i) + hillNatural(x, z)); // kaldırım/bordür terasın üstünde değil (simge blok halkası): doğal yamaç
    if (nor && nor.getY(i) > 0.9) { const s = hillSlope(x, z); _n.set(-s.x, 1, -s.z).normalize(); nor.setXYZ(i, _n.x, _n.y, _n.z); }
  }
  if (wasIndexed) { const n = pos.count, ix = new (n > 65535 ? Uint32Array : Uint16Array)(n); for (let i = 0; i < n; i++) ix[i] = i; res.setIndex(new THREE.BufferAttribute(ix, 1)); } // birleştirici: hepsi indeksli
  res.userData.ykDone = true;
  return res;
}

// Yamaç zemini: düzgün ızgara (Galata terası ayrı düz parça). PlaneGeometry ile aynı öznitelikler (konum, normal, uv; indeksli).
export function hillGroundParts(quality) {
  const H = HILL, T = H.terrace, st = quality === 'low' ? 3 : 2;
  const line = (a, b, extra) => { const L = []; for (let v = a; v < b; v += st) L.push(v); L.push(b); for (const e of extra) if (e > a && e < b) L.push(e); L.sort((p, q) => p - q); return L.filter((v, i) => i === 0 || v - L[i - 1] > 0.05); }; // yuvarlama yok: teras kenarı köşesi kenarın tam üstünde kalmalı (içeri kayarsa eğik şerit oluşur)
  const xs = line(H.x0, H.x1, T ? [T.x0, T.x1] : []), zs = line(H.z0, H.z1, T ? [T.z0, T.z1] : []);
  const nx = xs.length, nz = zs.length;
  const pos = new Float32Array(nx * nz * 3), nor = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = xs[i], z = zs[j], k = j * nx + i;
    // teras kenarındaki köşe sokak (dış) kotunda: hillH teras için kesin içeriyi sorar
    pos[k * 3] = x; pos[k * 3 + 1] = hillH(x, z); pos[k * 3 + 2] = z;
    const s = hillSlope(x, z); _n.set(-s.x, 1, -s.z);
    if (T && x >= T.x0 - 0.01 && x <= T.x1 + 0.01 && z >= T.z0 - 0.01 && z <= T.z1 + 0.01) _n.set(0, 1, 0); // teras kenarında duvar var
    _n.normalize(); nor[k * 3] = _n.x; nor[k * 3 + 1] = _n.y; nor[k * 3 + 2] = _n.z;
    uv[k * 2] = (x + 1000) / 2000; uv[k * 2 + 1] = 1 - (z + 1000) / 2000;
  }
  const idx = [];
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
    if (T && cx > T.x0 && cx < T.x1 && cz > T.z0 && cz < T.z1) continue;
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  const parts = [g];
  if (T) {
    const p = new THREE.PlaneGeometry(T.x1 - T.x0, T.z1 - T.z0, Math.ceil((T.x1 - T.x0) / 20), Math.ceil((T.z1 - T.z0) / 20));
    p.rotateX(-Math.PI / 2); p.translate((T.x0 + T.x1) / 2, T.y, (T.z0 + T.z1) / 2);
    parts.push(p);
  }
  return parts;
}

// Kurulumda sabit kaldırma (istinat duvarı, basamak: mutlak kot verilir)
function absolute(fn) { const c = YK.constLift; YK.constLift = 0; try { fn(); } finally { YK.constLift = c; } }

export function buildYokus(city) {
  const H = HILL; if (!H.ready) return;
  const cols = city.physics.city, q = city.quality;
  const stone = pbrMaterial(ashlarPBR(q), { color: 0xc2b49a, scale: 0.45 });
  const geos = [], steps = [];
  const box = (w, h, d, x, y, z, list = geos) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); list.push(g); };
  const stats = { wall: 0, steps: 0, bollards: 0 };
  absolute(() => {
    // ---- Galata terası istinat duvarı: kenar boyunca 2 m'lik parçalar; kot farkı basamaktan büyükse duvar + 0,9 m korkuluk
    const T = H.terrace;
    if (T) {
      const edges = [[T.x0, T.z0, T.x1, T.z0, 0, -1], [T.x0, T.z1, T.x1, T.z1, 0, 1], [T.x0, T.z0, T.x0, T.z1, -1, 0], [T.x1, T.z0, T.x1, T.z1, 1, 0]];
      for (const [ax, az, bx, bz, ox, oz] of edges) {
        const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 2), sl = L / n;
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
          const out = hillSurface(x + ox * 0.6, z + oz * 0.6) ?? 0;
          const lo = Math.min(out, T.y), hi = Math.max(out, T.y);
          if (hi - lo < 0.45) continue;
          const y0 = lo - 0.4, y1 = hi + 0.9, th = 0.6;
          const w = ox ? th : sl + 0.02, d = ox ? sl + 0.02 : th;
          box(w, y1 - y0, d, x, y0, z);
          cols.add(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y0, y1, 'ykWall');
          stats.wall++;
        }
      }
    }
    // ---- merdivenli sokaklar: sabit kotlu basamak dizileri (ground.js stairAt ile aynı tablo)
    for (const s of H.stairs) {
      let i0 = 0;
      for (let i = 1; i <= s.top.length; i++) {
        if (i < s.top.length && s.top[i] === s.top[i0]) continue;
        const za = s.z0 + i0 * s.res, zb = s.z0 + i * s.res, top = s.top[i0];
        const lo = Math.min(hillH(s.x0, za), hillH(s.x1, zb), hillH(s.x0, zb), hillH(s.x1, za)) - 0.3;
        box(s.x1 - s.x0, top - lo, zb - za, (s.x0 + s.x1) / 2, lo, (za + zb) / 2, steps);
        stats.steps++;
        i0 = i;
      }
    }
  });
  // ---- babalar: merdiven ağızlarında araç geçemez (1,3 m aralık), yaya geçer
  const P = city.props;
  for (const s of H.stairs) for (const z of [s.z0 - 0.6, s.z1 + 0.6]) {
    for (let x = s.x0 + 0.7; x <= s.x1 - 0.6; x += 1.3) {
      if (P.bollard) P.bollard.addTRS(x, 0, z, 0);
      cols.addCircle(x, z, 0.09, 0, 1.05, 'ykBollard');
      stats.bollards++;
    }
  }
  if (geos.length) { const m = new THREE.Mesh(mergeGeometries(geos.map((g) => g.toNonIndexed())), stone); m.receiveShadow = true; m.castShadow = q !== 'low'; city.group.add(m); }
  if (steps.length) {
    const sm = pbrMaterial(granitePBR(q), { color: 0xcfc8bb, scale: 1.0 });
    const m = new THREE.Mesh(mergeGeometries(steps.map((g) => g.toNonIndexed())), sm); m.receiveShadow = true; city.group.add(m);
  }
  city.yokus = { stats, stairs: STAIRS.map((s) => s.name), top: H.top, terraceY: H.terrace ? H.terrace.y : null };
  return city.yokus;
}
export { inHill };
