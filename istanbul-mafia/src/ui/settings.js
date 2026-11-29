// Genişletilmiş ayarlar: Grafik (hazır ayar + tek tek), Performans, Ses, Kontroller, Oynanış, Dil.
// Değerler game.settings içinde saklanır; kalıcılık main.js applySettings -> storeSettings ile.
import * as THREE from 'three';
import { svgImg } from './icons.js';
import { $, el } from './dom.js';
import { audio } from '../core/audio.js';

// main.js DEFAULT_SETTINGS'e eklenen alanlar (eksikse buradaki varsayılan kullanılır)
export const SETTINGS_DEFAULTS = {
  preset: 'medium', shadowQuality: 'medium', antialias: true, textureQuality: 'medium', npcDensity: 1, trafficDensity: 1,
  motionBlur: false, hudVisible: true, minimapRotate: true, difficulty: 'normal', language: 'tr', subtitles: true, camShake: true,
  flightAssist: true, // [UÇ] uçakta boşta kanat/burun düzeltme
  // performans (main.js PerfGovernor + Electron prefs.json okur)
  dynamicRes: true, renderScale: 1, fpsCap: 0, vsync: true, gpu: 'high', ao: true,
  // [A3] dünya: hava (auto = kendiliğinden değişir) ve zamanın akışı; saat oyun kaydındadır (state.time)
  weatherMode: 'auto', timeFlow: true,
};
export const WEATHER_MODES = [['auto', 'Otomatik'], ['clear', 'Açık'], ['partly', 'Parçalı bulutlu'], ['overcast', 'Kapalı'], ['rain', 'Yağmurlu'], ['storm', 'Fırtına'], ['fog', 'Sisli']];
// zorluk -> oyuncunun aldığı hasar çarpanı (combat tarafından okunur: game.settings.damageTaken)
export const DIFFICULTY = { easy: { name: 'Kolay', taken: 0.6, dealt: 1.25 }, normal: { name: 'Normal', taken: 1, dealt: 1 }, hard: { name: 'Zor', taken: 1.5, dealt: 0.85 } };

const PRESETS = {
  low: { quality: 'low', shadows: false, shadowQuality: 'low', bloom: false, antialias: false, drawDistance: 600, textureQuality: 'low', npcDensity: 0.5, trafficDensity: 0.5, ao: false, renderScale: 0.85 },
  medium: { quality: 'medium', shadows: true, shadowQuality: 'medium', bloom: true, antialias: true, drawDistance: 1200, textureQuality: 'medium', npcDensity: 1, trafficDensity: 1, ao: false, renderScale: 1 },
  high: { quality: 'high', shadows: true, shadowQuality: 'high', bloom: true, antialias: true, drawDistance: 1600, textureQuality: 'high', npcDensity: 1.25, trafficDensity: 1.25, ao: true, renderScale: 1 },
  ultra: { quality: 'high', shadows: true, shadowQuality: 'ultra', bloom: true, antialias: true, drawDistance: 2000, textureQuality: 'high', npcDensity: 1.5, trafficDensity: 1.5, ao: true, renderScale: 1 },
};
const SHADOW_SIZE = { low: 512, medium: 1024, high: 2048, ultra: 4096 };

export function withDefaults(s) { for (const [k, v] of Object.entries(SETTINGS_DEFAULTS)) if (s[k] === undefined) s[k] = v; return s; }

