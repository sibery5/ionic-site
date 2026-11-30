// [YP] Simge yapıların iç mekânları: her biri kendine özgü (düz renk zemin kalmasın). Kurgusal, saygılı: gerçek yazı/hat yok,
// soyut madalyonlar. Dokular: CC0 fotoğraf dokuları (assets/tex/KAYNAK.md) + mevcut kodla üretilen halı/çini/ahşap dokuları.
//   castleTower — Rumeli Hisarı kuleleri: kaba taş duvar, ahşap kirişli tavan, duvar boyunca döner taş merdiven + ahşap ara kat,
//                 mazgal pencereleri (dar ışık), top ve gülleler, sancak, meşaleler
//   mosque      — Ayasofya (altın mozaik kubbe, mermer kaplama, dört büyük ayak, soyut madalyonlar) / Sultanahmet ve diğerleri
//                 (mavi çini kubbe); kasnak pencereleri, galeri kemerleri, mihrap nişi, minber, kandil halkası, saf çizgili halı
//   bazaar      — Kapalıçarşı: tonozlu koridor, kırmızı-beyaz taş kemerler, iki yanda dükkân cepheleri (vitrin, mal, kurgusal tabela)
//   galata      — Galata Kulesi giriş katı: yuvarlak taş salon, sergi vitrinleri, asılı ahşap kanat maketi, duvar boyunca merdiven
import * as THREE from 'three';
import { ashlarPBR, plasterPBR, carpetTexture, iznikTexture, woodTexture, marbleTexture, tileTexture, signTexture } from '../core/textures.js';
import { pbrMaterial } from '../world/shaders.js';
import { randomLook } from '../entities/character.js';

const MAT = {};
const ST = () => MAT.st || (MAT.st = pbrMaterial(ashlarPBR(), { color: 0xb5aa96, scale: 0.6, rough: 1 }));
const PL = (c = 0xece4d2) => MAT['pl' + c] || (MAT['pl' + c] = pbrMaterial(plasterPBR(), { color: c, scale: 0.5, rough: 0.85 }));
const S = (c, r = 0.8, m = 0, e = 0) => { const k = c + ':' + r + ':' + m + ':' + e; return MAT[k] || (MAT[k] = new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, emissive: e ? c : 0, emissiveIntensity: e })); };
const mesh = (ctx, geo, mat, x, y, z, ry = 0, shadow = false) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; if (shadow) { m.castShadow = m.receiveShadow = true; } ctx.scene.add(m); return m; };
function arch(w, h, d) { // kemer (dolu): dikdörtgen + yarım daire, taban y = 0
  const r = w / 2, hb = Math.max(0.05, h - r), a = new THREE.BoxGeometry(w, hb, d).translate(0, hb / 2, 0);
  const t = new THREE.CylinderGeometry(r, r, d, 14, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0, hb, 0);
  return [a, t];
}
const addArch = (ctx, w, h, d, mat, x, y, z, ry) => { for (const g of arch(w, h, d)) mesh(ctx, g, mat, x, y, z, ry); };

