// [şehir] Ş1 — Yol omurgası yapıları: E-5 viyadüğü (rampalar, tabliye, bariyerler, ayaklar, aydınlatma, yön levhası köprüleri),
// aç-kapa tüneller (aydınlatmalı) ve yaya üst geçitleri (merdivenli). Veri ve yükseklik profili highway_profile.js'te.
// Hepsi eşya malzemesiyle (GeoBuilder: köşe rengi + aPBR) birleşik ağlar → yeni gölgelendirici yok; yazılar tek bir tuval dokusunda.
// Çarpışma: tabliye/rampa üstü 'bridgeDeck' basamaklı kutular (yaya desteği; araç yüksekliği bridge_profile'dan), bariyer/duvar/ayak
// kutuları araç ve yayayı durdurur. Görünen her parçanın çarpışması var (CLAUDE.md altın kural 3).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeoBuilder } from './instancer.js';
import { makeCanvas } from '../core/textures.js';
import { E5, HW_DECK, HW_W, HW_RAMP, HW_LANE, e5DeckY, TUNNELS, FOOTBRIDGES, FB, footbridgeParts } from './highway_profile.js';

const ASPH = 0x34363a, CONC = 0xa8a49c, CONC_D = 0x8d8a83, BAR = 0xc9c6bf, LINE = 0xeeeee6, STEEL = 0x5d6a72, GREEN = 0x0f6a3a, GRASS = 0x55743c;
const GIRDER = 1.2; // tabliye kalınlığı (yol yüzeyinden kiriş altına)

// Dörtgen listesinden düz gölgeli geometri (her dörtgen a-b-c-d, iki üçgen)
function quads(list) {
  const pos = new Float32Array(list.length * 18);
  let o = 0;
  for (const [a, b, c, d] of list) for (const p of [a, b, c, a, c, d]) { pos[o++] = p[0]; pos[o++] = p[1]; pos[o++] = p[2]; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// x boyunca örnekleme noktaları: rampalarda 2 m, düz tabliyede 24 m
function e5Samples() {
  const xs = [];
  const [wg, wd] = E5.rampW, [eg, ed] = E5.rampE;
  for (let x = wg; x < wd; x += 2) xs.push(x);
  for (let x = wd; x < ed; x += 24) xs.push(x);
  for (let x = ed; x < eg; x += 2) xs.push(x);
  xs.push(eg);
  return xs;
}
const isRamp = (x) => x < E5.rampW[1] - 0.01 || x > E5.rampE[1] + 0.01;
const deckBottom = (x) => (isRamp(x) ? 0 : e5DeckY(x) - GIRDER);

// Kesit boyunca süpürülmüş şerit: zOff (eksene göre), yükseklik fonksiyonları
function sweepStrip(xs, zc, za, zb, ya, yb) {
  const L = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i], x1 = xs[i + 1];
    L.push([[x0, ya(x0), zc + za], [x1, ya(x1), zc + za], [x1, yb(x1), zc + zb], [x0, yb(x0), zc + zb]]);
  }
  return quads(L);
}
// Süpürülmüş dikdörtgen kutu kesiti (bariyer): z aralığı [za,zb], yükseklik [y0(x), y1(x)]
function sweepBox(gb, xs, zc, za, zb, y0, y1, o) {
  gb.add(sweepStrip(xs, zc, za, za, y0, y1), o); // yan yüz
  gb.add(sweepStrip(xs, zc, zb, zb, y1, y0), o);
  gb.add(sweepStrip(xs, zc, za, zb, y1, y1), o); // üst
}

