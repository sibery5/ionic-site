// NPC'ler: siviller, polisler, özel harekât, askerler, çete üyeleri, patronlar, dükkâncılar ve yapay zekâları.
// Savaş YZ'si: tepki gecikmesi, siper arama (bina köşeleri / araçlar), kuşatma, baskılama, mesafe/harekete göre isabet,
// atış slotları (aynı anda oyuncuya isabetli ateş eden NPC sayısı sınırlı). Siviller: günlük rutinler, kaçma/sinme, laf atma.
// Kalabalık LOD: uzak NPC'ler daha seyrek güncellenir, 60 m ötesinde animasyon atlanır.
import { ykLift, groundY } from '../world/ground.js'; // [YK]
import * as THREE from 'three';
import { outfit, equipKit } from '../game/body.js';
import { Actor } from './actor.js';
import { randomLook } from './character.js';
import { RNG, angleDiff, clamp, dampAngle, rng } from '../core/util.js';
import { districtAt, isLand, WATER_Y, districtDensity } from '../world/map.js';
import { GANGS, rankOf } from '../game/economy.js';
import { WEAPONS } from '../game/weapons.js';
import { audio } from '../core/audio.js';
import { pedImpact, updateFlights } from './carhit.js'; // [hareket]
import { N_FREE, N_LOW, N_BLOCK } from '../world/navgrid.js';
import { actorVsVehicle } from './vehicle_physics.js';

const lookRng = new RNG(777);
// [B1 performans] Sokak NPC'si görünüm havuzu: her yeni rastgele görünüm yeni gövde geometrisi (3 LOD) ve 512² yüz
// dokusu kurar (70-145 ms takılma, sınırsız doku belleği). Semt/çete başına sınırlı sayıda görünüm üretilir, sonra
// havuzdan yeniden kullanılır (karakter önbellekleri isabet eder). Toplam ~55 görünüm x 3 LOD < geometri LRU (180).
const LOOK_POOL = new Map();
function pooledLook(kind, gang, district) {
  const key = kind + '|' + (gang || district || '-'), max = kind === 'gang' ? 3 : 5;
  let L = LOOK_POOL.get(key);
  if (!L) LOOK_POOL.set(key, (L = []));
  if (L.length < max) { const look = randomLook(lookRng, kind, gang || null, district); L.push(look); return { ...look }; }
  return { ...L[Math.floor(Math.random() * L.length)] };
}
const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const probe = new THREE.Vector3();
const coverBoxes = [];
const coverCand = [];

const CIV_NAMES = ['Ahmet', 'Mehmet', 'Ayşe', 'Fatma', 'Mustafa', 'Zeynep', 'Emre', 'Elif', 'Hasan', 'Hüseyin', 'Selin', 'Burak', 'Deniz', 'Cem', 'Merve', 'Kemal', 'Leyla', 'Okan', 'Canan', 'Yusuf'];

// Zorluk: NPC isabet çarpanı
export const DIFFICULTY = { easy: 0.6, normal: 1, hard: 1.35 };
// Taban isabet olasılığı (yakın mesafe, duran hedef)
const SKILL = { police: 0.15, swat: 0.26, soldier: 0.3, gang: 0.18, boss: 0.26, civilian: 0.12, resident: 0.1, shopkeeper: 0.14 };
// Tepki süresi (hedefi görünce ilk atışa kadar)
const REACT = { police: [0.6, 1.1], swat: [0.35, 0.7], soldier: [0.3, 0.6], gang: [0.5, 1.2], boss: [0.4, 0.8], civilian: [0.8, 1.6] };
// Siper kullanma eğilimi
const COVER_K = { police: 0.55, swat: 0.75, soldier: 0.8, gang: 0.35, boss: 0.3 };

export const BARKS = {
  ambient: ['Bu trafik bitmez ya!', 'Vapuru yine kaçırdım...', 'Martı simidimi kaptı be!', 'Kira yine artmış, bu maaş nasıl yetişsin?', 'Abi saat kaç?', 'Akşama balık mı yapsak?', 'Şu yokuş beni bitirecek.', 'Çay demlenmiştir şimdi.', 'Kardeşim yolu kapatma!', 'Yağmur yağacak, kokusu geliyor.', 'Yine mi zam gelmiş ekmeğe?'],
  chat: ['Duydun mu, Hüsnü\'nün oğlu evleniyormuş.', 'Ben sana demiştim, o iş olmaz!', 'Vallahi billahi doğru söylüyorum.', 'Hadi ya, şaka yapıyorsun!', 'Akşam bize gel, tavla atarız.', 'Bu mahalle eskiden böyle miydi be...'],
  gun: ['Abi silahı indir, korkutuyorsun!', 'Ne o elindeki? Aman!', 'Polis çağırayım mı?', 'Allah\'ım sen koru...'],
  wanted: ['Polis seni arıyor be adam!', 'Uzak dur benden!', 'Sirenleri duyuyor musun?', 'Haberlerde gördüm seni!'],
  suit: ['Hayırlı işler beyefendi.', 'Takım yakışmış abi.', 'Buyrun efendim, yol verelim.'],
  leather: ['Deri ceket, kara gözlük... Mahallenin yeni kabadayısı mı?', 'Kolay gelsin abi.'],
  track: ['Eşofmanla mı çıktın sokağa abi?', 'Sabah koşusu mu abi?'],
  respect: ['Bak bak, Reis\'in adamı bu!', 'Selamün aleyküm abi, bir emrin var mı?', 'Senin sayende mahalle rahatladı.', 'Abi, dükkânın önü sana emanet.'],
  night: ['Gece gece ne işin var burada?', 'Bu saatte sokak tekin değil.'],
  bump: ['Önüne baksana!', 'Hoop, dikkat!', 'Kör müsün kardeşim?'],
  flee: ['İmdat!', 'Kaçın!', 'Vuruyorlar!', 'Polis! Polis!', 'Anneciğim!'],
  cower: ['Ne olur vurma!', 'Benim çoluk çocuğum var!', 'Bir şey görmedim, yemin ederim!'],
  arrest: ['Dur! Polis!', 'Polis! Kıpırdama!', 'Eller yukarı!', 'Yere yat!', 'Ellerini göreyim!', 'Silahını bırak!'],
  cop: ['Ateş serbest!', 'Şüpheli silahlı!', 'Siper alın!', 'Teslim ol, etrafın sarıldı!', 'Teslim ol! Türk Polisinden kaçamazsın!', 'Silahını bırak!'],
  swat: ['Özel Harekat! Kıpırdama!', 'Yere yat! Yere yat!', 'Silahını bırak!', 'Hedef görüldü, ateş!'],
  backup: ['Merkez, destek istiyorum!', 'Ekip yaralandı, destek gönderin!', 'Ateş altındayız, takviye!'],
  flank: ['Sağdan çeviriyorum!', 'Arkasına dolaşın!', 'Ben soldan giriyorum!'],
  gang: ['Bu bizim mahallemiz!', 'Vurun şunu!', 'Hesabı ödeyeceksin!', 'Kaçamazsın!', 'Arkadan dolaşın!'],
  soldier: ['Temas! Ateş!', 'Hedef görüldü!', 'Mevzi al!', 'Bölgeyi tutun!'],
  ally: ['Arkandayım!', 'Bir tane de benden!', 'Dikkat et, solda!', 'Hallettim onu!'],
  friendly: ['Hey! Bizdeniz, dikkat et!', 'Abi bana sıkma!', 'Sakin ol, benim!'],
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];
// [savaş: taktik] silaha göre çatışma mesafesi [en yakın, ideal, etkili en uzak] (m)
export function engageRange(def, kind) {
  if (!def || def.type === 'melee') return [0, 1.5, 2];
  if (def.pellets) return [3, 9, 15];
  if (def.scope || def.range > 200) return [15, 38, 70];
  if (def.type === 'launcher') return [18, 35, 60];
  const rifle = def.range >= 140;
  const k = kind === 'soldier' || kind === 'swat' ? 1.1 : 1;
  return rifle ? [8, 28 * k, 45 * k] : def.range <= 70 ? [3, 12, 22] : [4, 16, 25];
}

// [donma] Tek bir karakterin hatası bütün oyunu dondurmasın: hata yakalanır, bir kez günlüğe yazılır; aynı karakter
// art arda hata verirse sahneden kaldırılır (her karede tekrarlanan hata çizimi durdurup ekranı donduruyordu).
const ERR_SEEN = new Set();
function safeUpdate(mgr, n, dt, full) {
  try { n.update(dt, full); n._errN = 0; }
  catch (err) {
    const k = String(err && err.message);
    if (!ERR_SEEN.has(k)) { ERR_SEEN.add(k); console.error('[npc] güncelleme hatası:', err); }
    if ((n._errN = (n._errN || 0) + 1) >= 3) { try { mgr.remove ? mgr.remove(n) : (n.dead = true); } catch (e) { n.dead = true; } }
  }
}
export function copLook(r = lookRng) { return randomLook(r, 'police'); }
// [karakter] üniformalar character.js'de: taktik/kamuflaj kıyafet + görünür kask ve çelik yelek (look.helmet / look.vest)
export function swatLook(r = lookRng) { return randomLook(r, 'swat'); }
export function soldierLook(r = lookRng) { return randomLook(r, 'soldier'); }
// [savaş] jandarma: daha koyu yeşil üniforma
export function jandarmaLook(r = lookRng) { return randomLook(r, 'jandarma'); }

// [savaş] teçhizat artık game/body.js'te (görünür yelek/kask, birim türüne göre). Eski API korunur.
export function equipGear(n, type) { equipKit(n, type); }

export class NPC extends Actor {
  constructor(game, kind, look, opts = {}) {
    super(game, look || (kind === 'swat' ? swatLook() : kind === 'soldier' ? soldierLook() : randomLook(lookRng, kind === 'gang' ? 'gang' : kind === 'police' ? 'police' : kind === 'boss' ? 'boss' : 'civilian')));
    this.kind = kind;
    this.faction = kind === 'police' || kind === 'swat' ? 'police' : kind === 'gang' || kind === 'boss' ? 'gang' : kind === 'soldier' ? 'military' : 'civilian';
    this.gang = opts.gang || null;
    this.state = opts.state || 'walk';
    this.baseState = opts.baseState || this.state;
    this.target = null;
    this.path = [];
    this.side = Math.random() < 0.5 ? 1 : -1;
    this.walkSpeed = 1.3 + Math.random() * 0.4;
    this.fleeT = 0;
    this.reactT = 0;
    this.thinkT = Math.random() * 0.5;
    this.skill = opts.skill || SKILL[kind] || 0.15;
    this.accuracy = 6; // tryFire saçılmasını daraltır; isabet olasılığı fireAt içinde hesaplanır
    this.name = opts.name || CIV_NAMES[Math.floor(Math.random() * CIV_NAMES.length)];
    this.money = opts.money ?? (kind === 'gang' ? 80 + Math.floor(Math.random() * 400) : kind === 'police' ? 40 : kind === 'soldier' ? 60 : Math.floor(Math.random() * 90));
    this.mission = opts.mission || null;
    this.static = !!opts.static;
    this.home = opts.home ? opts.home.clone() : null;
    this.brave = kind !== 'civilian' || Math.random() < 0.08;
    this.removeT = 25;
    this.hostile = !!opts.hostile;
    this.ally = !!opts.ally;
    this.patrol = opts.patrol || null;
    this.patrolIdx = 0;
    this.waitT = 0;
    this.alertT = 0;
    this.aimT = 0;
    this.shotT = 0;
    this.burst = 0;
    this.suppress = 0;
    this.hurtT = 0;
    this.tac = 'engage';
    this.tacT = 0;
    this.coverPt = null;
    this.flankPt = null;
    this.peekT = 0;
    this.detourT = 0;
    this.barkT = 4 + Math.random() * 10;
    this.lodAcc = 0;
    this.slotted = false;
    this.crouch = false;
    this.persistent = !!opts.persistent;
    if (kind === 'police') { this.maxHp = this.hp = 120; const w = opts.weapon || (Math.random() < 0.85 ? 'pistol' : 'shotgun'); this.giveWeapon(w, 200); this.setWeapon(w); }
    if (kind === 'swat') { this.maxHp = this.hp = 180; this.armor = 100; const w = opts.weapon || (Math.random() < 0.7 ? 'm4' : 'akrep'); this.giveWeapon(w, 400); this.setWeapon(w); this.giveWeapon('kilic', 60); }
    if (kind === 'soldier') {
      this.maxHp = this.hp = 160; this.armor = 60;
      const r = Math.random();
      const w = opts.weapon || (r < 0.55 ? 'm4' : r < 0.78 ? 'ak' : r < 0.9 ? 'tufan' : 'bozkurt');
      this.giveWeapon(w, 500); this.setWeapon(w);
    }
    if (kind === 'gang') {
      const r = Math.random();
      const w = opts.weapon || (r < 0.3 ? 'pistol' : r < 0.42 ? 'kilic' : r < 0.58 ? 'uzi' : r < 0.66 ? 'akrep' : r < 0.74 ? 'cifte' : r < 0.86 ? 'bat' : 'ak');
      this.giveWeapon(w, 300); this.setWeapon(w);
    }
    if (kind === 'boss') { this.maxHp = this.hp = 450; this.armor = 100; this.giveWeapon(opts.weapon || 'revolver', 500); this.setWeapon(opts.weapon || 'revolver'); }
    if (kind === 'civilian' && this.brave && Math.random() < 0.5) { this.giveWeapon('pistol', 30); }
    if (opts.weapon && kind !== 'gang' && kind !== 'boss' && kind !== 'police' && kind !== 'soldier') { this.giveWeapon(opts.weapon, 300); this.setWeapon(opts.weapon); }
    if (opts.hp) this.maxHp = this.hp = opts.hp;
    if (opts.armor !== undefined) this.armor = opts.armor;
    outfit(this, kind, opts); // [savaş] görünür teçhizat + beden hasar modeli (game/body.js)
  }

  restState() {
    if (this.baseState === 'patrol' && this.patrol) return 'patrol';
    if (this.baseState === 'follow') return 'follow';
    if (this.home) return 'guard';
    return this.baseState === 'attack' ? 'walk' : this.baseState || 'walk';
  }
  say(list, chance = 1) {
    if (this.barkT > 0 || Math.random() > chance) return;
    this.barkT = 5 + Math.random() * 6;
    const text = typeof list === 'string' ? list : pick(list);
    this.game.ui.bark(this, text);
    // [savaş] kolluk/asker: sentezlenmiş megafon/telsiz sesi
    if (this.faction === 'police' || this.faction === 'military') this.game.npcs.speak(this, text);
  }

