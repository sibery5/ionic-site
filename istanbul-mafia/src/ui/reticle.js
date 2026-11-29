// [savaş nişan] Nişangâh, dürbün ve [UÇ] uçuş HUD'u. Tek tuval; yalnız değer değişince yeniden çizilir (uçarken her kare).
//  [UÇ] okunaklılık: her çizgi iki geçiş — koyu, kalın gölge + açık, ince çizgi; aydınlık gökte de karanlık sokakta da görünür.
//  Ölçek ekran yüksekliğiyle büyür (720p = 1). Silaha göre:
//   - tabanca: merkez nokta + dört kısa çizgi (dar açıklık)        - tüfek/makineli: dinamik artı (yayılma ile açılır)
//   - pompalı: saçma halkası (yayılma çapı) + dört iç çentik       - roketatar: köşeli çerçeve + nokta
//   - keskin nişancı: dürbün dışında yalnız nokta; dürbün ayrı çizim (ışıklı merkez, açık haleli çizgiler)
//   - helikopter tareti, uçak topu (burun önünde öngörü halkası) ve füze kilit çerçevesi
//  Renk: boşta beyaz, düşman üstünde kırmızı, hava hedefinde turuncu. İsabet: beyaz X, kafaya sarı X, öldürmede büyük kırmızı X.
import * as THREE from 'three';
const _pv = new THREE.Vector3(), _pn = new THREE.Vector3(), _pu = new THREE.Vector3(), _pr = new THREE.Vector3();
const COL = { base: '#ffffff', enemy: '#ff3b30', air: '#ffa21a' };
const SHADOW = 'rgba(0,0,0,0.62)';
const HUDC = '#9dffb0'; // uçuş HUD'u yeşili (gece/gündüz okunur, gölgeli)
const HINTS = {
  heli: ['W/S ileri–geri · A/D yana yatış · Q/E ya da fare: dönüş', 'Space/Shift yüksel · Ctrl alçal · tuşları bırak: havada asılı kalır'],
  heliArmed: ['Sol tık: top · Sağ tık: nişan · R: roket (kilitliyse güdümlü füze)'],
  plane: ['W gaz · S gaz kes / yerde fren · A/D yatış · fare ya da Space/Ctrl: burun', 'Q/E dümen · G iniş takımı · ~180 km/s\'te burun kendiliğinden kalkar'],
  planeArmed: ['Sol tık: top · Sağ tık: füze (hedefi burunda 1 sn tut: kilit) · Shift: art yakıcı'],
};

