// Büyük harita (M) ve mini harita taban görüntüsü.
// [A1] Taban (deniz, kıyı köpüğü, kara, parklar, asfalt yollar, çatılar, köprüler, iskeleler) uydu görüntüsü renklerinde bir kez
// 2048×2048 tuvale çizilir (≈1 piksel/metre); mini harita bunu doğrudan, büyük harita 3B sahnenin zemin dokusu olarak kullanır.
// Büyük harita: eğik bakışlı 3B sahne (map3d.js; binalar yükseklikli, park ağaçları, simge yapı maketleri) + üstte 2B katman
// (semt adları, simgeler, işaretçiler, rota, oyuncu). Sağda seçilebilir kategori lejantı, solda pusula ve ölçek çubuğu.
// Etkileşim: teker = imleç etrafında yakınlaştır, sol sürükle = kaydır, sağ sürükle = döndür/eğ, sol tık = rota işareti,
// sağ tık = sil, Q/E = döndür, R/F = eğ, T = 2B/3B, N = kuzeye çevir, +/- yakınlaştır, oklar kaydır, Boşluk = ortala, M/Esc = kapat.
import * as THREE from 'three';
import { DISTRICTS, BRIDGES, ISLAND, LANDMARKS, MARINA, HARBOR, AIRPORT, MILITARY_BASE, PLAYER_VILLA, WORLD_MIN, WORLD_MAX } from '../world/map.js'; // [villa] PLAYER_VILLA
import { GANGS } from '../game/economy.js';
import { PIN_FOR, PIN_COLOR, svgImg, iconBitmap } from './icons.js';
import { audio } from '../core/audio.js';
import { el, esc } from './dom.js';
import { buildMap3D, placeMapCam, renderMap3D, roofColor } from './map3d.js';

const SIZE = 2048, WS = WORLD_MAX - WORLD_MIN, K = SIZE / WS;
const P = (v) => (v - WORLD_MIN) * K;
const WATER = [[200, -1000, 420, 1000], [-850, 70, 200, 190], [-1000, 820, 1000, 1000]];
// uydu görüntüsü paleti: koyu turkuaz deniz, açık taş zemin, koyu asfalt, kiremit/beton çatılar, doğal yeşil
const COL = {
  sea0: '#163a52', sea1: '#1f4d66', coast: 'rgba(225,240,250,0.55)', land: '#8f897c', block: '#a39c8d', villa: '#5f7a45',
  park: '#56733f', zone: '#958f82', military: '#6f6e52', landmark: '#b9ae98',
  road: '#4a4b4e', main: '#3d3e42', mainLine: '#e0c56a', walk: '#b3ac9e', bridge: '#c9c3b6', pier: '#7d7566',
};
const LM_NAMES = { galata: 'Galata Kulesi', taksim: 'Taksim', bluemosque: 'Sultanahmet', ayasofya: 'Ayasofya', bazaar: 'Kapalıçarşı', suleymaniye: 'Süleymaniye', dolmabahce: 'Dolmabahçe', haydarpasa: 'Haydarpaşa', mihrimah: 'Mihrimah Sultan', stadium: 'Stadyum', topkapi: 'Topkapı Sarayı' }; // [T] topkapi
// [A1] lejant kategorileri (sağdaki liste; tıklayınca haritada gizlenir/gösterilir, seçim kalıcı)
const CATS = [
  ['gorev', 'Görevler', 'pin_reis', '#d4af37'], ['dukkan', 'Dükkânlar', 'pin_clothes', '#ff8ad8'], ['tamirci', 'Tamirci', 'pin_garage', '#ffcc00'],
  ['silahci', 'Silahçı', 'pin_gun', '#ff5544'], ['ev', 'Evler ve mülkler', 'pin_house', '#ffffff'], ['villa', 'Villa ve konak', 'pin_estate', '#e8b060'],
  ['emniyet', 'Emniyet', 'pin_police', '#5a8aff'], ['hastane', 'Hastane', 'pin_hospital', '#ff4444'], ['havalimani', 'Havalimanı', 'v_plane', '#d8d0c0'],
  ['is', 'İş ilanları', 'pin_job', '#5ad1ff'], ['arac', 'Araçlarım', 'car', '#6ab8ff'], ['simge', 'Simge yapılar', 'pin_mosque', '#9ac8e8'], ['bolge', 'Çete bölgeleri', null, '#c0a060'],
];
const CAT_OF = { gun: 'silahci', garage: 'tamirci', police: 'emniyet', hospital: 'hastane', safehouse: 'ev', property: 'ev', estate: 'ev', konak: 'villa', job: 'is', crimejob: 'is', mosque: 'simge', mosque_small: 'simge' };
const catOf = (t) => CAT_OF[t] || 'dukkan';
const HID_KEY = 'istanbul-mafia-maphidden';
function loadHidden() { try { return new Set(JSON.parse(localStorage.getItem(HID_KEY) || '[]')); } catch (e) { return new Set(); } }
function saveHidden(h) { try { localStorage.setItem(HID_KEY, JSON.stringify([...h])); } catch (e) { /* yok */ } }
const hexCache = new Map();
const hex = (c) => { let v = hexCache.get(c); if (!v) { v = '#' + new THREE.Color(c).getHexString(); hexCache.set(c, v); } return v; };
const JOB_PATH = (id) => (['chop', 'robbery', 'protection', 'hit'].includes(id) ? 'crime' : 'legal');