  // [savaş] ağır yaralı: yere yığılır, saldırgandan uzağa sürünür, kan kaybından ölür (bitirilebilir)
  goDown(attacker) {
    if (this.dead || this.downed || this.vehicle) return;
    this.downed = true;
    this.model.setDowned && this.model.setDowned(true);
    this.state = 'downed';
    this.aiming = false; this.crouch = false; this.sitting = false; this.talking = false; this.handsUp = false;
    this.downFrom = attacker && attacker.pos ? attacker.pos.clone() : this.pos.clone();
    this.target = null; this.path = []; this.cur = null; this.coverPt = null;
    this.game.combat.applyBleed(this, attacker, Math.max(0.6, this.hp / 22), 60);
    this.barkT = 0;
    this.say(this.faction === 'police' ? ['Memur yaralandı!', 'Ambulans... çağırın...'] : this.faction === 'military' ? ['Yaralandım!', 'Sıhhiye!'] : ['Yardım edin...', 'Ambulans çağırın!', 'Anne...'], 1);
    if (Math.random() < 0.4) audio.scream && audio.scream(this.pos.x, this.pos.z);
  }
  updateDowned(dt, full) {
    const g = this.game;
    this.barkT -= dt;
    if (this.knock && this.knock.t > 0) { this.knock.t -= dt; this.pos.x += this.knock.x * dt; this.pos.z += this.knock.z * dt; }
    // saldırgandan uzağa yavaşça sürün
    const F = this.downFrom || g.player.pos;
    const dx = this.pos.x - F.x, dz = this.pos.z - F.z, d = Math.hypot(dx, dz) || 1;
    this.crawlT = (this.crawlT || 0) + dt;
    let speed = 0;
    if (d < 25 && !this.cuffed && !this.treated && Math.sin(this.crawlT * 1.3 + this.id) > -0.4) { this.steerMove(this.pos.x + dx / d * 2, this.pos.z + dz / d * 2, 0.32, dt, false); speed = this.speed; }
    else this.speed = 0;
    this.speed = speed;
    if (Math.random() < dt * 0.12) this.say(['Yardım edin...', 'Ah...', 'Nefes alamıyorum...'], 0.6);
    const res = g.physics.resolveCircle(this.pos, this.radius, this.pos.y);
    this.pos.y = Math.max(res.support, this.pos.y - 9 * dt);
    if (full) this.model.animate(dt, this.animState());
    this.sync();
  }

  // Düşmanca davranacak mı?
  hostileTo(a) {
    const g = this.game;
    if (!a || a.dead) return false;
    if (a.isPlayer) {
      if (this.ally) return false;
      if (this.faction === 'police') return g.wanted.level > 0;
      if (this.faction === 'military') return this.hostile || !!(g.military && g.military.alert);
      // [kanun] yalnız düşman çete tanır ve saldırır; diğerleri ancak provoke edilirse (çarpma, omuz, vurma, nişan)
      if (this.faction === 'gang') return this.hostile || g.gangHostile(this.gang) || this.provokedT > 0;
      return false;
    }
    // [kanun] polis: ateş açan / saldıran çeteciye müdahale eder (yerdeki yaralıya değil)
    if (this.faction === 'police' && a.lawT > 0 && a.faction === 'gang' && !a.downed && !a.ally) return true;
    if (this.villaGuard && (a.faction === 'police' || a.faction === 'military')) return false; // [V3] villa korumaları kolluğa ateş etmez
    if (this.ally) return a.hostile || (a.state === 'attack' && a.target && (a.target.isPlayer || a.target.ally)) || (a.faction === 'gang' && !a.ally && g.gangHostile(a.gang));
    if (a.ally) return this.hostile || (this.faction === 'gang' && g.gangHostile(this.gang));
    return false;
  }

  engage(t, delayK = 1) {
    if (this.state !== 'attack' || this.target !== t) {
      const r = REACT[this.kind] || REACT.gang;
      this.alertT = (r[0] + Math.random() * (r[1] - r[0])) * delayK;
      this.aimT = 0;
      this.tac = 'engage'; this.tacT = 0.5 + Math.random();
      this.coverPt = null;
    }
    this.state = 'attack'; this.target = t;
    this.static = false;
  }

  hearThreat(source, d) {
    if (this.dead || (this.static && this.kind === 'shopkeeper')) return;
    if (!source || this.medic) return; // [kanun] sağlıkçıyı ambulans modülü yönetir
    const g = this.game;
    if (this.faction === 'police') {
      if (this.passengerOf || this.cargoOf || this.state === 'ext') return;
      if (source.isPlayer && g.wanted.level > 0) {
        if (g.wanted.level >= 2 || this.state !== 'arrest') this.engage(source);
        if (d < 18) this.suppress = Math.min(1, this.suppress + 0.25);
      } else if (!source.isPlayer && source.lawT > 0 && d < 50 && !(this.state === 'attack' && this.target && !this.target.dead)) {
        this.engage(source, 0.9); // [kanun] silah sesine koşar
      }
      return;
    }
    if (this.faction === 'military') {
      // [kanun] üs yakınında ateş: içeride/duvar dibinde alarm, dışarıda önce son uyarı
      if (source.isPlayer && g.military && g.military.inZone && g.military.inZone(source.pos.x, source.pos.z, 60)) { if (g.military.onPlayerShot(source.pos.x, source.pos.z)) this.engage(source, 0.6); }
      else if (source.isPlayer && this.hostileTo(source)) this.engage(source);
      return;
    }
    if (this.faction === 'gang') {
      if (this.ally) {
        if (!source.isPlayer && this.hostileTo(source) && d < 40) this.engage(source);
        return;
      }
      if (source.isPlayer && this.hostileTo(source)) { this.engage(source); if (d < 18) this.suppress = Math.min(1, this.suppress + 0.2); }
      else if (source.isPlayer && d < 15 && this.state !== 'attack') {
        // [kanun] tarafsız çete: yakındaki silah sesine diklenir ama saldırmaz
        this.faceYaw = Math.atan2(source.pos.x - this.pos.x, source.pos.z - this.pos.z);
        this.say(['Ne oluyor lan?', 'Ne sıkıyorsun orada?', 'Sakin ol birader!'], 0.3);
      }
      return;
    }
    if (this.kind === 'resident' || this.kind === 'civilian' || this.kind === 'shopkeeper') {
      // [şehir] kendi yumruğunun/silahının sesinden kaçmaz; kavgayı kendisi başlattıysa (ev sahibi) sürdürür
      if (source === this || (this.state === 'attack' && this.target === source)) return;
      if (this.brave && this.weapons.pistol && source.isPlayer && d < 20 && Math.random() < 0.5) { this.engage(source); this.setWeapon('pistol'); return; }
      if (this.state !== 'flee' && this.state !== 'cower') {
        this.reactT = 0.15 + Math.random() * 0.5;
        if (Math.random() < 0.3) audio.scream(this.pos.x, this.pos.z);
        if (Math.random() < 0.25) this.say(BARKS.flee, 1);
      }
      this.sitting = false; this.talking = false;
      // yakından geçen kurşunla çömeldiyse: önce çömelme bitsin (kaçış yönü güncellenir)
      if (this.state === 'cower' && this.afterDuck) { this.fleeFrom = source.pos.clone(); return; }
      this.state = 'flee'; this.fleeFrom = source.pos.clone(); this.fleeT = 3 + Math.random() * 4;
      this.static = false;
      this.path = []; this.cur = null;
    }
  }

  onDamaged(dmg, attacker, kind) {
    this.hurtT = 2.5;
    this.suppress = Math.min(1, this.suppress + 0.5);
    if (!attacker) return;
    // [savaş: tepki] vurulunca kısa sersemleme, siper yolunu yeniden düşün, ağır baskıda yere kapan
    if (kind !== 'bleed' && !this.downed && (this.faction !== 'civilian' || this.state === 'attack')) {
      this.stunT = Math.min(0.35, 0.12 + dmg / 120);
      this.coverRe = false;
      if (this.tac === 'cover' && this.coverPt && attacker === this.target) {
        const cd = Math.hypot(this.coverPt.x - this.pos.x, this.coverPt.z - this.pos.z);
        if (cd > 6) { this.tacT = Math.min(this.tacT, 0.2); }
      }
      if (this.suppress > 0.8 && Math.random() < 0.35 && this.state === 'attack') this.diveT = 0.8;
    }
    const g = this.game;
    if (attacker.isPlayer) {
      if (this.ally) { this.say(BARKS.friendly, 1); return; }
      if (this.faction === 'police') { g.wanted.crime('assault_police'); this.engage(attacker, 0.4); if (this.hp < this.maxHp * 0.6) { this.say(BARKS.backup, 0.5); g.wanted.requestBackup && g.wanted.requestBackup(this.pos); } }
      else if (this.faction === 'military') { if (g.military) g.military.raiseAlert('Askere ateş açıldı!'); g.wanted.crime('assault_police'); this.engage(attacker, 0.3); }
      else if (this.faction === 'gang') {
        // [kanun] araçla çarpma / yumruk: yerel kavga (grup); kurşun / patlama: çeteyle savaş
        if (kind === 'car' || kind === 'melee') g.npcs.provokeGang(this, kind);
        else { g.angerGang(this.gang, this.pos); g.npcs.provokeGang(this, kind); }
        this.engage(attacker, 0.4);
      } else {
        // kurban başına tek saldırı suçu (her mermi ayrı ihbar olmasın)
        if (dmg > 5 && !this.assaulted) { this.assaulted = true; g.wanted.crime('assault', this.pos); }
        this.hearThreat(attacker, 1);
      }
    } else if (attacker !== this) {
      if (this.faction !== 'civilian' && (attacker.faction !== this.faction || (attacker.ally !== this.ally))) { if (!(this.ally && attacker.ally)) this.engage(attacker, 0.4); }
      else if (this.faction === 'civilian') this.hearThreat(attacker, 2);
    }
  }

  // [mekanik tepki] kurşun yakından geçti (d: ışının NPC'ye en yakın uzaklığı, m)
  onNearMiss(attacker, d) {
    if (this.downed || this.kdT > 0 || this.static || this.sitting && this.mission || this.medic) return;
    const g = this.game;
    const close = 1 - d / 2.5;
    if (this.faction === 'civilian' && !this.ally && this.state !== 'attack' && this.state !== 'arrest') {
      if (this.mission && (this.state === 'flee' || this.state === 'move' || this.state === 'surrender')) return;
      const src = attacker && attacker.pos ? attacker.pos : g.player.pos;
      if (this.state === 'cower') { this.fleeT = Math.max(this.fleeT, 1.5 + Math.random()); return; } // kurşunlar vızıldarken kalkma
      // çok yakından geçti ya da yeni fark etti: önce olduğu yere çömel, sonra tehditten uzağa kaç
      if (d < 1.3 || this.state !== 'flee') {
        this.sitting = false; this.talking = false;
        this.state = 'cower'; this.afterDuck = true; this.fleeT = 0.8 + Math.random() * 1.2;
        this.fleeFrom = src.clone ? src.clone() : new THREE.Vector3(src.x, 0, src.z);
        this.flee = null; this.path = []; this.cur = null;
        if (Math.random() < 0.35 && g.combat.voice()) audio.scream(this.pos.x, this.pos.z);
        if (Math.random() < 0.3) this.say(BARKS.flee, 1);
      } else if (this.fleeFrom && Math.hypot(src.x - this.fleeFrom.x, src.z - this.fleeFrom.z) > 4) { this.fleeFrom = src.clone ? src.clone() : this.fleeFrom; this.fleeT = Math.max(this.fleeT, 4); }
      return;
    }
    if (this.faction === 'civilian') return;
    // savaşan: baskı altında (siper/çömelme ister), ateşin geldiği yönü fark eder
    this.suppress = Math.min(1, this.suppress + 0.15 + 0.3 * close);
    this.underFireT = 2.5;
    if (!attacker || attacker === this || attacker.dead) return;
    // oyuncu açıkça bu çete üyesine ateş etti (ıskaladı): saldırı sayılır
    if (attacker.isPlayer && this.faction === 'gang' && !this.ally && !this.mission && d < 1.2 && this.gang && this.gang !== 'family' && !this.hostileTo(attacker)) this.game.angerGang(this.gang, this.pos);
    if (this.hostileTo(attacker)) {
      if (this.state !== 'attack') this.engage(attacker, 0.5);
      else if (this.target !== attacker && this.target && Math.random() < 0.4) {
        const dn = Math.hypot(attacker.pos.x - this.pos.x, attacker.pos.z - this.pos.z), dt0 = Math.hypot(this.target.pos.x - this.pos.x, this.target.pos.z - this.pos.z);
        if (dn < dt0) this.engage(attacker, 0.4);
      }
      if (this.state === 'attack' && this.suppress > 0.75 && !this.diveT && Math.random() < 0.2) this.diveT = 0.9;
    }
  }
  // yere savrulduktan sonra kalkış
  onGetUp() {
    const g = this.game;
    this.kdT = 0;
    if (this.faction === 'civilian' && !this.ally && this.state !== 'attack') {
      if (this.mission && this.state === 'flee') return;
      const src = (this.lastAttacker && this.lastAttacker.pos) || g.player.pos;
      this.state = 'flee'; this.fleeFrom = src.clone ? src.clone() : new THREE.Vector3(src.x, 0, src.z); this.fleeT = 5 + Math.random() * 3; this.flee = null; this.reactT = 0.1;
      this.say(['Ahh, belim!', 'Ne oldu?!', 'Kaçın!'], 0.6);
    } else if (this.state === 'attack') { this.stunT = 0.35; this.tacT = 0; this.suppress = Math.min(1, this.suppress + 0.3); }
  }

  onDeath(attacker, kind) {
    const g = this.game;
    this.state = 'dead';
    this.removeT = 30;
    this.crouch = false; this.sitting = false; this.talking = false;
    g.npcs.onNpcDeath(this, attacker, kind);
  }

  // Kaldırım boyunca yürüme: düğüm çevresindeki dört blok köşesi (kadran) üzerinden; yol yalnız yaya geçidinden
  // (iki komşu kadran arası) geçilir, geçiş noktaları `cross` bilgisiyle işaretlenir (ışıkta bekleme).
  planWalk() {
    const map = this.game.map;
    if (!this.cur) {
      const n = map.nearestNode(this.pos.x, this.pos.z);
      if (!n || !n.edges.length) return;
      this.prev = n;
      this.cur = map.other(n.edges[Math.floor(Math.random() * n.edges.length)], n);
    }
    const from = this.prev, to = this.cur;
    const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1;
    const fx = dx / l, fz = dz / l;
    // sonraki kenar: geri dönmeyi sevme
    const opts = to.edges.map((ed) => map.other(ed, to)).filter((nn) => nn !== from);
    const next = opts.length ? opts[Math.floor(Math.random() * opts.length)] : from;
    const dx2 = next.x - to.x, dz2 = next.z - to.z, l2 = Math.hypot(dx2, dz2) || 1;
    const fx2 = dx2 / l2, fz2 = dz2 / l2;
    const sd = this.side;
    // kadran: (gidiş yönünün tersi + sağ*taraf) bileşen işaretleri; sağ = (-fz, fx)
    const q1x = Math.sign(-fx + -fz * sd) || 1, q1z = Math.sign(-fz + fx * sd) || 1;
    const q3x = Math.sign(fx2 + -fz2 * sd) || 1, q3z = Math.sign(fz2 + fx2 * sd) || 1;
    let hx = 5.5, hz = 5.5; // düğümdeki yolların yarı genişlikleri (x: dikey yollar, z: yatay yollar)
    for (const ed of to.edges) { const o = map.other(ed, to); if (Math.abs(o.x - to.x) > Math.abs(o.z - to.z)) hz = Math.max(hz, ed.width / 2); else hx = Math.max(hx, ed.width / 2); }
    const corner = (qx, qz) => ({ x: to.x + qx * (hx + 1.6), z: to.z + qz * (hz + 1.6) });
    const path = [corner(q1x, q1z)];
    const hasLight = to.edges.length >= 3;
    const step = (ax, az, bx, bz) => {
      const p = corner(bx, bz);
      // x işareti değişti → dikey (z boyunca akan) yolu geçiyor: o yoldaki araç ekseni 0
      if (ax !== bx || az !== bz) p.cross = { node: to, axis: ax !== bx ? 0 : 1, light: hasLight };
      path.push(p);
    };
    if (q1x !== q3x && q1z !== q3z) {
      // iki yol: önce birini sonra diğerini geç
      if (Math.random() < 0.5) { step(q1x, q1z, q3x, q1z); step(q3x, q1z, q3x, q3z); } else { step(q1x, q1z, q1x, q3z); step(q1x, q3z, q3x, q3z); }
    } else if (q1x !== q3x || q1z !== q3z) step(q1x, q1z, q3x, q3z);
    this.path = path;
    this.prev = to; this.cur = next;
  }