// ---------------- Rumeli Hisarı kulesi ----------------
export function castleTower(I, ctx) {
  ctx.noWindows = true;
  const W = 12, H = 7;
  I.room(ctx, W, W, H, ST(), ST(), 0x6a5a48);
  const r = ctx.rng, wood = S(0x5a3a22, 0.9);
  // ahşap kirişli tavan + ara kat (döner merdivenle çıkılır)
  for (let i = -2; i <= 2; i++) mesh(ctx, new THREE.BoxGeometry(W, 0.35, 0.35), wood, 0, H - 0.2, i * 2.4);
  I.box(ctx, W / 2 - 0.4, 0.2, W, -W / 4 - 0.2, 3.6, 0, wood); // batı yarısında ara kat döşemesi
  for (const z of [-3.5, 0, 3.5]) I.box(ctx, 0.3, 3.6, 0.3, -0.5, 0, z, wood);
  // duvar boyunca taş merdiven (güney duvarı, doğudan batıya yükselir) — basamaklar çarpışmalı
  for (let i = 0; i < 9; i++) I.box(ctx, 0.9, 0.4 * (i + 1), 1.4, 4.6 - i * 0.9, 0, -W / 2 + 0.7, ST());
  // mazgal pencereleri: dar, derin, dışarıdan ışık sızar
  for (const [x, z, ry] of [[-W / 2 + 0.02, -2, Math.PI / 2], [-W / 2 + 0.02, 2.5, Math.PI / 2], [W / 2 - 0.02, -1, -Math.PI / 2], [0, -W / 2 + 0.02, 0]]) {
    mesh(ctx, new THREE.PlaneGeometry(0.22, 1.4), S(0xfff2d0, 1, 0, 1.6), x, 2.6, z, ry);
    mesh(ctx, new THREE.PlaneGeometry(0.22, 1.4), S(0xfff2d0, 1, 0, 1.6), x, 5.4, z * 0.8, ry);
  }
  // top (dökme tunç namlu + ahşap kızak) ve gülle yığını
  const bronze = S(0x6b5a32, 0.45, 0.7);
  const bar = mesh(ctx, new THREE.CylinderGeometry(0.28, 0.4, 3.0, 14), bronze, 2.4, 0.95, 2.6, 0); bar.rotation.z = Math.PI / 2 - 0.08; bar.rotation.y = -0.5;
  I.box(ctx, 2.2, 0.5, 1.0, 2.5, 0, 2.6, wood, true, -0.5);
  for (const [dx, dz] of [[0, 0], [-0.5, 0.2], [0.4, 0.5], [0, 0.9], [-0.2, 0.45]]) mesh(ctx, new THREE.SphereGeometry(0.24, 10, 8), S(0x2e2c2a, 0.6, 0.6), 4.3 + dx, dz === 0.45 ? 0.62 : 0.24, 4.0 + dz);
  // sancak, sandıklar, meşaleler (sıcak titrek ışık)
  mesh(ctx, new THREE.PlaneGeometry(1.4, 2.6), S(0x8a1a16, 0.9), -W / 2 + 0.05, 3.2, -0.2, Math.PI / 2);
  mesh(ctx, new THREE.CylinderGeometry(0.03, 0.03, 1.8), S(0xb8962e, 0.4, 0.8), -W / 2 + 0.1, 4.6, -0.2, 0).rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) I.box(ctx, 0.9, 0.7, 0.7, -4.5 + (i % 2) * 1.0, (i > 1 ? 0.7 : 0), 4.4, wood);
  for (const [x, z] of [[-W / 2 + 0.3, 3.8], [W / 2 - 0.3, -3.5]]) { I.light(ctx, x, 2.7, z, 0xff9a40, 6, 9); mesh(ctx, new THREE.CylinderGeometry(0.05, 0.03, 0.5), wood, x, 2.35, z); }
  I.light(ctx, 0, H - 1.0, 0, 0xffe2b0, 5, 14);
  I.npc(ctx, 'shopkeeper', -2.5, 1.5, Math.PI * 0.75, { name: 'Görevli' });
  void r;
  ctx.peaceful = true;
  return { x: 0, z: W / 2 - 1.6 };
}