// tek seferlik gürültü deseni (zemin ve çatılarda doku hissi)
function noisePattern(x, a) {
  const n = document.createElement('canvas'); n.width = n.height = 96;
  const c = n.getContext('2d'), d = c.createImageData(96, 96);
  let s = 12345;
  for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; const v = (s / 2147483647) * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = a; }
  c.putImageData(d, 0, 0);
  return x.createPattern(n, 'repeat');
}

// ---------------- önbellekli taban ----------------
export function mapBase(g) {
  if (g._mapBase) return g._mapBase;
  if (!g.map || typeof document === 'undefined') return null;
  const t0 = performance.now();
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const x = c.getContext('2d');
  // deniz: derinlik degradesi + ince dalga çizgileri
  const sg = x.createLinearGradient(0, 0, SIZE, SIZE); sg.addColorStop(0, COL.sea0); sg.addColorStop(1, COL.sea1);
  x.fillStyle = sg; x.fillRect(0, 0, SIZE, SIZE);
  x.strokeStyle = 'rgba(190,225,245,0.05)'; x.lineWidth = 1;
  for (let y = 6; y < SIZE; y += 14) { x.beginPath(); for (let xx = 0; xx <= SIZE; xx += 32) x.lineTo(xx, y + Math.sin(xx * 0.02 + y) * 2); x.stroke(); }
  // kara (su dikdörtgenleri dışında kalan her şey)
  const land = document.createElement('canvas'); land.width = land.height = SIZE;
  const l = land.getContext('2d');
  l.fillStyle = COL.land; l.fillRect(0, 0, SIZE, SIZE);
  l.globalCompositeOperation = 'destination-out';
  for (const [x0, z0, x1, z1] of WATER) l.fillRect(P(x0), P(z0), (x1 - x0) * K, (z1 - z0) * K);
  l.globalCompositeOperation = 'source-over';
  // sığ su (kıyıya yakın açık turkuaz) + kıyı köpüğü
  x.save(); x.filter = 'blur(10px)'; x.globalAlpha = 0.55; x.drawImage(land, 0, 0); x.restore();
  x.drawImage(land, 0, 0);
  x.strokeStyle = COL.coast; x.lineWidth = 2;
  for (const [x0, z0, x1, z1] of WATER) x.strokeRect(P(x0) + 1, P(z0) + 1, (x1 - x0) * K - 2, (z1 - z0) * K - 2);
  // bloklar (kaldırım/avlu zemini)
  for (const b of g.map.blocks) {
    x.fillStyle = b.kind === 'park' ? COL.park : b.kind === 'villa' ? COL.villa : b.kind === 'zone' ? (b.zone === 'military' ? COL.military : COL.zone) : b.kind === 'landmark' ? COL.landmark : COL.block;
    x.fillRect(P(b.x0), P(b.z0), (b.x1 - b.x0) * K, (b.z1 - b.z0) * K);
  }
  // parklarda ağaç tepeleri (koyu yeşil benekler; 3B haritada üstlerinde gerçek ağaçlar durur)
  for (const b of g.map.blocks) if (b.kind === 'park') for (let i = 0; i < (b.x1 - b.x0) * (b.z1 - b.z0) / 120; i++) {
    x.fillStyle = i % 3 ? 'rgba(40,66,30,0.55)' : 'rgba(70,98,48,0.5)';
    x.beginPath(); x.arc(P(b.x0 + ((i * 37) % (b.x1 - b.x0))), P(b.z0 + ((i * 53) % (b.z1 - b.z0))), 2.6, 0, 6.3); x.fill();
  }
  // binalar: çatı rengi (kiremit / beton / cam), kenarda ince gölge
  for (const b of g.map.buildings) {
    const w = Math.max(1, (b.x1 - b.x0) * K - 1), h = Math.max(1, (b.z1 - b.z0) * K - 1);
    x.fillStyle = 'rgba(30,26,22,0.45)'; x.fillRect(P(b.x0) + 1.5, P(b.z0) + 1.5, w, h);
    x.fillStyle = roofColor(b); x.fillRect(P(b.x0) + 0.5, P(b.z0) + 0.5, w, h);
  }
  // yollar: kaldırım kenarı, asfalt, ana caddelerde sarı orta şerit
  const rect = (rd, pad) => { const hw = rd.w / 2 + pad; x.fillRect(P(Math.min(rd.x0, rd.x1) - hw), P(Math.min(rd.z0, rd.z1) - hw), (Math.abs(rd.x1 - rd.x0) + hw * 2) * K, (Math.abs(rd.z1 - rd.z0) + hw * 2) * K); };
  x.fillStyle = COL.walk; for (const rd of g.map.roads) if (!rd.bridge) rect(rd, 1.5);
  x.fillStyle = COL.road; for (const rd of g.map.roads) if (rd.w < 16 && !rd.bridge) rect(rd, 0);
  x.fillStyle = COL.main; for (const rd of g.map.roads) if (rd.w >= 16 && !rd.bridge) rect(rd, 0);
  x.strokeStyle = COL.mainLine; x.lineWidth = 1.2; x.setLineDash([6, 5]);
  for (const rd of g.map.roads) if (rd.w >= 16 && !rd.bridge) { x.beginPath(); x.moveTo(P(rd.x0), P(rd.z0)); x.lineTo(P(rd.x1), P(rd.z1)); x.stroke(); }
  x.setLineDash([]);
  // havalimanı pisti, askerî üs
  const AP = AIRPORT;
  x.fillStyle = '#3a3b3e'; x.fillRect(P(AP.runway.x0), P(AP.runway.z0), (AP.runway.x1 - AP.runway.x0) * K, (AP.runway.z1 - AP.runway.z0) * K);
  x.strokeStyle = '#e8e4d8'; x.setLineDash([10, 10]); x.lineWidth = 2; x.beginPath(); x.moveTo(P((AP.runway.x0 + AP.runway.x1) / 2), P(AP.runway.z0)); x.lineTo(P((AP.runway.x0 + AP.runway.x1) / 2), P(AP.runway.z1)); x.stroke(); x.setLineDash([]);
  const MB = MILITARY_BASE;
  x.save(); x.beginPath(); x.rect(P(MB.x0), P(MB.z0), (MB.x1 - MB.x0) * K, (MB.z1 - MB.z0) * K); x.clip();
  x.strokeStyle = 'rgba(200,70,50,0.3)'; x.lineWidth = 3; for (let i = -400; i < 400; i += 16) { x.beginPath(); x.moveTo(P(MB.x0) + i, P(MB.z0)); x.lineTo(P(MB.x0) + i + 300, P(MB.z0) + 300); x.stroke(); }
  x.restore(); x.strokeStyle = '#c84a3a'; x.lineWidth = 2; x.strokeRect(P(MB.x0), P(MB.z0), (MB.x1 - MB.x0) * K, (MB.z1 - MB.z0) * K);
  // iskeleler, köprüler, Kız Kulesi adası
  x.fillStyle = COL.pier; for (const p of [...HARBOR.piers, ...MARINA.piers]) x.fillRect(P(p.x0), P(p.z0), Math.max(1.5, (p.x1 - p.x0) * K), Math.max(1.5, (p.z1 - p.z0) * K));
  for (const b of BRIDGES) { x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(P(b.x0) + 3, P(b.z0) + 3, (b.x1 - b.x0) * K, (b.z1 - b.z0) * K); x.fillStyle = COL.bridge; x.fillRect(P(b.x0), P(b.z0), (b.x1 - b.x0) * K, (b.z1 - b.z0) * K); }
  x.fillStyle = COL.landmark; x.beginPath(); x.arc(P(ISLAND.x), P(ISLAND.z), ISLAND.r * K + 2, 0, 6.3); x.fill(); x.strokeStyle = COL.coast; x.stroke();
  // ince gürültü dokusu (düz renk yerine yüzey hissi; tek seferlik)
  x.globalCompositeOperation = 'overlay'; x.fillStyle = noisePattern(x, 40); x.fillRect(0, 0, SIZE, SIZE); x.globalCompositeOperation = 'source-over';
  g._mapBase = c;
  g._mapBaseMs = Math.round(performance.now() - t0);
  return c;
}