  // ---------------- gezinme: ızgara A* + yerel yönlendirme ----------------
  // (tx,tz)'ye git; engel varsa yol bul, duvara sürtme yok, alçak engellerin üstünden atla. Hedefe uzaklık döner.
  navTo(tx, tz, speed, dt, vaultOK = true) {
    const g = this.game, nav = g.physics.nav;
    const px = this.pos.x, pz = this.pos.z;
    const dist = Math.hypot(tx - px, tz - pz);
    if (dist < 0.05) { this.speed = 0; return dist; }
    const N = this.navS || (this.navS = { gx: 1e9, gz: 1e9, path: [], i: 0, t: 0, direct: true, chkT: 0, lx: px, lz: pz, stuck: 0, replan: false, macro: null, mx: 1e9, mz: 1e9 });
    // uzak / pencereye sığmayan hedef: kaldırım köşeleri üzerinden kaba rota (yol grafiği), yerel A* ara noktalara
    if (N.macro && (Math.abs(N.mx - tx) + Math.abs(N.mz - tz) > 4)) N.macro = null;
    if (N.macro && N.macro.length) {
      const m = N.macro[0];
      if (Math.hypot(m.x - px, m.z - pz) < 1.6) { N.macro.shift(); N.gx = 1e9; }
      if (N.macro.length) { const m2 = N.macro[0]; this._navLocal(N, m2.x, m2.z, speed, dt, vaultOK, true); return dist; }
      N.macro = null;
    }
    this._navLocal(N, tx, tz, speed, dt, vaultOK, false);
    if (N.wantMacro && !N.macro) {
      N.wantMacro = false;
      N.macro = g.npcs.sidewalkRoute(px, pz, tx, tz); N.mx = tx; N.mz = tz; N.gx = 1e9;
    }
    return dist;
  }
  _navLocal(N, tx, tz, speed, dt, vaultOK, isMacro) {
    const g = this.game, nav = g.physics.nav;
    const px = this.pos.x, pz = this.pos.z;
    const dist = Math.hypot(tx - px, tz - pz);
    N.t -= dt;
    const moved = Math.abs(N.gx - tx) + Math.abs(N.gz - tz);
    if (moved > (dist > 15 ? 3 : 1.0) || N.t <= 0 || N.replan) {
      N.gx = tx; N.gz = tz; N.t = 1.2 + Math.random() * 0.8;
      const forced = N.replan; N.replan = false;
      if (!forced && dist < 70 && nav.clearLine(px, pz, tx, tz, false)) { N.path.length = 0; N.direct = true; }
      else if (g.npcs.pathBudget > 0) {
        g.npcs.pathBudget--;
        const found = nav.findPath(px, pz, tx, tz, N.path, { lowCost: vaultOK ? 2.5 : 9, maxExpand: 4500 });
        N.i = 0; N.direct = N.path.length === 0;
        if (N.path.partial) N.t = 0.9;
        if (!found && !isMacro && dist > 8) N.wantMacro = true;
      } else { N.t = 0.1; N.replan = forced; }
    }
    let wx = tx, wz = tz, vseg = false;
    if (!N.direct && N.i < N.path.length) {
      let w = N.path[N.i];
      while (N.i < N.path.length - 1 && Math.hypot(w.x - px, w.z - pz) < 0.8) { N.i++; w = N.path[N.i]; }
      if (N.i === N.path.length - 1 && !N.path.partial && Math.hypot(w.x - px, w.z - pz) < 0.8) { N.direct = true; }
      else { wx = w.x; wz = w.z; vseg = w.vault; }
    }
    this.steerMove(wx, wz, speed, dt, vaultOK || vseg);
    // sıkışma: 1 sn'de 0.3 m'den az ilerleme → yeniden yol bul, yön değiştir
    N.chkT += dt;
    if (N.chkT >= 1) {
      const prog = Math.hypot(this.pos.x - N.lx, this.pos.z - N.lz);
      if (prog < 0.3 && speed > 0.5 && dist > 1.2 && !this.vault) {
        N.stuck++; N.replan = true; this.side = -this.side;
        if (N.stuck >= 3) { N.stuck = 0; if (this.onStuck) this.onStuck(); }
      } else if (prog > 0.6) N.stuck = 0;
      N.chkT = 0; N.lx = this.pos.x; N.lz = this.pos.z;
    }
  }
  navReset() { if (this.navS) { this.navS.path.length = 0; this.navS.direct = true; this.navS.gx = 1e9; this.navS.macro = null; } }

  // Yerel yönlendirme: bıyıklar (ızgarada ileri bakış), ayrışma (diğer yayalar), alçak engelde atlama
  steerMove(wx, wz, speed, dt, vaultOK) {
    const g = this.game, nav = g.physics.nav;
    const px = this.pos.x, pz = this.pos.z;
    const dx = wx - px, dz = wz - pz, d = Math.hypot(dx, dz);
    if (d < 0.03) { this.speed = 0; return; }
    let want = Math.atan2(dx, dz);
    const look = Math.min(1.1, d);
    const blocked = (a, L) => { const v = nav.at(px + Math.sin(a) * L, pz + Math.cos(a) * L); return v >= N_BLOCK || (v === N_LOW && !vaultOK); };
    if (look > 0.35 && (blocked(want, look) || blocked(want, look * 0.5))) {
      const sd = this.side;
      for (let k = 0; k < 6; k++) {
        const da = [0.45, -0.45, 0.9, -0.9, 1.4, -1.4][k] * sd;
        if (!blocked(want + da, look) && !blocked(want + da, look * 0.5)) { want += da; break; }
      }
    }
    // ayrışma: yakın yayalardan uzaklaş
    let sx = Math.sin(want), sz = Math.cos(want);
    const nb = g.npcs.neighbors(px, pz);
    if (nb) {
      for (let i = 0; i < nb.length; i++) {
        const o = nb[i];
        if (o === this || o.dead) continue;
        const ox = px - o.pos.x, oz = pz - o.pos.z, od2 = ox * ox + oz * oz;
        if (od2 > 0.85 * 0.85 || od2 < 1e-6) continue;
        const od = Math.sqrt(od2), k = (0.85 - od) / 0.85 * 1.4;
        sx += (ox / od) * k; sz += (oz / od) * k;
      }
    }
    want = Math.atan2(sx, sz);
    if (this.detourT > 0) { this.detourT -= dt; want += this.side * 1.25; }
    if (this._face !== undefined) {
      // [savaş: taktik] hareket yönü ile bakış ayrı: yolu izlerken gövde tehdide dönük (yan/geri adım animasyonu)
      this.mvH = dampAngle(this.mvH === undefined ? this.heading : this.mvH, want, 10, dt);
      const mx = Math.sin(this.mvH), mz = Math.cos(this.mvH);
      this.heading = dampAngle(this.heading, this._face, 8, dt);
      const c = Math.cos(this.heading), sn = Math.sin(this.heading), fwd = mx * sn + mz * c;
      const s2 = Math.min(speed * (this.limpMul || 1) * (fwd < -0.3 ? 0.7 : 1), d / Math.max(dt, 1e-3));
      if (vaultOK && fwd > 0.6 && s2 > 0.9 && !this.vault) { const v = nav.at(px + mx * 0.55, pz + mz * 0.55); if (v === N_LOW && this.startVault(mx, mz)) return; }
      this.pos.x += mx * s2 * dt; this.pos.z += mz * s2 * dt;
      this.moveLocalX = mx * c - mz * sn; this.moveLocalZ = fwd;
      this.speed = s2;
      return;
    }
    this.heading = dampAngle(this.heading, want, 10, dt);
    this.mvH = this.heading;
    const s = Math.min(speed * (this.limpMul || 1), d / Math.max(dt, 1e-3)); // [savaş] bacağından vurulan yavaşlar
    const hx = Math.sin(this.heading), hz = Math.cos(this.heading);
    // alçak engel tam önde: üstünden atla
    if (vaultOK && s > 0.9 && !this.vault) {
      const v = nav.at(px + hx * 0.55, pz + hz * 0.55);
      if (v === N_LOW && this.startVault(hx, hz)) return;
    }
    this.pos.x += hx * s * dt;
    this.pos.z += hz * s * dt;
    this.speed = s;
  }

  // Alçak engelin (≤1.25 m: bank, çit, korkuluk, kova) üstünden atlama/tırmanma. vaultT 0..1 animasyon bayrağı.
  startVault(hx, hz) {
    const g = this.game, nav = g.physics.nav, px = this.pos.x, pz = this.pos.z;
    let e = -1;
    for (let s = 0.6; s <= 2.6; s += 0.2) {
      const v = nav.at(px + hx * s, pz + hz * s);
      if (v === N_FREE) { e = s; break; }
      if (v < 0 || v >= N_BLOCK) return false;
    }
    if (e < 0) return false;
    let top = 0.5;
    const boxes = g.physics.active.query(Math.min(px, px + hx * e) - 0.3, Math.min(pz, pz + hz * e) - 0.3, Math.max(px, px + hx * e) + 0.3, Math.max(pz, pz + hz * e) + 0.3, coverBoxes);
    for (const b of boxes) if (b.y1 <= 1.3 && b.y1 > top && b.y0 < 0.5) top = b.y1;
    const end = e + 0.3;
    this.vault = { t: 0, dur: 0.42 + top * 0.22, sx: px, sz: pz, sy: this.pos.y, ex: px + hx * end, ez: pz + hz * end, top };
    this.jumping = true;
    this.heading = Math.atan2(hx, hz);
    return true;
  }
  updateVault(dt) {
    const V = this.vault;
    V.t += dt;
    const u = Math.min(1, V.t / V.dur), e = u * u * (3 - 2 * u);
    this.pos.x = V.sx + (V.ex - V.sx) * e; this.pos.z = V.sz + (V.ez - V.sz) * e;
    this.pos.y = V.sy + Math.max(0, V.top + 0.1) * Math.sin(Math.PI * Math.min(1, u * 1.1));
    this.vaultT = Math.max(0.001, u);
    this.speed = Math.hypot(V.ex - V.sx, V.ez - V.sz) / V.dur;
    if (u >= 1) { this.vault = null; this.vaultT = 0; this.jumping = false; this.pos.y = V.sy; }
  }

  // Kaçış planı: (1) yakındaki, tehdide ters yöndeki bir binanın kapısından içeri, (2) siper, (3) sokak boyunca uzaklaş
  planFlee(cont) {
    const g = this.game, from = this.fleeFrom || g.player.pos;
    this.fleeSrc = this.fleeFrom;
    const canDoor = !this.mission && !this.persistent && !this.inInterior && (this.faction === 'civilian' || this.kind === 'resident');
    let F = null;
    if (canDoor && !cont && Math.random() < 0.6) { const d = g.npcs.doorAway(this.pos, from, 30); if (d) F = { x: d.x, z: d.z, door: true }; }
    if (!F && !cont && !this.mission && Math.random() < 0.2) { const c = this.findCover({ pos: from }); if (c) F = { x: c.x, z: c.z, cover: true }; }
    // [mekanik tepki] kaçış yolu tehdidin yanından/üstünden geçmesin
    const thru = (q) => {
      const ax = q.x - this.pos.x, az = q.z - this.pos.z, L2 = ax * ax + az * az || 1;
      const u = clamp(((from.x - this.pos.x) * ax + (from.z - this.pos.z) * az) / L2, 0, 1);
      const dT = Math.hypot(from.x - this.pos.x, from.z - this.pos.z);
      return u > 0.05 && Math.hypot(this.pos.x + ax * u - from.x, this.pos.z + az * u - from.z) < Math.min(6, dT * 0.7);
    };
    if (F && thru(F)) F = null;
    if (!F) { const p = g.npcs.streetAway(this.pos, from, 28 + Math.random() * 14, this); F = { x: p.x, z: p.z, street: true }; }
    if (thru(F)) {
      // sokak boyunca kaçış tehdide doğru: doğrudan uzağa (gerekirse karşı kaldırıma)
      const ax = this.pos.x - from.x, az = this.pos.z - from.z, al = Math.hypot(ax, az) || 1;
      probe.set(this.pos.x + ax / al * 20, 0, this.pos.z + az / al * 20); g.physics.resolveCircle(probe, 0.5, g.physics.groundAt(probe.x, probe.z)); /* [YK] */
      F = { x: probe.x, z: probe.z, street: true };
    }
    this.flee = F;
    this.navReset();
  }
  onStuck() {
    if (this.state === 'flee') { const F = this.flee; if (F && F.door) this.flee = null; else this.planFlee(true); }
    else if (this.state === 'walk') { this.path = []; this.cur = null; this.side = -this.side; }
  }