// ---------------- Cami (Ayasofya / Sultanahmet / diğer) ----------------
export function mosque(I, ctx, w, d) {
  const big = w > 20, name = (ctx.building && ctx.building.name) || '', aya = /Ayasofya/.test(name);
  const H = big ? 10 : 5.5;
  ctx.noWindows = true;
  // halı: saf çizgili (her 1,2 m'de açık şerit) — kıbleye (−z) dönük sıralar
  const cm = new THREE.MeshStandardMaterial({ map: carpetTexture(aya ? 1 : 0).clone(), roughness: 1 });
  cm.map.wrapS = cm.map.wrapT = THREE.RepeatWrapping; cm.map.repeat.set(w / 2.5, d / 3.5); cm.map.needsUpdate = true;
  const wallM = aya ? PL(0xd9c9a8) : new THREE.MeshStandardMaterial({ map: iznikTexture(), roughness: 0.7 });
  I.room(ctx, w, d, H, cm, wallM, aya ? 0xc8b48a : 0xe8e0d0);
  // tavan: kubbe altında yuvarlak açıklık (düz tavan kubbeyi örtüyordu)
  for (const c of ctx.scene.children.slice()) if (c.isMesh && c.geometry.type === 'PlaneGeometry' && Math.abs(c.position.y - H) < 0.01 && c.rotation.x > 0) ctx.scene.remove(c);
  { const sh = new THREE.Shape(); sh.moveTo(-w / 2, -d / 2); sh.lineTo(w / 2, -d / 2); sh.lineTo(w / 2, d / 2); sh.lineTo(-w / 2, d / 2); sh.lineTo(-w / 2, -d / 2);
    const hole = new THREE.Path(); hole.absarc(0, 0, w * 0.42, 0, Math.PI * 2, true); sh.holes.push(hole);
    const cl = mesh(ctx, new THREE.ShapeGeometry(sh, 32), aya ? PL(0xbfa878) : S(0xf2ede2, 0.8), 0, H, 0); cl.rotation.x = Math.PI / 2; }
  for (let z = -d / 2 + 2; z < d / 2 - 1; z += 1.2) mesh(ctx, new THREE.PlaneGeometry(w - 0.6, 0.08), S(0xe8d8a8, 1), 0, 0.012, z).rotation.x = -Math.PI / 2;
  // alt duvar mermer kaplama bandı (Ayasofya: yeşil-gri damarlı levhalar)
  const marb = new THREE.MeshStandardMaterial({ map: marbleTexture(), color: aya ? 0xa8b0a0 : 0xf0ece4, roughness: 0.3 });
  for (const [ww, dd, x, z] of [[w, 0.06, 0, -d / 2 + 0.03], [0.06, d, -w / 2 + 0.03, 0], [0.06, d, w / 2 - 0.03, 0]]) mesh(ctx, new THREE.BoxGeometry(ww, 2.4, dd), marb, x, 1.2, z);
  // kubbe: kasnak (pencere halkası) + iç yüz (Ayasofya altın mozaik, diğerleri çini) + merkez madalyon
  const R = w * 0.42, dy = H + 1.6;
  mesh(ctx, new THREE.CylinderGeometry(R, R, 1.6, 40, 1, true), aya ? S(0xb89a5a, 0.5, 0.3) : new THREE.MeshStandardMaterial({ map: iznikTexture(), side: THREE.BackSide }), 0, H + 0.8, 0).material.side = THREE.BackSide;
  const domeM = aya ? new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.45, metalness: 0.35, side: THREE.BackSide }) : new THREE.MeshStandardMaterial({ map: iznikTexture(), side: THREE.BackSide });
  mesh(ctx, new THREE.SphereGeometry(R, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), domeM, 0, dy, 0);
  const med = mesh(ctx, new THREE.CircleGeometry(R * 0.22, 32), S(aya ? 0x7a5a1a : 0x1d4e9e, 0.5, aya ? 0.5 : 0), 0, dy + R - 0.05, 0); med.rotation.x = Math.PI / 2;
  // kasnak pencereleri (gün ışığı)
  const nWin = big ? 32 : 16;
  for (let i = 0; i < nWin; i++) {
    const a = (i / nWin) * Math.PI * 2, wm = mesh(ctx, new THREE.PlaneGeometry(big ? 0.9 : 0.6, 1.1), S(0xfff6dc, 1, 0, 1.3), Math.cos(a) * (R - 0.05), H + 0.85, Math.sin(a) * (R - 0.05));
    wm.lookAt(0, H + 0.85, 0);
  }
  // pandantifler: tavan köşelerinde kubbeye geçiş üçgenleri (koyu ton)
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const p = mesh(ctx, new THREE.CircleGeometry(w * 0.16, 3), S(aya ? 0x8a7040 : 0x2a5a8a, 0.7), sx * w * 0.4, H - 0.02, sz * d * 0.4); p.rotation.x = Math.PI / 2; p.rotation.z = Math.atan2(sz, sx); }
  // dört büyük ayak (+ soyut madalyon: koyu yeşil disk, altın halka — yazısız)
  if (big) for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const px = sx * (R * 0.78), pz = sz * (R * 0.78);
    I.box(ctx, 2.2, H, 2.2, px, 0, pz, aya ? PL(0xcdbb96) : new THREE.MeshStandardMaterial({ map: marbleTexture(), color: 0xe8e4da }));
    const fx = px - sx * 1.13;
    const disc = mesh(ctx, new THREE.CircleGeometry(1.5, 32), S(0x1f3d2a, 0.6), fx, H * 0.62, pz, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
    mesh(ctx, new THREE.TorusGeometry(1.5, 0.08, 6, 32), S(0xc9a24a, 0.35, 0.8), fx - sx * 0.01, H * 0.62, pz, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
    void disc;
  }
  // yan duvarlarda iki kat kemerli galeri (üst katta pencere ışığı)
  const gm = aya ? PL(0xbfae88) : S(0xf2ede2, 0.7);
  for (const sx of [-1, 1]) for (let k = 0; k < (big ? 6 : 3); k++) {
    const z = -d / 2 + (k + 0.5) * (d / (big ? 6 : 3)), x = sx * (w / 2 - 0.06);
    addArch(ctx, 2.2, 3.6, 0.1, S(0x2a2620, 0.9), x, 0, z, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
    if (big) addArch(ctx, 1.4, 2.2, 0.1, S(0xfff2cc, 1, 0, 1.1), x, H * 0.55, z, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
    void gm;
  }
  // mihrap: girintili kemerli niş, altın çerçeve, mukarnas kademeleri; iki yanında büyük şamdanlar
  const mz = -d / 2 + 0.05;
  addArch(ctx, 3.0, 4.6, 0.2, new THREE.MeshStandardMaterial({ map: marbleTexture(), color: 0xf4efe4 }), 0, 0, mz + 0.1, 0);
  addArch(ctx, 1.9, 3.6, 0.2, S(aya ? 0x3a5a6a : 0x1d4e9e, 0.6), 0, 0.2, mz + 0.22, 0);
  for (let k = 0; k < 4; k++) mesh(ctx, new THREE.BoxGeometry(1.5 - k * 0.3, 0.16, 0.25), S(0xc9a24a, 0.35, 0.8), 0, 2.9 + k * 0.17, mz + 0.3);
  for (const sx of [-1, 1]) { mesh(ctx, new THREE.CylinderGeometry(0.12, 0.25, 2.2, 10), S(0xb8962e, 0.35, 0.8), sx * 2.1, 1.1, mz + 0.8); mesh(ctx, new THREE.CylinderGeometry(0.09, 0.09, 0.5, 8), S(0xfff4e0, 1, 0, 1.2), sx * 2.1, 2.45, mz + 0.8); }
  // minber: mermer merdiven gövdesi + sivri külahlı köşk
  const mx = Math.min(w / 2 - 3, 5);
  I.box(ctx, 1.0, 3.2, 3.6, mx, 0, -d / 2 + 2.6, new THREE.MeshStandardMaterial({ map: marbleTexture() }));
  mesh(ctx, new THREE.ConeGeometry(0.75, 1.6, 8), S(0xc9a24a, 0.4, 0.6), mx, 4.0, -d / 2 + 1.3);
  // kandil halkası: tavandan inen ince zincirler + kandiller (alçakta, büyük halka)
  const rr = w * 0.32, ringY = big ? 3.2 : 2.8;
  const ring = mesh(ctx, new THREE.TorusGeometry(rr, 0.06, 6, 64), S(0x3a2a1a, 0.6, 0.5), 0, ringY, 0); ring.rotation.x = Math.PI / 2;
  const n = big ? 48 : 24, cg = new THREE.SphereGeometry(0.1, 6, 4), cmat = S(0xfff0b0, 1, 0, 1.6);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; mesh(ctx, cg, cmat, Math.cos(a) * rr, ringY - 0.15, Math.sin(a) * rr); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, c = mesh(ctx, new THREE.CylinderGeometry(0.012, 0.012, H - ringY + 1.5), S(0x222222, 0.6, 0.6), Math.cos(a) * rr, (H + ringY + 1.5) / 2, Math.sin(a) * rr); void c; }
  // ışık: kandil halkası + kubbe gün ışığı + mihrap
  const l = new THREE.PointLight(0xffe8b0, big ? 26 : 14, w * 1.2, 1.2); l.position.set(0, ringY + 1, 0); ctx.scene.add(l);
  const l2 = new THREE.PointLight(0xfff4e0, big ? 18 : 8, w * 1.4, 1.2); l2.position.set(0, H + 1.5, 0); ctx.scene.add(l2);
  I.light(ctx, 0, 3.5, -d / 2 + 2, 0xffd8a0, 6, 10);
  const r = ctx.rng;
  for (let i = 0; i < (big ? 6 : 2); i++) I.npc(ctx, 'resident', r.float(-w / 3, w / 3), r.float(-d / 3, d / 4), Math.PI, { look: { ...randomLook(r, 'civilian'), gender: 'm', hat: 'none' } });
  ctx.peaceful = true;
  if (!I._warming) I.game.ui.notify('Burası ibadethane. Silahlar kılıfında.', 'info'); // yükleme ekranındaki ısıtmada değil
}

// ---------------- Kapalıçarşı koridoru ----------------
const SHOPS = [['Kuyumcu Ferhat', 0xd4af37], ['Halıcı Kardeşler', 0x8a1a1a], ['Baharatçı Nuri', 0xb5651d], ['Lambacı Selim', 0x2a6aa8], ['Bakırcı Usta', 0xb87333], ['Çinici Leyla', 0x1d6e8e], ['Deri Atölyesi', 0x6a3a1a], ['Antikacı Rıfat', 0x5a4a2a]];
export function bazaar(I, ctx) {
  const g = I.game, W = 14, D = 40, H = 8;
  ctx.noWindows = true;
  I.room(ctx, W, D, H, pbrMaterial(ashlarPBR(), { color: 0xc8b898, scale: 0.9, rough: 0.9 }), PL(0xe9dcc0), 0xeadfc6);
  const r = ctx.rng, VB = 4.6, VK = 0.42; // tonoz eteği yüksekliği, basıklık
  // tonoz: koridor boyunca basık yarım silindir (iç yüz); her 4 m'de kırmızı-beyaz almaşık taş kemer
  const vg = new THREE.CylinderGeometry(W / 2, W / 2, D, 28, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(1, VK, 1);
  mesh(ctx, vg, new THREE.MeshStandardMaterial({ color: 0xf0e4c8, roughness: 0.9, side: THREE.BackSide }), 0, VB, 0);
  for (let z = -D / 2 + 2; z <= D / 2 - 2; z += 4) for (let k = 0; k < 9; k++) {
    const seg = new THREE.TorusGeometry(W / 2 - 0.05, 0.22, 5, 4, Math.PI / 9).rotateZ((k / 9) * Math.PI).scale(1, VK, 1);
    mesh(ctx, seg, S(k % 2 ? 0xf4eee2 : 0x9a2a1e, 0.8), 0, VB, z);
  }
  // iki yanda dükkân cepheleri: ahşap çerçeve, aydınlık vitrin, raflarda mal, üstte kurgusal tabela
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
    const z = -D / 2 + 2.5 + i * 4.6, x = s * (W / 2 - 0.05), ry = s > 0 ? -Math.PI / 2 : Math.PI / 2, [name, col] = SHOPS[(i * 2 + (s > 0 ? 1 : 0)) % SHOPS.length];
    mesh(ctx, new THREE.BoxGeometry(0.12, 3.0, 3.8), S(0x4a2c18, 0.8), x - s * 0.06, 1.5, z);
    mesh(ctx, new THREE.PlaneGeometry(3.2, 2.0), S(0xfff0d0, 0.4, 0, 0.55), x - s * 0.14, 1.35, z, ry);
    for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) mesh(ctx, new THREE.BoxGeometry(0.25, 0.25, 0.4), S(r.pick([col, 0xd4af37, 0xeeeeee, col]), 0.4, col === 0xd4af37 ? 0.8 : 0.1), x - s * 0.35, 0.65 + k * 0.6, z - 1.2 + j * 0.8);
    mesh(ctx, new THREE.PlaneGeometry(2.6, 0.55), new THREE.MeshBasicMaterial({ map: signTexture(name, '#2a1a0e', '#f0d080') }), x - s * 0.16, 3.35, z, ry);
  }
  // yer yer asılı mozaik lambalar (renkli cam küreler, ışık kaynağı tavan lambaları)
  for (let i = 0; i < 9; i++) for (const sx of [-1.4, 1.4]) mesh(ctx, new THREE.SphereGeometry(0.22, 10, 8), S(r.pick([0xff5a3a, 0x3a8aff, 0x5aff8a, 0xffc040, 0xff5aff]), 0.4, 0, 1.4), sx, 3.6 - (i % 3) * 0.2, -D / 2 + 3 + i * 4.3);
  // orta tezgâhlar (halı yığınları) ve esnaf
  for (let i = 0; i < 4; i++) { I.box(ctx, 1.6, 0.8, 1.2, (i % 2 ? 2.4 : -2.4), 0, -12 + i * 8, new THREE.MeshStandardMaterial({ map: woodTexture('#7a4a2a') })); I.carpet(ctx, 1.5, 1.1, (i % 2 ? 2.4 : -2.4), -12 + i * 8, r.int(0, 2)); }
  for (let i = 0; i < 4; i++) I.light(ctx, 0, 4.0, -15 + i * 10, 0xffd8a0, 12, 16);
  for (let i = 0; i < 6; i++) I.npc(ctx, 'shopkeeper', (i % 2 ? 1 : -1) * 5.6, -D / 2 + 2.5 + i * 6.4, (i % 2 ? -1 : 1) * Math.PI / 2, { name: 'Esnaf' });
  for (let i = 0; i < 5; i++) I.npc(ctx, 'resident', r.float(-2, 2), r.float(-15, 15), r.float(0, 6));
  ctx.interact.push({ x: 3.2, z: -4, r: 2, label: 'Altın & halı ticareti', action: () => g.ui.openShop('trade') });
  ctx.interact.push({ x: -3.2, z: 2, r: 2, label: 'Lokanta: yiyecek', action: () => g.ui.openShop('food') });
  ctx.interact.push({ x: 3.2, z: 8, r: 2, label: 'Kuyumcu: aksesuar', action: () => g.ui.openShop('clothes') });
  return { x: 0, z: D / 2 - 1.6 };
}