// Yön levhası / tünel adı atlası (4 satır)
let _signTex = null;
const SIGN_ROWS = ['E-5  ⟶  15 TEMMUZ ŞEHİTLER KÖPRÜSÜ · ÜSKÜDAR', 'E-5  ⟵  EYÜPSULTAN · EDİRNE', 'LEVENT TÜNELİ', 'TOPKAPI TÜNELİ'];
function signTexture() {
  if (_signTex) return _signTex;
  const c = makeCanvas(1024, 512), g = c.getContext('2d');
  SIGN_ROWS.forEach((t, i) => {
    const y = i * 128, tunnel = i >= 2;
    g.fillStyle = tunnel ? '#e9e4d6' : '#0f6a3a'; g.fillRect(0, y, 1024, 128);
    g.strokeStyle = tunnel ? '#2a2a2a' : '#ffffff'; g.lineWidth = 6; g.strokeRect(8, y + 8, 1008, 112);
    g.fillStyle = tunnel ? '#1b1b1b' : '#ffffff'; g.font = `bold ${tunnel ? 64 : 46}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(t, 512, y + 66);
  });
  _signTex = new THREE.CanvasTexture(c); _signTex.colorSpace = THREE.SRGBColorSpace; _signTex.anisotropy = 4;
  return _signTex;
}
// Atlas satırına eşlenmiş düzlem (yerel +Z'ye bakar)
function signPlane(row, w, h) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / 4);
  return g;
}

export function buildHighways(city) {
  const cols = city.physics.city;
  const gb = new GeoBuilder();
  const signs = [];
  const stats = { boxes: 0, lights: 0 };
  const box = (x0, z0, x1, z1, y0, y1, tag, noClimb) => { const b = cols.add(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), y0, y1, tag); if (noClimb) b.noClimb = true; stats.boxes++; return b; };

  // ================= E-5 viyadüğü =================
  {
    const zc = E5.z, hw = HW_W / 2, xs = e5Samples(), top = (x) => e5DeckY(x) + 0.03;
    // Kesimler: rampalar yol genişliğinde (2 × 2 şerit, yarı genişlik HW_RAMP: kaldırım ve bina kapıları açık kalır),
    // yükseltilmiş tabliye 2 × 3 şerit (yarı genişlik 10; altındaki kaldırım yürünür).
    const xW = xs.filter((x) => x <= E5.rampW[1] + 0.01), xF = xs.filter((x) => x >= E5.rampW[1] - 0.01 && x <= E5.rampE[1] + 0.01), xE = xs.filter((x) => x >= E5.rampE[1] - 0.01);
    const bTop = (x) => e5DeckY(x) + 0.85, bBase = (x) => e5DeckY(x) + 0.03, lineY = (x) => e5DeckY(x) + 0.05;
    const segment = (X, h, lanes) => {
      gb.add(sweepStrip(X, zc, -h, h, top, top), { color: ASPH, rough: 0.92 });
      gb.add(sweepStrip(X, zc, -h, -h, deckBottom, top), { color: CONC, rough: 0.85 });
      gb.add(sweepStrip(X, zc, h, h, top, deckBottom), { color: CONC, rough: 0.85 });
      // New Jersey bariyerleri: iki kenar + orta refüj
      sweepBox(gb, X, zc, -h, -h + 0.55, bBase, bTop, { color: BAR, rough: 0.8 });
      sweepBox(gb, X, zc, h - 0.55, h, bBase, bTop, { color: BAR, rough: 0.8 });
      sweepBox(gb, X, zc, -0.35, 0.35, bBase, bTop, { color: BAR, rough: 0.8 });
      // şerit çizgileri: kenar (sürekli), şerit ayırıcı (kesikli 4 m / 10 m)
      for (const sg of [-1, 1]) {
        for (const off of [0.75, h - 0.75]) gb.add(sweepStrip(X, zc, sg * off - 0.08, sg * off + 0.08, lineY, lineY), { color: LINE, rough: 0.6 });
        for (let k = 1; k < lanes; k++) {
          const off = sg * (0.4 + k * HW_LANE);
          for (let x = X[0] + 6; x < X[X.length - 1] - 6; x += 10) gb.add(sweepStrip([x, x + 2, x + 4], zc, off - 0.07, off + 0.07, lineY, lineY), { color: LINE, rough: 0.6 });
        }
      }
    };
    segment(xW, HW_RAMP, 2); segment(xF, hw, 3); segment(xE, HW_RAMP, 2);
    gb.add(sweepStrip(xF, zc, hw, -hw, deckBottom, deckBottom), { color: CONC_D, rough: 0.9 });
    // rampa dolgusunun bittiği yerde dayanak (kenar ayak) duvarları: altından geçen ara sokağa bakar; genişleme basamağı kapatılır
    for (const [xa, sx] of [[E5.rampW[1], 1], [E5.rampE[1], -1]]) {
      gb.add(quads([[[xa, 0, zc - hw], [xa, 0, zc + hw], [xa, HW_DECK - GIRDER, zc + hw], [xa, HW_DECK - GIRDER, zc - hw]]]), { color: CONC_D, rough: 0.9 });
      for (const sg of [-1, 1]) {
        const za = sg * HW_RAMP, zb = sg * hw;
        gb.add(quads([[[xa, HW_DECK - GIRDER, zc + za], [xa, HW_DECK - GIRDER, zc + zb], [xa, HW_DECK + 0.85, zc + zb], [xa, HW_DECK + 0.85, zc + za]]]), { color: CONC, rough: 0.85 });
        gb.box(0.55, 0.82, Math.abs(zb - za), { x: xa + sx * 0.28, z: zc + (za + zb) / 2, y: HW_DECK + 0.03, color: BAR, rough: 0.8 });
        box(xa, zc + Math.min(za, zb), xa + sx * 0.55, zc + Math.max(za, zb), HW_DECK - GIRDER, HW_DECK + 0.85, 'barrier', true);
      }
    }
    // dayanak duvarı çarpışması: viyadük altındaki zemin yolu burada biter (araç/yaya rampa dolgusuna giremez)
    box(E5.rampW[1] - 0.6, zc - hw, E5.rampW[1], zc + hw, 0, HW_DECK - GIRDER, 'abutment');
    box(E5.rampE[1], zc - hw, E5.rampE[1] + 0.6, zc + hw, 0, HW_DECK - GIRDER, 'abutment');
    // çarpışma: yol yüzeyi (yaya desteği, araçlar 'bridgeDeck'i yok sayar), bariyerler ve ramp yan duvarları
    for (let i = 0; i < xs.length - 1; i++) {
      const xa = xs[i], xb = xs[i + 1], step = xb - xa;
      if (step > 3) { // düz tabliye: tek uzun kutu
        box(xa, zc - hw, xb, zc + hw, HW_DECK - GIRDER, HW_DECK, 'bridgeDeck');
        for (const [z0, z1] of [[-hw, -hw + 0.55], [hw - 0.55, hw], [-0.35, 0.35]]) box(xa, zc + z0, xb, zc + z1, HW_DECK - GIRDER, HW_DECK + 0.85, 'barrier', true);
        continue;
      }
      const t = (e5DeckY(xa) + e5DeckY(xb)) / 2, h = HW_RAMP;
      if (t > 0.1) box(xa, zc - h, xb, zc + h, 0, t, 'bridgeDeck');
      for (const [z0, z1] of [[-h, -h + 0.55], [h - 0.55, h]]) box(xa, zc + z0, xb, zc + z1, 0, t + 0.85, 'barrier', true); // dolgu rampa: yan duvar zeminden
      if (t > 0.3) box(xa, zc - 0.35, xb, zc + 0.35, t - 0.3, t + 0.85, 'barrier', true);
    }
    // ayaklar: orta refüjde yuvarlak kolon + çekiç başlık (kavşak kutularında yok)
    const crossX = city.map.side[0].xs;
    for (let x = E5.rampW[1] + 18; x < E5.rampE[1] - 8; x += 33) {
      if (crossX.some((cx) => Math.abs(cx - x) < 12)) continue;
      const yb = HW_DECK - GIRDER;
      gb.cyl(0.75, 0.85, yb - 0.6, 14, { x, z: zc, color: CONC, rough: 0.85 });
      gb.box(1.6, 0.6, 7.0, { x, z: zc, y: yb - 0.6, color: CONC, rough: 0.85 });
      cols.addCircle(x, zc, 0.85, 0, yb, 'pier'); stats.boxes++;
    }
    // orta refüjde çift kollu aydınlatma direkleri (düz kesimde)
    for (let x = E5.rampW[1] + 10; x < E5.rampE[1]; x += 45) {
      const y0 = HW_DECK + 0.85;
      gb.cyl(0.09, 0.13, 9.2, 8, { x, z: zc, y: y0, color: STEEL, rough: 0.5, metal: 0.6 });
      for (const s of [-1, 1]) {
        gb.box(0.12, 0.12, 2.6, { x, z: zc + s * 1.3, y: y0 + 9.0, color: STEEL, rough: 0.5, metal: 0.6 });
        gb.box(0.35, 0.14, 0.8, { x, z: zc + s * 2.5, y: y0 + 8.85, color: 0xfff2d0, emis: 1.6, rough: 0.4 });
        city.addLight(x, y0 + 8.8, zc + s * 2.5, 0xffd9a0, 1, true, HW_DECK + 0.05); stats.lights++;
      }
      cols.addCircle(x, zc, 0.15, HW_DECK, y0 + 9.2, 'lamp'); stats.boxes++;
    }
    // yön levhası köprüleri: batı ve doğu girişinde, iki yöne
    for (const [x, row, s] of [[E5.rampW[1] + 40, 0, -1], [E5.rampE[1] - 40, 1, 1]]) {
      const y0 = HW_DECK + 0.85, H = 6.2;
      for (const zz of [-hw + 0.3, hw - 0.3]) { gb.box(0.35, H, 0.35, { x, z: zc + zz, y: y0, color: STEEL, metal: 0.6, rough: 0.5 }); box(x - 0.2, zc + zz - 0.2, x + 0.2, zc + zz + 0.2, HW_DECK, y0 + H, 'gantry'); }
      gb.box(0.5, 0.5, HW_W - 0.4, { x, z: zc, y: y0 + H - 0.5, color: STEEL, metal: 0.6, rough: 0.5 });
      // levha: trafiğin geldiği yöne bakar (doğuya giden şerit z>0 tarafı mı? sağdan akış: +x yönünde giden araçlar z+ tarafında)
      const pg = signPlane(row, 8.4, 2.1);
      pg.rotateY(s > 0 ? Math.PI / 2 : -Math.PI / 2);
      // sağdan akış: doğuya giden şeritler z+ yarısında, batıya gidenler z− yarısında; levha kendi şeridinin üstünde
      pg.translate(x + s * 0.3, y0 + H - 1.6, zc - s * (hw / 2 + 0.2));
      signs.push(pg);
    }
  }

  // ================= Tüneller (aç-kapa) =================
  for (const T of TUNNELS) {
    const hw = T.w / 2, len = T.z1 - T.z0, zc = (T.z0 + T.z1) / 2, x = T.x, wallT = 0.6, H = T.h, roof = 0.8;
    // yan duvarlar (iç yüz açık beton, dış yüz taş kaplama rengi), tavan, üstte yeşil sırt
    for (const s of [-1, 1]) {
      gb.box(wallT, H + roof, len, { x: x + s * (hw + wallT / 2), z: zc, color: s > 0 ? 0xb9b2a3 : 0xb4ad9e, rough: 0.9 });
      box(x + s * hw, T.z0, x + s * (hw + wallT), T.z1, 0, H + roof + 1.6, 'tunnelWall', true);
    }
    gb.box(T.w + wallT * 2, roof, len, { x, z: zc, y: H, color: CONC_D, rough: 0.9 });
    gb.box(T.w + wallT * 2 - 0.6, 1.4, len - 1.2, { x, z: zc, y: H + roof, color: GRASS, rough: 1 });
    box(x - hw - wallT, T.z0, x + hw + wallT, T.z1, H, H + roof + 1.4, 'tunnelRoof');
    // portal: alın duvarı + isim levhası, iki uçta
    for (const [zz, s] of [[T.z0, -1], [T.z1, 1]]) {
      gb.box(T.w + wallT * 2 + 2.4, 2.2, 0.8, { x, z: zz + s * 0.4, y: H - 0.2, color: 0x9d968a, rough: 0.85 });
      for (const sx of [-1, 1]) gb.box(1.2, H, 0.8, { x: x + sx * (hw + wallT + 0.6), z: zz + s * 0.4, color: 0x9d968a, rough: 0.85 });
      const pg = signPlane(TUNNELS.indexOf(T) + 2, 7.5, 0.95);
      if (s < 0) pg.rotateY(Math.PI);
      pg.translate(x, H + 0.95, zz + s * 0.82);
      signs.push(pg);
    }
    // iç aydınlatma: tavanda iki sıra ışık bandı + birkaç gerçek ışık kaynağı; yolda gölge örtüsü (içerisi daha karanlık)
    for (let z = T.z0 + 2; z < T.z1 - 2; z += 4) for (const sx of [-3.2, 3.2]) gb.box(0.35, 0.08, 2.2, { x: x + sx, z, y: H - 0.1, color: 0xffe2b0, emis: 1.8, rough: 0.4 });
    for (let z = T.z0 + 8; z < T.z1 - 4; z += 18) { city.addLight(x, H - 0.3, z, 0xffcf8a, 0.9, true, 0.02); stats.lights++; }
    city.mark(x, zc, T.w - 0.2, len, 0, new THREE.Color(0x1d1e20), 0.002);
    // yan duvar boyunca bakım kaldırımı (görsel)
    for (const s of [-1, 1]) gb.box(0.7, 0.2, len, { x: x + s * (hw - 0.35), z: zc, color: CONC, rough: 0.9 });
  }

  // ================= Yaya üst geçitleri =================
  for (const f of FOOTBRIDGES) {
    const P = footbridgeParts(f), D = P.deck, dT = FB.deckT;
    // tabliye: çelik kutu kiriş + yürüme yüzeyi + korkuluk (cam paneller yerine sık dikmeli çelik)
    gb.box(D.x1 - D.x0, dT, f.w, { x: (D.x0 + D.x1) / 2, z: f.z, y: f.top - dT, color: STEEL, metal: 0.5, rough: 0.5 });
    gb.box(D.x1 - D.x0, 0.04, f.w - 0.2, { x: (D.x0 + D.x1) / 2, z: f.z, y: f.top, color: 0x6c6862, rough: 0.9 });
    box(D.x0, D.z0, D.x1, D.z1, f.top - dT, f.top, 'bridgeDeck');
    for (const s of [-1, 1]) {
      const zz = f.z + s * (f.w / 2 - 0.05);
      // merdivenin bağlandığı kenarda merdiven genişliği kadar boşluk (batı merdiveni z+ kenarında, doğu merdiveni z− kenarında)
      const St = P.stairs[s > 0 ? 0 : 1];
      const runs = s > 0 ? [[St.x1, D.x1]] : [[D.x0, St.x0]];
      for (const [ra, rb] of runs) {
        gb.box(rb - ra, 0.06, 0.08, { x: (ra + rb) / 2, z: zz, y: f.top + 1.05, color: STEEL, metal: 0.6, rough: 0.4 });
        for (let xx = ra + 0.05; xx < rb; xx += 1.2) gb.box(0.05, 1.05, 0.05, { x: xx, z: zz, y: f.top, color: STEEL, metal: 0.6, rough: 0.4 });
        box(ra, zz - 0.06, rb, zz + 0.06, f.top, f.top + 1.1, 'rail', true);
      }
      // tabliye uç korkulukları (x uçları; merdiven tarafı açık değil — merdiven z yönünde bağlanır)
      const xe = s > 0 ? D.x1 - 0.05 : D.x0 + 0.05;
      gb.box(0.08, 0.06, f.w, { x: xe, z: f.z, y: f.top + 1.05, color: STEEL, metal: 0.6, rough: 0.4 });
      box(xe - 0.06, D.z0, xe + 0.06, D.z1, f.top, f.top + 1.1, 'rail', true);
    }
    // merdivenler: her basamak zemine kadar dolu blok (yaya basamak desteği 0,18 m < 0,45)
    for (const S of P.stairs) {
      const w = S.x1 - S.x0, cx = (S.x0 + S.x1) / 2;
      for (let i = 0; i < P.steps; i++) {
        const zA = S.zTop + S.dir * i * FB.run, zB = zA + S.dir * FB.run;
        const h = Math.max(0.17, f.top - (i + 1) * FB.rise); // en üst basamak tabliyeden bir rıht aşağıda
        gb.box(w, h, FB.run, { x: cx, z: (zA + zB) / 2, color: i % 2 ? 0xa39f97 : 0xaaa69e, rough: 0.9 });
        box(S.x0, zA, S.x1, zB, 0, h, 'stairs');
      }
      // merdiven korkulukları (iki yan) + taşıyıcı kiriş
      const zEnd = S.zTop + S.dir * P.L;
      for (const xx of [S.x0 + 0.04, S.x1 - 0.04]) {
        const g = new THREE.BoxGeometry(0.06, 0.06, Math.hypot(P.L, f.top));
        g.rotateX(S.dir * Math.atan2(f.top, P.L)); g.translate(xx, f.top / 2 + 1.0, (S.zTop + zEnd) / 2);
        gb.add(g, { color: STEEL, metal: 0.6, rough: 0.4 });
        box(xx - 0.05, Math.min(S.zTop, zEnd), xx + 0.05, Math.max(S.zTop, zEnd), 0.15, f.top + 1.1, 'rail', true);
      }
    }
    // tabliye taşıyıcı ayakları (kaldırım dışında, merdivenin yol tarafında değil, arka köşede)
    for (const xx of [D.x0 + 0.3, D.x1 - 0.3]) { gb.box(0.4, f.top - dT, 0.4, { x: xx, z: f.z, color: STEEL, metal: 0.5, rough: 0.5 }); }
    city.addLight((D.x0 + D.x1) / 2, f.top + 0.9, f.z, 0xfff0d0, 0.5, true, 0.02); stats.lights++;
  }

  // ağlar: birleşik eşya geometrisi (çift yüzlü eşya malzemesi) + levha atlası
  const geo = gb.build();
  const mesh = new THREE.Mesh(geo, city.propsMat2);
  mesh.castShadow = city.quality !== 'low'; mesh.receiveShadow = true;
  city.group.add(mesh);
  if (signs.length) {
    const sg = mergeGeometries(signs, false); sg.computeBoundingSphere();
    const sm = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ map: signTexture(), roughness: 0.6, emissive: 0xffffff, emissiveMap: signTexture(), emissiveIntensity: 0.18 }));
    city.group.add(sm);
  }
  // rampaların oturduğu zemin kesimindeki yol çizgileri (rampa altında kalır) temizlenir
  city.markList = city.markList.filter(([x, , z]) => !(Math.abs(z - E5.z) < HW_RAMP + 0.5 && (x > E5.rampW[0] - 1 && x < E5.rampW[1] || x < E5.rampE[0] + 1 && x > E5.rampE[1])));
  city.highways = { tris: geo.attributes.position.count / 3, ...stats };
  return city.highways;
}