  moveToward(tx, tz, speed, dt) {
    const dx = tx - this.pos.x, dz = tz - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) { this.speed = 0; return d; }
    let want = Math.atan2(dx, dz);
    if (this.detourT > 0) { this.detourT -= dt; want += this.side * 1.25; }
    this.heading = dampAngle(this.heading, want, 8, dt);
    const s = Math.min(speed, d / dt);
    this.pos.x += Math.sin(this.heading) * s * dt;
    this.pos.z += Math.cos(this.heading) * s * dt;
    this.speed = s;
    return d;
  }
  // önü kapalıysa yana sap (duvarlarda takılmayı önler)
  avoid() {
    if (this.detourT > 0 || this.speed < 0.5) return;
    probe.set(this.pos.x + Math.sin(this.heading) * 0.9, this.pos.y, this.pos.z + Math.cos(this.heading) * 0.9);
    const bx = probe.x, bz = probe.z;
    this.game.physics.resolveCircle(probe, this.radius, this.pos.y);
    if (Math.abs(probe.x - bx) + Math.abs(probe.z - bz) > 0.05) { this.detourT = 0.7; if (Math.random() < 0.3) this.side = -this.side; }
  }

  // Siper noktası bul: tehdide göre bina köşesi / kutu arkası / park halindeki araç
  // opts (isteğe bağlı): { ax, az } arama merkezi (ileri atılma noktası), advance: tehdide yaklaşan siperi sev,
  // noRetreat: tehdide sırt dönmeyi gerektiren (geride kalan) siperleri ele, R: arama yarıçapı
  findCover(threat, opts = null) {
    const g = this.game, ph = g.physics;
    const px = this.pos.x, pz = this.pos.z, tx = threat.pos.x, tz = threat.pos.z;
    const R = (opts && opts.R) || 14;
    const ox = opts && opts.ax !== undefined ? opts.ax : px, oz = opts && opts.az !== undefined ? opts.az : pz;
    const cur = Math.hypot(px - tx, pz - tz);
    const tux = (tx - px) / (cur || 1), tuz = (tz - pz) / (cur || 1);
    coverCand.length = 0;
    const add = (cx, cz, low) => {
      const dSelf = Math.hypot(cx - ox, cz - oz);
      if (dSelf > R + 2) return;
      const dT = Math.hypot(cx - tx, cz - tz);
      if (dT < 6) return;
      if (opts && opts.noRetreat) { const mx = cx - px, mz = cz - pz, ml = Math.hypot(mx, mz) || 1; if (ml > 3 && (mx * tux + mz * tuz) / ml < -0.25) return; }
      // tehdide çok yaklaşan siperleri sevme, mevcut mesafeyi koru (ileri atılmada: yaklaşanı sev)
      const adv = opts && opts.advance ? Math.max(0, dT - cur + 3) * 1.2 : Math.max(0, cur - 4 - dT) * 0.8;
      coverCand.push({ x: cx, z: cz, low, s: dSelf + adv + Math.max(0, 8 - dT) * 2 + (low ? 1.2 : 0) });
    };
    const boxes = ph.active.query(ox - R, oz - R, ox + R, oz + R, coverBoxes);
    for (const b of boxes) {
      if (b.y1 < 0.95 || b.y0 > 0.5) continue;
      const w = b.x1 - b.x0, d = b.z1 - b.z0;
      if (w < 0.7 && d < 0.7) continue;
      const low = b.y1 < 1.6;
      const o = 0.65;
      add(b.x0 - o, b.z0 - o, low); add(b.x1 + o, b.z0 - o, low); add(b.x0 - o, b.z1 + o, low); add(b.x1 + o, b.z1 + o, low);
      // tehdide göre arka yüz
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      let ux = cx - tx, uz = cz - tz; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
      if (w < 30 && d < 30) {
        const k = Math.abs(ux) * w / 2 + Math.abs(uz) * d / 2 + o;
        add(cx + ux * k, cz + uz * k, low);
      } else {
        // büyük bina: oyuncuya göre en yakın kenar noktasını duvara yasla
        const qx = clamp(px, b.x0, b.x1), qz = clamp(pz, b.z0, b.z1);
        const nx = qx === b.x0 ? -1 : qx === b.x1 ? 1 : 0, nz = qz === b.z0 ? -1 : qz === b.z1 ? 1 : 0;
        if (nx || nz) add(qx + nx * o, qz + nz * o, low);
      }
    }
    if (!this.inInterior) {
      for (const v of g.vehicles.list) {
        if (v.destroyed || v.speed > 1) continue;
        const dx = v.pos.x - ox, dz = v.pos.z - oz;
        if (dx * dx + dz * dz > R * R) continue;
        let ux = v.pos.x - tx, uz = v.pos.z - tz; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
        add(v.pos.x + ux * (v.def.wid / 2 + 0.9), v.pos.z + uz * (v.def.wid / 2 + 0.9), true);
      }
    }
    coverCand.sort((a, b) => a.s - b.s);
    let tests = 0;
    for (const c of coverCand) {
      if (tests++ > 9) break;
      probe.set(c.x, this.pos.y, c.z);
      g.physics.resolveCircle(probe, this.radius + 0.05, this.pos.y);
      if (Math.abs(probe.x - c.x) + Math.abs(probe.z - c.z) > 0.08) continue;
      if (!this.inInterior && !isLand(c.x, c.z)) continue;
      const h = c.low ? 0.8 : 1.2;
      if (ph.lineOfSight(tx, threat.pos.y + 1.4, tz, c.x, this.pos.y + h, c.z)) continue;
      return { x: c.x, z: c.z, low: c.low };
    }
    return null;
  }

  // Kuşatma noktası: hedefin yanına (grup merkezine dik)
  findFlank(t, lat = 13, fwd = 5) {
    const dx = this.pos.x - t.pos.x, dz = this.pos.z - t.pos.z, l = Math.hypot(dx, dz) || 1;
    const side = this.side;
    const fx = t.pos.x + (-dz / l) * side * lat + (dx / l) * fwd, fz = t.pos.z + (dx / l) * side * lat + (dz / l) * fwd;
    probe.set(fx, 0, fz);
    this.game.physics.resolveCircle(probe, 0.5, this.game.physics.groundAt(probe.x, probe.z)); // [YK] yokuşta zeminden
    if (Math.abs(probe.x - fx) + Math.abs(probe.z - fz) > 0.1) return null;
    if (!this.inInterior && !isLand(fx, fz)) return null;
    return { x: fx, z: fz };
  }

  // Ateş: isabet olasılığı modeli
  fireAt(t, d) {
    const g = this.game;
    if (this.shotT > 0 || this.fireCd > 0 || this.reloadT > 0) return;
    // [C3] megafon uyarısı süresince ateş yok; oyuncu ateş ederse uyarı biter; teslim olan oyuncuya kelepçe
    if (this.warnUntil) {
      const now = g.combat.clock || 0, P = g.player;
      if (t === P && (P.lastShotT || -9) > this.warnFrom) this.warnUntil = 0;
      else if (now < this.warnUntil) return;
      else if (t === P && P.weapon === 'fists' && (P.speed || 0) < 1 && !P.vehicle) { this.warnUntil = 0; this.state = 'arrest'; this.target = P; return; }
      this.warnUntil = 0;
      const U = this.warnUnit;
      if (U && !U.firstShotAt) {
        U.firstShotAt = now; let n = 0, b = 0; const v = U.v;
        for (const c of U.crew) if (!c.dead && !c.passengerOf && !c.cargoOf) { n++; const ux = v.pos.x - t.pos.x, uz = v.pos.z - t.pos.z, cx = c.pos.x - v.pos.x, cz = c.pos.z - v.pos.z; if (Math.hypot(cx, cz) < 4.5 && cx * ux + cz * uz > 0) b++; }
        U.coverFrac = n ? b / n : 0;
      }
    }
    if (g.missions && g.missions.cutscene) return;
    const def = this.wdef;
    let p = this.skill;
    const ref = def.pellets ? 9 : def.range > 120 ? 26 : 17;
    p *= 1 / (1 + (d / ref) * (d / ref));
    const ts = t.vehicle ? t.vehicle.speed : (t.speed || 0);
    p *= 1 / (1 + ts * 0.16);
    if (this.speed > 0.6) p *= 0.6;
    if (t.crouch) p *= 0.75;
    p *= Math.min(1, 0.3 + this.aimT * 0.35);
    p *= 1 - 0.55 * this.suppress;
    if (t.isPlayer) {
      p *= DIFFICULTY[g.settings.difficulty] || 1;
      if (!this.slotted) p *= 0.12;
    }
    if (def.pellets) p *= 0.6;
    if (this.tac === 'suppress') p *= 0.55;
    if (this.armHurt) p *= 1 - 0.45 * this.armHurt; // [mekanik tepki] yaralı kol: daha çok ıska
    const hit = Math.random() < p;
    const ey = this.pos.y + (this.crouch ? 1.15 : 1.45);
    tmp.set(this.pos.x, ey, this.pos.z);
    let ax = t.pos.x, ay = t.pos.y + (t.crouch ? 0.8 : 1.05), az = t.pos.z;
    if (t.vehicle) ay = t.vehicle.pos.y + 1.0;
    if (hit) { ax += (Math.random() - 0.5) * 0.2; ay += (Math.random() - 0.5) * 0.25; az += (Math.random() - 0.5) * 0.2; }
    else {
      const dx = ax - tmp.x, dz = az - tmp.z, l = Math.hypot(dx, dz) || 1;
      const s = (Math.random() < 0.5 ? -1 : 1) * (0.75 + Math.random() * 1.1);
      ax += (-dz / l) * s; az += (dx / l) * s; ay += (Math.random() - 0.3) * 1.1;
    }
    tmp2.set(ax - tmp.x, ay - ey, az - tmp.z).normalize();
    if (this.tryFire(tmp, tmp2)) {
      if (this.faction === 'gang' || this.faction === 'civilian') g.wanted.onNpcGunfire && g.wanted.onNpcGunfire(this); // [kanun]
      if (def.auto) {
        if (this.burst <= 0) this.burst = 2 + Math.floor(Math.random() * 4);
        this.burst--;
        this.shotT = this.burst > 0 ? 1 / def.rate : 0.8 + Math.random() * 1.1;
      } else this.shotT = (def.rate < 2 ? 1.2 : 0.85) + Math.random() * 0.8;
      if (this.tac === 'suppress' && this.burst <= 0) this.shotT *= 0.5; // [savaş] baskı ateşi: daha sık seri
      if (this.wstate.mag <= 0 && Math.random() < 0.4) this.say(this.faction === 'police' ? ['Şarjör!', 'Örtün beni!'] : ['Mermi!', 'Örtün beni!'], 0.6);
    }
  }

  update(dt, full = true) {
    const g = this.game;
    this.updateWeapon(dt);
    if (this.dead) {
      this.removeT -= dt;
      if (full) this.model.animate(dt, this.animState());
      this.sync();
      return;
    }
    if (this.vehicle || this.cargoOf) return; // [kanun] kasada (görünmez) taşınan ekip
    if (this.passengerOf) { if (full && this.lawUnit && this.model.root.visible) this.model.animate(dt, this.animState()); return; } // yolcu koltuğundaysa konumu araç yönetir
    if (this.lawT > 0) this.lawT -= dt; // [kanun] suç işleyen çeteci: polis müdahale süresi
    if (this.provokedT > 0) this.provokedT -= dt;
    if (this.downed) { this.updateDowned(dt, full); return; } // [savaş]
    const player = g.player;
    this.thinkT -= dt;
    this.barkT -= dt;
    if (this.hurtT > 0) this.hurtT -= dt;
    if (this.shotT > 0) this.shotT -= dt;
    this.suppress = Math.max(0, this.suppress - dt * 0.25);
    this.aiming = false;
    this.moveLocalX = 0; this.moveLocalZ = 1; // strafeMove bu karede değiştirebilir
    let speed = 0;
    if (this.knock && this.knock.t > 0) {
      this.knock.t -= dt;
      this.pos.x += this.knock.x * dt * 3; this.pos.z += this.knock.z * dt * 3;
    }
    if (this.carHitT > 0) this.carHitT -= dt;
    if (this.underFireT > 0) this.underFireT -= dt;
    // [mekanik tepki] yere savruldu (patlama / araç / ağır darbe): yatar, sonra kalkar ve duruma göre tepki verir
    if (this.kdT > 0) {
      this.kdT -= dt;
      this.aiming = false; this.crouch = false; this.speed = 0;
      const rs = g.physics.resolveCircle(this.pos, this.radius, this.pos.y);
      this.pos.y = Math.max(rs.support, this.pos.y - 9 * dt);
      if (this.kdT <= 0) this.onGetUp();
      if (full) this.model.animate(dt, this.animState());
      this.sync();
      return;
    }
    // engel üstünden atlama sürüyor: yalnız hareketi oynat
    if (this.vault) {
      this.updateVault(dt);
      if (full) this.model.animate(dt, this.animState());
      this.sync();
      return;
    }
    if (this.thinkT <= 0) this.think();
    this.handsUp = false;
    let crouch = false;
    switch (this.state) {
      case 'walk': {
        if (!this.path.length) this.planWalk();
        const wp = this.path[0];
        if (wp) {
          // yaya geçidi: araç ışığı kırmızı olana kadar kaldırımda bekle (en çok 25 sn)
          if (wp.cross && wp.cross.light && !this.crossOK) {
            const tl = g.traffic;
            const n = wp.cross.node;
            const st = tl ? tl.lightState(n, wp.cross.axis ? { x: n.x + 10, z: n.z } : { x: n.x, z: n.z + 10 }) : 'red';
            this.crossWait = (this.crossWait || 0) + dt;
            if (st === 'red' || this.crossWait > 25) { this.crossOK = true; this.crossWait = 0; }
            else { this.heading = dampAngle(this.heading, Math.atan2(wp.x - this.pos.x, wp.z - this.pos.z), 4, dt); speed = 0; break; }
          }
          const d = this.navTo(wp.x, wp.z, wp.cross ? this.walkSpeed * 1.25 : this.walkSpeed, dt, false);
          speed = this.speed;
          if (d < 0.9) { this.path.shift(); this.crossOK = false; this.navReset(); }
        }
        break;
      }
      case 'move': {
        // betik yolu (görevler, kaçış, eskort)
        const wp = this.path[0];
        if (wp) {
          const d = this.navTo(wp.x, wp.z, this.moveSpeed || 4, dt, true); speed = this.speed;
          if (d < (wp.r || 0.7)) { this.path.shift(); if (!this.path.length) { this.state = this.afterMove || 'idle'; if (this.onArrive) { const f = this.onArrive; this.onArrive = null; f(this); } } }
        } else this.state = this.afterMove || 'idle';
        break;
      }
      case 'patrol': {
        const pts = this.patrol;
        if (!pts || !pts.length) { this.state = 'guard'; break; }
        if (this.waitT > 0) { this.waitT -= dt; this.heading += Math.sin(performance.now() * 0.001 + this.id) * dt * 0.6; break; }
        const wp = pts[this.patrolIdx % pts.length];
        const d = this.navTo(wp.x, wp.z, this.walkSpeed * 0.9, dt, true); speed = this.speed;
        if (d < 0.8) { this.patrolIdx++; this.waitT = 1.5 + Math.random() * 3; }
        break;
      }
      case 'follow': {
        const L = this.leader || player;
        if (!L || L.dead) { this.state = 'idle'; break; }
        if (L.vehicle) break; // araca binme görev tarafında
        const dx = L.pos.x - this.pos.x, dz = L.pos.z - this.pos.z, d = Math.hypot(dx, dz);
        if (d > 3.2) { this.navTo(L.pos.x - dx / d * 2.2 + this.side * 0.8, L.pos.z - dz / d * 2.2, d > 8 ? 5.5 : 3.6, dt, true); speed = this.speed; }
        else this.heading = dampAngle(this.heading, Math.atan2(dx, dz), 4, dt);
        if (d > 60 && !L.inInterior) { this.pos.set(L.pos.x - 2, L.pos.y, L.pos.z - 2); }
        break;
      }
      case 'idle': case 'guard': {
        // [sevgili] el ele yürürken konumu romance.js taşır; yürüme döngüsü oyuncunun hızıyla oynar
        if (this.handSpeed) { speed = this.handSpeed; this.handSpeed = 0; break; }
        if (this.home && Math.hypot(this.home.x - this.pos.x, this.home.z - this.pos.z) > 1.5) { this.navTo(this.home.x, this.home.z, 1.5, dt, true); speed = this.speed; }
        else if (this.faceYaw !== undefined) this.heading = dampAngle(this.heading, this.faceYaw, 4, dt);
        this.talking = (this.kind === 'gang' && Math.sin(performance.now() * 0.0005 + this.id) > 0.6) || this.waveT > 0; // [V3] villa koruması el sallar
        break;
      }
      case 'sit': {
        this.sitting = true;
        if (this.faceYaw !== undefined) this.heading = this.faceYaw;
        this.routineT -= dt;
        if (this.routineT <= 0) { this.sitting = false; this.state = 'walk'; this.path = []; this.cur = null; this.pos.x += Math.sin(this.heading) * 0.8; this.pos.z += Math.cos(this.heading) * 0.8; }
        this.sync();
        if (full) this.model.animate(dt, this.animState());
        return; // bankta otururken çarpışma çözme
      }
      case 'chat': {
        if (this.faceYaw !== undefined) this.heading = dampAngle(this.heading, this.faceYaw, 4, dt);
        this.talking = Math.sin(performance.now() * 0.0011 + this.id * 1.7) > 0.1;
        this.routineT -= dt;
        if (this.routineT <= 0) { this.talking = false; this.state = 'walk'; this.path = []; this.cur = null; }
        break;
      }
      case 'browse': {
        if (this.faceYaw !== undefined) this.heading = dampAngle(this.heading, this.faceYaw, 4, dt);
        this.routineT -= dt;
        if (this.routineT <= 0) {
          if (this.shopDoor && Math.random() < 0.4) { this.state = 'move'; this.path = [{ x: this.shopDoor.x, z: this.shopDoor.z, r: 0.6 }]; this.moveSpeed = 1.4; this.afterMove = 'gone'; }
          else { this.state = 'walk'; this.path = []; this.cur = null; }
        }
        break;
      }
      case 'ext': {
        // [kanun] dış betik (ambulans, gasp, ev sahibi, ekibin araca binmesi): this.ext(dt, npc) hız döndürür
        speed = this.ext ? this.ext(dt, this) || 0 : 0;
        if (!this.ext) this.state = this.restState();
        crouch = !!this.extCrouch;
        break;
      }
      case 'gone': {
        // bir kapıdan içeri girdi: kaldır
        this.removeMe = true;
        break;
      }
      case 'handsup': {
        this.handsUp = true;
        this.handsUpT -= dt;
        if (this.handsUpT <= 0) { this.state = 'flee'; this.fleeFrom = player.pos.clone(); this.fleeT = 5; }
        break;
      }
      case 'surrender': {
        // görev: teslim olan hedef
        this.handsUp = true;
        this.heading = dampAngle(this.heading, Math.atan2(player.pos.x - this.pos.x, player.pos.z - this.pos.z), 4, dt);
        break;
      }
      case 'cower': {
        crouch = true;
        this.handsUp = Math.sin(performance.now() * 0.002 + this.id) > -0.2;
        this.fleeT -= dt;
        if (this.fleeT < 3 && Math.random() < dt * 0.15) this.say(BARKS.cower, 0.5);
        if (this.fleeT <= 0) {
          if (this.afterDuck) { this.afterDuck = false; this.state = 'flee'; this.fleeT = 4 + Math.random() * 4; this.flee = null; this.reactT = 0; }
          else { this.state = 'walk'; this.path = []; this.cur = null; }
        }
        break;
      }
      case 'flee': {
        if (this.reactT > 0) { this.reactT -= dt; this.heading = dampAngle(this.heading, Math.atan2(this.pos.x - (this.fleeFrom || player.pos).x, this.pos.z - (this.fleeFrom || player.pos).z), 6, dt); break; }
        this.fleeT -= dt;
        // kaçış planı: kapıya / sipere / sokak boyunca (yeni tehdit gelince yeniden planla)
        // tehdit belirgin biçimde yer değiştirdiyse yeniden planla (her atışta hedef değiştirip zikzak çizmesin)
        if (!this.flee || !this.fleeSrc || (this.fleeSrc !== this.fleeFrom && Math.hypot(this.fleeSrc.x - this.fleeFrom.x, this.fleeSrc.z - this.fleeFrom.z) > 5)) this.planFlee(false);
        const F = this.flee;
        const from = this.fleeFrom || player.pos;
        const dT = Math.hypot(this.pos.x - from.x, this.pos.z - from.z);
        const d = this.navTo(F.x, F.z, dT < 25 ? 5.4 : 4.4, dt, true); speed = this.speed;
        if (d < (F.door ? 0.9 : 1.4)) {
          if (F.door) { this.state = 'gone'; break; } // binaya girdi
          if (F.cover) { this.state = 'cower'; this.fleeT = 6 + Math.random() * 8; break; }
          if (this.fleeT > 0 && dT < 45) this.planFlee(true);
          else this.fleeT = 0;
        }
        if (this.fleeT <= 0 && !F.door) {
          if (this.faction === 'civilian' && !this.mission && Math.random() < 0.65) { this.state = 'cower'; this.fleeT = 6 + Math.random() * 8; }
          else { this.state = this.restState(); this.path = []; this.cur = null; }
          this.flee = null;
        }
        if (F.door && this.fleeT < -25) { this.flee = null; this.fleeT = 3; }
        break;
      }
      case 'arrest': case 'attack': {
        const r = this.updateCombat(dt);
        speed = r.speed; crouch = r.crouch;
        break;
      }
    }
    this.crouch = crouch;
    // statik çarpışma
    const res = g.physics.resolveCircle(this.pos, this.radius, this.pos.y);
    this.pos.y = Math.max(res.support, this.pos.y - 9 * dt);
    if (this.pos.y < res.support + 0.01) this.pos.y = res.support;
    if (!this.inInterior && !isLand(this.pos.x, this.pos.z)) {
      // suya düşen NPC boğulur
      this.swimming = true;
      this.pos.y = WATER_Y; // [deniz] kök su yüzünde (yüzme pozu baş suyun üstünde)
      this.drownT = (this.drownT || 0) + dt;
      if (this.drownT > 6) this.takeDamage(999, null, 'drown');
    } else this.swimming = false;
    this.speed = speed;
    if (full) this.model.animate(dt, this.animState());
    this.sync();
  }

  // Seyrek düşünme: hedef seçimi, fark etme, tepkiler
  think() {
    const g = this.game, player = g.player;
    this.thinkT = 0.35 + Math.random() * 0.3;
    const sameRoom = (player.inInterior || null) === (this.inInterior || null);
    const pd = Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
    if (!player.dead && sameRoom) {
      const lvl = g.wanted.level;
      // [kanun] polis oyuncuyu ancak GÖRÜRSE tanır (her düşünmede tek ışın, yalnız yakındaysa)
      if (this.faction === 'police' && lvl > 0 && pd < 55 && this.state !== 'attack' && this.state !== 'arrest' && this.state !== 'ext' && !this.passengerOf) {
        const sees = pd < 4 || g.physics.lineOfSight(this.pos.x, this.pos.y + 1.6, this.pos.z, player.pos.x, player.pos.y + 1.4, player.pos.z);
        if (sees) {
          g.wanted.spotted();
          if (lvl >= 2 || this.rbGuard) this.engage(player); else { this.state = 'arrest'; this.target = player; this.static = false; }
          this.say(lvl >= 2 ? BARKS.cop : ['Dur! Polis!', 'Teslim ol!'], 0.6);
        }
      }
      // [kanun] polis: çevrede ateş açan çeteci varsa müdahale
      if (this.faction === 'police' && g.npcs.lawCrim > 0 && !this.passengerOf && this.state !== 'ext' && (this.state !== 'attack' || !this.target || this.target.dead || (this.target.isPlayer && lvl === 0))) {
        const c = g.npcs.nearestHostile(this, 45);
        if (c && g.physics.lineOfSight(this.pos.x, this.pos.y + 1.6, this.pos.z, c.pos.x, c.pos.y + 1.3, c.pos.z)) { this.engage(c, 0.6); this.say(['Polis! Silahı bırak!', 'Ateşi kes!'], 0.7); }
      }
      // [kanun] 1-2★'da sıkıştırılıp duran araçtaki (nişan almayan) oyuncu: polis kapıya yürür, "Araçtan in!" (wanted.js
      // araçtan gözaltı); 2★'da 'arrest' -> 'attack' yükseltmesi bunu bozup ekibi aracın arkasında siperde tutuyordu
      const pv = player.vehicle, carStop = !!pv && pv.kind === 'car' && pv.speed < 1.5 && lvl <= 2 && !player.aiming;
      if (this.faction === 'police' && lvl >= 2 && this.state === 'arrest' && !carStop) this.engage(player, 0.5);
      if (this.faction === 'police' && this.state === 'attack' && this.target === player && (lvl === 1 || (carStop && this.kind === 'police')) && !player.aiming) { this.state = 'arrest'; }
      if ((this.faction === 'gang' || this.faction === 'military') && !this.ally && this.state !== 'attack' && pd < (this.faction === 'military' ? 45 : 28) && this.hostileTo(player)) {
        if (g.physics.lineOfSight(this.pos.x, this.pos.y + 1.6, this.pos.z, player.pos.x, player.pos.y + 1.6, player.pos.z)) {
          this.engage(player);
          if (this.faction === 'gang' && !this.mission && !this.hostile && !(this.provokedT > 0)) g.npcs.recognize(this);
          else this.say(this.faction === 'military' ? BARKS.soldier : BARKS.gang, 0.35);
        }
      }
      // [kanun] tarafsız çeteye silah doğrultmak: önce uyarı, sürerse kavga
      if (this.faction === 'gang' && !this.ally && !this.mission && this.state !== 'attack' && !this.hostileTo(player)) {
        let aimed = false;
        if (player.aiming && player.wdef && player.wdef.type === 'gun' && pd < 22 && !player.vehicle) {
          if (player.aimTarget === this) aimed = true;
          else { const fx = Math.sin(player.camYaw), fz = Math.cos(player.camYaw); aimed = ((this.pos.x - player.pos.x) * fx + (this.pos.z - player.pos.z) * fz) / (pd || 1) > 0.985; }
        }
        if (aimed) {
          if (!this.aimedAt) { this.barkT = 0; this.say(['İndir o silahı!', 'Bana mı doğrultuyorsun lan?!', 'Silahı indir, yoksa...']); this.faceYaw = Math.atan2(player.pos.x - this.pos.x, player.pos.z - this.pos.z); }
          this.aimedAt = (this.aimedAt || 0) + 0.5;
          if (this.aimedAt > 1.6) { this.aimedAt = 0; g.npcs.provokeGang(this, 'aim'); }
        } else if (this.aimedAt) this.aimedAt = Math.max(0, this.aimedAt - 0.5);
      }
      // [kanun] yerel kavga bitti ve oyuncu uzaklaştı: sakinleş
      if (this.faction === 'gang' && this.provokedT !== undefined && this.provokedT <= 0 && this.state === 'attack' && this.target === player && !this.hostile && !g.gangHostile(this.gang) && pd > 30) {
        this.provokedT = undefined; this.state = this.restState(); this.target = null; this.coverPt = null; this.path = [];
      }
      // müttefikler ve düşmanlar arası hedefleme
      if ((this.ally || this.hostile || this.faction === 'military') && (this.state !== 'attack' || !this.target || this.target.isPlayer)) {
        const t = g.npcs.nearestHostile(this, this.ally ? 38 : 22);
        if (t && (!this.target || this.ally || Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) < pd * 0.6)) this.engage(t, 0.8);
      }
      // oyuncu silah doğrultuyorsa siviller korkar
      if (this.faction === 'civilian' && player.aiming && player.weapon !== 'fists' && pd < 15 && this.state !== 'flee' && this.state !== 'cower' && this.state !== 'ext' && !this.static) {
        const fx = Math.sin(player.camYaw), fz = Math.cos(player.camYaw);
        const dx = this.pos.x - player.pos.x, dz = this.pos.z - player.pos.z;
        if ((dx * fx + dz * fz) / (pd || 1) > 0.85) { this.state = 'handsup'; this.handsUpT = 4; this.sitting = false; this.say(BARKS.cower, 0.6); }
      }
      // 1 yıldızda polise silah doğrultmak yıldızı artırır
      if (this.faction === 'police' && lvl === 1 && player.aiming && player.wdef.type === 'gun' && pd < 25 && player.aimTarget === this) g.wanted.add(1, true);
      // laf atma
      if (this.faction === 'civilian' && pd < 4.5 && !player.vehicle && this.state !== 'flee' && this.state !== 'cower') g.npcs.ambientBark(this, pd);
    }
    if (this.target && (this.target.dead || (this.target.inInterior || null) !== (this.inInterior || null))) {
      this.target = null; this.state = this.faction === 'civilian' ? 'flee' : this.restState(); this.fleeT = 4; this.coverPt = null;
    }
  }

  // Savaş davranışı. {speed, crouch} döndürür.
  updateCombat(dt) {
    const g = this.game, player = g.player;
    const out = { speed: 0, crouch: false };
    const t = this.target || player;
    if (!t || t.dead) { this.state = this.restState(); return out; }
    const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    const def = this.wdef;
    const melee = def.type === 'melee';
    const want = Math.atan2(dx, dz);
    const ey = this.pos.y + 1.5;
    // görüş testi seyrek (pahalı)
    this.losT = (this.losT || 0) - dt;
    if (this.losT <= 0) { this.losT = 0.2 + Math.random() * 0.15; this.los = g.physics.lineOfSight(this.pos.x, ey, this.pos.z, t.pos.x, t.pos.y + 1.2, t.pos.z); }
    const los = this.los;
    if (los) { if (!this.lastSeen) this.lastSeen = new THREE.Vector3(); this.lastSeen.copy(t.pos); this.aimT += dt; } else this.aimT = Math.max(0, this.aimT - dt * 2);
    // [kanun] yerdeki yaralı şüpheliye polis ateş etmez: gidip kelepçeler
    if (t.downed && !t.isPlayer && this.faction === 'police') {
      if (d > 1.2) { this.navTo(t.pos.x, t.pos.z, d > 8 ? 4.6 : 2.2, dt, true); out.speed = this.speed; if (d < 10) this.aiming = this.wdef.type !== 'melee'; }
      else {
        out.crouch = true;
        this.cuffT = (this.cuffT || 0) + dt;
        if (this.cuffT > 1.4) {
          this.cuffT = 0;
          if (!t.cuffed) { t.cuffed = true; t.lawT = 0; g.wanted.lawLog.arrests++; this.barkT = 0; this.say(['Kelepçelendin! Kıpırdama.', 'Gözaltındasın. Ambulans geliyor.', 'Merkez, şüpheli etkisiz, gözaltına alındı.']); }
          this.state = this.restState(); this.target = null; this.coverPt = null;
        }
      }
      return out;
    }
    const cp = this.chasePt(t, los);
    if (this.alertT > 0) { this.alertT -= dt; this.heading = dampAngle(this.heading, want, 6, dt); if (d > 30) { this.navTo(cp.x, cp.z, 3.5, dt, true); out.speed = this.speed; } return out; }
    if (this.state === 'arrest') {
      const pv = t.isPlayer && t.vehicle && t.vehicle.kind === 'car' && t.vehicle.speed < 1.5 ? t.vehicle : null;
      if (pv && d < 16) {
        // [kanun] duran araçtaki şüpheli: sürücü kapısının yanına yürü (aracın içine değil), yoldaki duran
        // araçların (kendi ekip aracı, sıkıştıran araçlar) etrafından dolaş
        const door = this.carDoorPt(pv);
        const dd = Math.hypot(door.x - this.pos.x, door.z - this.pos.z);
        if (dd > 0.5) { const w = this.carDetour(door.x, door.z, pv); this.navTo(w.x, w.z, dd > 6 ? 4.8 : 2.4, dt, true); out.speed = this.speed; }
        else this.heading = dampAngle(this.heading, want, 10, dt);
        if (d < 14) this.say(BARKS.arrest, dt * 3);
        this.aiming = this.wdef.type !== 'melee';
        return out;
      }
      if (d > 1.3 || !los) { this.navTo(cp.x, cp.z, d > 6 ? 4.8 : 2.4, dt, true); out.speed = this.speed; }
      else this.heading = dampAngle(this.heading, want, 10, dt);
      if (d < 14) this.say(BARKS.arrest, dt * 3);
      if (d < 10) { this.aiming = this.wdef.type !== 'melee'; }
      return out;
    }
    if (melee) {
      // [B] yakın dövüş YZ'si: menzile gir, yüzünü dön, 2–3'lü seriler (sağ-sol-kroşe) ve aralarında kısa soluklanma; yerdeyken saldırmaz
      if (d > def.range * 0.75) { this.navTo(t.pos.x, t.pos.z, d > 4 ? 5.0 : 2.6, dt, true); out.speed = this.speed; }
      else this.heading = dampAngle(this.heading, want, 12, dt);
      let fa = Math.abs(want - this.heading) % (Math.PI * 2); if (fa > Math.PI) fa = Math.PI * 2 - fa;
      if (d < def.range * 0.95 && fa < 0.45 && this.fireCd <= 0 && !(t.kdT > 0) && !(g.missions && g.missions.cutscene)) {
        this.tryFire(this.pos, tmp2.set(0, 0, 1));
        if (this.weapon === 'fists') { this.seriesN = (this.seriesN || 0) + 1; if (this.seriesN >= 2 + (Math.random() < 0.4 ? 1 : 0)) { this.seriesN = 0; this.fireCd += 0.5 + Math.random() * 0.6; } }
      }
      if (d > 120) { this.state = this.restState(); this.target = null; }
      return out;
    }
    // [savaş: taktik] vurulunca kısa sersemleme; baskı altında yere kapanma
    const RG = engageRange(def, this.kind);
    const threatened = this.hurtT > 0 || this.suppress > 0.35 || this.underFireT > 0;
    // etkili menzil: bunun ötesinde ateş etme, yaklaş (ateş altındayken biraz daha uzaktan karşılık verir)
    const fireMax = def.scope || def.type === 'launcher' ? def.range : Math.min(def.range, RG[2] * (threatened || this.tac === 'suppress' ? 1.3 : 1.08));
    if (this.stunT > 0) { this.stunT -= dt; this.heading = dampAngle(this.heading, want, 8, dt); return out; }
    if (this.diveT > 0) {
      this.diveT -= dt; out.crouch = true; this.heading = dampAngle(this.heading, want, 8, dt);
      if (los && this.diveT < 0.35 && d < fireMax) { this.aiming = true; this.fireAt(t, d); }
      return out;
    }
    // taktik seçimi
    this.tacT -= dt;
    if (this.tacT <= 0) this.chooseTactic(t, d, los, RG);
    let moving = false;
    const ideal = RG[1];
    // hareket yardımcısı: görüş varsa hedefe dönük yürüyerek (yan/geri adım) git, engel varsa normal yol bulma
    if (this.navLockT > 0) this.navLockT -= dt;
    let crouchMove = false;
    const go = (x, z, sp, face) => {
      // yoğun ateş altında: eğilerek, daha yavaş ilerle
      if (face && threatened && this.suppress > 0.6 && this.kind !== 'boss') { sp = Math.min(sp, 2.3); crouchMove = true; }
      if (face && !(this.navLockT > 0)) {
        if (this.strafeMove(x, z, sp, dt, want) >= 0) { out.speed = this.speed; return; }
        this.navLockT = 2; // önü kapalı: bir süre normal yol bulmayla devam (gidip gelme olmasın)
      }
      // yol bulurken de tehdide dönük kal (yan / geri adım); sırtını dönüp koşma
      this._face = face ? want : undefined;
      this.navTo(x, z, sp, dt, true); out.speed = this.speed;
      this._face = undefined;
    };
    // sırtını tehdide uzun süre dönme: say, gerekirse yan adıma geç
    if (threatened && los && Math.abs(angleDiff(this.heading, want)) > 1.9) this.backT = (this.backT || 0) + dt; else this.backT = 0;
    const faceT = los && (threatened || d < 30 || this.backT > 0.3);
    if (this.tac === 'cover' && this.coverPt) {
      const cd = Math.hypot(this.coverPt.x - this.pos.x, this.coverPt.z - this.pos.z);
      if (cd > 0.6) {
        // ateş altındayken: uzak / geride kalan siperi yeniden değerlendir
        if (threatened && !this.coverRe) {
          this.coverRe = true;
          const cx = this.coverPt.x - this.pos.x, cz = this.coverPt.z - this.pos.z;
          const behind = (cx * dx + cz * dz) / ((cd * d) || 1) < -0.3;
          if ((behind && cd > 3) || cd > 9) {
            const c2 = g.npcs.coverBudget-- > 0 ? this.findCover(t, { noRetreat: true, R: 8 }) : null;
            if (c2) this.coverPt = c2; else { this.tac = 'engage'; this.coverPt = null; this.tacT = 1.2 + Math.random(); }
          }
        }
        if (this.coverPt) { go(this.coverPt.x, this.coverPt.z, 4.6, faceT); moving = true; }
      } else {
        // siperde: saklan / dışarı çık ve ateş et
        // siper hâlâ koruyor mu? (tehdit yer değiştirdiyse siperi tehdide göre yeniden seç)
        this.covChkT = (this.covChkT || Math.random()) - dt;
        if (!this.peeking && this.covChkT <= 0) {
          this.covChkT = 0.8 + Math.random() * 0.5;
          const ch = this.coverPt.low ? 0.8 : 1.2;
          if (g.physics.lineOfSight(t.pos.x, t.pos.y + 1.4, t.pos.z, this.pos.x, this.pos.y + ch, this.pos.z)) {
            const c2 = g.npcs.coverBudget-- > 0 ? this.findCover(t, { noRetreat: true, R: 10 }) : null;
            if (c2 && Math.hypot(c2.x - this.coverPt.x, c2.z - this.coverPt.z) > 1.5) { this.coverPt = c2; this.coverRe = true; this.coverMoves = (this.coverMoves || 0) + 1; }
            else { this.tac = 'engage'; this.coverPt = null; this.tacT = 1 + Math.random(); }
            return out;
          }
        }
        this.peekT -= dt;
        if (this.peekT <= 0) { this.peeking = !this.peeking; this.peekT = this.peeking ? 1.4 + Math.random() * 1.6 : 0.9 + Math.random() * 1.4 + this.suppress * 1.5; }
        out.crouch = !this.peeking && (this.coverPt.low || true);
        if (this.peeking && this.coverPt.low) out.crouch = false;
        this.heading = dampAngle(this.heading, want, 10, dt);
        if (!this.peeking) { this.aimT = Math.max(0.2, this.aimT); return out; }
      }
    } else if (this.tac === 'flank' && this.flankPt) {
      const fd = Math.hypot(this.flankPt.x - this.pos.x, this.flankPt.z - this.pos.z);
      if (fd > 1) { go(this.flankPt.x, this.flankPt.z, 5.0, faceT && (fd < 14 || threatened)); moving = true; }
      else { this.tac = 'engage'; this.tacT = 3; }
    } else if (this.tac === 'advance' && this.advPt) {
      // kademeli ilerleme: bir sonraki mevziye koş, varınca çömel ve kısa süre ateş et
      const ad = Math.hypot(this.advPt.x - this.pos.x, this.advPt.z - this.pos.z);
      if (ad > 0.7 && this.holdT === undefined) { go(this.advPt.x, this.advPt.z, 4.6, faceT); moving = true; }
      else {
        if (this.holdT === undefined) this.holdT = 1.2 + Math.random() * 1.3;
        this.holdT -= dt; out.crouch = !!this.advPt.low || this.suppress > 0.5;
        this.heading = dampAngle(this.heading, want, 10, dt);
        if (this.holdT <= 0) { this.holdT = undefined; this.advPt = null; this.tac = 'engage'; this.tacT = 0; }
      }
    } else if (this.tac === 'suppress') {
      // baskı ateşi: takım arkadaşı ilerlerken yerinde kal, sık ateş et
      this.heading = dampAngle(this.heading, want, 10, dt);
      out.crouch = this.suppress > 0.5;
      if (d > RG[2] + 10 || !los) { this.tac = 'engage'; this.tacT = 0.5; }
    } else if (d > RG[2] || !los) {
      // etkili menzil dışında / görüş yok: yaklaş
      const tx = cp.x, tz = cp.z;
      go(tx, tz, d > 30 ? 4.8 : 3.8, los); moving = true;
    } else if (d > ideal + 4) {
      // menzilde ama ideal mesafeden uzak: ateş ederek yürüyerek yaklaş
      go(t.pos.x + (-dz / d) * this.side * 2, t.pos.z + (dx / d) * this.side * 2, 2.4, true); moving = true;
    } else if (d < RG[0] && this.kind !== 'boss') {
      // çok yakın: hedefe dönük geri çekil
      go(this.pos.x - dx / d * 3, this.pos.z - dz / d * 3, 2.2, true); moving = true;
    } else if (threatened) {
      // ateş altında açıkta: yan adım (hedef çizgisinden çık)
      this.strafeT = (this.strafeT || 0) - dt;
      if (this.strafeT <= 0) { this.strafeT = 1 + Math.random() * 1.2; this.side = -this.side; }
      go(this.pos.x + (-dz / d) * this.side * 2, this.pos.z + (dx / d) * this.side * 2, 1.8, true); moving = true;
    }
    if (!moving || this.tac === 'flank' || los) {
      if (!moving) this.heading = dampAngle(this.heading, want, 10, dt);
    }
    if (crouchMove) out.crouch = true;
    if (los && d < fireMax && Math.abs(angleDiff(this.heading, want)) < (moving ? 1.2 : 0.35)) {
      this.aiming = true;
      // [savaş] kolluk uyarıları (megafon/telsiz sesiyle)
      if (t.isPlayer && this.barkT <= 0) this.say(this.kind === 'swat' ? BARKS.swat : this.faction === 'police' ? BARKS.cop : this.faction === 'military' ? BARKS.soldier : BARKS.gang, this.faction === 'gang' ? 0.04 : 0.08);
      if (moving) this.heading = dampAngle(this.heading, want, 3, dt);
      this.fireAt(t, d);
    }
    if (d > 130) { this.state = this.restState(); this.target = null; }
    return out;
  }

  // [kanun] takip noktası: kolluk görmediği oyuncunun gerçek yerini bilmez (telsizdeki son konum / arama noktası)
  // [kanun] duran aracın kapı yanı (polisin bulunduğu taraf; aracın içi değil)
  carDoorPt(v) {
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading), rx = fz, rz = -fx;
    const lx = (this.pos.x - v.pos.x) * rx + (this.pos.z - v.pos.z) * rz;
    const side = lx >= 0 ? 1 : -1, off = v.def.wid / 2 + 0.75, along = v.def.len * 0.08;
    const o = this._doorPt || (this._doorPt = { x: 0, z: 0 });
    o.x = v.pos.x + rx * side * off + fx * along; o.z = v.pos.z + rz * side * off + fz * along;
    return o;
  }
  // [kanun] hedefe giden doğru yolda duran bir araç varsa (navgrid araçları bilmez) en kısa köşesinden dolaş
  carDetour(tx, tz, skip) {
    const g = this.game, px = this.pos.x, pz = this.pos.z, nav = g.physics.nav;
    let best = null, bestT = 1e9;
    for (const v of g.vehicles.list) {
      if (v === skip || v.kind !== 'car' || v.speed > 1 || v.pos.y > 1.5) continue;
      if (Math.abs(v.pos.x - px) > 14 || Math.abs(v.pos.z - pz) > 14) continue;
      const fx = Math.sin(v.heading), fz = Math.cos(v.heading), rx = fz, rz = -fx;
      // aktör yarıçapı 0.35: sınırdaki (araca yaslanmış) aktör kutunun dışında sayılır
      const hx = v.def.wid / 2 + 0.25, hz = v.def.len / 2 + 0.25;
      const ax = (px - v.pos.x) * rx + (pz - v.pos.z) * rz, az = (px - v.pos.x) * fx + (pz - v.pos.z) * fz;
      const bx = (tx - v.pos.x) * rx + (tz - v.pos.z) * rz, bz = (tx - v.pos.x) * fx + (tz - v.pos.z) * fz;
      const cuts = (x0, z0, x1, z1) => { for (let k = 1; k <= 12; k++) { const u = k / 12, x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * u; if (Math.abs(x) < hx && Math.abs(z) < hz) return u; } return -1; };
      const hitT = cuts(ax, az, bx, bz);
      if (hitT < 0 || hitT >= bestT) continue;
      // köşe adayları (biraz dışarıda): kutuyu kesmeden varılabilen, toplam yolu en kısa olan
      const cx = v.def.wid / 2 + 0.8, cz = v.def.len / 2 + 0.8;
      let bc = null, bl = 1e9;
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const qx = sx * cx, qz = sz * cz;
        if (Math.hypot(qx - ax, qz - az) < 0.6 || cuts(ax, az, qx, qz) >= 0) continue; // varılan köşe: sıradakine
        // köşe bina / duvar içindeyse (araç duvara yanaşık park etmiş) öbür uçtan dolaş
        const wx = v.pos.x + qx * rx + qz * fx, wz = v.pos.z + qx * rz + qz * fz;
        if (nav && (nav.at(wx, wz) >= N_BLOCK || nav.at(px + (wx - px) * 0.7, pz + (wz - pz) * 0.7) >= N_BLOCK)) continue;
        const len = Math.hypot(qx - ax, qz - az) + Math.hypot(bx - qx, bz - qz);
        if (len < bl) { bl = len; bc = [qx, qz]; }
      }
      if (!bc) continue;
      bestT = hitT;
      best = { x: v.pos.x + bc[0] * rx + bc[1] * fx, z: v.pos.z + bc[0] * rz + bc[1] * fz };
    }
    return best || { x: tx, z: tz };
  }
  chasePt(t, los) {
    if (!los && t.isPlayer && this.faction === 'police') return this.game.wanted.searchPoint(this);
    return !los && this.lastSeen ? this.lastSeen : t.pos;
  }

  // [savaş: taktik] yürüyerek / yan adımla hedefe dönük hareket. Engel varsa -1 (çağıran yol bulmaya döner).
  strafeMove(wx, wz, speed, dt, faceYaw) {
    const nav = this.game.physics.nav;
    const dx = wx - this.pos.x, dz = wz - this.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.05) { this.speed = 0; this.heading = dampAngle(this.heading, faceYaw, 8, dt); return 0; }
    const ux = dx / d, uz = dz / d;
    if (nav) { const v = nav.at(this.pos.x + ux * 0.65, this.pos.z + uz * 0.65); if (v >= N_LOW) return -1; }
    // geri geri koşma yavaş
    const h = this.heading, c = Math.cos(h), sn = Math.sin(h);
    const fwd = ux * sn + uz * c;
    const s = Math.min(speed * (this.limpMul || 1) * (fwd < -0.3 ? 0.65 : 1), d / Math.max(dt, 1e-3));
    this.pos.x += ux * s * dt; this.pos.z += uz * s * dt;
    this.heading = dampAngle(this.heading, faceYaw, 8, dt);
    this.moveLocalX = ux * c - uz * sn; this.moveLocalZ = fwd;
    this.speed = s;
    return d;
  }

  chooseTactic(t, d, los, RG) {
    const g = this.game;
    this.tacT = 3.5 + Math.random() * 3;
    this.coverRe = false; this.holdT = undefined;
    RG = RG || engageRange(this.wdef, this.kind);
    const k = COVER_K[this.kind] || 0.3;
    const wantsCover = this.hurtT > 0 || this.suppress > 0.4 || Math.random() < k;
    // [savaş] kademeli ilerleme / baskı ateşi: menzil dışında ya da ideal mesafeden uzakta takım halinde
    if (!this.inInterior && this.kind !== 'boss' && d > RG[1] + 4) {
      const mates = g.npcs.attackersOn(t);
      const someoneAdv = mates >= 2 && g.npcs.list.some((n) => n !== this && !n.dead && n.target === t && n.tac === 'advance');
      if (someoneAdv && los && d < RG[2] + 8 && Math.random() < 0.6) { this.tac = 'suppress'; this.tacT = 2 + Math.random() * 1.5; return; }
      const step = Math.min(10, d - RG[1]);
      const ax = this.pos.x + (t.pos.x - this.pos.x) / d * step + (-(t.pos.z - this.pos.z) / d) * this.side * 2.5;
      const az = this.pos.z + (t.pos.z - this.pos.z) / d * step + ((t.pos.x - this.pos.x) / d) * this.side * 2.5;
      const c = g.npcs.coverBudget-- > 0 ? this.findCover(t, { ax, az, advance: true, R: 7, noRetreat: true }) : null;
      probe.set(ax, 0, az); g.physics.resolveCircle(probe, 0.5, g.physics.groundAt(ax, az)); /* [YK] */
      this.advPt = c || { x: probe.x, z: probe.z, low: false };
      this.tac = 'advance'; this.tacT = 9;
      if (Math.random() < 0.3) this.say(this.faction === 'police' ? ['İlerliyorum, örtün beni!', 'Yaklaşıyorum!'] : this.faction === 'military' ? ['İlerle!', 'Ateşle destek ver!'] : BARKS.gang, 0.5);
      return;
    }
    // kuşatma: kalabalık grupta bazıları yandan dolaşır
    if (!this.inInterior && d < 45 && d > 8 && Math.random() < (this.kind === 'gang' ? 0.25 : 0.3) && g.npcs.attackersOn(t) >= 3) {
      const f = this.findFlank(t);
      if (f) { this.tac = 'flank'; this.flankPt = f; this.tacT = 8; this.say(this.faction === 'police' ? BARKS.flank : BARKS.gang, 0.5); return; }
    }
    if (wantsCover && d < 50 && g.npcs.coverBudget > 0) {
      g.npcs.coverBudget--;
      const c = this.findCover(t, this.hp > this.maxHp * 0.4 ? { noRetreat: true } : null);
      if (c) { this.tac = 'cover'; this.coverPt = c; this.peeking = false; this.peekT = 0.6; this.tacT = 6 + Math.random() * 5; return; }
    }
    this.tac = 'engage'; this.coverPt = null;
    void los;
  }

  sync() {
    this.model.root.position.copy(this.pos);
    this.model.root.rotation.y = this.heading;
  }
}