// ---------------- Galata Kulesi giriş katı ----------------
export function galata(I, ctx) {
  const g = I.game, W = 9;
  ctx.noWindows = true;
  I.room(ctx, W, W, 5, new THREE.MeshStandardMaterial({ map: tileTexture('#8a7f6e', '#7a6f5e', 4) }), ST(), 0x8a7a64);
  // yuvarlak salon hissi: köşelere taş dolgu (sekizgen iç), ahşap merdiven duvar boyunca yükselir
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) I.box(ctx, 1.6, 5, 1.6, sx * (W / 2 - 0.5), 0, sz * (W / 2 - 0.5), ST(), true, Math.PI / 4);
  for (let i = 0; i < 10; i++) I.box(ctx, 1.1, 0.3 * (i + 1), 0.7, -W / 2 + 0.7, 0, 3 - i * 0.7, S(0x5a3a22, 0.9));
  // sergi vitrinleri (aydınlık cam kutu + içinde eski harita/pusula temsili), asılı ahşap kanat maketi (kurgusal uçuş denemesi anısı)
  for (const [x, z] of [[2.2, -2.6], [2.8, 0.6]]) { I.box(ctx, 1.4, 0.9, 0.8, x, 0, z, S(0x3a2a1a, 0.8)); mesh(ctx, new THREE.BoxGeometry(1.3, 0.6, 0.7), new THREE.MeshStandardMaterial({ color: 0xcfe8f0, transparent: true, opacity: 0.25, roughness: 0.1 }), x, 1.2, z); mesh(ctx, new THREE.BoxGeometry(0.9, 0.02, 0.5), S(0xd8c8a0, 0.9, 0, 0.2), x, 0.92, z); }
  const wing = new THREE.Group(); wing.position.set(0.5, 3.8, -0.5); ctx.scene.add(wing);
  for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.04, 0.9), S(0xd8c8a0, 0.9)); m.position.set(s * 1.4, 0, 0); m.rotation.z = s * 0.12; wing.add(m); }
  wing.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.6), S(0x5a3a22, 0.8)));
  I.light(ctx, 0, 4.4, 0, 0xffd8a0, 9);
  I.light(ctx, 2.5, 2.2, -1, 0xfff0d0, 4, 6);
  I.npc(ctx, 'shopkeeper', 3, -3.5, -0.6, { name: 'Görevli' });
  ctx.interact.push({ x: 0, z: -1, r: 1.8, label: 'Asansör: Seyir terasına çık (₺50)', action: () => g.goGalataTop() });
  ctx.peaceful = true;
}