// [A1] açılışta boşta: taban + 3B sahne + gölgelendirici derleme (ilk harita açılışı da hızlı olsun)
export function prepareMap(g) {
  const c = mapBase(g);
  if (c && g.renderer && !g._map3d) buildMap3D(g, c);
}

// ---------------- 2B üst katman ----------------
const _v = new THREE.Vector3();
const S = { x: 0, y: 0, ok: false };
function makeProj(cam, W, H) {
  return (wx, wz, wy = 0) => {
    _v.set(wx, wy, wz).project(cam);
    S.x = (_v.x * 0.5 + 0.5) * W; S.y = (-_v.y * 0.5 + 0.5) * H; S.ok = _v.z < 1 && _v.z > -1;
    return S;
  };
}

// v: {cx, cz, zoom (px/m, hedef noktada), yaw, pitch, W, H}
function drawOverlay(g, ctx, v, now, cam, hid) {
  if (!cam) return;
  const W = v.W, H = v.H, sc = v.zoom;
  const pr = makeProj(cam, W, H);
  const s = g.state || { territories: {} };
  const label = (text, x, y, size, color, opt = {}) => {
    ctx.font = `${opt.weight || 'bold'} ${size}px ${opt.font || 'Georgia, serif'}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (opt.spacing) { try { ctx.letterSpacing = opt.spacing + 'px'; } catch (e) { /* eski tarayıcı */ } }
    ctx.lineWidth = Math.max(3, size * 0.22); ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y);
    if (opt.spacing) { try { ctx.letterSpacing = '0px'; } catch (e) { /* yok */ } }
  };
  const at = (x, z, y = 0) => { const q = pr(x, z, y); return q.ok && q.x > -80 && q.y > -80 && q.x < W + 80 && q.y < H + 80 ? q : null; };
  // bölge renkleri (çete rengi; senin bölgen altın): köşeleri izdüşürülen çokgen
  if (!hid.has('bolge')) {
    for (const d of DISTRICTS) {
      const own = s.territories[d.gang];
      const col = own ? '#d4af37' : GANGS[d.gang] ? GANGS[d.gang].color : '#888888';
      ctx.beginPath();
      let q = pr(d.x0, d.z0); ctx.moveTo(q.x, q.y); q = pr(d.x1, d.z0); ctx.lineTo(q.x, q.y); q = pr(d.x1, d.z1); ctx.lineTo(q.x, q.y); q = pr(d.x0, d.z1); ctx.lineTo(q.x, q.y); ctx.closePath();
      ctx.fillStyle = col + (own ? '1c' : '12'); ctx.fill();
      ctx.strokeStyle = col + 'aa'; ctx.lineWidth = 2; ctx.setLineDash([10, 7]); ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  // deniz adları
  const seaSize = Math.max(13, Math.min(26, 14 * sc + 6));
  let q = at(310, -120); if (q) label('İSTANBUL BOĞAZI', q.x, q.y, seaSize, 'rgba(190,230,255,0.85)', { weight: 'italic', spacing: 6 });
  q = at(-380, 130); if (q) label('HALİÇ', q.x, q.y, seaSize * 0.85, 'rgba(190,230,255,0.85)', { weight: 'italic', spacing: 5 });
  q = at(0, 910); if (q) label('MARMARA DENİZİ', q.x, q.y, seaSize * 1.1, 'rgba(190,230,255,0.85)', { weight: 'italic', spacing: 8 });
  // semt adları ve kimin bölgesi (havada, binaların üstünde okunur)
  const dSize = Math.max(15, Math.min(40, 22 * sc + 6));
  for (const d of DISTRICTS) {
    const p = at((d.x0 + d.x1) / 2, (d.z0 + d.z1) / 2, 40); if (!p) continue;
    const own = s.territories[d.gang], cx = p.x, cy = p.y;
    label(d.name, cx, cy, dSize, own ? '#f0d68a' : 'rgba(255,248,232,0.95)', { spacing: 4 });
    if (!hid.has('bolge')) label(own ? 'SENİN BÖLGEN' : GANGS[d.gang] ? GANGS[d.gang].name.toUpperCase() : '', cx, cy + dSize * 0.85, dSize * 0.42, own ? '#d4af37' : GANGS[d.gang] ? GANGS[d.gang].color : '#aaa', { weight: '600', font: 'system-ui, sans-serif', spacing: 2 });
  }
  // simge yapılar, köprüler, havalimanı (yakınlaştıkça)
  const ls = Math.max(11, Math.min(17, 9 * sc + 4));
  const sm = { weight: '600', font: 'system-ui, sans-serif' };
  if (sc > 0.45 && !hid.has('simge')) {
    for (const L of LANDMARKS) { const n = LM_NAMES[L.type]; if (!n) continue; const p = at(L.x, L.z, 30); if (p) label(n, p.x, p.y - 10, ls, '#f6e7bf', sm); }
    q = at(ISLAND.x, ISLAND.z, 30); if (q) label('Kız Kulesi', q.x, q.y - 10, ls * 0.9, '#cfe8ff', sm);
  }
  if (sc > 0.55) {
    for (const b of BRIDGES) { const p = at((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2); if (p) label(b.name, p.x, p.y + (b.axis === 'x' ? -14 : 0), ls * 0.9, '#f0e2b0', sm); }
    q = at((MILITARY_BASE.x0 + MILITARY_BASE.x1) / 2, (MILITARY_BASE.z0 + MILITARY_BASE.z1) / 2); if (q) label(MILITARY_BASE.name + ' · YASAK BÖLGE', q.x, q.y, ls * 0.9, '#ff8a70', sm);
    q = at(680, 805); if (q) label(HARBOR.name, q.x, q.y, ls * 0.85, '#cfe8ff', sm);
    if (!hid.has('villa')) { q = at(PLAYER_VILLA.cx, PLAYER_VILLA.z0 + 10, 12); if (q) label(PLAYER_VILLA.name, q.x, q.y, ls * 0.95, '#ffd27a', { weight: '700', font: 'system-ui, sans-serif' }); } // [villa]
  }
  const pinS = Math.max(18, Math.min(34, 14 * sc + 10));
  if (!hid.has('havalimani')) {
    q = at((AIRPORT.x0 + AIRPORT.x1) / 2, (AIRPORT.z0 + AIRPORT.z1) / 2);
    if (q) { ctx.drawImage(iconBitmap('v_plane', '#d8d0c0', 48), q.x - pinS / 2, q.y - pinS / 2, pinS, pinS); label(AIRPORT.name, q.x, q.y - pinS * 0.9, ls * 0.9, '#e8e0d0', sm); }
  }
  // GPS rotası
  const p = g.player;
  if (g.gpsPath && g.gpsPath.length && p) {
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const [w, c] of [[9, 'rgba(0,0,0,0.6)'], [5, '#c86aff']]) {
      ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath();
      let qq = pr(p.pos.x, p.pos.z); ctx.moveTo(qq.x, qq.y);
      for (const n of g.gpsPath) { qq = pr(n.x, n.z); ctx.lineTo(qq.x, qq.y); }
      ctx.stroke();
    }
  }
  // dükkân / mekân simgeleri (uzaktan yalnız önemliler)
  const major = new Set(['konak', 'safehouse', 'hospital', 'police', 'gun', 'garage']);
  for (const b of g.map.specials) {
    const pt = b.ownedProp ? 'property' : b.type;
    const pin = PIN_FOR[pt]; if (!pin || hid.has(catOf(pt))) continue;
    if (sc < 0.7 && !major.has(pt) && pt !== 'property') continue;
    const r = at(b.door.x, b.door.z, 6); if (!r) continue;
    ctx.drawImage(iconBitmap(pin, PIN_COLOR[pt], 48), r.x - pinS / 2, r.y - pinS / 2, pinS, pinS);
  }
  if (g.career) {
    if (sc >= 0.7 && !hid.has('is')) for (const bd of g.career.boards) { const pt = JOB_PATH(bd.id) === 'crime' ? 'crimejob' : 'job'; const r = at(bd.x, bd.z, 4); if (r) ctx.drawImage(iconBitmap(PIN_FOR[pt], PIN_COLOR[pt], 48), r.x - pinS * 0.4, r.y - pinS * 0.4, pinS * 0.8, pinS * 0.8); }
    if (!hid.has('is')) for (const mk of g.career.markers) {
      const pos = g.career.markerPos(mk); const r = at(pos.x, pos.z); if (!r) continue;
      const X = r.x, Y = r.y;
      ctx.fillStyle = hex(mk.color); ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(X, Y - 13); ctx.lineTo(X + 10, Y); ctx.lineTo(X, Y + 13); ctx.lineTo(X - 10, Y); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
  // görev ve ödül avı işaretçileri
  const strong = now < (g.missions.blinkUntil || 0);
  let story = false;
  if (!hid.has('gorev')) for (const mk of g.missions.markers) {
    if (mk.story) story = true;
    let x = mk.x, z = mk.z;
    if (mk.actor) { if (mk.actor.dead) continue; x = mk.actor.pos.x; z = mk.actor.pos.z; }
    if (mk.vehicle) { x = mk.vehicle.pos.x; z = mk.vehicle.pos.z; }
    const r = at(x, z); if (!r) continue;
    const col = hex(mk.color), X = r.x, Y = r.y;
    if (mk.area) { ctx.fillStyle = col + '22'; ctx.strokeStyle = col + 'bb'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.arc(X, Y, Math.max(8, mk.area * sc), 0, 6.3); ctx.fill(); ctx.stroke(); ctx.setLineDash([]); }
    if (mk.blink || mk.story) {
      const ph = (now % 1000) / 1000;
      ctx.strokeStyle = col; ctx.globalAlpha = (1 - ph) * (strong ? 1 : 0.7); ctx.lineWidth = strong ? 5 : 3;
      ctx.beginPath(); ctx.arc(X, Y, 14 + ph * (strong ? 34 : 24), 0, 6.3); ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (mk.areaOnly) continue;
    if (mk.giver) ctx.drawImage(iconBitmap('pin_reis', '#d4af37', 48), X - 19, Y - 19, 38, 38);
    else if (mk.icon) ctx.drawImage(iconBitmap(mk.icon, col, 48), X - 17, Y - 17, 34, 34);
    else { ctx.fillStyle = col; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X, Y, 11, 0, 6.3); ctx.fill(); ctx.stroke(); }
    if (mk.label) label(mk.label, X, Y - 26, 15, col, { font: 'system-ui, sans-serif' });
  }
  // adımın işaretçisi yoksa aktif görevin hedefi GPS noktasından gösterilir (hedef haritadan hiç kaybolmaz)
  if (!story && g.missions.active && g.gpsTarget && !hid.has('gorev')) {
    const r = at(g.gpsTarget.x, g.gpsTarget.z);
    if (r) {
      const X = r.x, Y = r.y, ph = (now % 1000) / 1000;
      ctx.strokeStyle = '#ffcc00'; ctx.globalAlpha = 1 - ph; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(X, Y, 14 + ph * 30, 0, 6.3); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffcc00'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X, Y, 11, 0, 6.3); ctx.fill(); ctx.stroke();
    }
  }
  if (!hid.has('arac')) for (const vh of g.vehicles.list) if (vh.owned && !vh.destroyed) { const r = at(vh.pos.x, vh.pos.z); if (r) ctx.drawImage(iconBitmap('car', '#6ab8ff', 48), r.x - 12, r.y - 12, 24, 24); }
  if (g.waypoint) {
    const r = at(g.waypoint.x, g.waypoint.z);
    if (r) {
      const X = r.x, Y = r.y;
      ctx.fillStyle = '#c86aff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X - 12, Y - 22); ctx.arc(X, Y - 24, 12, Math.PI, 0); ctx.lineTo(X, Y); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(X, Y - 24, 4.5, 0, 6.3); ctx.fill();
    }
  }
  // oyuncu (ok, harita yönüne göre döndürülür)
  if (p) {
    const r = at(p.pos.x, p.pos.z);
    if (r) {
      const X = r.x, Y = r.y;
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.arc(X, Y, 22 + Math.sin(now / 300) * 3, 0, 6.3); ctx.fill();
      ctx.save(); ctx.translate(X, Y);
      const hd = p.vehicle ? p.vehicle.heading : p.heading;
      ctx.rotate(Math.atan2(Math.cos(hd), Math.sin(hd)) + Math.PI / 2 + v.yaw);
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(12, 13); ctx.lineTo(0, 6); ctx.lineTo(-12, 13); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }
  // ölçek çubuğu (ekran ortasındaki gerçek metre/piksel)
  const steps = [25, 50, 100, 250, 500, 1000];
  let m = steps[0]; for (const st of steps) if (st * sc <= 160) m = st;
  const bw = m * sc;
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(18, H - 44, bw + 24, 30);
  ctx.fillStyle = '#f0d68a'; ctx.fillRect(30, H - 24, bw, 3); ctx.fillRect(30, H - 28, 2, 9); ctx.fillRect(30 + bw - 2, H - 28, 2, 9);
  ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(m >= 1000 ? `${m / 1000} km` : `${m} m`, 30, H - 34);
  // pusula (kuzey oku)
  ctx.save(); ctx.translate(46, H - 92); ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.arc(0, 0, 24, 0, 6.3); ctx.fill();
  ctx.rotate(v.yaw); ctx.fillStyle = '#ff5a44'; ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(6, 0); ctx.lineTo(-6, 0); ctx.fill();
  ctx.fillStyle = '#e8dcc4'; ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(6, 0); ctx.lineTo(-6, 0); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('K', 0, -25 + 2);
  ctx.restore();
}

const CSS = `
.bigmap { position: fixed; inset: 0; background: #0e2230; overflow: hidden; }
.bigmap canvas { position: absolute; inset: 0; width: 100%; height: 100%; cursor: grab; }
.bigmap canvas.drag { cursor: grabbing; }
.bm-title { position: absolute; left: 50%; transform: translateX(-50%); text-align: center; top: 14px; font: 900 26px var(--serif, Georgia); color: #f0d68a; letter-spacing: 0.18em; text-shadow: 0 2px 10px #000; pointer-events: none; }
.bm-title small { display: block; font: 600 11px var(--sans, sans-serif); letter-spacing: 0.3em; color: #c8bb9e; }
.bm-legend { position: absolute; right: 18px; top: 18px; width: 232px; max-height: calc(100vh - 190px); overflow-y: auto; padding: 12px 12px; border-radius: 16px; background: rgba(12,10,8,0.84); backdrop-filter: blur(10px); border: 1px solid rgba(212,175,55,0.25); font: 12px var(--sans, sans-serif); color: #e8dcc4; }
.bm-legend h4 { margin: 4px 2px 8px; font: bold 10px var(--sans, sans-serif); letter-spacing: 0.2em; color: #d4af37; display: flex; justify-content: space-between; }
.bm-legend h4 a { color: #a89a7e; cursor: var(--cursor, pointer); letter-spacing: 0.05em; font-weight: 600; }
.bm-legend .li { display: flex; align-items: center; gap: 9px; margin: 2px 0; padding: 5px 7px; border-radius: 9px; cursor: var(--cursor, pointer); user-select: none; }
.bm-legend .li:hover { background: rgba(212,175,55,0.14); }
.bm-legend .li em { margin-left: auto; font-style: normal; color: #8f8470; font-size: 11px; }
.bm-legend .li .eye { width: 12px; height: 12px; border-radius: 50%; border: 2px solid #d4af37; background: #d4af37; flex: none; }
.bm-legend .li.off { opacity: 0.38; }
.bm-legend .li.off .eye { background: transparent; }
.bm-legend .li img, .bm-legend .sw { flex: none; }
.bm-legend .sw { width: 14px; height: 14px; border-radius: 4px; }
.bm-legend .ln { width: 22px; height: 5px; border-radius: 2px; flex: none; }
.bm-legend .terr { margin-top: 6px; padding-top: 6px; border-top: 1px solid rgba(212,175,55,0.15); }
.bm-legend .terr .li { cursor: default; padding: 2px 7px; }
.bm-zoom { position: absolute; right: 18px; bottom: 64px; display: grid; grid-template-columns: 40px 40px; gap: 6px; }
.bm-zoom button { width: 40px; height: 40px; border-radius: 12px; border: 1px solid rgba(212,175,55,0.35); background: rgba(12,10,8,0.85); color: #f0d68a; font: bold 18px var(--sans, sans-serif); cursor: var(--cursor, pointer); }
.bm-zoom button:hover, .bm-zoom button.hot { background: rgba(212,175,55,0.25); }
.bm-help { position: absolute; bottom: 16px; left: 50%; transform: translateX(-50%); padding: 7px 16px; border-radius: 14px; background: rgba(12,10,8,0.82); color: #c9b88e; font: 12px var(--sans, sans-serif); white-space: nowrap; }
.bm-coord { position: absolute; left: 84px; bottom: 60px; font: 600 11px var(--sans, sans-serif); color: #d8ccb0; text-shadow: 0 1px 3px #000; }
`;
function injectCSS() { if (document.getElementById('bigmap-css')) return; const s = document.createElement('style'); s.id = 'bigmap-css'; s.textContent = CSS; document.head.appendChild(s); }

const FOV = 40, TANF = Math.tan((FOV / 2) * Math.PI / 180);

export const MapMethods = {
  mapScreen() {
    const t0 = performance.now();
    const g = this.game;
    injectCSS();
    prepareMap(g);
    const M = g._map3d;
    const root = el('div', 'bigmap');
    root.innerHTML = `<canvas></canvas><div class="bm-title">İSTANBUL<small>ŞEHİR HARİTASI</small></div><div class="bm-legend"></div>
      <div class="bm-zoom"><button data-z="rl" title="Sola döndür (Q)">⟲</button><button data-z="rr" title="Sağa döndür (E)">⟳</button><button data-z="in" title="Yakınlaştır (+)">+</button><button data-z="out" title="Uzaklaştır (-)">−</button><button data-z="tilt" title="2B / 3B (T)">3B</button><button data-z="me" title="Bana ortala (Boşluk) · kuzeye çevir (N)">◎</button></div>
      <div class="bm-coord"></div><div class="bm-help">Teker: yakınlaştır · Sol sürükle: kaydır · Sağ sürükle: döndür/eğ · Sol tık: rota · Sağ tık: rotayı sil · Q/E döndür · T: 2B/3B · M/Esc: kapat</div>`;
    const m = this.openModal(root, { cls: 'full', opaque: true });
    m.kind = 'map';
    const cv = root.querySelector('canvas'), ctx = cv.getContext('2d');
    const s = g.state || { territories: {} };
    const leg = root.querySelector('.bm-legend');
    const hid = loadHidden();
    // kategori sayıları (lejantta gösterilir)
    const cnt = {};
    for (const b of g.map.specials) { const pt = b.ownedProp ? 'property' : b.type; if (PIN_FOR[pt]) cnt[catOf(pt)] = (cnt[catOf(pt)] || 0) + 1; }
    if (g.career) cnt.is = (cnt.is || 0) + g.career.boards.length;
    cnt.simge = LANDMARKS.length + 1; cnt.havalimani = 1; cnt.bolge = DISTRICTS.length;
    cnt.arac = g.vehicles.list.filter((vh) => vh.owned && !vh.destroyed).length;
    cnt.gorev = g.missions.markers.length;
    const terr = DISTRICTS.map((d) => { const own = s.territories[d.gang]; const col = own ? '#d4af37' : GANGS[d.gang] ? GANGS[d.gang].color : '#888'; return `<div class="li"><span class="sw" style="background:${col}55;border:1px solid ${col}"></span>${esc(d.name)} — ${own ? '<b style="color:#f0d68a">SENİN</b>' : esc(GANGS[d.gang] ? GANGS[d.gang].name : '')}</div>`; }).join('');
    leg.innerHTML = `<h4>GÖSTER <a data-all>tümü</a></h4>${CATS.map(([k, l, ic, col]) => `<div class="li cat${hid.has(k) ? ' off' : ''}" data-cat="${k}"><span class="eye"></span>${ic ? svgImg(ic, col, 16) : `<span class="sw" style="background:${col}55;border:1px solid ${col}"></span>`} ${l}<em>${cnt[k] || ''}</em></div>`).join('')}
      <div class="terr">${terr}</div>
      <h4 style="margin-top:10px">YOLLAR</h4><div class="li"><span class="ln" style="background:${COL.main};border-top:2px dashed ${COL.mainLine}"></span>Ana cadde</div><div class="li"><span class="ln" style="background:${COL.road}"></span>Sokak</div><div class="li"><span class="ln" style="background:${COL.bridge}"></span>Köprü</div><div class="li"><span class="sw" style="background:#c86aff"></span>Rota (GPS)</div>`;
    let dirty = true;
    const syncLegend = () => { leg.querySelectorAll('.li.cat').forEach((r) => r.classList.toggle('off', hid.has(r.dataset.cat))); const t = leg.querySelector('.terr'); if (t) t.style.display = hid.has('bolge') ? 'none' : ''; };
    leg.querySelectorAll('.li.cat').forEach((r) => { r.onclick = () => { audio.click(); const k = r.dataset.cat; if (hid.has(k)) hid.delete(k); else hid.add(k); saveHidden(hid); syncLegend(); if (k === 'simge' && M) M.icons.visible = !hid.has('simge'); dirty = true; }; });
    leg.querySelector('[data-all]').onclick = () => { audio.click(); const any = hid.size > 0; hid.clear(); if (!any) for (const [k] of CATS) hid.add(k); saveHidden(hid); syncLegend(); if (M) M.icons.visible = !hid.has('simge'); dirty = true; };
    syncLegend();
    if (M) M.icons.visible = !hid.has('simge');
    const p = g.player;
    const v = { cx: p ? p.pos.x : 0, cz: p ? p.pos.z : 0, zoom: this.mapZoom2 || 0.9, yaw: this.mapYaw || 0, pitch: this.mapPitch || 55, W: 1, H: 1, dist: 1000 };
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => { const r = root.getBoundingClientRect(); cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr)); };
    let drag = null, raf = 0, lastDraw = 0, bgKey = '';
    const bg = document.createElement('canvas'), bgx = bg.getContext('2d');
    const clampV = () => {
      v.zoom = Math.max(0.25, Math.min(6, v.zoom)); v.pitch = Math.max(30, Math.min(89.5, v.pitch));
      v.cx = Math.max(WORLD_MIN, Math.min(WORLD_MAX, v.cx)); v.cz = Math.max(WORLD_MIN, Math.min(WORLD_MAX, v.cz));
      this.mapZoom2 = v.zoom; this.mapYaw = v.yaw; this.mapPitch = v.pitch;
    };
    // zoom (hedefte px/m) -> kamera uzaklığı
    const setCam = () => { v.W = cv.width / dpr; v.H = cv.height / dpr; v.dist = v.H / (2 * TANF * v.zoom); if (M) placeMapCam(M, v, v.W / v.H); };
    const draw = () => {
      setCam();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (M) {
        // 3B sahne yalnız görünüm değişince çizilir; yanıp sönen işaretler için önbellekteki kare kullanılır
        const key = `${v.cx},${v.cz},${v.zoom},${v.yaw},${v.pitch},${cv.width},${cv.height},${M.icons.visible}`;
        if (key !== bgKey) {
          renderMap3D(g, M);
          if (bg.width !== cv.width || bg.height !== cv.height) { bg.width = cv.width; bg.height = cv.height; }
          try { bgx.drawImage(g.renderer.domElement, 0, 0, cv.width, cv.height); bgKey = key; } catch (e) { /* yok */ }
        }
        ctx.drawImage(bg, 0, 0);
      } else { ctx.fillStyle = COL.sea0; ctx.fillRect(0, 0, cv.width, cv.height); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawOverlay(g, ctx, v, performance.now(), M ? M.cam : null, hid);
      // oyun döngüsü duraklatılmışken bir sonraki "needsFrame" çizimi dünyayı yeniden çizsin (harita tuvali üstünde kalır)
    };
    const frame = (now) => {
      if (!root.isConnected) { cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); window.removeEventListener('keydown', onKey, true); g.needsFrame = true; return; }
      raf = requestAnimationFrame(frame);
      // yanıp sönen işaretler için ~12 Hz yeterli; sürüklerken/yakınlaştırırken her karede
      if (!dirty && now - lastDraw < 80) return;
      dirty = false; lastDraw = now;
      draw();
    };
    // ekran noktası -> zemin (y = 0) kesişimi
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
    const toWorld = (cx, cy) => {
      const r = cv.getBoundingClientRect();
      if (!M) return { x: v.cx + (cx - r.left - r.width / 2) / v.zoom, z: v.cz + (cy - r.top - r.height / 2) / v.zoom };
      setCam();
      ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, M.cam);
      if (!ray.ray.intersectPlane(plane, hit)) return { x: v.cx, z: v.cz };
      return { x: hit.x, z: hit.z };
    };
    const zoomAt = (k, cx, cy) => {
      const a = cx === undefined ? null : toWorld(cx, cy);
      v.zoom *= k; clampV();
      if (a) { const b = toWorld(cx, cy); v.cx += a.x - b.x; v.cz += a.z - b.z; clampV(); }
      dirty = true;
    };
    const rotate = (dy, dp) => { v.yaw += dy; v.pitch += dp; clampV(); dirty = true; };
    cv.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.deltaY > 0 ? 0.87 : 1.15, e.clientX, e.clientY); }, { passive: false });
    cv.addEventListener('mousedown', (e) => { drag = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, btn: e.button, w: toWorld(e.clientX, e.clientY), moved: false }; cv.classList.add('drag'); });
    cv.addEventListener('mousemove', (e) => {
      const w = toWorld(e.clientX, e.clientY);
      root.querySelector('.bm-coord').textContent = `${Math.round(w.x)}, ${Math.round(-w.z)}`;
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
      if (drag.btn === 2) { rotate((e.clientX - drag.lx) * 0.006, -(e.clientY - drag.ly) * 0.25); drag.lx = e.clientX; drag.ly = e.clientY; return; }
      // tutulan zemin noktası imlecin altında kalsın
      v.cx += drag.w.x - w.x; v.cz += drag.w.z - w.z; clampV(); dirty = true;
    });
    const endDrag = (e) => {
      if (drag && !drag.moved && e) {
        if (e.button === 0) { const w = toWorld(e.clientX, e.clientY); g.setWaypoint(w.x, w.z); audio.click(); }
        else if (e.button === 2) g.setWaypoint(null);
        dirty = true;
      }
      drag = null; cv.classList.remove('drag');
    };
    cv.addEventListener('mouseup', endDrag);
    cv.addEventListener('mouseleave', () => endDrag(null));
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    const center = () => { if (p) { v.cx = p.pos.x; v.cz = p.pos.z; dirty = true; } };
    const tilt = () => { v.pitch = v.pitch > 80 ? 55 : 89.5; clampV(); dirty = true; };
    root.querySelectorAll('.bm-zoom button').forEach((b) => {
      b.onclick = () => {
        audio.click(); const z = b.dataset.z;
        if (z === 'in') zoomAt(1.3); else if (z === 'out') zoomAt(1 / 1.3); else if (z === 'rl') rotate(-Math.PI / 8, 0); else if (z === 'rr') rotate(Math.PI / 8, 0);
        else if (z === 'tilt') tilt(); else { center(); v.yaw = 0; clampV(); }
      };
    });
    const onKey = (e) => {
      if (this.topModal() !== m) return;
      // ekran yönünde kaydır (harita döndürülmüş olabilir)
      const step = 120 / v.zoom, cs = Math.cos(v.yaw), sn = Math.sin(v.yaw);
      const pan = (sx, sy) => { v.cx += (sx * cs + sy * sn) * step; v.cz += (-sx * sn + sy * cs) * step; clampV(); dirty = true; };
      const k = e.code;
      if (k === 'Equal' || k === 'NumpadAdd') zoomAt(1.25);
      else if (k === 'Minus' || k === 'NumpadSubtract') zoomAt(0.8);
      else if (k === 'Space') center();
      else if (k === 'KeyQ') rotate(-Math.PI / 12, 0);
      else if (k === 'KeyE') rotate(Math.PI / 12, 0);
      else if (k === 'KeyR') rotate(0, 6);
      else if (k === 'KeyF') rotate(0, -6);
      else if (k === 'KeyT') tilt();
      else if (k === 'KeyN') { v.yaw = 0; clampV(); dirty = true; }
      else if (k === 'ArrowLeft' || k === 'KeyA') pan(-1, 0);
      else if (k === 'ArrowRight' || k === 'KeyD') pan(1, 0);
      else if (k === 'ArrowUp' || k === 'KeyW') pan(0, -1);
      else if (k === 'ArrowDown' || k === 'KeyS') pan(0, 1);
      else return;
      e.preventDefault(); e.stopPropagation();
    };
    const onResize = () => { resize(); dirty = true; };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey, true);
    resize();
    clampV();
    draw(); // ilk kare hemen (açılış süresi ölçümüne dahil)
    dirty = false; lastDraw = performance.now();
    raf = requestAnimationFrame(frame);
    // test ve hata ayıklama erişimi
    m.view = v; m.zoomAt = zoomAt; m.rotate = rotate; m.toWorld = toWorld; m.canvas = cv; m.hidden = hid;
    m.redraw = draw;
    m.openMs = Math.round((performance.now() - t0) * 10) / 10;
    g._mapOpenMs = m.openMs;
    return m;
  },
};
