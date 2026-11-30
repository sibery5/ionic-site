// İSTANBUL MAFYA — ana oyun sınıfı ve döngü
import { buildCreatorStage } from './ui/creatorStage.js';
import * as THREE from 'three';
import { MOUNTAIN, terrainHeight } from './world/terrain.js';
import { groundY, HILL, YK } from './world/ground.js'; // [YK] (Galata terası kıyı kotunda: seyir terası kotları değişmez)
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { addPostFX } from './world/postfx.js';
import { photoReady, setPhotoTextures } from './core/phototex.js';
import { mhReady, setMH, setMHDefer } from './entities/charMH.js';
import { buildCharGeometry } from './entities/charParts.js';
import { copLook, swatLook, soldierLook, jandarmaLook } from './entities/npc.js';
import { RNG as PRNG } from './core/util.js';
import { propsReady } from './core/props.js';
if (/[?&]nomh/.test(location.search)) setMH(false); // karşılaştırma/test: kodla üretilen gövdeler
if (/[?&]nophoto/.test(location.search)) setPhotoTextures(false); // karşılaştırma/test: yalnızca prosedürel dokular
import { Input } from './core/input.js';
import { audio } from './core/audio.js';
import { startIntroOrMenu } from './ui/intro.js'; // [ses/intro]
import { Particles } from './core/particles.js';
import { CityMap, districtAt, LANDMARKS } from './world/map.js';
import { Physics } from './world/physics.js';
import { City, buildBridgesAndIsland } from './world/city.js';
import { landmarkDoors, buildLandmark, GALATA } from './world/landmarks.js'; // [T] GALATA ölçüleri
import { Environment } from './world/sky.js';
import { Animals } from './world/animals.js';
import { Player } from './entities/player.js';
import { CharacterModel, defaultLook } from './entities/character.js';
import { NPCManager } from './entities/npc.js';
import { VehicleManager, vehicleWarmGroup } from './entities/vehicles.js';
import { TrafficLights } from './world/traffic.js';
import { ShipTraffic } from './world/ships.js';
import { spawnMooredFleet, buildMooredShips } from './world/ships_moored.js'; // [deniz]
import { buildLadders } from './world/sea_ladders.js'; // [deniz]
import { BoatManager, nearestWaterSpot } from './entities/boats.js';
import { spawnWorldVehicles } from './entities/military_vehicles.js';
import { AircraftManager } from './entities/aircraft.js';
import * as MAPDATA from './world/map.js';
import { Combat } from './game/combat.js';
import { Pickups } from './game/pickups.js';
import { Wanted } from './game/wanted.js';
import { Law } from './game/law.js'; // [kanun]
import { Missions } from './game/missions.js';
import { Interiors, placeName } from './game/interiors.js';
import { WEAPONS } from './game/weapons.js';
import { BUSINESSES, GANGS, rollPrices, lifeStateDefaults, ensureLifeState, garageCapacity } from './game/economy.js';
import { Life } from './game/life.js';
import { Social } from './game/social.js';
import { SETTINGS_DEFAULTS, applyExtendedSettings } from './ui/settings.js';
import { writeSave, readSave, loadSettings, storeSettings, latestSave } from './game/save.js';
import { UI, goodsCount } from './ui/ui.js';
import { PhoneService } from './ui/phone.js';
import { menuTour } from './ui/menutour.js'; // [A2]
import { prepareMap } from './ui/bigmap.js'; // [A1] taban + 3B harita sahnesi // [hikâye] harita tabanı boşta hazırlanır // [hikâye] game.phone.notify(başlık, metin)
import { formatMoney, clamp } from './core/util.js';
import { NightLights } from './world/lights.js'; // [dünya/ışık] gece ışık seti
import { Seating } from './world/seating.js'; // [dünya] bank oturma
import { placeCityShops } from './world/city_shops.js'; // [şehir] bakkal/market/kafe/AVM yerleşimi
import { CityLife, buildCafeTerraces } from './game/citylife.js'; // [şehir]
import { VillaGame } from './game/villa.js'; // [villa]

const DEFAULT_SETTINGS = {
  quality: 'medium', shadows: true, bloom: true, drawDistance: 1400, fov: 68, sensitivity: 1, invertY: false,
  volMaster: 0.8, volSfx: 0.9, volMusic: 0.5, showFps: false, fullscreen: true,
  ...SETTINGS_DEFAULTS,
};

// Performans kademeleri: hazır ayar (yoksa grafik kalitesi) -> gerçek maliyet düğmeleri.
// pr: en yüksek piksel oranı · minScale: dinamik çözünürlüğün inebileceği alt sınır
// shadowEvery: gölge haritası kaç karede bir yenilenir · bloomRes: ışıma çözünürlük çarpanı · ao: GTAO
const TIERS = {
  // pr: cihaz piksel oranı üst sınırı, frac: yerel çözünürlüğün oranı. Windows ekran ölçeği %125–150 iken
  // (devicePixelRatio 1.25–1.5) eski "pr: 1" sınırı görüntüyü yerel çözünürlüğün %67–80'ine düşürüyordu.
  low: { pr: 1.5, frac: 0.85, minScale: 0.6, shadowEvery: 3, bloomRes: 0.5, ao: false },
  medium: { pr: 1.5, frac: 1, minScale: 0.7, shadowEvery: 2, bloomRes: 0.5, ao: false },
  high: { pr: 2, frac: 1, minScale: 0.75, shadowEvery: 1, bloomRes: 0.75, ao: true },
  ultra: { pr: 2, frac: 1, minScale: 0.8, shadowEvery: 1, bloomRes: 1, ao: true },
};
const basePixelRatio = (tier) => Math.min(window.devicePixelRatio || 1, tier.pr) * (tier.frac || 1);

// HDR taşma koruması (siyah ekran hatasının kök nedeni): yarı-float sahne tamponuna 65504'ten büyük bir değer yazılırsa
// (yüzeye çok yakın far/lamba yansıması, üst üste binen parlak parçacık) piksel Inf/NaN olur; parlama bulanıklığı bunu
// tüm ekrana yayar ve görüntü kararır. Bütün yerleşik malzemelerin çıktısı kaynağında [0, 64] aralığına kırpılır.
// İkinci güvence: postfx.js içindeki temizleme geçişi (özel shader'lardan gelebilecek NaN için).
THREE.ShaderChunk.fog_fragment += '\n\tif (any(isnan(gl_FragColor.rgb))) gl_FragColor.rgb = vec3(0.0);\n\tgl_FragColor.rgb = clamp(gl_FragColor.rgb, vec3(0.0), vec3(64.0));\n';
const MENU_SCALE = 0.7; // ana menü arka plan uçuşu: düşük çözünürlük
const MENU_FPS = 30; // ana menü arka planı FPS sınırı

// Uyarlamalı performans: kare süresine bakarak çözünürlüğü 0.6–1.0 arasında ayarlar (hedef 60 FPS).
// Diğer sistemler okuyabilir: game.perf.scale, game.perf.densityScale (yoğunluk düşürme önerisi 0.6–1)
class PerfGovernor {
  constructor(game) {
    this.g = game;
    this.scale = 1; this.densityScale = 1;
    this.interval = 16.7; this.work = 8; // ms, üstel ortalama
    this.cool = 2; this.slowT = 0; this.fastT = 0; this.aoCut = false; this.hold = 0;
  }
  tier() { return this.g.tier(); }
  sample(intervalMs, workMs) {
    if (intervalMs > 250) return; // sekme değişimi / yükleme takılması: yok say
    this.interval += (intervalMs - this.interval) * 0.08;
    this.work += (workMs - this.work) * 0.08;
  }
  update(dt) {
    const g = this.g, s = g.settings;
    if (g.mode !== 'playing') return;
    const maxS = clamp(s.renderScale || 1, 0.5, 1);
    if (!s.dynamicRes) { if (this.scale !== maxS) { this.scale = maxS; g.applyPixelRatio(); } this.densityScale = 1; return; }
    const target = 1000 / (s.fpsCap > 0 ? Math.min(60, s.fpsCap) : 60);
    const minS = Math.min(maxS, this.tier().minScale);
    const slow = this.interval > target * 1.12;
    // hızlı: ya hedefin belirgin üstünde (≥ ~75 FPS; VSync kapalı / 144 Hz ekranda iş süresi ≈ kare süresi olduğundan
    // eski koşul hiç sağlanmıyor, çözünürlük dipte kalıyordu) ya da VSync altında işlemci payı düşük
    const fast = this.interval < target * 0.8 || (this.interval < target * 1.05 && this.work < target * 0.55);
    this.slowT = slow ? this.slowT + dt : 0;
    this.fastT = fast ? this.fastT + dt : 0;
    this.cool -= dt;
    if (this.cool > 0) return;
    if (slow && this.slowT > 0.5) {
      if (this.scale > minS + 0.001) { this.scale = Math.max(minS, this.scale - 0.1); this.cool = 1.2; this.hold = 8; g.applyPixelRatio(); }
      else if (this.slowT > 3) {
        // en düşük çözünürlükte hâlâ yavaş: AO kapat, kalabalık yoğunluğunu azalt
        if (g.postfx && g.postfx.ao && g.postfx.ao.enabled) { g.postfx.ao.enabled = false; this.aoCut = true; }
        this.densityScale = Math.max(0.6, this.densityScale - 0.2);
        this.cool = 4; this.slowT = 0;
      }
    } else if (this.fastT > 2 + this.hold) { // düşürmeden sonra daha uzun süre hızlı kalmalı (salınım önleme)
      this.hold = Math.max(0, this.hold - 2);
      if (this.densityScale < 1) this.densityScale = Math.min(1, this.densityScale + 0.2);
      else if (this.scale < maxS - 0.001) { this.scale = Math.min(maxS, this.scale + 0.05); g.applyPixelRatio(); }
      this.cool = 2.5; this.fastT = 0;
    }
  }
}