export class NPCManager {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.group = new THREE.Group();
    game.scene.add(this.group);
    this.cityGroup = this.group;
    this.spawnT = 0;
    this.saved = null;
    this.coverBudget = 3;
    this.slotT = 0;
    this.barkT = 3;
    this.counts = { civ: 0, police: 0, military: 0 };
    this.pathBudget = 4;
    this.hash = new Map(); this.hashPool = [];
    this.doorGrid = null;
    this.stats = { full: 0, lod: 0 };
  }

  // ---- uzamsal ızgara (ayrışma, araç çarpması): 2 m hücre, her kare yeniden ----
  buildHash() {
    const H = this.hash;
    for (const arr of H.values()) { arr.length = 0; this.hashPool.push(arr); }
    H.clear();
    const add = (a) => {
      const k = (Math.floor(a.pos.x / 2) + 2048) * 4096 + Math.floor(a.pos.z / 2) + 2048;
      let arr = H.get(k);
      if (!arr) { arr = this.hashPool.pop() || []; H.set(k, arr); }
      arr.push(a);
    };
    for (const n of this.list) if (!n.dead && !n.vehicle && !n.passengerOf && !n.cargoOf) add(n);
    const p = this.game.player;
    if (p && !p.vehicle && !p.dead) add(p);
  }
  // (x,z) çevresindeki 3x3 hücredeki aktörler (paylaşılan dizi)
  neighbors(x, z) {
    const out = this._nb || (this._nb = []);
    out.length = 0;
    const cx = Math.floor(x / 2), cz = Math.floor(z / 2);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const arr = this.hash.get((cx + i + 2048) * 4096 + cz + j + 2048);
      if (arr) for (let k = 0; k < arr.length; k++) out.push(arr[k]);
    }
    return out;
  }
  // tehdide ters yöndeki en yakın bina kapısı (city.doors, 32 m ızgarada dizinlenir)
  doorAway(pos, threat, R) {
    const g = this.game;
    if (!this.doorGrid) {
      this.doorGrid = new Map();
      for (const d of g.city.doors) { const k = Math.floor(d.x / 32) * 4096 + Math.floor(d.z / 32); if (!this.doorGrid.has(k)) this.doorGrid.set(k, []); this.doorGrid.get(k).push(d); }
    }
    const tx = threat.x - pos.x, tz = threat.z - pos.z, tl = Math.hypot(tx, tz) || 1;
    let best = null, bs = 1e9;
    const cx = Math.floor(pos.x / 32), cz = Math.floor(pos.z / 32);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const arr = this.doorGrid.get((cx + i) * 4096 + cz + j);
      if (!arr) continue;
      for (const d of arr) {
        const dx = d.x - pos.x, dz = d.z - pos.z, dd = Math.hypot(dx, dz);
        if (dd > R || dd < 0.5) continue;
        const cos = (dx * tx + dz * tz) / (dd * tl);
        if (cos > 0.25) continue; // tehdide doğru koşma
        if (Math.hypot(d.x - threat.x, d.z - threat.z) < 7) continue;
        if (d.building && (d.building.type === 'police' || d.building.villa)) continue;
        const sc = dd * (1.2 + cos);
        if (sc < bs) { bs = sc; best = d; }
      }
    }
    return best;
  }
  // Kaldırım köşeleri üzerinden kaba rota: yol grafiğinde A*, her düğümde bir önceki noktaya en yakın blok köşesi
  sidewalkRoute(sx, sz, tx, tz) {
    const map = this.game.map;
    const nodes = map.path(sx, sz, tx, tz);
    const out = [];
    let lx = sx, lz = sz;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      let hx = 5.5, hz = 5.5;
      for (const ed of n.edges) { const o = map.other(ed, n); if (Math.abs(o.x - n.x) > Math.abs(o.z - n.z)) hz = Math.max(hz, ed.width / 2); else hx = Math.max(hx, ed.width / 2); }
      // ilk düğüm: hedef yönündeki köşe; diğerleri: önceki noktaya yakın köşe
      let best = null, bd = 1e9;
      for (const qx of [-1, 1]) for (const qz of [-1, 1]) {
        const x = n.x + qx * (hx + 1.6), z = n.z + qz * (hz + 1.6);
        const d = Math.hypot(x - lx, z - lz) + Math.hypot(x - tx, z - tz) * 0.35;
        if (d < bd) { bd = d; best = { x, z }; }
      }
      out.push(best); lx = best.x; lz = best.z;
    }
    return out.slice(0, 8);
  }

  // Sokak boyunca tehditten uzaklaşan kaldırım noktası (köşeyi dönerek devam edebilir)
  streetAway(pos, threat, dist, npc) {
    const map = this.game.map;
    let best = null, bd = 1e9;
    for (const e of map.edges) {
      const ax = e.a.x, az = e.a.z, dx = e.b.x - ax, dz = e.b.z - az;
      if (Math.abs(pos.x - (ax + dx / 2)) > Math.abs(dx) / 2 + 30 || Math.abs(pos.z - (az + dz / 2)) > Math.abs(dz) / 2 + 30) continue;
      const l2 = dx * dx + dz * dz || 1;
      const t = clamp(((pos.x - ax) * dx + (pos.z - az) * dz) / l2, 0, 1);
      const d = Math.hypot(ax + dx * t - pos.x, az + dz * t - pos.z);
      if (d < bd) { bd = d; best = { e, t }; }
    }
    const ax0 = pos.x - threat.x, az0 = pos.z - threat.z, al = Math.hypot(ax0, az0) || 1;
    if (!best || bd > 25) return { x: pos.x + (ax0 / al) * dist, z: pos.z + (az0 / al) * dist };
    const e = best.e, L = e.len;
    const ux = (e.b.x - e.a.x) / L, uz = (e.b.z - e.a.z) / L;
    // kaldırım tarafı: NPC'nin bulunduğu taraf
    const lat = (pos.x - e.a.x) * -uz + (pos.z - e.a.z) * ux;
    const side = lat >= 0 ? 1 : -1;
    const off = (e.width / 2 + 1.6) * side;
    let dir = Math.sign(ux * ax0 + uz * az0);
    if (!dir) dir = Math.random() < 0.5 ? 1 : -1;
    // tehdit kaldırım hattında önümüzdeyse karşı yöne
    let s = best.t * L + dir * dist;
    let cross = 6; for (const n of [e.a, e.b]) for (const ed of n.edges) cross = Math.max(cross, ed.width / 2);
    const lo = cross + 1.6, hi = L - cross - 1.6;
    if (s > hi || s < lo) {
      // köşeye kadar git, sonra tehditten en çok uzaklaşan kenara dön
      const node = s > hi ? e.b : e.a;
      const sc = s > hi ? hi : lo;
      let bestE = null, bdot = -2;
      for (const ed of node.edges) {
        if (ed === e) continue;
        const o = map.other(ed, node), ox = o.x - node.x, oz = o.z - node.z, ol = Math.hypot(ox, oz) || 1;
        const dot = (ox * ax0 + oz * az0) / (ol * al);
        if (dot > bdot) { bdot = dot; bestE = { ed, o, ox: ox / ol, oz: oz / ol }; }
      }
      if (bestE && bdot > -0.3) {
        const sideN = Math.sign((pos.x - node.x) * -bestE.oz + (pos.z - node.z) * bestE.ox) || side;
        const off2 = (bestE.ed.width / 2 + 1.6) * sideN;
        const run = Math.min(dist * 0.6, bestE.ed.len - cross * 2 - 4);
        return { x: node.x + bestE.ox * (cross + 1.6 + run) - bestE.oz * off2, z: node.z + bestE.oz * (cross + 1.6 + run) + bestE.ox * off2 };
      }
      s = sc;
    }
    void npc;
    return { x: e.a.x + ux * s - uz * off, z: e.a.z + uz * s + ux * off };
  }

  add(kind, x, z, look, opts) {
    if (!look && kind === 'civilian') { const d = districtAt(x, z); look = pooledLook('civilian', null, d && d.id); } // [karakter] semte uygun giyim ([B1] havuzlu)
    const n = new NPC(this.game, kind, look, opts);
    n.pos.set(x, (opts && opts.y) || (opts && opts.inInterior ? 0 : groundY(x, z)), z); // [YK] yokuşta zeminde doğar
    n.heading = opts && opts.heading !== undefined ? opts.heading : Math.random() * Math.PI * 2;
    if (opts && opts.inInterior) n.inInterior = opts.inInterior;
    this.list.push(n);
    this.group.add(n.model.root);
    n.sync();
    return n;
  }
  remove(n) {
    const i = this.list.indexOf(n);
    if (i >= 0) this.list.splice(i, 1);
    else if (this.saved) { const j = this.saved.indexOf(n); if (j >= 0) this.saved.splice(j, 1); }
    n.model.root.parent && n.model.root.parent.remove(n.model.root);
  }
  clear() { for (const n of this.list.slice()) this.remove(n); }

  // İç mekâna girerken şehir NPC'lerini sakla
  stash(interiorGroup) {
    this.saved = this.list;
    for (const n of this.saved) n.model.root.parent && n.model.root.parent.remove(n.model.root);
    this.list = [];
    this.group = interiorGroup;
  }
  unstash(cityScene) {
    this.clear();
    this.group = this.cityGroup;
    this.list = this.saved || [];
    this.saved = null;
    for (const n of this.list) this.group.add(n.model.root);
    void cityScene;
  }

  // hedefe saldıran NPC sayısı
  attackersOn(t) {
    let c = 0;
    for (const n of this.list) if (!n.dead && n.state === 'attack' && n.target === t) c++;
    return c;
  }
  nearestHostile(me, r) {
    let best = null, bd = r * r;
    for (const o of this.list) {
      if (o === me || o.dead || o.vehicle || o.cargoOf || o.passengerOf) continue;
      const dx = o.pos.x - me.pos.x, dz = o.pos.z - me.pos.z, d2 = dx * dx + dz * dz;
      if (d2 >= bd) continue;
      if (!me.hostileTo(o)) continue;
      bd = d2; best = o;
    }
    return best;
  }

  sidewalkSpot(px, pz, minD, maxD) {
    const map = this.game.map;
    const s = map.randomEdgeNear(px, pz, minD, maxD);
    if (!s) return null;
    const e = s.e;
    const dx = e.b.x - e.a.x, dz = e.b.z - e.a.z, l = Math.hypot(dx, dz) || 1;
    const side = Math.random() < 0.5 ? 1 : -1;
    const x = s.x + (-dz / l) * (e.width / 2 + 1.5) * side, z = s.z + (dx / l) * (e.width / 2 + 1.5) * side;
    if (!isLand(x, z)) return null;
    if (this.game.military && this.game.military.inZone(x, z, 10)) return null;
    return { x, z, e, side, fwd: Math.random() < 0.5 };
  }

  spawnCivilian(px, pz) {
    const g = this.game;
    const r = Math.random();
    // banklarda oturanlar
    if (r < 0.1 && g.city.benches && g.city.benches.length) {
      const near = [];
      for (const b of g.city.benches) { const d = Math.hypot(b[0] - px, b[1] - pz); if (d > 30 && d < 110) near.push(b); }
      if (near.length) {
        const [bx, bz, a] = near[Math.floor(Math.random() * near.length)];
        for (const o of this.list) if (o.state === 'sit' && Math.abs(o.pos.x - bx) < 1.5 && Math.abs(o.pos.z - bz) < 1.5) return;
        const n = this.add('civilian', bx + Math.sin(a) * 0.25, bz + Math.cos(a) * 0.25, null, { state: 'sit', y: ykLift(bx, bz) }); // [YK] yokuşta bank kotu
        n.faceYaw = a; n.heading = a; n.routineT = 30 + Math.random() * 60; n.sitting = true;
        return;
      }
    }
    const s = this.sidewalkSpot(px, pz, 35, 110);
    if (!s) return;
    const d = districtAt(s.x, s.z);
    const gangHere = GANGS[d.gang];
    // çete bölgesi: grup halinde çete üyeleri
    if (gangHere && Math.random() < 0.12 && !g.state.territories[d.gang]) {
      const n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const look = pooledLook('gang', d.gang); // [karakter] çeteye özgü tarz (renk, ceket, bandana) ([B1] havuzlu)
        const m = this.add('gang', s.x + Math.random() * 3 - 1.5, s.z + Math.random() * 3 - 1.5, look, { gang: d.gang, state: 'guard', home: new THREE.Vector3(s.x + i * 1.2, 0, s.z) });
        m.faceYaw = Math.random() * 6.28;
      }
      return;
    }
    // sohbet grubu
    if (r < 0.24) {
      const n = 2 + (Math.random() < 0.4 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const m = this.add('civilian', s.x + Math.sin(a) * 0.8, s.z + Math.cos(a) * 0.8, null, { state: 'chat' });
        m.faceYaw = a + Math.PI; m.routineT = 20 + Math.random() * 40;
      }
      return;
    }
    // vitrin bakan / dükkâna giren
    if (r < 0.32 && g.map.specials) {
      let best = null, bd = 1e9;
      for (const b of g.map.specials) {
        if (b.type !== 'food' && b.type !== 'clothes' && b.type !== 'cafe' && b.type !== 'gun') continue;
        const dd = Math.hypot(b.door.x - s.x, b.door.z - s.z);
        if (dd < bd && Math.hypot(b.door.x - px, b.door.z - pz) > 30) { bd = dd; best = b; }
      }
      if (best && bd < 90) {
        const nz = best.door.nz || 1;
        const bx = best.door.x + (Math.random() - 0.5) * 4, bz = best.door.z + nz * 1.6;
        const m = this.add('civilian', bx, bz, null, { state: 'browse' });
        m.faceYaw = nz > 0 ? Math.PI : 0; m.routineT = 8 + Math.random() * 20;
        m.shopDoor = { x: best.door.x, z: best.door.z + nz * 0.3 };
        return;
      }
    }
    const kind = Math.random() < 0.05 && !g.wanted.level ? 'police' : 'civilian'; // [kanun] aranırken devriye gözünün önünde doğmaz
    const n = this.add(kind, s.x, s.z);
    // taraf yürüyüş yönüne göre (kenar a→b'ye göre değil)
    n.side = s.fwd ? s.side : -s.side;
    n.prev = s.fwd ? s.e.a : s.e.b; n.cur = s.fwd ? s.e.b : s.e.a;
    n.planWalk();
    if (kind === 'civilian' && Math.random() < 0.15) n.walkSpeed *= 1.5; // aceleci işe gidenler
  }

  spawnSquad(kind, x, z, count, opts = {}) {
    const out = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const px = x + Math.sin(a) * (1.2 + Math.random()), pz = z + Math.cos(a) * (1.2 + Math.random());
      const look = kind === 'swat' ? swatLook() : kind === 'soldier' ? soldierLook() : kind === 'police' ? copLook() : null;
      const n = this.add(kind, px, pz, look, opts);
      out.push(n);
    }
    return out;
  }

  // [savaş] sentezlenmiş ses (aynı anda tek konuşma; megafon/telsiz süzgeçli)
  speak(n, text) {
    if ((this.voiceT || 0) > 0 || !n || n.inInterior !== this.game.player.inInterior) return;
    const d = Math.hypot(n.pos.x - this.game.player.pos.x, n.pos.z - this.game.player.pos.z);
    if (d > 120) return;
    const dur = audio.voice ? audio.voice(text, n.pos.x, n.pos.z, { mega: true, pitch: 100 + (n.id % 6) * 8, rate: n.kind === 'swat' ? 1.15 : 1 }) : 0;
    this.voiceT = Math.max(1.5, dur + 0.8);
  }

  calmPolice() {
    const W = this.game.wanted;
    if (W && W.standDown) W.standDown(); // [kanun] araçlı birimler toparlanıp devriyeye döner
    for (const n of this.list) {
      if (n.faction !== 'police' || n.dead || n.passengerOf || n.cargoOf) continue;
      if (n.state === 'attack' && n.target && !n.target.isPlayer && !n.target.dead) continue; // çeteyle çatışan devam eder
      if (n.state === 'ext') continue;
      n.state = n.rbGuard ? 'guard' : 'walk'; n.target = null; n.path = []; n.cur = null; n.coverPt = null;
    }
    for (const v of this.game.vehicles.list) if (v.ai && v.ai.mode === 'chase') { v.ai.mode = 'traffic'; v.ai.cruise = 12; v.ai.goal = null; v.sirenOn = false; }
  }

  // [kanun] düşman çete oyuncuyu tanıdı: grup uyarısı (tek ağızdan, seyrek)
  recognize(n) {
    const now = this.game.wanted.clockT || 0;
    if ((this.recogAt || -99) + 10 > now) return;
    this.recogAt = now;
    n.barkT = 0;
    n.say(['Babanın oğlu bu, yakalayın!', 'Babanın oğlu bu! Yakalayın, kaçmasın!']);
    for (const o of this.list) {
      if (o === n || o.dead || o.gang !== n.gang || o.ally || o.state === 'attack') continue;
      if (Math.abs(o.pos.x - n.pos.x) < 20 && Math.abs(o.pos.z - n.pos.z) < 20) o.engage(this.game.player, 1.2);
    }
  }
  // [kanun] tarafsız çete provoke edildi (çarpma, omuz atma, yumruk, nişan): yalnız o grup kavgaya girer
  provokeGang(n, why) {
    const g = this.game, p = g.player;
    if (!n || n.ally || n.faction !== 'gang' || n.gang === 'family') return;
    const fresh = !(n.provokedT > 0);
    for (const o of this.list) {
      if (o.dead || o.ally || o.faction !== 'gang' || o.gang !== n.gang) continue;
      if (o !== n && (Math.abs(o.pos.x - n.pos.x) > 15 || Math.abs(o.pos.z - n.pos.z) > 15)) continue;
      o.provokedT = 45;
      if (o.state !== 'attack') o.engage(p, o === n ? 0.5 : 0.9);
    }
    if (fresh) {
      n.barkT = 0;
      n.say(why === 'aim' ? ['Silah mı çekiyorsun bize?!', 'Sen kimsin lan? Vurun!'] : why === 'car' ? ['Arabayla mı çarpıyorsun lan?!', 'İn aşağı! Seni gebertirim!'] : why === 'bump' ? ['Sen kime omuz atıyorsun lan?!', 'Ağzını burnunu kırarım!'] : ['Hesabını vereceksin!', 'Vurun şunu!']);
    }
    this.provokes = (this.provokes || 0) + 1;
  }
  // [kanun] oyuncu omuz attı (koşarak çarptı): çeteci önce uyarır, tekrarında kavga
  onBump(n) {
    const now = this.game.wanted.clockT || 0;
    if ((n.bumpAt || -9) + 1.2 > now) return;
    const again = (n.bumpAt || -99) + 10 > now;
    n.bumpAt = now;
    if (n.faction === 'gang' && !n.ally && !n.mission && n.state !== 'attack') {
      if (again) this.provokeGang(n, 'bump');
      else { n.barkT = 0; n.say(['Önüne baksana lan!', 'Ne çarpıyorsun be?!', 'Bir daha çarparsan görürsün!']); n.faceYaw = Math.atan2(this.game.player.pos.x - n.pos.x, this.game.player.pos.z - n.pos.z); }
    } else if (n.faction === 'civilian' && !n.mission && n.state !== 'flee' && Math.random() < 0.6) n.say(BARKS.bump, 1);
  }
  checkBumps() {
    const p = this.game.player;
    if (!p || p.vehicle || p.dead || p.inInterior || (p.speed || 0) < 2.4) return;
    const nb = this.neighbors(p.pos.x, p.pos.z);
    for (let i = 0; i < nb.length; i++) {
      const n = nb[i];
      if (n === p || n.dead || n.downed || !n.kind) continue;
      const dx = n.pos.x - p.pos.x, dz = n.pos.z - p.pos.z;
      if (dx * dx + dz * dz < 0.8 * 0.8) this.onBump(n);
    }
  }

  // sivil laf atmaları: kıyafet, aranma, silah, saygınlık
  ambientBark(n, d) {
    const g = this.game, p = g.player, s = g.state;
    if (this.barkT > 0 || n.barkT > 0 || Math.random() > 0.35) return;
    this.barkT = 5 + Math.random() * 5;
    let list = BARKS.ambient;
    const top = s && s.look ? s.look.top : null;
    if (g.wanted.level > 0) list = BARKS.wanted;
    else if (p.weapon !== 'fists' && p.wdef.type === 'gun' && (p.aiming || Math.random() < 0.5)) list = BARKS.gun;
    else if (d < 1.2) list = BARKS.bump;
    else if (s && s.respect >= 700 && Math.random() < 0.5) list = BARKS.respect;
    else if (g.env.nightFactor > 0.6 && Math.random() < 0.5) list = BARKS.night;
    else if (top === 'suit' && Math.random() < 0.6) list = BARKS.suit;
    else if (top === 'leather' && Math.random() < 0.5) list = BARKS.leather;
    else if (top === 'track' && Math.random() < 0.4) list = BARKS.track;
    else if (n.state === 'chat') list = BARKS.chat;
    n.say(list, 1);
    void rankOf;
  }

  onNpcDeath(n, attacker, kind) {
    const g = this.game;
    const pk = g.pickups;
    if (n.money > 0) pk.spawn('money', n.pos.x + 0.5, n.pos.z, n.money);
    for (const id of Object.keys(n.weapons)) {
      if (id === 'fists') continue;
      const w = n.weapons[id];
      if (WEAPONS[id].type === 'melee') { if (Math.random() < 0.5) pk.spawn('weapon', n.pos.x - 0.5, n.pos.z, 0, id); }
      else pk.spawn('weapon', n.pos.x - 0.5, n.pos.z + 0.3, Math.max(10, Math.min(60, (w.ammo || 0) + (w.mag || 0))), id);
      break;
    }
    if (attacker && attacker.isPlayer) {
      g.state.stats.kills++;
      if (n.faction === 'police') { g.wanted.crime('kill_police', n.pos); }
      else if (n.faction === 'military') { g.wanted.crime('kill_police', n.pos); if (g.military) g.military.raiseAlert('Asker vuruldu!'); }
      else if (n.faction === 'gang') { if (!n.ally) { g.wanted.crime('kill_gang', n.pos); g.onGangKill(n); } }
      else if (!n.mission || !n.scriptKill) g.wanted.crime(kind === 'car' ? 'hit_ped' : 'kill_civilian', n.pos);
      g.missions.onKill(n);
    } else g.missions.onKill(n);
    // [kanun] polis müdahalesinde ölen çeteci kayda geçer (ambulans cesedi alır)
    if (n.faction === 'gang' && !n.ally && ((attacker && attacker.faction === 'police') || n.lawT > 0)) {
      n.recorded = true; g.wanted.lawLog.recorded++;
      let cop = null, bd = 40;
      for (const o of this.list) if (o.faction === 'police' && !o.dead && !o.passengerOf && !o.cargoOf) { const dd = Math.hypot(o.pos.x - n.pos.x, o.pos.z - n.pos.z); if (dd < bd) { bd = dd; cop = o; } }
      if (cop) { cop.barkT = 0; cop.say(['Merkez, şüpheli etkisiz hâle getirildi.', 'Bir şüpheli öldü, kayda geçin.', 'Olay yeri, ambulans istiyorum.']); }
    }
    // çevredekiler paniğe kapılır
    for (const o of this.list) {
      if (o === n || o.dead) continue;
      if (Math.abs(o.pos.x - n.pos.x) < 25 && Math.abs(o.pos.z - n.pos.z) < 25) o.hearThreat(attacker, 10);
    }
  }

  // Oyuncuya isabetli ateş edebilecek NPC'ler (yakın ve görüşte olanlar öncelikli)
  assignSlots() {
    const g = this.game, p = g.player;
    const lvl = g.wanted.level;
    const copSlots = [0, 0, 2, 3, 4, 5][lvl] + (g.settings.difficulty === 'hard' ? 1 : 0);
    const otherSlots = g.settings.difficulty === 'easy' ? 2 : g.settings.difficulty === 'hard' ? 4 : 3;
    const cops = [], others = [];
    for (const n of this.list) {
      n.slotted = false;
      if (n.dead || n.state !== 'attack' || n.target !== p) continue;
      const d = Math.hypot(n.pos.x - p.pos.x, n.pos.z - p.pos.z) + (n.los ? 0 : 40);
      (n.faction === 'police' ? cops : others).push([d, n]);
    }
    cops.sort((a, b) => a[0] - b[0]); others.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < Math.min(copSlots, cops.length); i++) cops[i][1].slotted = true;
    for (let i = 0; i < Math.min(otherSlots, others.length); i++) others[i][1].slotted = true;
  }

  update(dt) {
    const g = this.game;
    const p = g.player;
    this.coverBudget = 3;
    this.pathBudget = 4;
    if (g.physics.nav) g.physics.nav.tick();
    this.buildHash();
    this.barkT -= dt;
    if (this.voiceT > 0) this.voiceT -= dt;
    this.slotT -= dt;
    if (this.slotT <= 0) { this.slotT = 0.5; this.assignSlots(); }
    let civCount = 0, crim = 0;
    for (const n of this.list) { if (!n.dead && !n.mission) civCount++; if (n.lawT > 0 && !n.dead) crim++; }
    this.lawCrim = crim; // [kanun] polisin müdahale edeceği çeteci sayısı
    if (!p.inInterior) {
      this.spawnT -= dt;
      const maxPed = Math.round((g.settings.quality === 'low' ? 22 : g.settings.quality === 'medium' ? 32 : 42) * districtDensity(p.pos.x, p.pos.z, 'ped')); // [şehir] Ş5 semt yoğunluğu
      const nightK = g.env.nightFactor > 0.6 ? 0.6 : 1;
      if (this.spawnT <= 0 && civCount < maxPed * nightK) { this.spawnT = 0.25; this.spawnCivilian(p.pos.x, p.pos.z); }
    }
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const n = L[i];
      if (!n) continue;
      const dx = n.pos.x - p.pos.x, dz = n.pos.z - p.pos.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (n.removeMe || (!n.mission && !n.persistent && d > 170 && !p.inInterior) || (n.dead && n.removeT <= 0)) { this.remove(n); continue; }
      if (d > 140 && !n.mission && !n.persistent) { if (n.model.root.visible) n.model.root.visible = false; continue; }
      // kalabalık LOD: uzaktakiler seyrek, 60 m ötesinde animasyonsuz
      const busy = n.state === 'attack' || n.state === 'arrest' || n.state === 'move' || n.mission;
      const vis = (d < 130 || !!n.mission) && !n.vehicle && !n.cargoOf;
      if (n.model.root.visible !== vis) n.model.root.visible = vis;
      if (d > 60 && !(busy && d < 100)) {
        n.lodAcc += dt;
        const step = d > 100 ? 0.5 : 0.22;
        if (n.lodAcc < step) continue;
        safeUpdate(this, n, Math.min(n.lodAcc, 0.5), false);
        n.lodAcc = 0;
        continue;
      }
      n.lodAcc = 0;
      safeUpdate(this, n, dt, true);
    }
    this.carHits();
    this.checkBumps();
  }

  // araç - yaya çarpışması: OBB (aracın içine girilmez), süpürülmüş test, bekleme süresiyle tek darbe
  carHits() {
    const g = this.game;
    const dt = g.dt || 1 / 60;
    const p = g.player;
    if (p.carHitT > 0) p.carHitT -= dt;
    updateFlights(g, dt); // [hareket]
    for (const v of g.vehicles.list) {
      if (v.kind !== 'car' || v.pos.y > 1.5 || v.sinking > 0) continue;
      const R = v.def.len * 0.5 + 1 + Math.hypot(v.vx, v.vz) * dt;
      const cand = this.neighborsBox(v.pos.x, v.pos.z, R);
      for (let i = 0; i < cand.length; i++) {
        const a = cand[i];
        if (a.dead || a.vehicle || a.inInterior || a.vault || a.flight) continue; // [hareket] uçuştaki yaya
        if (a.isPlayer && (p.vehicle || p.dead)) continue;
        const sp = actorVsVehicle(g, v, a, dt);
        if (sp <= 0) continue;
        pedImpact(g, v, a, sp); // [hareket] hıza göre sendeleme / kaput / savrulma (entities/carhit.js)
      }
    }
  }
  // kutu içindeki aktörler (ızgaradan)
  neighborsBox(x, z, R) {
    const out = this._nbb || (this._nbb = []);
    out.length = 0;
    const c0x = Math.floor((x - R) / 2), c1x = Math.floor((x + R) / 2), c0z = Math.floor((z - R) / 2), c1z = Math.floor((z + R) / 2);
    for (let i = c0x; i <= c1x; i++) for (let j = c0z; j <= c1z; j++) {
      const arr = this.hash.get((i + 2048) * 4096 + j + 2048);
      if (arr) for (let k = 0; k < arr.length; k++) out.push(arr[k]);
    }
    return out;
  }
}

export { clamp, rng };
