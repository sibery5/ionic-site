// [A1] Büyük haritanın 3B sahnesi: eğik bakışlı, dokulu zemin + yükseklikli binalar + park ağaçları + simge yapı maketleri.
// Oyunun kendi çizicisiyle (game.renderer) ayrı, küçük bir sahne olarak çizilir; sonuç harita tuvaline kopyalanır.
// Sahne açılışta boşta bir kez kurulur ve gölgelendiricileri önceden derlenir (harita açılışı ≤ 150 ms).
// Maliyet: 4–5 çizim çağrısı (zemin, binalar, ağaçlar, simgeler), ışık sayısı sabit, kare içinde bellek ayırma yok.
import * as THREE from 'three';
import { WORLD_MIN, WORLD_MAX, LANDMARKS, ISLAND } from '../world/map.js';

// çatı tonları (uydu görüntüsü gibi): kiremit, beton, cam kule, ahşap köşk
const ROOF = {
  pyramid: ['#9c4f36', '#a85a3c', '#8e4630', '#b0644a', '#94523a'],
  flat: ['#8e8a84', '#9b968e', '#7f7b76', '#a5a097', '#86837d'],
  glass: ['#5d7286', '#6b8094', '#53687c'],
  ottoman: ['#6e4b36', '#7a5640'],
};
const FACADE = { plaster: ['#d8cdb8', '#cbbfa8', '#e0d6c2', '#c9b9a0', '#d4c3a6'], brick: ['#a86e52', '#9a6248'], glass: ['#8ea4b6', '#7d93a6'], ottoman: ['#c9b08a', '#b89c76'], villa: ['#e6dccb'] };
export function roofColor(b) {
  const k = b.style === 'glass' ? 'glass' : b.style === 'ottoman' ? 'ottoman' : b.roof === 'pyramid' ? 'pyramid' : 'flat';
  const a = ROOF[k]; return a[(b.colorIdx || 0) % a.length];
}
function facadeColor(b) { const a = FACADE[b.style] || FACADE.plaster; return a[(b.colorIdx || 0) % a.length]; }

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

// bina malzemesi: yan yüzler cephe rengi (örnek rengi), üst yüz çatı rengi (aRoof); tabana doğru hafif kararma (ucuz AO)
function buildingMaterial() {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, toneMapped: false, fog: false });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aRoof; varying vec3 vRoof; varying float vTop; varying float vH;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvRoof = aRoof; vTop = step(0.5, normal.y); vH = position.y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRoof; varying float vTop; varying float vH;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb * mix(0.62, 1.0, sqrt(clamp(vH, 0.0, 1.0))), vRoof, vTop);');
  };
  mat.customProgramCacheKey = () => 'map3d-bld';
  return mat;
}