class Game {
  constructor() {
    this.settings = { ...DEFAULT_SETTINGS, ...(loadSettings() || {}) };
    this.mode = 'loading';
    this.dt = 0;
    this.fps = 60;
    this.gpsPath = null;
    this.waypoint = null;
    this.worldInteract = [];
    this.state = null;
    this.perf = new PerfGovernor(this);
    this.needsFrame = true; // duraklatmada tek kare çizim isteği
    this.toggleT = 0; this._lockPending = 0; this._desat = false;
    this.autoT = 0; this.pendingAutosave = null; this.lastSaveAt = 0;
    this._loop = () => this.loop();
    this._spin = (o) => { if (o.userData.spin) o.rotation.y += this.dt * 2; };
  }

  // etkin performans kademesi
  tier() {
    const s = this.settings;
    return TIERS[s.preset] || TIERS[s.quality] || TIERS.medium;
  }
  // NPC / trafik yöneticileri için: ayar yoğunluğu × uyarlamalı çarpan
  density(kind) {
    const s = this.settings;
    return (kind === 'traffic' ? s.trafficDensity : s.npcDensity) * this.perf.densityScale;
  }
  // piksel oranı = cihaz (kademe sınırlı) × dinamik ölçek × (menüde) düşük ölçek
  applyPixelRatio() {
    if (!this.renderer) return;
    const base = basePixelRatio(this.tier());
    const k = this.mode === 'menu' ? MENU_SCALE : this.perf.scale;
    const pr = Math.max(0.35, Math.round(base * k * 100) / 100);
    if (Math.abs(this.renderer.getPixelRatio() - pr) < 0.005) return;
    this.renderer.setPixelRatio(pr);
    if (this.composer) this.composer.setPixelRatio(pr);
    this.needsFrame = true;
  }