// main.js applySettings'in kapsamadığı, anında uygulanabilen ayarlar
export function applyExtendedSettings(game) {
  const s = withDefaults(game.settings);
  const d = DIFFICULTY[s.difficulty] || DIFFICULTY.normal;
  s.damageTaken = d.taken; s.damageDealt = d.dealt;
  const hud = document.getElementById('hud');
  if (hud) hud.classList.toggle('hud-off', !s.hudVisible);
  // [A3] hava kilidi anında uygulanır (yumuşak geçiş beklenmez); otomatiğe dönünce Markov geçişi sürer
  const env = game.env;
  if (env) {
    const lock = s.weatherMode && s.weatherMode !== 'auto' ? s.weatherMode : null;
    if (lock && (env.weatherLock !== lock || env.weatherType !== lock)) env.setWeather(lock, true);
    env.weatherLock = lock;
    env.timeFlow = s.timeFlow !== false;
  }
  const sun = game.env && game.env.sun;
  if (sun && sun.shadow) {
    const n = SHADOW_SIZE[s.shadowQuality] || 1024;
    if (sun.shadow.mapSize.x !== n) { sun.shadow.mapSize.set(n, n); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  }
  if (game.renderer) {
    const on = !!s.shadows && s.quality !== 'low';
    const sm = game.renderer.shadowMap;
    if (sm.enabled !== on) { sm.enabled = on; sm.needsUpdate = true; }
    const type = s.shadowQuality === 'low' ? THREE.BasicShadowMap : s.shadowQuality === 'medium' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    if (sm.type !== type) { sm.type = type; sm.needsUpdate = true; }
  }
}

// hazır ayar kartları (Grafik sekmesinin başında)
const PRESET_CARDS = {
  low: { name: 'Düşük', fps: 'En yüksek FPS · zayıf kart / dizüstü', lines: ['Gölgeler kapalı', 'Işıma ve AO kapalı', '4 gece lambası ışığı', 'Az yaya ve trafik', '600 m görüş'] },
  medium: { name: 'Orta', fps: 'Dengeli · çoğu sistem', lines: ['Gölgeler (1024)', 'Işıma açık', '8 gece lambası ışığı', 'Çimen ve tam kalabalık', '1200 m görüş'] },
  high: { name: 'Yüksek', fps: 'Güçlü ekran kartı', lines: ['Yumuşak keskin gölgeler (2048)', 'Ortam kapatma (AO)', '12 gece ışığı, dalga yansıması', 'Yoğun kalabalık', '1600 m görüş'] },
  ultra: { name: 'Ultra', fps: 'En iyi görüntü', lines: ['En keskin gölgeler (4096)', 'Tam çözünürlüklü ışıma', '16 gece ışığı', 'En yoğun kalabalık', '2000 m görüş'] },
};

const KEYS = [
  ['W A S D', 'Yürü / Araç sür'], ['Shift', 'Koş'], ['Space', 'Zıpla / El freni'], ['C', 'Çömel / Araç kamerası'], ['Fare', 'Etrafa bak'],
  ['Sağ tık', 'Nişan al'], ['Sol tık', 'Ateş et / Yumruk'], ['R', 'Şarjör değiştir'], ['1-9 / Teker / Q', 'Silah değiştir'], ['F', 'Araca bin / in'],
  ['E', 'Etkileşim'], ['H', 'Korna'], ['N', 'Siren'], ['M', 'Harita'], ['Tab', 'İstatistikler'], ['I', 'Çanta (envanter)'], ['P', 'Telefon'],
  ['Uçak: W/S · A/D · fare/Space-Ctrl · Q/E · G', 'Gaz · yatış · burun · dümen · iniş takımı'], ['Helikopter: W/S · A/D · Q/E/fare · Space-Shift/Ctrl', 'İleri-geri · yana · dönüş · yüksel/alçal'], // [UÇ]
  ['F5', 'Hızlı kayıt'], ['F9', 'Hızlı yükleme'], ['ESC', 'Duraklat / geri'], ['↑ ↓ ← →', 'Menüde gezin'], ['Enter', 'Menüde seç'],
];

// her satırın açıklaması (alttaki bilgi şeridinde gösterilir)
const DESC = {
  preset: 'Tüm grafik ayarlarını tek seferde belirler. Düşük: zayıf ekran kartları ve dizüstüler için.',
  quality: 'Şehir geometrisi ve efekt kalitesi. Tam etkisi yeni oyunda / yeniden başlatınca görülür.',
  shadows: 'Güneş gölgeleri. Kapatmak en büyük FPS kazancını sağlar.',
  shadowQuality: 'Gölge haritası çözünürlüğü. Orta ve altında gölgeler iki karede bir yenilenir.',
  drawDistance: 'Uzak binaların ve sisin başladığı mesafe.',
  bloom: 'Işıkların parlaması. Orta ve altında yarım çözünürlükte hesaplanır.',
  ao: 'Ortam kapatma (GTAO): köşelerde yumuşak gölgeler. Yalnızca Yüksek/Ultra kalitede çalışır, maliyetlidir.',
  antialias: 'Kenar yumuşatma. Yeniden başlatınca uygulanır.',
  textureQuality: 'Doku çözünürlüğü. Yeniden başlatınca uygulanır.',
  npcDensity: 'Sokaktaki yaya sayısı. İşlemci yükünü doğrudan etkiler.',
  trafficDensity: 'Yoldaki araç sayısı. İşlemci yükünü doğrudan etkiler.',
  dynamicRes: 'FPS 60 altına düşünce görüntü çözünürlüğünü %60–100 arasında otomatik ayarlar.',
  renderScale: 'Görüntü çözünürlüğünün üst sınırı. Düşürmek FPS artırır, görüntüyü yumuşatır.',
  fpsCap: 'Kare hızını sınırlar; ısınmayı ve fan sesini azaltır.',
  vsync: 'Dikey eşitleme yırtılmayı önler. Kapatınca FPS ekran tazeleme hızını aşabilir (yeniden başlatınca).',
  gpu: 'Çift ekran kartlı bilgisayarlarda hangi kartın kullanılacağı (yeniden başlatınca).',
  motionBlur: 'Yakında.', fov: 'Kameranın görüş açısı.', showFps: 'Ekranın üstünde FPS sayacı.', fullscreen: 'Tam ekran ya da pencere modu.',
  volMaster: 'Tüm seslerin düzeyi.', volSfx: 'Silah, araç ve çevre sesleri.', volMusic: 'Menü ve radyo müziği.', subtitles: 'Diyalog altyazıları.',
  sensitivity: 'Fare ile kamera dönüş hızı.', invertY: 'Fareyi yukarı itince aşağı bak.', camShake: 'Patlama ve çarpışmalarda kamera sarsıntısı.', flightAssist: 'Uçakta tuşları bırakınca kanatlar ve burun yavaşça düz uçuşa döner.',
  difficulty: 'Alınan ve verilen hasarı etkiler.', hudVisible: 'Ekran göstergelerini gizle (sinematik çekim için).', minimapRotate: 'Mini harita kamerayla dönsün mü?',
  language: 'Arayüz dili.',
  weatherMode: 'Hava durumunu sabitle ya da kendiliğinden değişsin (Otomatik). Anında uygulanır.',
  clock: 'Günün saati. Kaydırınca gökyüzü, ışık ve sokak lambaları hemen değişir.',
  timeFlow: 'Durdurulursa saat seçtiğin anda kalır (gün batımında kalmak gibi).',
};
// [A3] duraklatılmışken de gökyüzü/ışık hemen yenilensin (oyun döngüsü env.update'i yalnız oynarken çağırır)
function refreshWorld(g) {
  if (!g.env || !g.player) return;
  g.env.update(0, g.player.pos);
  if (g.uniforms) g.uniforms.uNight.value = g.env.nightFactor;
  if (g.city) g.city.setNight(g.env.nightFactor);
  g.needsFrame = true;
}
const fmtClock = (t) => { const h = Math.floor(t) % 24, m = Math.floor((t % 1) * 60); return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); };