export function buildMap3D(g, baseCanvas) {
  if (g._map3d) return g._map3d;
  const t0 = performance.now();
  const S = WORLD_MAX - WORLD_MIN, C = (WORLD_MIN + WORLD_MAX) / 2;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0e2230');
  // ışık: gökyüzü/zemin yarımküresi + kuzeybatıdan alçak güneş (cephelerde okunur gölge farkı)
  scene.add(new THREE.HemisphereLight(0xdfe8f0, 0x6a6458, 2.2));
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.9); sun.position.set(-0.55, 1, -0.35); scene.add(sun);
  // deniz (dünya dışı) + dokulu zemin
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(S * 4, S * 4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#173a52', toneMapped: false, fog: false }));
  sea.position.set(C, -0.6, C); scene.add(sea);
  const tex = new THREE.CanvasTexture(baseCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, g.renderer.capabilities.getMaxAnisotropy());
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(S, S).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false }));
  ground.position.set(C, 0, C); scene.add(ground);
  // binalar: tek InstancedMesh (birim kutu, tabanı y=0)
  const list = g.map.buildings;
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  box.deleteAttribute('uv');
  const roofs = new Float32Array(list.length * 3);
  const bld = new THREE.InstancedMesh(box, buildingMaterial(), list.length);
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    _p.set((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2); _s.set(Math.max(1, b.x1 - b.x0), Math.max(3, b.h || (b.floors || 3) * 3.2), Math.max(1, b.z1 - b.z0));
    bld.setMatrixAt(i, _m.compose(_p, _q, _s));
    bld.setColorAt(i, _c.set(facadeColor(b)));
    _c.set(roofColor(b)); _c.toArray(roofs, i * 3);
  }
  box.setAttribute('aRoof', new THREE.InstancedBufferAttribute(roofs, 3));
  bld.computeBoundingSphere();
  scene.add(bld);
  // park ağaçları: alçak çokyüzlü taç (tek InstancedMesh); sıklık parkın alanıyla orantılı
  const parks = g.map.blocks.filter((b) => b.kind === 'park' || b.kind === 'villa');
  let nT = 0; for (const b of parks) nT += Math.min(400, Math.floor((b.x1 - b.x0) * (b.z1 - b.z0) / (b.kind === 'park' ? 180 : 600)));
  const trees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, toneMapped: false, fog: false }), Math.max(1, nT));
  let k = 0, seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const b of parks) {
    const n = Math.min(400, Math.floor((b.x1 - b.x0) * (b.z1 - b.z0) / (b.kind === 'park' ? 180 : 600)));
    for (let i = 0; i < n && k < nT; i++, k++) {
      const r = 2.2 + rnd() * 2.6;
      _p.set(b.x0 + 3 + rnd() * (b.x1 - b.x0 - 6), r * 0.9, b.z0 + 3 + rnd() * (b.z1 - b.z0 - 6)); _s.set(r, r * 1.15, r);
      trees.setMatrixAt(k, _m.compose(_p, _q, _s));
      trees.setColorAt(k, _c.setRGB(0.2 + rnd() * 0.08, 0.32 + rnd() * 0.1, 0.16 + rnd() * 0.05));
    }
  }
  trees.count = k; trees.computeBoundingSphere();
  scene.add(trees);
  // simge yapı maketleri: kubbe + minare (cami), kule (Galata), kutu (diğerleri); hepsi taş rengi tek malzeme
  const stone = new THREE.MeshLambertMaterial({ color: '#e6dcc4', toneMapped: false, fog: false });
  const icons = new THREE.Group();
  const dome = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 10).translate(0, 0.5, 0);
  const cone = new THREE.ConeGeometry(1, 1, 10).translate(0, 0.5, 0);
  const boxG = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const part = (geo, x, y, z, sx, sy, sz) => { const m = new THREE.Mesh(geo, stone); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.matrixAutoUpdate = false; m.updateMatrix(); icons.add(m); };
  const MOSQUE = new Set(['bluemosque', 'ayasofya', 'suleymaniye', 'mihrimah']);
  for (const L of LANDMARKS) {
    if (MOSQUE.has(L.type)) {
      part(boxG, L.x, 0, L.z, 34, 14, 34); part(dome, L.x, 14, L.z, 15, 13, 15);
      const n = L.type === 'bluemosque' ? 6 : 4;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + Math.PI / 4; part(cyl, L.x + Math.cos(a) * 26, 0, L.z + Math.sin(a) * 26, 1.6, 44, 1.6); part(cone, L.x + Math.cos(a) * 26, 44, L.z + Math.sin(a) * 26, 1.9, 7, 1.9); }
    } else if (L.type === 'galata') {
      part(cyl, L.x, 0, L.z, 7, 50, 7); part(cone, L.x, 50, L.z, 7.8, 16, 7.8);
    } else if (L.type === 'stadium') {
      part(cyl, L.x, 0, L.z, 70, 18, 55);
    } else if (L.type === 'dolmabahce' || L.type === 'haydarpasa' || L.type === 'bazaar') {
      part(boxG, L.x, 0, L.z, 60, 16, 26);
    } else part(boxG, L.x, 0, L.z, 18, 20, 18);
  }
  part(cyl, ISLAND.x, 0, ISLAND.z, 3.5, 22, 3.5); part(cone, ISLAND.x, 22, ISLAND.z, 4, 8, 4); // Kız Kulesi
  scene.add(icons);
  const cam = new THREE.PerspectiveCamera(40, 16 / 9, 5, S * 6);
  const M = { scene, cam, tex, ground, bld, trees, icons, buildMs: 0 };
  // gölgelendiricileri ve dokuyu önceden hazırla (ilk açılışta derleme/yükleme takılması olmasın)
  // gölgelendiricileri ve dokuyu önceden hazırla: ekrana küçük bir görüş alanıyla gerçekten bir kez çiz
  // (renderer.compile ışık durumunu farklı anahtarla derliyordu, açılışta 5 program yeniden derleniyordu; V3 dersi)
  try {
    const r = g.renderer, rt = r.getRenderTarget(), vp = r.getViewport(new THREE.Vector4());
    placeMapCam(M, { cx: C, cz: C, dist: 1200, yaw: 0, pitch: 55 }, 1);
    r.setRenderTarget(null); r.setViewport(0, 0, 16, 16);
    renderMap3D(g, M);
    r.setViewport(vp); r.setRenderTarget(rt);
    g.needsFrame = true;
  } catch (e) { M.compileErr = String(e); }
  M.buildMs = Math.round(performance.now() - t0);
  g._map3d = M;
  return M;
}

// kamera: hedef (cx, cz), uzaklık, yön (yaw, 0 = kuzey yukarı) ve eğim (pitch, 90° = tepeden)
export function placeMapCam(M, v, aspect) {
  const cam = M.cam, pr = v.pitch * Math.PI / 180, hd = v.dist * Math.cos(pr);
  cam.aspect = aspect;
  cam.near = Math.max(2, v.dist * 0.05); cam.far = v.dist * 6 + 6000;
  cam.position.set(v.cx + Math.sin(v.yaw) * hd, v.dist * Math.sin(pr), v.cz + Math.cos(v.yaw) * hd);
  cam.up.set(-Math.sin(v.yaw) * Math.sin(pr), Math.cos(pr), -Math.cos(v.yaw) * Math.sin(pr)); // tepeden bakışta da yön kararlı
  cam.lookAt(v.cx, 0, v.cz);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}

// sahneyi oyunun çizicisiyle çiz (tuvale kopyalama aynı görevde yapılmalı: çizim tamponu korunmaz)
export function renderMap3D(g, M) {
  const r = g.renderer;
  const ac = r.autoClear, sm = r.shadowMap.autoUpdate;
  r.autoClear = true; r.shadowMap.autoUpdate = false;
  r.setRenderTarget(null);
  r.render(M.scene, M.cam);
  r.autoClear = ac; r.shadowMap.autoUpdate = sm;
}