// ---------------- [SON] Kız Kulesi: kule giriş salonu ----------------
// Kare taş gövdenin içi (7,4 m): dört yanda denize bakan kemerli pencereler (deniz mavisi gün ışığı), ortada eski fener
// merceği sergisi (kademeli cam halkalar, pirinç çerçeve, içte sıcak lamba), cam vitrinde tekne maketi, kuzey köşede ahşap
// döner merdiven (tavandaki kapağa), güneyde küçük kafe tezgâhı ve iki yuvarlak masa. Zemin mermer karo, dokuma kilim.
export function kizKulesi(I, ctx) {
  const g = I.game, W = 7.4, H = 5.2;
  ctx.noWindows = true;
  const fm = new THREE.MeshStandardMaterial({ map: marbleTexture(), roughness: 0.5 });
  if (fm.map) { fm.map = fm.map.clone(); fm.map.wrapS = fm.map.wrapT = THREE.RepeatWrapping; fm.map.repeat.set(2, 2); fm.map.needsUpdate = true; }
  I.room(ctx, W, W, H, fm, ST(), 0x9a8a70);
  const wood = S(0x5a3a22, 0.85), brass = S(0xb8923a, 0.35, 0.85), dark = S(0x2a1a10, 0.8);
  // tavan kirişleri
  for (let i = -1; i <= 1; i++) mesh(ctx, new THREE.BoxGeometry(W, 0.3, 0.3), wood, 0, H - 0.15, i * 2.2);
  // denize bakan kemerli pencereler (doğu kapı duvarı hariç üç duvar + kapı duvarında iki küçük): mavi gün ışığı, taş söve
  const sea = S(0x9cc8e0, 1, 0, 1.3), sill = S(0xc8bca4, 0.9);
  const wins = [[0, -W / 2 + 0.02, 0], [-W / 2 + 0.02, -1.4, Math.PI / 2], [-W / 2 + 0.02, 1.6, Math.PI / 2], [W / 2 - 0.02, -1.4, -Math.PI / 2], [W / 2 - 0.02, 1.6, -Math.PI / 2]];
  for (const [x, z, ry] of wins) {
    for (const gg of arch(0.9, 1.9, 0.02)) mesh(ctx, gg, sea, x, 1.3, z, ry);
    // taş söve: camın arkasında biraz daha büyük kemer (duvara gömülü), önünde denizlik
    for (const gg of arch(1.2, 2.15, 0.02)) mesh(ctx, gg, sill, x - Math.sin(ry) * 0.01, 1.18, z - Math.cos(ry) * 0.01, ry);
    mesh(ctx, new THREE.BoxGeometry(1.3, 0.08, 0.3), sill, x + Math.sin(ry) * 0.12, 1.24, z + Math.cos(ry) * 0.12, ry);
  }
  // kilim
  const rug = new THREE.MeshStandardMaterial({ map: carpetTexture(0), roughness: 1 });
  mesh(ctx, new THREE.BoxGeometry(3.2, 0.015, 2.2), rug, 0, 0.008, 0.4);
  // fener merceği sergisi: kaide + kademeli cam halkalar + pirinç çember + içte lamba
  I.box(ctx, 1.3, 0.8, 1.3, 0, 0, -0.6, ST());
  const glass = new THREE.MeshStandardMaterial({ color: 0xd8f0ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.45, emissive: 0xfff0c0, emissiveIntensity: 0.15 });
  for (let k = 0; k < 6; k++) {
    const y = 0.95 + k * 0.17, r = 0.42 - Math.abs(k - 2.5) * 0.06;
    mesh(ctx, new THREE.TorusGeometry(r, 0.06, 6, 20).rotateX(Math.PI / 2), glass, 0, y, -0.6);
    mesh(ctx, new THREE.TorusGeometry(r + 0.06, 0.012, 4, 20).rotateX(Math.PI / 2), brass, 0, y + 0.07, -0.6);
  }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; mesh(ctx, new THREE.CylinderGeometry(0.02, 0.02, 1.05, 5), brass, Math.cos(a) * 0.48, 1.33, -0.6 + Math.sin(a) * 0.48); }
  mesh(ctx, new THREE.SphereGeometry(0.16, 12, 8), S(0xffe0a0, 1, 0, 2.2), 0, 1.38, -0.6);
  mesh(ctx, new THREE.ConeGeometry(0.5, 0.35, 12), brass, 0, 2.05, -0.6);
  I.light(ctx, 0, 2.6, -0.6, 0xffe2b0, 6, 9);
  // tekne maketi (cam vitrin): ahşap gövde, direk, yelken
  I.box(ctx, 1.4, 0.9, 0.6, 2.4, 0, -2.9, dark);
  mesh(ctx, new THREE.BoxGeometry(1.3, 0.6, 0.55), new THREE.MeshStandardMaterial({ color: 0xcfe8f0, transparent: true, opacity: 0.22, roughness: 0.1 }), 2.4, 1.2, -2.9);
  mesh(ctx, new THREE.CylinderGeometry(0.1, 0.06, 0.8, 8).rotateZ(Math.PI / 2).scale(1, 1, 1.6), S(0x7a4a26, 0.7), 2.4, 1.0, -2.9);
  mesh(ctx, new THREE.CylinderGeometry(0.012, 0.012, 0.42, 4), wood, 2.4, 1.24, -2.9);
  mesh(ctx, new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshStandardMaterial({ color: 0xf2ead8, side: THREE.DoubleSide }), 2.4, 1.28, -2.9, Math.PI / 2);
  // ahşap döner merdiven (kuzeybatı köşesi) — basamaklar çarpışmalı, tavanda kapak
  I.box(ctx, 0.16, H, 0.16, -2.6, 0, -2.6, wood);
  for (let i = 0; i < 10; i++) {
    const a = i * 0.62, x = -2.6 + Math.cos(a) * 0.55, z = -2.6 + Math.sin(a) * 0.55;
    I.box(ctx, 0.9, 0.06, 0.38, x, 0.25 + i * 0.45, z, wood, i < 3, -a);
  }
  mesh(ctx, new THREE.BoxGeometry(1.3, 0.05, 1.3), dark, -2.6, H - 0.03, -2.6);
  // kafe: tezgâh + semaver + iki yuvarlak masa ve sandalyeler
  I.box(ctx, 2.2, 1.0, 0.6, -2.0, 0, 2.6, wood);
  mesh(ctx, new THREE.BoxGeometry(2.3, 0.05, 0.7), S(0xe0d8c8, 0.3), -2.0, 1.02, 2.6);
  mesh(ctx, new THREE.CylinderGeometry(0.14, 0.18, 0.45, 10), brass, -2.6, 1.27, 2.6);
  for (const [x, z] of [[1.9, 1.2], [2.0, 2.8]]) {
    ctx.cols.add(x - 0.38, z - 0.38, x + 0.38, z + 0.38, 0, 0.76, 'furn');
    mesh(ctx, new THREE.CylinderGeometry(0.38, 0.38, 0.04, 16), S(0xe8e0d0, 0.4), x, 0.74, z);
    mesh(ctx, new THREE.CylinderGeometry(0.04, 0.05, 0.72, 6), dark, x, 0.36, z);
    for (const s of [-1, 1]) { I.box(ctx, 0.4, 0.45, 0.4, x + s * 0.62, 0, z, wood); mesh(ctx, new THREE.BoxGeometry(0.4, 0.45, 0.05), wood, x + s * 0.62 + s * 0.18, 0.67, z, Math.PI / 2); }
  }
  // tabela (kurgusal) ve duvar meşaleleri
  I.sign(ctx, 'KIZ KULESİ', 0, 3.3, -W / 2 + 0.03, 0, '#1d3d6e', '#f5e6c0', 2.4);
  for (const [x, z, ry] of [[-W / 2 + 0.1, -0.1, Math.PI / 2], [W / 2 - 0.1, -0.1, -Math.PI / 2]]) mesh(ctx, new THREE.BoxGeometry(0.12, 0.3, 0.12), brass, x, 2.4, z, ry);
  I.light(ctx, -2.2, 3.4, 2.0, 0xffd8a0, 5, 8);
  I.npc(ctx, 'shopkeeper', -2.0, 3.25, Math.PI, { name: 'Görevli' });
  ctx.interact.push({ x: -2.0, z: 1.9, r: 1.5, label: 'Kafe: çay, kahve, tatlı', action: () => g.cityLife.openGrocery('kafe') });
  ctx.peaceful = true;
  return { x: 0, z: W / 2 - 1.2 };
}