export const SettingsMethods = {
  settingsMenu(startTab = 'gfx') {
    const g = this.game;
    const s = withDefaults(g.settings);
    let tab = startTab;
    const p = this.panel('AYARLAR', 'Değişiklikler anında uygulanır ve kaydedilir');
    p.classList.add('settings');
    const apply = () => { g.applySettings(true); applyExtendedSettings(g); };
    const boot = g.bootGfx || {};
    const needsRestart = () => ['quality', 'antialias', 'textureQuality'].some((k) => boot[k] !== undefined && boot[k] !== s[k]);
    const m = this.openModal(p, { onClose: () => apply(), cls: 'sheet' });
    m.kind = 'settings';
    $('.x', p).onclick = () => this.closeModal(m);
    const body = $('.panel-body', p);
    body.classList.add('set-body');
    const rail = el('div', 'set-rail seg-tabs');
    const host = el('div', 'srows');
    const info = el('div', 'set-info');
    body.append(rail, host);
    p.appendChild(info);
    const idle = 'Fareyle bir ayarın üzerine gel ya da ok tuşlarıyla gezin.';
    const showInfo = (key) => { info.textContent = DESC[key] || idle; };
    const row = (label, ctrl, hint, key) => {
      const r = el('div', 'srow'); r.innerHTML = `<label>${label}${hint ? `<small>${hint}</small>` : ''}</label>`; r.appendChild(ctrl);
      if (key) { r.dataset.key = key; r.addEventListener('pointerenter', () => showInfo(key)); r.addEventListener('focusin', () => showInfo(key)); }
      host.appendChild(r);
    };
    const section = (t) => host.appendChild(el('h3', 'set-sec', t));
    const markPreset = () => {
      const c = host.querySelector('.srow[data-key="preset"] .seg');
      if (c) c.querySelectorAll('.chip').forEach((b) => b.classList.toggle('on', b.dataset.v === String(s.preset)));
    };
    const select = (key, opts, after) => {
      const d = el('div', 'seg');
      for (const [v, l] of opts) {
        const b = el('button', 'chip' + (s[key] === v ? ' on' : ''), l);
        b.dataset.v = String(v);
        b.onclick = () => {
          s[key] = v; d.querySelectorAll('.chip').forEach((c) => c.classList.remove('on')); b.classList.add('on'); audio.click();
          if (key !== 'preset' && PRESETS.low[key] !== undefined) { s.preset = 'custom'; markPreset(); }
          if (after) after(v);
          apply();
          if (['quality', 'antialias', 'textureQuality'].includes(key)) render();
        };
        d.appendChild(b);
      }
      return d;
    };
    const slider = (key, min, max, step, fmt = (v) => v) => {
      const w = el('div', 'slider');
      const i = el('input'); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = s[key];
      const v = el('span', '', String(fmt(s[key])));
      // sürüklerken yalnızca değer yazılır; ağır uygulama (yeniden boyutlama, kayıt) bırakınca
      i.oninput = () => { s[key] = parseFloat(i.value); v.textContent = fmt(s[key]); if (PRESETS.low[key] !== undefined && s.preset !== 'custom') { s.preset = 'custom'; markPreset(); } };
      i.onchange = () => apply();
      w.append(i, v);
      return w;
    };
    const onoff = (key) => select(key, [[false, 'Kapalı'], [true, 'Açık']]);
    const pct = (v) => Math.round(v * 100) + '%';
    const TABS = [['gfx', 'Grafik', 'monitor'], ['perf', 'Performans', 'gauge'], ['snd', 'Ses', 'speaker'], ['ctl', 'Kontroller', 'gamepad'], ['world', 'Hava ve saat', 'sun'], ['play', 'Oynanış', 'respect'], ['lang', 'Dil', 'globe']];
    let liveT = null;
    const render = () => {
      clearTimeout(liveT);
      rail.innerHTML = '';
      for (const [k, l, ic] of TABS) {
        const b = el('button', 'btn set-tab' + (k === tab ? ' on' : ''), `${svgImg(ic, null, 18)}<span>${l}</span>`);
        b.onclick = () => { if (tab === k) return; tab = k; audio.click(); render(); };
        rail.appendChild(b);
      }
      host.innerHTML = '';
      host.classList.remove('in'); void host.offsetWidth; host.classList.add('in');
      if (tab === 'gfx') {
        // hazır ayar kartları: her kademenin neyi değiştirdiği açıkça yazılır
        const cards = el('div', 'qcards');
        for (const [k, c] of Object.entries(PRESET_CARDS)) {
          const b = el('button', 'qcard' + (s.preset === k ? ' on' : ''), `<b>${c.name}</b><em>${c.fps}</em><ul>${c.lines.map((l) => `<li>${l}</li>`).join('')}</ul>`);
          b.dataset.v = k;
          b.onclick = () => { audio.click(); s.preset = k; Object.assign(s, PRESETS[k]); apply(); render(); };
          b.addEventListener('pointerenter', () => showInfo('preset'));
          cards.appendChild(b);
        }
        host.appendChild(cards);
        if (s.preset === 'custom') host.appendChild(el('p', 'hint', 'Özel ayar: aşağıdaki ayarları tek tek değiştirdin.'));
        if (needsRestart()) {
          const r = el('div', 'qrestart', '<span>Grafik kalitesi, doku ve kenar yumuşatma değişikliklerinin tamamı yeniden başlatınca uygulanır.</span>');
          const btn = el('button', 'btn primary', 'Şimdi uygula (yeniden başlat)');
          btn.onclick = async () => {
            btn.disabled = true; apply();
            try { if (g.inSession()) { await g.saveOnQuit(); sessionStorage.setItem('istanbul-mafia-resume', '1'); } } catch (e) { console.error(e); }
            location.reload();
          };
          r.appendChild(btn); host.appendChild(r);
        }
        section('Görüntü');
        if (window.desktop) row('Ekran modu', select('fullscreen', [[true, 'Tam ekran'], [false, 'Pencere']]), null, 'fullscreen');
        row('Görüş açısı (FOV)', slider('fov', 55, 90, 1, (v) => v + '°'), null, 'fov');
        row('FPS göster', onoff('showFps'), null, 'showFps');
        section('Kalite');
        row('Grafik kalitesi', select('quality', [['low', 'Düşük'], ['medium', 'Orta'], ['high', 'Yüksek']]), 'Yeni oyunda tam uygulanır', 'quality');
        row('Gölgeler', onoff('shadows'), null, 'shadows');
        row('Gölge kalitesi', select('shadowQuality', [['low', 'Düşük'], ['medium', 'Orta'], ['high', 'Yüksek'], ['ultra', 'Ultra']]), null, 'shadowQuality');
        row('Çizim mesafesi', slider('drawDistance', 400, 2000, 100, (v) => v + ' m'), null, 'drawDistance');
        row('Işıma (Bloom)', onoff('bloom'), null, 'bloom');
        row('Ortam kapatma (AO)', onoff('ao'), 'Yüksek kalitede', 'ao');
        row('Kenar yumuşatma', onoff('antialias'), 'Yeniden başlatınca', 'antialias');
        row('Doku kalitesi', select('textureQuality', [['low', 'Düşük'], ['medium', 'Orta'], ['high', 'Yüksek']]), 'Yeniden başlatınca', 'textureQuality');
        row('Hareket bulanıklığı', onoff('motionBlur'), 'Yakında', 'motionBlur');
      } else if (tab === 'perf') {
        const live = el('div', 'perf-live');
        host.appendChild(live);
        const tick = () => {
          if (!live.isConnected) return;
          const r = g.renderer;
          live.innerHTML = `<div><b>${g.fps}</b><span>FPS</span></div><div><b>${Math.round(g.perf.scale * 100)}%</b><span>Çözünürlük</span></div><div><b>${r ? r.info.render.calls : 0}</b><span>Çizim çağrısı</span></div><div><b>${r ? r.getPixelRatio().toFixed(2) : '-'}</b><span>Piksel oranı</span></div>`;
          liveT = setTimeout(tick, 500);
        };
        tick();
        section('Çözünürlük');
        row('Dinamik çözünürlük', onoff('dynamicRes'), 'Hedef 60 FPS', 'dynamicRes');
        row('Çözünürlük ölçeği', slider('renderScale', 0.5, 1, 0.05, pct), null, 'renderScale');
        section('Kare hızı');
        row('FPS sınırı', select('fpsCap', [[0, 'Yok'], [30, '30'], [60, '60'], [120, '120'], [144, '144']]), null, 'fpsCap');
        if (window.desktop) row('VSync', onoff('vsync'), 'Yeniden başlatınca', 'vsync');
        if (window.desktop) row('Ekran kartı', select('gpu', [['high', 'Performans'], ['default', 'Varsayılan'], ['low', 'Tasarruf']]), 'Yeniden başlatınca', 'gpu');
        section('Kalabalık');
        row('Yaya yoğunluğu', slider('npcDensity', 0.25, 1.5, 0.25, pct), null, 'npcDensity');
        row('Trafik yoğunluğu', slider('trafficDensity', 0.25, 1.5, 0.25, pct), null, 'trafficDensity');
      } else if (tab === 'snd') {
        row('Ana ses', slider('volMaster', 0, 1, 0.05, pct), null, 'volMaster');
        row('Efektler', slider('volSfx', 0, 1, 0.05, pct), null, 'volSfx');
        row('Müzik', slider('volMusic', 0, 1, 0.05, pct), null, 'volMusic');
        row('Altyazılar', onoff('subtitles'), null, 'subtitles');
      } else if (tab === 'ctl') {
        row('Fare hassasiyeti', slider('sensitivity', 0.2, 3, 0.1, (v) => v.toFixed(1)), null, 'sensitivity');
        row('Y eksenini ters çevir', select('invertY', [[false, 'Hayır'], [true, 'Evet']]), null, 'invertY');
        row('Kamera sarsıntısı', onoff('camShake'), null, 'camShake');
        row('Uçuş yardımı', onoff('flightAssist'), null, 'flightAssist'); // [UÇ]
        section('Tuş atamaları');
        host.insertAdjacentHTML('beforeend', `<div class="keys">${KEYS.map(([k, v]) => `<div><kbd>${k}</kbd><span>${v}</span></div>`).join('')}</div>`);
        host.appendChild(el('p', 'hint', 'Tuş değiştirme yakında. Şimdilik varsayılan düzen kullanılır.'));
      } else if (tab === 'world') {
        // [A3] hava ve saat: anında uygulanır; hava/akış ayar olarak, saat oyun kaydında saklanır
        section('Hava durumu');
        row('Hava', select('weatherMode', WEATHER_MODES, () => setTimeout(() => refreshWorld(g), 0)), null, 'weatherMode');
        section('Gün saati');
        const env = g.env;
        const w = el('div', 'slider clock');
        const i = el('input'); i.type = 'range'; i.min = 0; i.max = 24; i.step = 0.25; i.value = env ? env.time : 12;
        const v = el('span', '', fmtClock(env ? env.time : 12));
        const PRE = el('div', 'seg');
        const setT = (t) => { if (!env) return; env.time = Math.min(23.99, Math.max(0, t)); env.envTimer = 0; v.textContent = fmtClock(env.time); i.value = env.time; refreshWorld(g); };
        i.oninput = () => setT(parseFloat(i.value));
        w.append(i, v);
        row('Saat', w, null, 'clock');
        for (const [t, l] of [[6.2, 'Şafak'], [9, 'Sabah'], [13, 'Öğle'], [18.6, 'Gün batımı'], [21, 'Akşam'], [1, 'Gece']]) {
          const b = el('button', 'chip', l); b.onclick = () => { audio.click(); setT(t); }; PRE.appendChild(b);
        }
        row('Hızlı seç', PRE, null, 'clock');
        row('Zaman', select('timeFlow', [[true, 'Aksın'], [false, 'Dursun']]), null, 'timeFlow');
      } else if (tab === 'play') {
        row('Zorluk', select('difficulty', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name])), 'Alınan / verilen hasarı etkiler', 'difficulty');
        row('HUD göster', onoff('hudVisible'), null, 'hudVisible');
        row('Mini harita dönsün', select('minimapRotate', [[true, 'Kamerayla'], [false, 'Kuzey sabit']]), null, 'minimapRotate');
      } else {
        row('Dil / Language', select('language', [['tr', 'Türkçe'], ['en', 'English (yakında)']]), null, 'language');
        host.appendChild(el('p', 'hint', 'Şu an yalnızca Türkçe destekleniyor.'));
      }
      info.textContent = idle;
    };
    render();
    return m;
  },
  controlsMenu() { return this.settingsMenu('ctl'); },
};