export class Reticle {
  constructor(game) {
    this.game = game;
    const c = this.cv = document.createElement('canvas');
    c.id = 'reticle';
    Object.assign(c.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '5' });
    document.body.appendChild(c);
    this.ctx = c.getContext('2d');
    this.key = '';
    this.state = { gap: 0, mode: 'none', color: '', alpha: 0, zoom: 1, fly: null };
    const old = document.getElementById('xhair'); // eski CSS nişangâhı (ui.js) devre dışı
    if (old) old.style.display = 'none';
  }
  update() {
    const g = this.game, p = g.player, cam = g.camera;
    if (!p) return;
    const W = window.innerWidth, H = window.innerHeight;
    if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; this.key = ''; }
    const wd = p.wdef || {};
    const gun = wd.type === 'gun' || wd.type === 'launcher';
    const hud = !(g.settings && g.settings.hudVisible === false) && g.mode === 'playing';
    const v = p.vehicle, air = v && v.kind === 'air' && !p.dead;
    const show = hud && gun && !p.dead && !p.swimming && !air && (v ? p.aiming : (p.aiming || g.input.mouse.left || (p.adsK || 0) > 0.05));
    let mode = 'none';
    // [C1] silaha göre: tabanca küçük artı, pompalı halka, tüfek dinamik artı, roketatar çerçeve, keskin nişancı dürbün dışında nokta
    if (show) mode = p.scoped ? 'scope' : (wd.pellets || wd.xhair === 'ring') ? 'ring' : wd.xhair === 'scope' ? 'dot' : wd.xhair === 'pistol' ? 'pistol' : wd.type === 'launcher' ? 'launcher' : 'cross';
    const S = this.state;
    S.lk = 0; S.lx = 0; S.ly = 0;
    // kilit çerçevesi (helikopter nişanı ya da uçak burnu): hedef ekranda izlenir
    const lockBox = () => {
      const L = v.lock, T = L && (L.on || L.cand);
      if (T && T.pos) {
        _pv.set(T.pos.x, T.pos.y + (T.r ? 0 : 0.8), T.pos.z).project(cam);
        if (_pv.z < 1) { S.lx = (_pv.x * 0.5 + 0.5) * W; S.ly = (-_pv.y * 0.5 + 0.5) * H; S.lk = L.on ? 2 : 1 + Math.min(0.99, L.k || 0); }
      }
    };
    if (hud && air && p.heliAim) { mode = 'heli'; lockBox(); }
    else if (hud && air && v.def.armed && !v.heli) {
      // [UÇ] uçak topu: burnun 350 m önüne öngörü halkası
      mode = 'jet'; lockBox();
      v.mesh.updateMatrixWorld();
      _pn.set(0, 0, 1).applyQuaternion(v.mesh.quaternion);
      _pv.copy(v.pos).addScaledVector(_pn, 350).project(cam);
      S.px = (_pv.x * 0.5 + 0.5) * W; S.py = (-_pv.y * 0.5 + 0.5) * H; S.pOn = _pv.z < 1;
    }
    // [UÇ] uçuş HUD'u: hız, irtifa, ufuk, gaz, takım, uyarı, ilk biniş ipucu
    S.fly = hud && air ? this.flight(v, W, H, cam) : null;
    S.mode = mode;
    if (mode !== 'none' && mode !== 'heli' && mode !== 'jet') {
      const fovR = (cam.fov * Math.PI / 180) / 2;
      const sp = p.spreadNow ? p.spreadNow(wd) : wd.spread || 0;
      // [B5] açıklık ateşte hızla açılır, toparlanırken yumuşakça kapanır (titremez)
      const gT = Math.max(3, Math.min(H * 0.3, Math.tan(sp) / Math.tan(fovR) * (H / 2) + (p.camKick || 0) * 18)), now = performance.now(), dts = Math.min(0.1, (now - (this.gapAt || now)) / 1000);
      this.gapAt = now;
      S.gap = !(S.gapS > 0) || gT > S.gapS ? gT : S.gapS + (gT - S.gapS) * (1 - Math.exp(-14 * dts)); S.gapS = S.gap;
      const t = p.aimTarget;
      S.color = p.aimOnTarget ? COL.air : t && !t.dead && (t.faction !== 'civilian' || t.hostile) ? COL.enemy : COL.base;
      S.alpha = p.vehicle ? 1 : Math.max(0.75, Math.min(1, 0.75 + (p.adsK || 0)));
      S.zoom = p.zoomNow || 1;
      S.breath = p.holdBreath ? 1 : 0; S.stam = Math.round((p.stamina || 0) / 5); S.zr = wd.zoom2 ? [wd.zoom * 0.5, wd.zoom2 * 1.4] : null;
    }
    // [C1] isabet işareti solması
    const hk = this.hitK, hd = hk === 'kill' ? 0.6 : 0.34;
    const hage = hk ? (performance.now() - this.hitAt) / 1000 : 0;
    const ha = hk ? Math.max(0, 1 - hage / hd) : 0;
    if (hk && ha <= 0) this.hitK = null;
    S.hitA = hud ? ha : 0; S.hitPop = Math.max(0, Math.min(1, hage / 0.07));
    const key = S.fly ? 'fly' + performance.now() : Math.round(S.hitA * 12) + (hk || '') + '|' + mode + '|' + Math.round(S.gap * 2) + '|' + S.color + '|' + Math.round(S.alpha * 20) + '|' + Math.round(S.zoom * 10) + '|' + (mode === 'scope' ? S.breath + ':' + S.stam : '') + '|' + Math.round(S.hitPop * 4);
    if (key === this.key) return;
    this.key = key;
    this.draw(W, H);
  }
  // [UÇ] uçuş göstergeleri için değerler
  flight(v, W, H, cam) {
    const F = this._fly || (this._fly = {});
    const sp = Math.hypot(v.vx || 0, v.vy || 0, v.vz || 0);
    F.kmh = Math.round(sp * 3.6);
    F.alt = Math.round(Math.max(0, v.pos.y));
    F.agl = Math.round(Math.max(0, v.pos.y - (v.lastGround || 0)));
    F.vs = v.vy || 0;
    F.heli = !!v.heli;
    F.thr = v.heli ? null : v.throttleLv || 0;
    F.ab = !!v.ab;
    F.gear = v.heli ? null : v.gear !== false;
    F.stall = !v.heli && !v.grounded && v.def.stall && sp < v.def.stall * 0.8;
    F.pull = !v.grounded && F.agl < 60 && F.vs < -12;
    // ufuk: kameraya göre — dünya ufkunun ekrandaki yatışı ve yüksekliği
    cam.updateMatrixWorld();
    _pn.set(0, 0, -1).applyQuaternion(cam.quaternion); _pu.set(0, 1, 0).applyQuaternion(cam.quaternion); _pr.set(1, 0, 0).applyQuaternion(cam.quaternion);
    F.roll = Math.atan2(_pr.y, _pu.y); // ekranda ufuk bu açıyla eğilir
    const pitch = Math.asin(Math.max(-1, Math.min(1, _pn.y)));
    F.hy = Math.tan(pitch) / Math.tan(cam.fov * Math.PI / 360) * (H / 2); // ufkun merkezden düşey kayması (px)
    F.hdg = Math.round(((Math.atan2(-_pn.x, -_pn.z) * 180 / Math.PI) % 360 + 360) % 360); // pusula: 0 = kuzey (−z)
    // ilk biniş ipucu (12 sn, son 2 sn solar)
    const ht = v.hintT ? (performance.now() - v.hintT) / 1000 : 99;
    F.hintA = ht < 12 ? Math.min(1, (12 - ht) / 2) : 0;
    F.hints = F.hintA ? (v.heli ? HINTS.heli.concat(v.def.armed ? HINTS.heliArmed : []) : HINTS.plane.concat(v.def.armed ? HINTS.planeArmed : [])) : null;
    return F;
  }
  hit(kind) { this.hitK = kind; this.hitAt = performance.now(); this.hitN = (this.hitN || 0) + 1; this.key = ''; }
  // iki geçişli çizgi: önce gölge, sonra renk (fn yolu çizer)
  stroke2(x, col, w, fn) {
    x.lineCap = 'round';
    x.strokeStyle = SHADOW; x.lineWidth = w + 2.2; x.beginPath(); fn(); x.stroke();
    x.strokeStyle = col; x.lineWidth = w; x.beginPath(); fn(); x.stroke();
  }
  dot(x, cx, cy, r, col) {
    x.fillStyle = SHADOW; x.beginPath(); x.arc(cx, cy, r + 1.2, 0, Math.PI * 2); x.fill();
    x.fillStyle = col; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
  }
  drawHit(x, cx, cy, u) {
    const S = this.state; if (!(S.hitA > 0)) return;
    const k = this.hitK, kill = k === 'kill';
    const pop = 0.75 + 0.25 * S.hitPop;
    const r0 = (kill ? 8 : 6) * u * pop, r1 = (kill ? 20 : 14) * u * pop;
    x.globalAlpha = S.hitA;
    this.stroke2(x, kill ? '#ff2a1f' : k === 'head' ? '#ffd23a' : '#ffffff', (kill ? 3.2 : 2) * u, () => {
      for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { x.moveTo(cx + sx * r0, cy + sy * r0); x.lineTo(cx + sx * r1, cy + sy * r1); }
    });
    x.globalAlpha = 1;
  }
  draw(W, H) {
    const x = this.ctx, S = this.state;
    x.clearRect(0, 0, W, H);
    const u = Math.max(1, Math.min(2, H / 720));
    const cx = Math.round(W / 2) + 0.5, cy = Math.round(H / 2) + 0.5;
    if (S.fly) this.drawFlight(x, W, H, cx, cy, u);
    if (S.mode === 'none') { this.drawHit(x, cx, cy, u); return; }
    if (S.mode === 'heli') { this.drawHeli(x, W, H, cx, cy, u); this.drawHit(x, cx, cy, u); return; }
    if (S.mode === 'jet') { this.drawJet(x, W, H, u); this.drawHit(x, S.px || cx, S.py || cy, u); return; }
    if (S.mode === 'scope') { this.drawScope(x, W, H, cx, cy); this.drawHit(x, cx, cy, u); return; }
    x.globalAlpha = S.alpha;
    const col = S.color, lw = 1.6 * u;
    if (S.mode === 'dot') this.dot(x, cx, cy, 2 * u, col);
    else if (S.mode === 'pistol') {
      // tabanca: kısa dört çizgi, dar açıklık + belirgin nokta
      const gap = Math.max(5 * u, Math.min(S.gap, 14 * u)), L = 5 * u;
      this.stroke2(x, col, lw, () => {
        x.moveTo(cx, cy - gap); x.lineTo(cx, cy - gap - L); x.moveTo(cx, cy + gap); x.lineTo(cx, cy + gap + L);
        x.moveTo(cx - gap, cy); x.lineTo(cx - gap - L, cy); x.moveTo(cx + gap, cy); x.lineTo(cx + gap + L, cy);
      });
      this.dot(x, cx, cy, 1.7 * u, col);
    } else if (S.mode === 'ring') {
      // pompalı: saçmanın çapını gösteren halka + iç çentikler
      const r = Math.max(10 * u, S.gap + 2);
      this.stroke2(x, col, lw, () => {
        x.arc(cx, cy, r, 0, Math.PI * 2);
        for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; x.moveTo(cx + Math.cos(a) * (r - 5 * u), cy + Math.sin(a) * (r - 5 * u)); x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
      });
      this.dot(x, cx, cy, 1.5 * u, col);
    } else if (S.mode === 'launcher') {
      // roketatar: köşeli çerçeve (patlama alanı hissi) + nokta
      const b = Math.max(12 * u, S.gap + 6), c = b * 0.45;
      this.stroke2(x, col, lw, () => { for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { x.moveTo(cx + sx * b, cy + sy * (b - c)); x.lineTo(cx + sx * b, cy + sy * b); x.lineTo(cx + sx * (b - c), cy + sy * b); } });
      this.dot(x, cx, cy, 1.7 * u, col);
    } else {
      // tüfek/makineli: dinamik artı (yayılma ile açılır)
      const gap = S.gap, L = 8 * u;
      this.stroke2(x, col, lw, () => {
        x.moveTo(cx, cy - gap); x.lineTo(cx, cy - gap - L); x.moveTo(cx, cy + gap); x.lineTo(cx, cy + gap + L);
        x.moveTo(cx - gap, cy); x.lineTo(cx - gap - L, cy); x.moveTo(cx + gap, cy); x.lineTo(cx + gap + L, cy);
      });
      this.dot(x, cx, cy, 1.3 * u, col);
    }
    x.globalAlpha = 1;
    this.drawHit(x, cx, cy, u);
  }
  // kilit çerçevesi: arıyorken sarı, daralan kare; kilitliyken kırmızı kare + yazı
  drawLock(x, u) {
    const S = this.state; if (!(S.lk > 0)) return;
    const on = S.lk >= 2, k = on ? 1 : S.lk - 1, r = (on ? 18 : 46 - 26 * k) * u;
    const col = on ? '#ff3020' : '#f2c230';
    this.stroke2(x, col, (on ? 2.4 : 1.6) * u, () => {
      x.rect(S.lx - r, S.ly - r, 2 * r, 2 * r);
      if (on) { x.moveTo(S.lx - r - 8 * u, S.ly); x.lineTo(S.lx - r, S.ly); x.moveTo(S.lx + r, S.ly); x.lineTo(S.lx + r + 8 * u, S.ly); x.moveTo(S.lx, S.ly - r - 8 * u); x.lineTo(S.lx, S.ly - r); x.moveTo(S.lx, S.ly + r); x.lineTo(S.lx, S.ly + r + 8 * u); }
    });
    this.text(x, on ? 'KİLİTLİ' : 'KİLİTLENİYOR ' + Math.round(k * 100) + '%', S.lx, S.ly - r - 10 * u, col, 700, 13 * u, 'center');
  }
  text(x, s, X, Y, col, wt, sz, al) {
    x.font = `${wt} ${Math.round(sz)}px sans-serif`; x.textAlign = al;
    x.lineWidth = 3; x.strokeStyle = SHADOW; x.lineJoin = 'round'; x.strokeText(s, X, Y);
    x.fillStyle = col; x.fillText(s, X, Y);
  }
  drawHeli(x, W, H, cx, cy, u) {
    // taret görüntüsü: köşe parantezleri, merkez artı, tuş ipucu
    const b = Math.min(W, H) * 0.12, c = b * 0.3, col = 'rgba(235,245,235,0.95)';
    this.stroke2(x, col, 1.5 * u, () => {
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { x.moveTo(cx + sx * b, cy + sy * (b - c)); x.lineTo(cx + sx * b, cy + sy * b); x.lineTo(cx + sx * (b - c), cy + sy * b); }
      x.moveTo(cx - 22 * u, cy); x.lineTo(cx - 6 * u, cy); x.moveTo(cx + 6 * u, cy); x.lineTo(cx + 22 * u, cy); x.moveTo(cx, cy - 22 * u); x.lineTo(cx, cy - 6 * u); x.moveTo(cx, cy + 6 * u); x.lineTo(cx, cy + 22 * u);
    });
    this.dot(x, cx, cy, 1.6 * u, col);
    this.drawLock(x, u);
    this.text(x, 'Sol tık: top  ·  R: roket (kilitliyse güdümlü füze)  ·  Hedefi 1,5 sn nişangâhta tut: kilit', cx, H - 16, 'rgba(235,235,235,0.85)', 500, 12 * u, 'center');
  }
  // [UÇ] uçak topu öngörü halkası (burun önünde) + kilit
  drawJet(x, W, H, u) {
    const S = this.state;
    if (S.pOn) {
      const r = 14 * u;
      this.stroke2(x, HUDC, 1.6 * u, () => {
        x.arc(S.px, S.py, r, 0, Math.PI * 2);
        x.moveTo(S.px - r - 7 * u, S.py); x.lineTo(S.px - r, S.py); x.moveTo(S.px + r, S.py); x.lineTo(S.px + r + 7 * u, S.py); x.moveTo(S.px, S.py - r - 7 * u); x.lineTo(S.px, S.py - r);
      });
      this.dot(x, S.px, S.py, 1.6 * u, HUDC);
    }
    this.drawLock(x, u);
  }
  // [UÇ] sade uçuş HUD'u: ufuk çizgisi (merkezde boşluk) + uçak simgesi, solda hız, sağda irtifa, altta gaz/takım, uyarılar
  drawFlight(x, W, H, cx, cy, u) {
    const F = this.state.fly;
    x.save();
    // ufuk
    x.translate(cx, cy); x.rotate(F.roll);
    const hy = Math.max(-H, Math.min(H, F.hy)), hw = Math.min(W, H) * 0.32, gap = 46 * u;
    x.globalAlpha = 0.9;
    this.stroke2(x, HUDC, 1.4 * u, () => { x.moveTo(-hw, hy); x.lineTo(-gap, hy); x.moveTo(gap, hy); x.lineTo(hw, hy); x.moveTo(-gap, hy); x.lineTo(-gap, hy + 6 * u); x.moveTo(gap, hy); x.lineTo(gap, hy + 6 * u); });
    x.restore();
    // sabit uçak simgesi (W) — burnun ufka göre yeri
    if (!this.state.mode || this.state.mode === 'none' || this.state.mode === 'jet') {
      this.stroke2(x, HUDC, 1.6 * u, () => { const a = 16 * u; x.moveTo(cx - a * 1.6, cy); x.lineTo(cx - a * 0.6, cy); x.lineTo(cx - a * 0.3, cy + a * 0.35); x.lineTo(cx, cy); x.lineTo(cx + a * 0.3, cy + a * 0.35); x.lineTo(cx + a * 0.6, cy); x.lineTo(cx + a * 1.6, cy); });
    }
    // hız (sol) ve irtifa (sağ) kutuları
    const bw = 92 * u, bh = 34 * u, bx = cx - Math.min(W * 0.3, 330 * u), by = cy - bh / 2, ax = cx + Math.min(W * 0.3, 330 * u);
    const box = (X, label, val, unit, al) => {
      x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(X - (al === 'right' ? bw : 0), by, bw, bh);
      x.strokeStyle = HUDC; x.lineWidth = 1.2 * u; x.strokeRect(X - (al === 'right' ? bw : 0), by, bw, bh);
      const tx = al === 'right' ? X - 8 * u : X + 8 * u;
      this.text(x, val, tx, by + bh * 0.68, HUDC, 700, 18 * u, al);
      this.text(x, label + ' ' + unit, tx, by - 6 * u, HUDC, 600, 11 * u, al);
    };
    box(bx, 'HIZ', String(F.kmh), 'km/s', 'left');
    box(ax, 'İRTİFA', String(F.agl), 'm', 'right');
    // dikey hız oku (irtifa kutusunun altında)
    const vs = Math.round(F.vs);
    this.text(x, (vs > 0 ? '▲ ' : vs < 0 ? '▼ ' : '  ') + Math.abs(vs) + ' m/sn', ax - 8 * u, by + bh + 16 * u, HUDC, 600, 12 * u, 'right');
    this.text(x, 'DENİZ ' + F.alt + ' m', ax - 8 * u, by + bh + 32 * u, 'rgba(200,255,210,0.8)', 500, 11 * u, 'right');
    // pusula (üstte)
    this.text(x, String(F.hdg).padStart(3, '0') + '°', cx, 34 * u, HUDC, 700, 15 * u, 'center');
    // gaz çubuğu + takım (uçak)
    if (F.thr !== null) {
      const gx = bx, gy = by + bh + 12 * u, gw = bw, gh = 7 * u;
      x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect(gx, gy, gw, gh);
      x.fillStyle = F.ab ? '#ffb040' : HUDC; x.fillRect(gx, gy, gw * F.thr, gh);
      this.text(x, 'GAZ %' + Math.round(F.thr * 100) + (F.ab ? ' · ART YAKICI' : ''), gx, gy + gh + 14 * u, F.ab ? '#ffb040' : HUDC, 600, 11 * u, 'left');
      this.text(x, F.gear ? 'TAKIM AÇIK (G)' : 'TAKIM KAPALI (G)', gx, gy + gh + 30 * u, F.gear ? '#ffe070' : HUDC, 600, 11 * u, 'left');
    }
    // uyarılar
    const blink = (performance.now() / 300 | 0) % 2 === 0;
    if (F.stall && blink) this.text(x, 'HIZ DÜŞÜK — BURNU İNDİR', cx, cy - 70 * u, '#ff5040', 800, 16 * u, 'center');
    else if (F.pull && blink) this.text(x, 'YER! BURNU KALDIR', cx, cy - 70 * u, '#ff5040', 800, 16 * u, 'center');
    // ilk biniş ipucu
    if (F.hints) {
      x.globalAlpha = F.hintA;
      const lh = 18 * u, y0 = H - 70 * u - lh * (F.hints.length - 1);
      x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(cx - 300 * u, y0 - 16 * u, 600 * u, lh * F.hints.length + 10 * u);
      F.hints.forEach((s, i) => this.text(x, s, cx, y0 + i * lh, '#ffffff', 500, 13 * u, 'center'));
      x.globalAlpha = 1;
    }
  }
  drawScope(x, W, H, cx, cy) {
    const R = H * 0.47;
    // çerçeve: dairesel mercek dışı siyah
    x.fillStyle = '#000';
    x.beginPath(); x.rect(0, 0, W, H); x.arc(cx, cy, R, 0, Math.PI * 2, true); x.fill();
    // mercek kenarı gölgesi + hafif mavi yansıma
    const gr = x.createRadialGradient(cx, cy, R * 0.72, cx, cy, R);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.85, 'rgba(0,0,0,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0.9)');
    x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.fill();
    const gl = x.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    gl.addColorStop(0, 'rgba(120,170,255,0.06)'); gl.addColorStop(0.5, 'rgba(0,0,0,0)'); gl.addColorStop(1, 'rgba(255,200,120,0.04)');
    x.fillStyle = gl; x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.fill();
    // [UÇ] çizgiler önce açık hale, sonra siyah: karanlık hedefte de okunur
    const lines = (w0, fn) => { for (const [c, w] of [['rgba(255,255,255,0.32)', w0 + 2], ['#050505', w0]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); fn(); x.stroke(); } };
    lines(1.2, () => { x.moveTo(cx - R, cy); x.lineTo(cx + R, cy); x.moveTo(cx, cy - R); x.lineTo(cx, cy + R); });
    lines(5, () => {
      x.moveTo(cx - R, cy); x.lineTo(cx - R * 0.42, cy); x.moveTo(cx + R * 0.42, cy); x.lineTo(cx + R, cy);
      x.moveTo(cx, cy + R); x.lineTo(cx, cy + R * 0.42); x.moveTo(cx, cy - R); x.lineTo(cx, cy - R * 0.62);
    });
    // mil noktaları (yükseklik/rüzgâr payı)
    const md = R * 0.065;
    for (const [c, e] of [['rgba(255,255,255,0.3)', 1], ['#050505', 0]]) {
      x.fillStyle = c;
      for (let k = 1; k <= 5; k++) for (const [dx, dy] of [[k, 0], [-k, 0], [0, k], [0, -k]]) { x.beginPath(); x.ellipse(cx + dx * md, cy + dy * md, (dy ? 2.4 : 1.6) + e, (dy ? 1.6 : 2.4) + e, 0, 0, Math.PI * 2); x.fill(); }
    }
    // alt düşüş çizgileri
    lines(1, () => { for (let k = 1; k <= 3; k++) { const y = cy + k * md * 1.5, w = md * (1.2 - k * 0.25); x.moveTo(cx - w, y); x.lineTo(cx + w, y); } });
    // merkez: ışıklı kırmızı nokta (hedefte hedef rengi)
    const cc = this.state.color === COL.base ? '#ff2a1f' : this.state.color;
    x.fillStyle = 'rgba(255,60,40,0.25)'; x.beginPath(); x.arc(cx, cy, 5, 0, Math.PI * 2); x.fill();
    x.fillStyle = cc; x.beginPath(); x.arc(cx, cy, 2.2, 0, Math.PI * 2); x.fill();
    // büyütme yazısı
    x.fillStyle = 'rgba(230,230,230,0.75)'; x.font = '600 13px sans-serif'; x.textAlign = 'right';
    x.fillText('×' + this.state.zoom.toFixed(1), cx + R * 0.68, cy + R * 0.72);
    // [C2] sağda dikey yakınlaştırma çubuğu, altta nefes göstergesi ve tuş ipucu (siyah çerçeve üstünde)
    const S = this.state, zr = S.zr;
    if (zr) {
      const bx = cx + R + Math.min(60, (W / 2 - R) * 0.4), by0 = cy + R * 0.4, by1 = cy - R * 0.4;
      const k = Math.max(0, Math.min(1, Math.log(S.zoom / zr[0]) / Math.log(zr[1] / zr[0])));
      x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 2; x.beginPath(); x.moveTo(bx, by0); x.lineTo(bx, by1); x.stroke();
      for (let i = 0; i <= 4; i++) { const y = by0 + (by1 - by0) * i / 4; x.beginPath(); x.moveTo(bx - 5, y); x.lineTo(bx + 5, y); x.stroke(); }
      x.fillStyle = '#f2c230'; const y = by0 + (by1 - by0) * k; x.fillRect(bx - 9, y - 2, 18, 4);
    }
    const st = Math.min(1, S.stam / 20), aw = R * 0.36, ay = cy + R * 0.86; // nefes göstergesi mercek içinde, altta
    {
      x.fillStyle = 'rgba(255,255,255,0.18)'; x.fillRect(cx - aw / 2, ay - 2, aw, 4);
      x.fillStyle = S.breath ? '#7ec8ff' : 'rgba(255,255,255,0.7)'; x.fillRect(cx - aw / 2, ay - 2, aw * st, 4);
    }
    x.fillStyle = 'rgba(230,230,230,0.6)'; x.font = '500 12px sans-serif'; x.textAlign = 'left';
    x.fillText('Teker: yakınlaştır  ·  Shift: nefesini tut', 16, H - 16);
  }
}