  async init() {
    const canvas = document.getElementById('game');
    this.setupQuitSave(); // yükleme sırasında kapatılırsa da çıkış akışı yanıt versin
    const q = this.settings.quality;
    const gpu = this.settings.gpu === 'low' ? 'low-power' : this.settings.gpu === 'default' ? 'default' : 'high-performance';
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: q !== 'low' && this.settings.antialias !== false, powerPreference: gpu, stencil: false });
    this.renderer.setPixelRatio(basePixelRatio(this.tier()));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = this.settings.shadows && q !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // gölge haritası elle yenilenir (render() içinde kademe aralığıyla)
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.shadowFrame = 0;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, innerWidth / innerHeight, 0.15, 5000);
    this.active = this.scene;
    this.input = new Input(canvas);
    this.ui = new UI(this);
    if (!this.phone) this.phone = new PhoneService(this); // [hikâye] telefon bildirimleri (Mesajlar)
    this.ui.showLoading();
    // [hikâye] açılış profili: her aşamanın süresi window.__boot'a yazılır (testler ve rapor için)
    const BOOT = window.__boot = { js: Math.round(performance.now()), phases: [], frames: [] };
    let bootLast = performance.now(), bootLabel = 'Görüntü + arayüz';
    const mark = (label) => { const n = performance.now(); BOOT.phases.push([bootLabel, Math.round(n - bootLast)]); bootLast = n; bootLabel = label; };
    const step = async (p, t) => { mark(t); this.ui.setLoading(p, t); await new Promise((r) => setTimeout(r, 30)); };

    await step(0.02, 'İstanbul haritası çiziliyor...');
    this.map = new CityMap(1453);
    placeCityShops(this.map); // [şehir]
    this.physics = new Physics(this.map);
    this.uniforms = { uNight: { value: 0 } };
    await step(0.08, 'Sokaklar döşeniyor...');
    this.city = new City(this.scene, this.map, this.physics, this.uniforms, q);
    YK.active = true; // [YK] şehir kurulurken yokuştaki eşya/kutular zemine oturur (buildParks sonunda kapanır)
    this.city.buildGround(); await step(0.25, 'Boğaz suyu dolduruluyor...');
    this.city.buildWater(); this.city.buildShores(); await step(0.35, `${this.map.buildings.length} bina inşa ediliyor...`);
    this.city.buildBuildings(); await step(0.55, 'Sokak lambaları, ağaçlar, banklar...');
    this.city.buildStreetProps(); await step(0.65, 'Galata, Sultanahmet, Ayasofya, Dolmabahçe...');
    for (const b of this.map.landmarkBlocks) {
      const ty = this.city.terraceY(b); if (ty !== null) YK.constLift = ty; // [YK] Galata terası
      const g = buildLandmark(b.landmark, b, this.physics.city, this.uniforms);
      YK.constLift = null;
      if (g) { if (ty !== null) g.position.y += ty; this.city.group.add(g); if (g.userData.flag) this.flag = g.userData.flag; }
    }
    buildBridgesAndIsland(this.city.group, this.physics.city, this.uniforms);
    this.city.buildParks();
    YK.active = false; YK.constLift = null; // [YK]
    buildCafeTerraces(this.city); // [şehir] kafe dış masaları (parselin kendi önünde)
    this.seating = new Seating(this); // [dünya] sokak/sahil bankları (E: otur/kalk)
    // simge yapı kapıları
    for (const d of landmarkDoors) this.city.doors.push({ x: d.x, z: d.z, building: { id: 'lm-' + d.name, type: d.type, name: d.name, door: { x: d.x, z: d.z, nz: 1 } } });
    this.setupGalataTop();
    await step(0.8, 'Gökyüzü ve hava durumu...');
    this.env = new Environment(this.scene, this.renderer, q);
    this.env.onNewDay = (d) => this.onNewDay(d);
    this.particles = new Particles(this.scene);
    this.combat = new Combat(this);
    this.vehicles = new VehicleManager(this);
    this.nightLights = new NightLights(this, this.settings.preset === 'ultra' ? 'ultra' : q); // [dünya/ışık] sabit sayıda lamba/far/projektör ışığı
    this.traffic = new TrafficLights(this);
    this.boats = new BoatManager(this);
    this.aircraft = new AircraftManager(this);
    this.ships = new ShipTraffic(this);
    this.harborShip = buildMooredShips(this); // [deniz] rıhtımda bağlı, yürünebilir konteyner gemisi
    buildLadders(this); // [deniz] rıhtım merdivenleri (this.seaLadders)
    this.npcs = new NPCManager(this);
    this.pickups = new Pickups(this);
    this.wanted = new Wanted(this);
    this.law = new Law(this); // [kanun] ambulans, gasp, trafik cezası, ev sahibi
    this.interiors = new Interiors(this);
    this.cityLife = new CityLife(this); // [şehir]
    this.missions = new Missions(this);
    this.life = new Life(this);
    this.villa = new VillaGame(this); // [villa] oyuncunun malikânesi
    this.social = new Social(this); // sevgili, ödül avı, kapkaç, görev defteri (J)
    await step(0.9, 'Martılar ve sokak kedileri salınıyor...');
    this.animals = new Animals(this);
    this.audio = audio;
    // postprocess
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.45, 0.6, 0.88);
    // ışıma kademeye göre düşük çözünürlükte (orta/düşük: yarım) — sonuç tam çözünürlüğe karıştırılır
    const bloomSetSize = this.bloom.setSize.bind(this.bloom);
    this.bloom.setSize = (w, h) => { const k = this.tier().bloomRes; bloomSetSize(Math.max(64, Math.round(w * k)), Math.max(64, Math.round(h * k))); };
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    // renk düzenleme + (yüksek kalitede) GTAO ortam kapatma
    this.postfx = addPostFX(this.composer, this.renderer, this.scene, this.camera, { quality: q });
    this.grade = this.postfx.grade;
    this.deathSat = 1;
    if (this.city.updateCamera) this.city.updateCamera(this.camera);
    this.env.onLightning = (x, z, dist) => { setTimeout(() => audio.explosion && audio.explosion(x, z, 0.6), Math.min(4000, (dist || 300) * 3)); };
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.applySettings();
    window.addEventListener('resize', () => this.onResize());
    // fotoğraf dokuları (CC0): ilk kareden önce yüklenmiş olsun; süre aşımında yer tutucularla açılır
    await step(0.96, 'Dokular yükleniyor...');
    this.photoTex = await photoReady();
    this.mhOk = await mhReady(); // gerçekçi insan gövdeleri (ilk karakter kurulmadan önce)
    // [donma] 5★'da aynı anda gelen kolluk kuvvetinin gövdeleri yükleme ekranında birleştirilir (oyunda ~90 ms/gövde takılma)
    if (this.mhOk) {
      const t0 = performance.now(), r = new PRNG(5); setMHDefer(false);
      try { for (const f of [copLook, copLook, swatLook, swatLook, soldierLook, soldierLook, jandarmaLook]) for (let i = 0; i < 2; i++) buildCharGeometry(f(r), 1); } catch (e) { console.error(e); }
      setMHDefer(true); mark('Kolluk gövdeleri ' + Math.round(performance.now() - t0) + ' ms');
    }
    this.propCount = await propsReady(); // hazır modeller (silahlar)
    mark('Fotoğraf dokuları');
    // ilk derleme
    this.env.time = 18.3; this.env.update(0.01, new THREE.Vector3(-110, 0, 10));
    this.uniforms.uNight.value = this.env.nightFactor;
    await step(1, 'Hazır!');
    mark('Gölgelendirici derleme');
    // [B1] gölgelendirici hata denetimi her yeni programda GPU'yu eşzamanlı bekletir (getProgramInfoLog):
    // yayın sürümünde kapalı (?debug ile açılır). Araç şablonları ve malzemeleri burada önceden derlenir.
    this.renderer.debug.checkShaderErrors = /[?&]debug/.test(location.search);
    const warm = vehicleWarmGroup(this.combat && this.combat.glass ? this.combat.glass.decalMats : []);
    this.scene.add(warm);
    this.renderer.compile(this.scene, this.camera);
    // [hikâye] ısınma karesi: son işlem geçişleri, gölge derinlik şaderleri ve doku/geometri yüklemeleri ilk
    // menü karesinde değil, yükleme ekranı açıkken çok küçük bir çizim tamponunda yapılır (ilk kare sıçraması).
    mark('Isınma karesi');
    this.ui.setLoading(1, 'Gölgelendiriciler hazırlanıyor...');
    await new Promise((r) => setTimeout(r, 0));
    try {
      const pr0 = this.renderer.getPixelRatio();
      this.camera.position.set(480, 110, -120); this.camera.lookAt(60, 10, -40);
      // ısınma grubu kameranın önünde: araç geometri/dokuları da bu karede yüklenir
      warm.position.copy(this.camera.position).addScaledVector(this.camera.getWorldDirection(new THREE.Vector3()), 45); warm.lookAt(this.camera.position);
      warm.updateMatrixWorld(true);
      this.renderer.setPixelRatio(0.1); this.composer.setPixelRatio(0.1);
      this.renderer.shadowMap.needsUpdate = true;
      this.composer.render();
      this.renderer.setPixelRatio(pr0); this.composer.setPixelRatio(pr0);
    } catch (e) { console.error(e); }
    this.scene.remove(warm);
    if (this.villa) { try { this.villa.warm(); mark('Villa iç mekânı ' + this.villa.warmMs + ' ms'); } catch (e) { console.error(e); } } // [V3] ilk giriş donması
    try { this.interiors.warm(); mark('İç mekânlar ' + this.interiors.warmMs + ' ms'); } catch (e) { console.error(e); } // [YP] ilk giriş donması
    for (const c of warm.children) { const ud = c.userData; if (ud && ud.lightsMat) ud.lightsMat.dispose(); if (ud && ud.plateGeo) ud.plateGeo.dispose(); }
    mark('Menü');
    this.ui.hideLoading();
    this.mode = 'menu';
    this.applyPixelRatio();
    this.player = new Player(this, defaultLook());
    this.player.model.root.visible = false;
    this.setupCreatorScene();
    this.bootGfx = { quality: this.settings.quality, antialias: this.settings.antialias, textureQuality: this.settings.textureQuality };
    startIntroOrMenu(this); // [ses/intro] ilk açılışta intro, yoksa ana menü
    // ayar değişikliği için yeniden başlatıldıysa kaldığı kayıttan devam et
    try { if (sessionStorage.getItem('istanbul-mafia-resume')) { sessionStorage.removeItem('istanbul-mafia-resume'); this.loadGame('latest'); } } catch (e) { /* yok say */ }
    const startAudio = () => { audio.init(); this.applySettings(); audio.startMusic('menu'); };
    window.addEventListener('pointerdown', startAudio, { once: true });
    window.addEventListener('keydown', startAudio, { once: true });
    window.addEventListener('keydown', (e) => this.onKey(e));
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === canvas) {
        this.ui.showClickToResume(false);
        // geç gelen kilit (istek sonrası duraklatıldıysa / menü açıldıysa) menüyü kilitlemesin: hemen bırak
        if (this.mode !== 'playing' || this.ui.blocking()) document.exitPointerLock();
        return;
      }
      // kilit kalktı (ESC / Alt+Tab): oyundaysa duraklat — devam ettikten hemen sonraki geçişleri yok say
      if (this.mode === 'playing' && !this.ui.blocking() && !this.suppressPause && performance.now() - this.toggleT > 400) this.pause();
    });
    document.addEventListener('pointerlockerror', () => { this._lockPending = false; if (this.mode === 'playing' && !this.ui.blocking()) this.ui.showClickToResume(true); });
    canvas.addEventListener('click', () => { if (this.mode === 'playing' && !this.ui.blocking()) this.requestLock(); });
    this.last = performance.now();
    this.lastFrameT = this.last; this.lastMenuRender = 0;
    this.fpsAcc = 0; this.fpsN = 0;
    mark('-'); BOOT.ready = Math.round(performance.now()); // [hikâye]
    // [hikâye] büyük harita / mini harita tabanı: açılışı yavaşlatmasın diye menü göründükten sonra hazırlanır
    setTimeout(() => { try { prepareMap(this); BOOT.mapBaseMs = this._mapBaseMs; BOOT.map3dMs = this._map3d && this._map3d.buildMs; } catch (e) { console.error(e); } }, 1500);
    window.__terrain = { MOUNTAIN, terrainHeight, groundY, HILL }; // testler (dağ)
    window.__ready = true;
    requestAnimationFrame(this._loop);
  }

  // ---------------- akıllı kayıt: çıkışta / sekme gizlenince ----------------
  setupQuitSave() {
    const d = window.desktop;
    if (d && d.onQuitRequest) {
      // Electron: pencere kapatma / Alt+F4 / before-quit -> önce kaydet, sonra izin ver
      d.onQuitRequest(async () => {
        try { await this.saveOnQuit(); } catch (e) { console.error(e); }
        d.quitReady();
      });
    } else {
      window.addEventListener('beforeunload', () => { this.saveOnQuit(true); });
    }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && this.inSession() && performance.now() - this.lastSaveAt > 30000) this.saveGame('auto', { silent: true });
    });
  }
  inSession() { return !!this.state && !!this.player && (this.mode === 'playing' || this.mode === 'paused' || this.mode === 'dead'); }
  // çıkışta her durumda otomatik yuvaya kaydet (sync: tarayıcı beforeunload için localStorage yolu senkron çalışır)
  saveOnQuit(sync) {
    if (!this.inSession()) return Promise.resolve(false);
    const data = this.serialize();
    this.lastSaveAt = performance.now();
    const pr = writeSave('auto', data);
    if (!sync) this.ui.saveIndicator();
    return pr;
  }

  setupGalataTop() {
    const lm = this.map.landmarkBlocks.find((b) => b.landmark === 'galata');
    if (!lm) return;
    const cx = lm.cx, cz = lm.cz, R = GALATA.R; // [T] gerçek çap 16,45 m
    this.galata = { cx, cz, R };
    // gövde çarpışmasını daire yaklaşımıyla yeniden kur (üst teras yürünebilir)
    this.physics.city.boxes.forEach((b) => { if (b.tag === 'galata') { b.y1 = -100; b.y0 = -101; } });
    this.physics.city.add(cx - R, cz - R * 0.4, cx + R, cz + R * 0.4, 0, 46, 'galataB');
    this.physics.city.add(cx - R * 0.4, cz - R, cx + R * 0.4, cz + R, 0, 46, 'galataB');
    this.physics.city.add(cx - R * 0.72, cz - R * 0.72, cx + R * 0.72, cz + R * 0.72, 0, 46, 'galataB');
    // [SON] seyir balkonu görünenle aynı: tabla (yarıçap R+1,25, üstü 47,1), cam galeri duvarı (R−0,9) ve korkuluk (R+1,2, 1 m).
    // Eskiden: üst gövde kutusu R·0,55 ve R+0,4'te 46-47,1 m'lik 28 kutu; oyuncu bu halkanın içinde, gövde kutusunun üstünde
    // (46 m) yani görünen tablanın 1,1 m altında ve cam galerinin (R−0,9) içinde dolaşıyordu; görünen balkona çıkılamıyordu.
    const P = this.physics.city, RW = R - 0.9, RR = R + 1.2, NS = 32;
    P.addCircle(cx, cz, R + 1.25, 46, 47.1, 'galataDeck');
    P.addCircle(cx, cz, RW, 47.1, 66, 'galataT').noClimb = true; // cam galeri: tırmanılmaz (tutunma kulenin dışına atıyordu)
    for (let i = 0; i < NS; i++) {
      const a0 = (i / NS) * Math.PI * 2, a1 = ((i + 1) / NS) * Math.PI * 2;
      P.addSegment(cx + Math.cos(a0) * RR, cz + Math.sin(a0) * RR, cx + Math.cos(a1) * RR, cz + Math.sin(a1) * RR, 0.16, 47.1, 48.1, 'galataRing').noClimb = true;
    }
    this.galata.deckR = (RW + RR) / 2;
    this.worldInteract.push({ x: cx, z: cz + this.galata.deckR, y: 47.1, r: 1.5, label: 'Asansörle aşağı in', action: () => this.leaveGalataTop() });
  }
  goGalataTop() {
    if (!this.galata) return;
    if (this.state.money < 50) return this.ui.notify('Bilet ₺50', 'warn');
    this.state.money -= 50;
    this.interiors.exit();
    const { cx, cz, R } = this.galata;
    this.player.pos.set(cx + 0.9, 47.2, cz + (this.galata.deckR || R + 0.3)); // [SON] tablanın ortası (asansör düğmesinin yanı)
    this.player.camYaw = 0; this.player.heading = 0; this.player.vy = 0;
    this.ui.locationBanner('Galata Kulesi · Seyir Terası');
  }
  leaveGalataTop() {
    const { cx, cz, R } = this.galata;
    this.player.pos.set(cx, 0, cz + R + 2.2); this.player.vy = 0;
  }

  setupCreatorScene() {
    const s = buildCreatorStage(this.renderer); // [S2] aydınlık mağaza sahnesi (src/ui/creatorStage.js)
    this.creatorScene = s;
    this.creatorCam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 50);
    this.creatorCamTarget = new THREE.Vector3();
    // döndürme / yakınlaştırma durumu (sönümlü). yaw: model dönüşü; dist: kamera uzaklığı; focus: 0 gövde .. 1 yüz
    this.cc = { yaw: 0.35, yawT: 0.35, vel: 0, dist: 5.2, distT: 5.2, focus: 0, focusT: 0, drag: false, lastX: 0, lastT: 0, idle: 0 };
    this.frameCreatorCam();
    const cc = this.cc;
    const onStage = (e) => this.mode === 'creator' && e.target && (e.target.tagName === 'CANVAS' || (e.target.closest && e.target.closest('.creator-ui') && !e.target.closest('.cr-panel, .cr-view')));
    window.addEventListener('pointerdown', (e) => {
      if (!onStage(e) || e.button !== 0) return;
      cc.drag = true; cc.lastX = e.clientX; cc.lastT = performance.now(); cc.vel = 0; cc.idle = 0;
      document.body.classList.add('grabbing');
    });
    window.addEventListener('pointermove', (e) => {
      if (!cc.drag) return;
      const now = performance.now();
      const d = (e.clientX - cc.lastX) * 0.0085;
      cc.yawT += d;
      const ddt = Math.max(1, now - cc.lastT) / 1000;
      cc.vel = cc.vel * 0.5 + (d / ddt) * 0.5;
      cc.lastX = e.clientX; cc.lastT = now; cc.idle = 0;
    });
    const up = () => {
      if (!cc.drag) return;
      cc.drag = false; document.body.classList.remove('grabbing');
      if (performance.now() - cc.lastT > 80) cc.vel = 0; // durup bırakıldıysa savrulma yok
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('wheel', (e) => {
      if (!onStage(e)) return;
      cc.distT = clamp(cc.distT * (e.deltaY > 0 ? 1.12 : 0.89), 2.0, 6.5); cc.idle = 0;
    }, { passive: true });
  }
  // kamera çerçevesi: karakter ekranın sol-orta bölgesinde (sağdaki panel için yer bırakılır)
  frameCreatorCam() {
    const c = this.creatorCam, cc = this.cc;
    const zoomK = clamp((5.2 - cc.dist) / 3.2, 0, 1); // yaklaştıkça yüze odaklan
    const f = Math.max(cc.focus, zoomK);
    const fy = 0.95 + f * 0.62;
    c.position.set(0, 1.2 + f * 0.42, cc.dist);
    this.creatorCamTarget.set(0, fy, 0);
    c.lookAt(this.creatorCamTarget);
    const W = innerWidth, H = innerHeight;
    if (W > 900) c.setViewOffset(W, H, W * 0.14, 0, W, H); else c.clearViewOffset();
    c.updateProjectionMatrix();
  }
  updateCreator(dt) {
    const cc = this.cc, m = this.creatorModel;
    if (!cc.drag) {
      if (Math.abs(cc.vel) > 0.01) { cc.yawT += cc.vel * dt; cc.vel *= Math.exp(-dt * 4); } else cc.vel = 0;
      cc.idle += dt;
      if (cc.idle > 4) cc.yawT += dt * 0.25 * Math.min(1, (cc.idle - 4) / 2); // boşta yavaş tur
    }
    const k = 1 - Math.exp(-dt * 12);
    cc.yaw += (cc.yawT - cc.yaw) * k;
    cc.dist += (cc.distT - cc.dist) * (1 - Math.exp(-dt * 8));
    cc.focus += (cc.focusT - cc.focus) * (1 - Math.exp(-dt * 6));
    if (m) { m.root.rotation.y = cc.yaw; m.animate(dt, { speed: 0 }); }
    this.frameCreatorCam();
  }
  // UI'dan: görünümü sıfırla / kategoriye göre odak (body|face)
  creatorView(cmd) {
    const cc = this.cc;
    if (cmd === 'reset') { cc.yawT = cc.yaw + ((0.35 - cc.yaw) % (Math.PI * 2)); cc.distT = 5.2; cc.focusT = 0; cc.vel = 0; cc.idle = 0; }
    else if (cmd === 'face') { cc.focusT = 1; cc.distT = Math.min(cc.distT, 3.0); cc.idle = 0; cc.yawT = Math.round(cc.yawT / (Math.PI * 2)) * Math.PI * 2 + 0.2; }
    else if (cmd === 'body') { cc.focusT = 0; cc.distT = Math.max(cc.distT, 5.2); }
    else if (cmd === 'left') { cc.yawT -= 0.6; cc.idle = 0; }
    else if (cmd === 'right') { cc.yawT += 0.6; cc.idle = 0; }
    else if (cmd === 'in') { cc.distT = clamp(cc.distT * 0.85, 2.0, 6.5); cc.idle = 0; }
    else if (cmd === 'out') { cc.distT = clamp(cc.distT * 1.15, 2.0, 6.5); cc.idle = 0; }
  }
  enterCreator(look) {
    this.mode = 'creator';
    if (this.creatorModel) this.creatorScene.remove(this.creatorModel.root);
    this.creatorModel = new CharacterModel(look);
    this.creatorModel.root.position.set(0, 0, 0);
    this.creatorScene.add(this.creatorModel.root);
    Object.assign(this.cc, { yaw: 0.35, yawT: 0.35, vel: 0, dist: 5.2, distT: 5.2, focus: 0, focusT: 0, idle: 0 });
    this.applyPixelRatio();
  }
  exitCreator() { this.mode = 'menu'; this.applyPixelRatio(); }

  // ---------------- oyun durumu ----------------
  freshState(name, look) {
    return {
      name, look: { ...look }, money: 1500, bank: 0, respect: 0, storyIndex: 0, completed: [], day: 1, time: 9.5,
      pos: null, hp: 100, armor: 0, weapons: { fists: {}, knife: {}, pistol: { mag: 15, ammo: 45 } }, weapon: 'pistol',
      owned: { [`top:${look.top}`]: [look.topColor], [`pants:${look.pants}`]: [look.pantsColor], [`shoes:${look.shoes}`]: [look.shoesColor] },
      goods: {}, goodsCost: {}, capacity: 20, businesses: [], territories: {}, gangRel: {}, gangKills: {}, ownedCars: [], carUpgrade: false,
      tulips: [], looted: {}, robbed: {}, unlockedGoldJacket: false, prices: rollPrices(1),
      ...lifeStateDefaults(),
      stats: { kills: 0, deaths: 0, busted: 0, copsKilled: 0, robberies: 0, driveDist: 0, runTime: 0, playTime: 0, strength: 0, stamina: 0 },
    };
  }

  newGame(name, look) {
    this.startWorld(this.freshState(name, look));
    const sh = this.map.nearestOfType('safehouse', -300, -60);
    const p = this.player;
    // Cezaevi çıkışı: güvenli evin önünde başla
    p.pos.set(sh.door.x, 0, sh.door.z + sh.door.nz * 3);
    p.heading = sh.door.nz > 0 ? 0 : Math.PI; p.camYaw = p.heading + Math.PI;
    this.ui.bigMessage('İSTANBUL', `${name} yedi yıl sonra özgür...`, 'gold', 4);
    setTimeout(() => this.ui.notify('İpucu: ESC menü · M harita · J görev defteri · Tab istatistik · E etkileşim · F araca bin', 'info'), 4500);
    // başlangıç aracı
    const v = this.vehicles.spawnParked(p.pos.x, p.pos.z);
    void v;
  }

  startWorld(state) {
    this.state = state;
    this.ui.closeAll();
    // temizlik
    if (this.player && this.player.inInterior) this.interiors.exit();
    this.vehicles.clear(); this.npcs.clear(); this.pickups.clearDynamic();
    for (const t of this.pickups.tulips) this.pickups.remove(t);
    this.pickups.tulips = [];
    this.combat.reset();
    this.wanted.reset();
    this.missions.cleanup();
    if (this.social) this.social.reset();
    if (this.player) this.scene.remove(this.player.model.root);
    this.player = new Player(this, state.look);
    this.scene.add(this.player.model.root);
    try { this.interiors.warmPlayer(); } catch (e) { console.error(e); } // [YP] oyuncu gövdesi iç mekân ışığında
    const p = this.player;
    p.hp = state.hp; p.armor = state.armor;
    for (const [id, w] of Object.entries(state.weapons)) {
      if (!WEAPONS[id]) continue;
      if (WEAPONS[id].type === 'melee') p.giveWeapon(id);
      else { p.weapons[id] = { mag: w.mag || 0, ammo: w.ammo || 0 }; }
    }
    p.setWeapon(p.weapons[state.weapon] ? state.weapon : 'fists');
    this.env.time = state.time; this.env.day = state.day;
    this.pickups.placeTulips(state.tulips);
    // sahip olunan araçlar
    const cap = garageCapacity(state);
    state.ownedCars.forEach((c, i) => { if (i < cap) this.spawnOwnedCar(i, false); });
    (state.luxury || []).forEach((e, i) => this.spawnLuxury(e, i, true));
    // askerî üs: park hâlinde tank, cip ve kamyonlar
    // [araçlar] askerî üs (tank, zırhlı, kamyon, taarruz helikopteri), havalimanı jeti, marina tekneleri
    spawnWorldVehicles(this);
    if (this.villa) this.villa.spawn(); // [villa] galeri araçları, helikopterler, korumalar
    this.mooredBoats = spawnMooredFleet(this); // [deniz] marina ve liman iskelesinde bağlı, binilebilir yat/tekneler
    for (let i = 0; i < 4; i++) { this.vehicles.spawnTraffic(p.pos.x, p.pos.z); }
    this.mode = 'playing';
    this.applyPixelRatio();
    this.ui.showHUD(true);
    this.requestLock();
    audio.stopMusic();
    this.setGps(null);
    this.waypoint = null;
    this.autoT = 0; this.pendingAutosave = null; this._wasSafe = true; // doğuşta güvenli ev girişi sayılmasın
  }

  serialize() {
    const s = this.state, p = this.player;
    s.hp = Math.max(30, p.hp); s.armor = p.armor;
    s.weapons = {};
    for (const [id, w] of Object.entries(p.weapons)) s.weapons[id] = { mag: isFinite(w.mag) ? w.mag : 0, ammo: isFinite(w.ammo) ? w.ammo : 0 };
    s.weapon = p.weapon;
    s.time = this.env.time; s.day = this.env.day;
    if (p.inInterior) { const d = p.inInterior.door; s.pos = { x: d.x, z: d.z + (d.building.door ? d.building.door.nz : 1) * 0.6, y: 0 }; }
    else if (p.vehicle) s.pos = { x: p.vehicle.pos.x, z: p.vehicle.pos.z, y: 0 };
    else s.pos = { x: p.pos.x, z: p.pos.z, y: Math.max(0, p.pos.y) };
    s.heading = p.heading;
    return JSON.parse(JSON.stringify(s));
  }
  async saveGame(slot, opts = {}) {
    const ok = await writeSave(slot, this.serialize());
    this.lastSaveAt = performance.now();
    if (slot === 'auto') this.autoT = 0;
    if (!opts.silentUi) this.ui.saveIndicator(ok === false);
    return ok;
  }
  // Otomatik kayıt isteği (görev bitişi, güvenli ev, zamanlayıcı). Uygun değilse (aranıyor, görevde,
  // ölü) bekletilir ve ilk uygun anda alınır.
  autosave(reason = 'mission') { this.pendingAutosave = reason; this.tryAutosave(); }
  canAutosave() {
    const p = this.player;
    if (this.mode !== 'playing' || !this.state || !p || p.dead) return false;
    if (this.wanted && this.wanted.level > 0) return false;
    if (this.pendingAutosave === 'timer' && ((this.missions && this.missions.active) || (this.career && this.career.job))) return false;
    if (this.ui.blocking() && this.pendingAutosave === 'timer') return false;
    return true;
  }
  tryAutosave() {
    if (!this.pendingAutosave || !this.canAutosave()) return false;
    this.pendingAutosave = null;
    this.saveGame('auto');
    return true;
  }
  autosaveTick(dt) {
    const p = this.player;
    this.autoT += dt;
    const ii = p.inInterior;
    const safe = !!(ii && (ii.type === 'safehouse' || ii.type === 'konak' || (ii.building && ii.building.ownedProp)));
    if (safe && !this._wasSafe) this.pendingAutosave = 'safehouse';
    this._wasSafe = safe;
    if (this.autoT >= 120 && !this.pendingAutosave) this.pendingAutosave = 'timer';
    if (this.pendingAutosave) { this._autoTry = (this._autoTry || 0) - dt; if (this._autoTry <= 0) { this._autoTry = 1; this.tryAutosave(); } }
  }
  async loadGame(slot) {
    if (slot === 'latest') { const l = await latestSave(); if (!l) { this.ui.notify('Kayıt bulunamadı', 'warn'); return; } slot = l.slot; }
    const r = await readSave(slot);
    if (!r) { this.ui.notify('Kayıt bulunamadı', 'warn'); return; }
    const s = { ...this.freshState(r.data.name, r.data.look), ...r.data };
    s.stats = { ...this.freshState('', r.data.look).stats, ...(r.data.stats || {}) };
    if (!s.prices) s.prices = rollPrices(s.day);
    ensureLifeState(s);
    this.startWorld(s);
    this.missions.syncStoryIndex(); // hikâyeye eklenen görevler için eski kayıt uyumu
    const p = this.player;
    if (s.pos) { p.pos.set(s.pos.x, s.pos.y || 0, s.pos.z); p.heading = s.heading || 0; p.camYaw = p.heading; }
    this.ui.notify('Oyun yüklendi', 'good');
  }
  sleepAndSave() {
    this.ui.overlayEl.innerHTML = '<h1>Zzz...</h1><p>8 saat uyudun. Oyun kaydedildi.</p>';
    this.ui.overlayEl.className = 'overlay show dark';
    const before = this.env.day;
    this.env.time += 8;
    if (this.env.time >= 24) { this.env.time -= 24; this.env.day++; }
    if (this.env.day !== before) this.onNewDay(this.env.day);
    this.player.hp = this.player.maxHp;
    this.saveGame('auto', { silentUi: true });
    this.saveGame('1');
    setTimeout(() => { this.ui.overlayEl.className = 'overlay hidden'; }, 2200);
  }

  // ---------------- menü / duraklatma ----------------
  pause() {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.toggleT = performance.now();
    this.ui.showClickToResume(false);
    this.input.unlock();
    audio.setEngine(false); audio.setSiren(0);
    // simülasyon donar; sahne bir kez çizilip önbelleğe alınır (döngü 'paused' modunda yalnızca needsFrame ile çizer)
    this.needsFrame = true;
    this.render();
    this.needsFrame = false;
    this.ui.pauseMenu();
  }
  // Devam: fare kilidi reddedilse bile simülasyon sürer; kilit için "tıkla" ipucu gösterilir
  resume() {
    if (this.mode !== 'paused') return;
    this.mode = 'playing';
    this.toggleT = performance.now();
    this.last = performance.now();
    this.input.enabled = true;
    this.input.keys.clear();
    this.requestLock();
  }
  // İşaretçi kilidi iste (tekrarlanan istekleri birleştir; ret -> "Devam etmek için tıkla")
  requestLock() {
    const c = this.renderer && this.renderer.domElement;
    if (!c) return;
    if (document.pointerLockElement === c) { this.ui.showClickToResume(false); return; }
    if (this._lockPending && performance.now() - this._lockPending < 1500) return;
    this._lockPending = performance.now();
    const done = (ok) => {
      this._lockPending = 0;
      const locked = ok && document.pointerLockElement === c;
      this.ui.showClickToResume(!locked && this.mode === 'playing' && !this.ui.blocking());
    };
    let pr = null;
    try { pr = c.requestPointerLock(); } catch (e) { pr = null; }
    if (pr && pr.then) pr.then(() => done(true), () => done(false));
    else setTimeout(() => done(document.pointerLockElement === c), 350);
  }
  toMainMenu() {
    this.ui.closeAll();
    if (this.player.inInterior) this.interiors.exit();
    this.mode = 'menu';
    this.applyPixelRatio();
    this.ui.showHUD(false);
    this.vehicles.clear(); this.npcs.clear();
    this.missions.cleanup();
    this.player.model.root.visible = false;
    audio.setEngine(false); audio.setSiren(0);
    audio.startMusic('menu');
    this.ui.mainMenu();
  }
  async quit() {
    // "Masaüstüne çık": önce otomatik kayıt, sonra çık
    try { await this.saveOnQuit(); } catch (e) { console.error(e); }
    if (window.desktop) (window.desktop.quitReady || window.desktop.quit)();
    else { this.ui.notify('İlerlemen kaydedildi. Tarayıcı sürümünde sekmeyi kapatarak çıkabilirsin.', 'info'); }
  }

  applySettings(live) {
    const s = this.settings;
    storeSettings(s);
    audio.volume = { master: s.volMaster, sfx: s.volSfx, music: s.volMusic };
    audio.applyVolume();
    if (this.camera) { this.camera.far = s.drawDistance + 3000; this.camera.updateProjectionMatrix(); }
    if (this.env) this.env.farBase = s.drawDistance;
    if (this.bloom) this.bloom.enabled = s.bloom && s.quality !== 'low';
    if (this.postfx && this.postfx.ao) this.postfx.ao.enabled = this.tier().ao && s.ao !== false && !this.perf.aoCut;
    if (this.composer && this._bloomTier !== this.tier().bloomRes) { this._bloomTier = this.tier().bloomRes; this.composer.setSize(innerWidth, innerHeight); }
    if (!s.dynamicRes) this.perf.scale = clamp(s.renderScale || 1, 0.5, 1);
    else this.perf.scale = Math.min(this.perf.scale, clamp(s.renderScale || 1, 0.5, 1));
    this.applyPixelRatio();
    if (window.desktop && live !== undefined) window.desktop.setFullscreen(!!s.fullscreen);
    if (window.desktop && window.desktop.setPrefs) window.desktop.setPrefs({ vsync: s.vsync !== false, gpu: s.gpu || 'high' });
    if (this.player) applyExtendedSettings(this);
    this.needsFrame = true;
  }

  onResize() {
    this.renderer.setSize(innerWidth, innerHeight);
    this.composer.setSize(innerWidth, innerHeight);
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
    this.creatorCam.aspect = innerWidth / innerHeight; this.frameCreatorCam();
    this.needsFrame = true;
  }

  onKey(e) {
    if (e.code === 'Escape') {
      if (this.mode === 'playing') {
        if (this.ui.blocking()) { if (this.ui.topClosable()) this.ui.closeModal(); }
        else if (performance.now() - this.toggleT > 300) this.pause();
      } else if (this.mode === 'paused') {
        // ESC hem kilidi bırakıp (pointerlockchange -> pause) hem de buraya ulaşabilir: çift geçişi engelle
        if (performance.now() - this.toggleT < 300) return;
        this.ui.closeModal();
      } else if (this.mode === 'menu' && this.ui.modalStack.length > 1) this.ui.closeModal();
      return;
    }
    if (this.mode !== 'playing') return;
    if (e.code === 'KeyM' && !e.repeat) {
      if (this.ui.modalStack.length && this.ui.modalStack[this.ui.modalStack.length - 1].wrap.querySelector('.mapscreen, .bigmap')) this.ui.closeModal(); // [hikâye] yeni harita
      else if (!this.ui.blocking()) this.ui.mapScreen();
    }
    if (e.code === 'Tab' && !this.ui.blocking()) this.ui.statsScreen();
    if (e.code === 'F5') { if (this.wanted.level > 0) this.ui.notify('Aranırken kayıt alınamaz!', 'warn'); else { this.saveGame('auto'); this.ui.notify('Hızlı kayıt alındı', 'good'); } }
    if (e.code === 'F9') this.loadGame('auto');
  }

  // ---------------- sahne yönetimi ----------------
  activeScene() { return this.active; }
  setActiveScene(s) {
    this.active = s;
    this.renderPass.scene = s;
    if (this.postfx.ao) this.postfx.ao.scene = s;
    this.particles.setScene(s);
    this.combat.attach(s);
  }
  allActors() { return this.npcs.list.length ? [this.player, ...this.npcs.list] : [this.player]; }
  cameraShake(k) { this.player.camShake = Math.max(this.player.camShake, k); }

  setGps(x, z) {
    if (x === null || x === undefined) { this.gpsTarget = null; this.gpsPath = null; return; }
    this.gpsTarget = { x, z };
    this.updateGps(true);
  }
  setWaypoint(x, z) {
    if (x === null || x === undefined) { this.waypoint = null; if (!this.missions.active) this.setGps(null); return; }
    this.waypoint = { x, z };
    this.setGps(x, z);
  }
  updateGps(force) {
    if (!this.gpsTarget) return;
    this.gpsT = (this.gpsT || 0) - this.dt;
    if (!force && this.gpsT > 0) return;
    this.gpsT = 1.5;
    const p = this.player.pos;
    const path = this.map.path(p.x, p.z, this.gpsTarget.x, this.gpsTarget.z);
    // ilk düğüm arkada kaldıysa atla
    if (path.length > 1) {
      const a = path[0], b = path[1];
      const along = (p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z);
      if (along > 0) path.shift();
    }
    path.push({ x: this.gpsTarget.x, z: this.gpsTarget.z });
    this.gpsPath = path;
    if (this.waypoint && Math.hypot(p.x - this.waypoint.x, p.z - this.waypoint.z) < 15) { this.ui.notify('Hedefe vardın', 'good'); this.setWaypoint(null); }
  }

  // ---------------- araçlar ----------------
  enterVehicle(v, instant) {
    const p = this.player;
    if (v.ai && !v.ai.empty && !v.parked && v.ai.mode !== 'race') {
      // araç gaspı: sürücüyü indir
      const f = v.fwd;
      const dn = this.npcs.add(v.type === 'police' || v.type === 'swat' ? 'police' : 'civilian', v.pos.x + f.z * 2, v.pos.z - f.x * 2);
      if (dn.faction === 'police') { dn.state = 'attack'; dn.target = p; this.wanted.crime('assault_police'); }
      else { dn.hearThreat(p, 2); this.ui.bark(dn, ['Arabam! Polis!', 'Ne yapıyorsun be!', 'İmdat, hırsız!'][Math.floor(Math.random() * 3)]); }
      this.wanted.crime('carjack', v.pos);
    } else if (v.parked && !v.owned && !v.mission && !instant) {
      if (Math.random() < 0.4) { this.audio.tone({ freq: 900, dur: 0.3, type: 'square', gain: 0.1, x: v.pos.x, z: v.pos.z }); this.wanted.crime('carjack', v.pos); }
    }
    v.ai = null; v.parked = false;
    v.driver = p;
    p.vehicle = v;
    p.lastVehicle = v;
    p.crouch = false;
    p.carCamIdle = 2;
    p.camYaw = v.heading;
    if (!v.owned && v.type !== 'police' && !instant) this.ui.notify(v.def.name, 'info');
  }
  onPlayerExitVehicle(v) {
    audio.setEngine(false);
    void v;
  }
  spawnOwnedCar(i, atDoor) {
    const c = this.state.ownedCars[i];
    if (!c) return;
    let x, z, h = 0;
    const p = this.player;
    const ref = atDoor && p.inInterior ? p.inInterior.door : atDoor ? { x: p.pos.x, z: p.pos.z } : (this.map.nearestOfType('safehouse', -300, -60) || {}).door;
    const n = this.map.nearestNode(ref.x, ref.z);
    const e = n.edges[0];
    const o = this.map.other(e, n);
    const dx = o.x - n.x, dz = o.z - n.z, l = Math.hypot(dx, dz);
    const t = 14 + i * 7;
    x = n.x + (dx / l) * t + (-dz / l) * (e.width / 2 - 1.2); z = n.z + (dz / l) * t + (dx / l) * (e.width / 2 - 1.2);
    h = Math.atan2(dx, dz);
    const v = this.vehicles.add(c.type, x, z, h, c.color);
    v.owned = true; c.vid = v.id;
    return v;
  }

  // Lüks araç teslimatı: tekne/yat suya, helikopter yanına, uçak havalimanına
  spawnLuxury(entry, i, atHome) {
    const kind = { speedboat: 'surat', yacht: 'yat', helicopter: 'helikopter', plane: 'ucak' }[entry.type];
    if (!kind) return null;
    const p = this.player;
    let ref = { x: p.pos.x, z: p.pos.z };
    if (atHome) { const sh = this.map.nearestOfType('safehouse', -300, -60); if (sh) ref = { x: sh.door.x, z: sh.door.z }; }
    let v = null;
    if (kind === 'surat' || kind === 'yat') {
      const marina = MAPDATA.MARINA;
      const base = marina && atHome ? { x: (marina.x0 + marina.x1) / 2, z: (marina.z0 + marina.z1) / 2 } : ref;
      const w = nearestWaterSpot(base.x + i * 12, base.z, 8);
      if (w) v = this.boats.add(kind, w.x, w.z, w.heading || 0, entry.color);
    } else if (kind === 'ucak') {
      const ap = MAPDATA.AIRPORT;
      if (ap && ap.runway) v = this.aircraft.add(kind, ap.runway.x0 + 20 + i * 4, ap.runway.z, ap.runway.heading || Math.PI / 2, entry.color);
      else { const n = this.map.nearestNode(ref.x, ref.z); v = this.aircraft.add(kind, n.x, n.z, 0, entry.color); }
    } else {
      const n = this.map.nearestNode(ref.x + 8, ref.z + 8);
      v = this.aircraft.add(kind, n.x + 4, n.z + 4, 0, entry.color);
    }
    if (v) { v.owned = true; if (!atHome) this.ui.notify(`${entry.name || 'Aracın'} teslim edildi — haritada mavi işaret`, 'good'); }
    return v;
  }

  // ---------------- çeteler ----------------
  gangHostile(gang) {
    if (!gang || gang === 'family' || gang === 'trader') return false;
    if (this.state.territories[gang]) return false;
    return (this.state.gangRel[gang] || 0) < -10;
  }
  angerGang(gang) {
    if (!gang || gang === 'family') return;
    this.state.gangRel[gang] = Math.min((this.state.gangRel[gang] || 0), 0) - 30;
  }
  onGangKill(n) {
    const s = this.state, gid = n.gang;
    if (!GANGS[gid] || s.territories[gid]) return;
    s.gangKills[gid] = (s.gangKills[gid] || 0) + 1;
    s.respect += 3;
    const k = s.gangKills[gid];
    if (k === 1) this.ui.notify(`${GANGS[gid].name} ile savaş başladı! Bölgeyi almak için 15 üyelerini indir.`, 'warn');
    else if (k % 5 === 0 && k < 15) this.ui.notify(`${GANGS[gid].name}: ${k}/15`, 'info');
    if (k >= 15) {
      s.territories[gid] = true;
      s.respect += 200;
      this.ui.bigMessage('BÖLGE ELE GEÇİRİLDİ', `${GANGS[gid].name} bölgesi artık senin · Günlük +₺5.000`, 'gold', 4);
      this.audio.success();
      for (const o of this.npcs.list) if (o.gang === gid && !o.dead) { o.state = 'flee'; o.fleeT = 20; o.faction = 'civilian'; }
    }
  }

  onNewDay(day) {
    const s = this.state;
    if (!s) return;
    s.day = day;
    s.prices = rollPrices(day);
    let income = 0;
    for (const id of s.businesses) { const b = BUSINESSES.find((x) => x.id === id); if (b) income += b.income; }
    income += Object.keys(s.territories).filter((k) => s.territories[k]).length * 5000;
    const interest = Math.min(50000, Math.floor(s.bank * 0.01));
    s.bank += interest;
    s.money += income;
    for (const k of Object.keys(s.gangRel)) s.gangRel[k] = Math.min(0, s.gangRel[k] + 10);
    if (income || interest) this.ui.notify(`Yeni gün! İşletme geliri ${formatMoney(income)} · Faiz ${formatMoney(interest)}`, 'money');
    else this.ui.notify(`${day}. gün başladı. Karaborsa fiyatları değişti.`, 'info');
  }
  collectIncome() { this.ui.notify('Hasılat her sabah otomatik olarak nakit hesabına geçer.', 'info'); }

  // ---------------- ölüm / tutuklanma ----------------
  onPlayerDeath() {
    if (this.mode !== 'playing') return;
    const s = this.state;
    s.stats.deaths++;
    this.missions.onPlayerDown();
    audio.setEngine(false);
    if (this.player.vehicle) this.vehicles.ejectDriver(this.player.vehicle);
    this.mode = 'dead';
    this.input.unlock();
    const lost = Math.floor(s.money * 0.25);
    const fee = Math.min(s.money - lost, 1000);
    this.ui.wasted('ÖLDÜN', `Hastane masrafı ${formatMoney(fee)} · Düşürülen para ${formatMoney(lost)}`, () => {
      s.money = Math.max(0, s.money - lost - fee);
      this.respawnAt('hospital');
    });
    setTimeout(() => audio.fail(), 300);
  }
  onBusted() {
    if (this.mode !== 'playing') return;
    const s = this.state;
    s.stats.busted++;
    this.missions.onPlayerDown();
    if (this.player.vehicle) this.vehicles.ejectDriver(this.player.vehicle);
    this.mode = 'dead';
    this.input.unlock();
    const fine = Math.floor(s.money * 0.2) + this.wanted.level * 500;
    this.player.handsUp = true;
    this.ui.wasted('TUTUKLANDIN', `Ceza ${formatMoney(Math.min(fine, s.money))} · Silahlarına ve kaçak mallara el konuldu`, () => {
      s.money = Math.max(0, s.money - fine);
      const keep = {};
      for (const [id, w] of Object.entries(this.player.weapons)) if (WEAPONS[id].type === 'melee') keep[id] = w;
      this.player.weapons = keep;
      this.player.setWeapon('fists');
      s.goods = {}; s.goodsCost = {};
      this.respawnAt('police');
    });
  }
  respawnAt(type) {
    const p = this.player;
    const b = this.map.nearestOfType(type, p.pos.x, p.pos.z);
    if (p.inInterior) this.interiors.exit();
    this.wanted.reset();
    this.npcs.calmPolice();
    for (const n of this.npcs.list.slice()) if (!n.mission) this.npcs.remove(n);
    p.dead = false; p.hp = p.maxHp; p.armor = 0; p.vy = 0; p.handsUp = false; p.swimming = false;
    p.model.deadT = 0;
    if (b) { p.pos.set(b.door.x, 0, b.door.z + b.door.nz * 2.5); p.heading = b.door.nz > 0 ? 0 : Math.PI; p.camYaw = p.heading; }
    p.camInit = false;
    this.env.time += 4;
    this.mode = 'playing';
    this.requestLock();
    this.ui.notify(type === 'hospital' ? 'Hastaneden taburcu oldun' : 'Karakoldan serbest bırakıldın', 'info');
  }

  // ---------------- etkileşim ----------------
  findInteraction() {
    const p = this.player;
    if (p.vehicle || p.dead) return null;
    if (this.missions.pendingPrompt) return this.missions.pendingPrompt;
    const sp = this.social && this.social.prompt();
    if (sp) return sp;
    let best = null, bd = 1e9;
    if (p.inInterior) {
      for (const it of p.inInterior.interact) {
        if (it.cond && !it.cond()) continue;
        const d = Math.hypot(p.pos.x - it.x, p.pos.z - it.z);
        if (d < it.r && d < bd) { bd = d; best = it; }
      }
      return best;
    }
    for (const it of this.worldInteract) {
      const d = Math.hypot(p.pos.x - it.x, p.pos.z - it.z);
      if (d < it.r && Math.abs(p.pos.y - (it.y || 0)) < 1.5 && d < bd) { bd = d; best = it; }
    }
    if (best) return best;
    if (p.pos.y < 1) {
      for (const d of this.city.doors) {
        const dd = Math.abs(p.pos.x - d.x) + Math.abs(p.pos.z - d.z);
        if (dd < 2.2 && dd < bd) { bd = dd; best = d; }
      }
      if (best) {
        const door = best;
        return { label: `Gir: ${placeName(door.building.type, door.building)}`, action: () => this.interiors.enter(door) };
      }
    }
    const cl = this.cityLife && this.cityLife.prompt(); // [şehir] kafede garson
    if (cl) return cl;
    const seat = this.seating && this.seating.prompt(); // [dünya] bankta otur / kalk
    if (seat) return seat;
    const cat = this.animals.nearestPet(p.pos.x, p.pos.z, 1.8);
    if (cat) return { label: cat.dog ? 'Köpeği sev' : 'Kediyi sev', action: () => { this.animals.pet(cat); if (p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + 5); this.state.stats.cats = (this.state.stats.cats || 0) + 1; if (this.state.stats.cats === 10) this.ui.notify('Başarım: Kedi Dostu! İstanbul kedileri seni seviyor.', 'gold'); } };
    return null;
  }

  // ---------------- döngü ----------------
  loop() {
    requestAnimationFrame(this._loop);
    const now = performance.now();
    // FPS sınırlayıcı (0 = kapalı / VSync)
    const cap = this.settings.fpsCap | 0;
    if (cap > 0) {
      const iv = 1000 / cap;
      if (now - this.lastFrameT < iv - 1.5) return;
      this.lastFrameT = now - this.lastFrameT > iv * 2 ? now : this.lastFrameT + iv;
    }
    const raw = (now - this.last) / 1000;
    this.last = now;
    const dt = Math.min(raw, 0.05);
    this.dt = dt;
    this.fpsAcc += raw; this.fpsN++;
    if (this.fpsAcc > 0.5) { this.fps = Math.round(this.fpsN / this.fpsAcc); this.fpsAcc = 0; this.fpsN = 0; }
    const t = now / 1000;
    let drew = false;
    try {
      const mode = this.mode;
      if (mode === 'menu') {
        this.updateMenu(dt, t);
        // arka plan uçuşu: düşük çözünürlük + 30 FPS sınırı; opak bir ekran (jenerik) varken hiç çizme
        if (now - this.lastMenuRender >= 1000 / MENU_FPS - 2 && !this.ui.coversScene()) { this.lastMenuRender = now; this.render(); drew = true; }
      } else if (mode === 'creator') {
        this.updateCreator(dt);
        this.renderer.render(this.creatorScene, this.creatorCam);
      } else if (mode === 'playing' || mode === 'dead') {
        // [donma] güncelleme hata verse de çizim sürsün (önceden hata her karede çizimi atlıyor, ekran donuyordu)
        try { this.updateGame(dt, t); } catch (err) { this.frameErr = (this.frameErr || 0) + 1; if (this.frameErr < 4 || this.frameErr % 600 === 0) console.error(err); }
        // tam ekran opak arayüz (harita) varken 3B sahneyi çizmeye gerek yok
        if (!this.ui.coversScene() || this.needsFrame) { this.render(); drew = true; }
      } else if (mode === 'paused') {
        // donmuş kare: yalnızca ayar değişince / yeniden boyutlanınca tek kare çiz
        if (this.needsFrame) { this.render(); drew = true; this.ui.capturePauseBackdrop(); }
      }
      this.ui.menuTick(dt);
    } catch (err) {
      console.error(err);
    }
    if (drew) this.needsFrame = false;
    // [hikâye] açılış profili: ilk karelerin süresi (gölgelendirici derleme sıçraması burada görünür)
    const BF = window.__boot && window.__boot.frames;
    if (BF && BF.length < 8 && drew) BF.push(Math.round(performance.now() - now));
    this.input.endFrame();
    // uyarlamalı çözünürlük: kare aralığı + bu karenin CPU iş süresi
    if (this.mode === 'playing') { this.perf.sample(raw * 1000, performance.now() - now); this.perf.update(dt); }
  }

  render() {
    if (this.mode === 'creator') return;
    const target = this._desat ? 0.08 : 1;
    this.deathSat += (target - this.deathSat) * Math.min(1, this.dt * 3 || 0.1);
    this.postfx.update(this.env, this.dt);
    this.grade.uniforms.uSat.value *= this.deathSat;
    // gölge haritası her N karede bir (statik geometri için fark edilmez, dinamikler 1-2 kare gecikir)
    const sm = this.renderer.shadowMap;
    if (sm.enabled) {
      let every = this.mode === 'playing' || this.mode === 'dead' ? this.tier().shadowEvery : 1;
      // [dünya/ışık] hızlı sürüşte araç/oyuncu gölgesi 1-2 kare geride kalıp yolda "titreyen leke" gibi
      // görünüyordu: oyuncu aracı hızlıyken gölge haritası her karede (düşük kademede 2 karede bir) yenilenir.
      const pv = this.player && this.player.vehicle;
      if (pv && Math.hypot(pv.vx || 0, pv.vz || 0) > 8) every = Math.min(every, this.tier().shadowEvery >= 3 ? 2 : 1);
      if (++this.shadowFrame >= every || this.needsFrame) { this.shadowFrame = 0; sm.needsUpdate = true; }
    }
    this.composer.render();
  }

  updateMenu(dt, t) {
    // menü arka planı: İstanbul üzerinde sinematik uçuş
    menuTour(this.camera, t); // [A2] simge noktalarda yavaş kamera turu
    if (this.camera.fov !== 55) { this.camera.fov = 55; this.camera.updateProjectionMatrix(); }
    if (this.env.time < 17.8 || this.env.time > 19.5) this.env.time = 17.8;
    this.env.update(dt * 3, this.camera.position);
    this.uniforms.uNight.value = this.env.nightFactor;
    this.city.setNight(this.env.nightFactor);
    this.city.update(dt, t);
    this.nightLights.update(dt, this.camera.position); // [dünya/ışık]
    this.animals.update(dt);
    if (this.flag) this.flag.rotation.y = Math.sin(t * 2) * 0.15;
  }

  updateGame(dt, t) {
    const p = this.player, s = this.state;
    const input = this.input;
    const blocked = this.ui.blocking() || this.mode === 'dead';
    input.enabled = !blocked;
    if (blocked) { input.mouse.dx = input.mouse.dy = 0; input.mouse.left = input.mouse.right = false; input.mouse.leftPressed = false; }
    s.stats.playTime += dt;
    // etkileşim
    const it = !blocked ? this.findInteraction() : null;
    let promptKey = 'E', promptText = it ? it.label : null;
    if (!it && !p.vehicle && !p.inInterior && !blocked) {
      const v = this.vehicles.nearestEnterable(p.pos.x, p.pos.z, 2.5);
      if (v) { promptKey = 'F'; promptText = (v.ai && !v.ai.empty && !v.parked ? (v.speed > 1.2 && !(v.ai.jackStop > 0) ? 'Hareket halinde — önüne geç / silah doğrult: ' : 'Aracı gasp et: ') : 'Araca bin: ') + v.def.name; } // [kanun]
    }
    this.ui.prompt(promptText, promptKey); // yalnızca metin değişince DOM'a yazar
    if (it && input.hit('KeyE')) { audio.click(); it.action(); }
    if (input.hit('KeyF') && !p.dead) {
      if (p.vehicle) {
        const v = p.vehicle;
        if (Math.abs(v.fs) < 8) { this.vehicles.ejectDriver(v); v.controls.throttle = 0; v.controls.handbrake = true; }
      } else if (!p.inInterior) {
        const v = this.vehicles.nearestEnterable(p.pos.x, p.pos.z, 2.5);
        if (v && !this.law.carjack.tryEnter(v)) this.enterVehicle(v); // [kanun] hareket eden araca ışınlanma yok
      }
    }
    // oyuncu
    p.update(dt, input);
    if (this.seating) this.seating.update(dt, input); // [dünya]
    if (this.cityLife) this.cityLife.update(dt, input); // [şehir] iç mekân oturma/yatma, kafeler
    this.audio.listener.x = p.pos.x; this.audio.listener.z = p.pos.z;
    // dünya
    const inside = !!p.inInterior;
    this.env.update(dt, p.pos);
    this.uniforms.uNight.value = this.env.nightFactor;
    this.city.setNight(this.env.nightFactor);
    if (!inside) {
      this.city.update(dt, t);
      this.vehicles.update(dt);
      this.nightLights.update(dt, this.camera.position); // [dünya/ışık]
      this.traffic.update(dt);
      this.boats.update(dt);
      this.aircraft.update(dt);
      this.ships.update(dt);
      this.animals.update(dt);
      if (this.flag) this.flag.rotation.y = Math.sin(t * 2) * 0.15;
      this.updateGps(false);
    } else {
      if (p.inInterior.worldOff && this.villa) this.villa.worldTick(dt, t); // [V3] villa camlarından görünen dünya canlı kalır
      if (p.inInterior.update) p.inInterior.update(dt, t);
      p.inInterior.scene.traverse(this._spin);
    }
    this.npcs.update(dt);
    this.combat.update(dt);
    this.particles.update(dt);
    this.pickups.update(dt);
    this.wanted.update(dt);
    this.law.update(dt); // [kanun]
    this.missions.update(dt);
    this.social.update(dt);
    if (this.villa) this.villa.update(dt); // [villa]
    // yakalanırsa kaçak mallar
    if (this.wanted.level > 0 && goodsCount(s) > 0 && !this._goodsWarn) { this._goodsWarn = true; this.ui.notify('Dikkat: Üzerinde kaçak mal var. Yakalanırsan el konur!', 'warn'); }
    if (this.wanted.level === 0) this._goodsWarn = false;
    this.life.update(dt);
    this.ui.update(dt);
    this.autosaveTick(dt);
    // iç mekânda ses
    if (!p.vehicle) audio.setEngine(false);
    s.money = Math.max(0, Math.floor(s.money));
    void clamp; void districtAt; void LANDMARKS;
  }
}

const game = new Game();
window.game = game;
game.init().catch((e) => {
  console.error(e);
  const l = document.getElementById('loadText');
  if (l) l.textContent = 'Hata: ' + e.message;
});
