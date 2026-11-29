// Oyuncu ve NPC'lerin ortak temeli: can, zırh, silah envanteri, ateş etme, hasar.
import * as THREE from 'three';
import { CharacterModel } from './character.js';
import { WEAPONS, recoilStep } from '../game/weapons.js';

let AID = 1;
const tmpV = new THREE.Vector3();
const _rk = { p: 0, y: 0 };

export class Actor {
  constructor(game, look) {
    this.game = game;
    this.id = AID++;
    this.model = new CharacterModel(look);
    this.pos = new THREE.Vector3();
    this.vy = 0;
    this.heading = 0;
    this.speed = 0;
    this.maxHp = 100;
    this.hp = 100;
    this.armor = 0;
    this.dead = false;
    this.deadT = 0;
    this.weapons = { fists: { ammo: Infinity, mag: Infinity } };
    this.weapon = 'fists';
    this.fireCd = 0;
    this.reloadT = 0;
    this.aiming = false;
    this.aimPitch = 0;
    this.recoil = 0;
    this.bloom = 0; // [savaş entegrasyonu] atış başına artan sapma
    this.vehicle = null;
    this.radius = 0.35;
    this.faction = 'civilian';
    this.grounded = true;
    this.swimming = false;
    // [savaş: yara durumu] bleed: kanama seviyesi (oyuncu, 0..3), limp: topallama 0..1, downed: yerde sürünüyor
    this.bleed = 0; this.limp = 0; this.limpSide = 0; this.downed = false; this.lastHurtT = 0;
  }

  giveWeapon(id, ammo = 0) {
    const def = WEAPONS[id];
    if (!this.weapons[id]) this.weapons[id] = { ammo: 0, mag: 0 };
    const w = this.weapons[id];
    if (def.type === 'melee') { w.ammo = Infinity; w.mag = Infinity; return; }
    w.ammo += ammo;
    if (w.mag === 0) this.reloadInstant(id);
  }
  reloadInstant(id) {
    const def = WEAPONS[id], w = this.weapons[id];
    if (!w || def.type === 'melee') return;
    const need = def.mag - w.mag;
    const take = Math.min(need, w.ammo);
    w.mag += take; w.ammo -= take;
  }
  setWeapon(id) {
    if (!this.weapons[id]) return;
    this.weapon = id;
    this.reloadT = 0;
    this.model.setWeapon(id);
  }
  get wdef() { return WEAPONS[this.weapon]; }
  get wstate() { return this.weapons[this.weapon]; }

  startReload() {
    const def = this.wdef, w = this.wstate;
    if (def.type === 'melee' || this.reloadT > 0 || w.mag >= def.mag || w.ammo <= 0) return false;
    this.reloadT = def.reload || 1.5;
    if (this.isPlayer) this.game.audio.reload(this.weapon, this.reloadT); // [savaş entegrasyonu] silaha özgü şarjör sesi
    return true;
  }

  updateWeapon(dt) {
    this.fireCd -= dt;
    this.recoil = Math.max(0, this.recoil - dt * 6);
    if (this.bloom > 0) this.bloom = Math.max(0, this.bloom - dt * ((this.wdef && this.wdef.bloomRecover) || 0.12));
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) { this.reloadT = 0; this.reloadInstant(this.weapon); }
    }
  }

  // origin + yön ile ateş et (yön normalize)
  tryFire(origin, dir) {
    if (this.dead || this.fireCd > 0 || this.reloadT > 0) return false;
    const def = this.wdef, w = this.wstate;
    if (!def) return false;
    if (def.type === 'melee') {
      this.fireCd = 1 / def.rate;
      this.model.punch();
      this.game.audio.swing(this.weapon); // [savaş entegrasyonu] bıçak/sopa savuruş sesi
      // [B2] hasar tık anında değil, yumruğun/bıçağın hedefe ulaştığı karede (animasyonun uzanma anı) verilir
      const M = this.model, imp = (M.meleeDur || 0.36) * (M.meleeKind === 'hook' || M.meleeKind === 'bat' ? 0.62 : 0.55);
      this.game.combat.queueMelee(this, def, imp);
      return true;
    }
    if (w.mag <= 0) {
      if (!this.startReload()) { if (this.isPlayer) this.game.audio.empty(); this.fireCd = 0.3; }
      return false;
    }
    w.mag--;
    this.fireCd = 1 / def.rate;
    this.recoil = Math.min(1, this.recoil + (def.dmg > 50 ? 0.8 : 0.3));
    const muzzle = this.model.muzzleWorld(tmpV.clone());
    if (def.type === 'throw') {
      this.game.combat.throwGrenade(this, origin, dir);
      if (w.mag <= 0 && w.ammo <= 0) { delete this.weapons[this.weapon]; this.setWeapon('fists'); }
      else this.reloadInstant(this.weapon);
      return true;
    }
    this.game.audio.gunshot(def.sound, this.pos.x, this.pos.z);
    if (this.game.animals && this.game.animals.onNoise) this.game.animals.onNoise(this.pos.x, this.pos.z, def.sound === 'pistol' ? 35 : 55); // sokak hayvanları ürker
    // [savaş entegrasyonu] yıldız namlu alevi, ışık, duman ve kovan atma
    this.game.combat.muzzleFlash(this, muzzle, dir, def);
    // [savaş entegrasyonu] oyuncu için silaha özgü kamera geri tepmesi
    // [C1] sabit tepme deseni (öğrenilebilir); toparlanma player.recoverRecoil'de
    if (this.isPlayer && def.recoil) {
      const now = this.game.combat.clock || 0;
      if (now - (this.lastShotT || -9) > (def.recover || 0.35)) this.sprayN = 0;
      this.lastShotT = now;
      recoilStep(def, this.sprayN || 0, _rk);
      const m = this.aiming ? 0.7 : 1;
      this.camPitch -= _rk.p * m; this.camYaw -= _rk.y * m;
      this.recP = (this.recP || 0) + _rk.p * m; this.recY = (this.recY || 0) + _rk.y * m;
      this.sprayN = (this.sprayN || 0) + 1;
    }
    if (def.type === 'launcher' && def.lob) {
      this.game.combat.lobGrenade(this, muzzle, dir, def); // [savaş] 40 mm bombaatar
    } else if (def.type === 'launcher') {
      this.game.combat.rocket(this, muzzle, dir, def);
    } else {
      const n = def.pellets || 1;
      // [savaş entegrasyonu] sapma: taban + birikmiş bloom, nişan çarpanı (adsMul), hareket/çömelme
      let spread;
      if (this.isPlayer) spread = this.spreadNow(def);
      else spread = def.spread * 2.2 * (this.accuracy ? 1 / this.accuracy : 1) + this.bloom * 0.5;
      this.bloom = Math.min(def.bloomMax || 0, this.bloom + (def.bloom || 0));
      for (let i = 0; i < n; i++) {
        const d = dir.clone();
        d.x += (Math.random() - 0.5) * 2 * spread; d.y += (Math.random() - 0.5) * 2 * spread; d.z += (Math.random() - 0.5) * 2 * spread;
        d.normalize();
        this.game.combat.hitscan(this, origin, d, def, muzzle);
      }
    }
    this.game.combat.noise(this.pos.x, this.pos.z, 60, this);
    if (w.mag <= 0) this.startReload();
    return true;
  }

  // [savaş] resolved: hasar game/body.js'te bölge/kask/yelek kuralıyla çözüldü (başa çarpan ve zırh yeniden uygulanmaz)
  // [savaş] oyuncunun anlık sapması (radyan civarı): nişan, bloom, çömelme, hareket, yaralı kol. Nişangâh da bunu gösterir.
  spreadNow(def = this.wdef) {
    if (!def || def.type === 'melee') return 0;
    const ads = this.adsK !== undefined ? this.adsK : this.aiming ? 1 : 0;
    const hip = def.hipSpread || def.spread || 0, aim = (def.spread || 0) * (def.adsMul || 0.6);
    // [C1] ilk mermi isabeti (dururken, bloom yokken), silaha özgü hareket cezası, havada büyük ceza
    const still = (this.speed || 0) < 0.5 && this.grounded !== false;
    const first = still && this.bloom < 0.0005 && def.first ? def.first : 1;
    let spread = ((hip + (aim - hip) * ads) * first + this.bloom) * (this.crouch ? 0.8 : 1) * (1 + Math.min(0.9, (this.speed || 0) * (def.move !== undefined ? def.move : 0.06)));
    if (this.grounded === false && !this.swimming && !this.vehicle) spread *= def.jump || 2.5;
    if (this.armHurt) spread = spread * (1 + 1.3 * this.armHurt) + 0.004 * this.armHurt; // [mekanik tepki] yaralı kol: nişan titrer
    return spread;
  }

  takeDamage(amount, attacker, kind = 'bullet', headshot = false, resolved = false) {
    if (this.dead) return 0;
    if (this.god) return 0;
    let dmg = amount * (headshot && !resolved ? 2.5 : 1);
    if (!resolved && this.armor > 0 && kind !== 'fall' && kind !== 'bleed') {
      const absorb = Math.min(this.armor, dmg * 0.7);
      this.armor -= absorb; dmg -= absorb;
    }
    this.hp -= dmg;
    this.lastAttacker = attacker;
    if (attacker && attacker.isPlayer) this.hitByPlayer = true; // kalıcı iz: lastAttacker sonraki (NPC) isabetle ezilir
    if (kind !== 'bleed') this.lastHurtT = 0;
    // vuruş tepkisi: saldırgandan kurbana doğru
    if (attacker && attacker !== this && attacker.pos) {
      const dx = this.pos.x - attacker.pos.x, dz = this.pos.z - attacker.pos.z;
      this.model.hit(dx, dz, kind === 'explosion' ? 1.6 : kind === 'melee' ? 1.2 : Math.min(1.3, 0.5 + dmg / 40));
    } else if (kind === 'explosion' && this.knock) this.model.hit(this.knock.x, this.knock.z, 1.6);
    this.onDamaged && this.onDamaged(dmg, attacker, kind);
    if (this.hp <= 0) { this.hp = 0; this.die(attacker, kind); }
    return dmg;
  }

  // [mekanik tepki] yere savrulma (patlama, araç çarpması, ağır darbe): dx/dz savrulma yönü, dur: yerde kalma + kalkış süresi
  knockdown(dx, dz, dur = 2.2) {
    if (this.dead || this.downed || this.vehicle || this.passengerOf || this.swimming) return false;
    if (this.vault) { this.vault = null; this.vaultT = 0; }
    if (this.sitting) { this.sitting = false; if (this.state === 'sit') this.state = 'idle'; } // bankta oturan da savrulur
    this.kdT = Math.max(this.kdT || 0, dur);
    this.aiming = false; this.crouch = false; this.handsUp = false; this.talking = false; this.rollT = 0;
    if (this.model.knockdown) this.model.knockdown(dx, dz, this.kdT);
    return true;
  }

  die(attacker, kind) {
    this.dead = true;
    // [savaş] yerde sürünürken ölen: yüzüstü pozdan devam (yeniden düşme animasyonu oynatma)
    if (this.downed) { this.downed = false; this.model.setDowned && this.model.setDowned(false); this.model.deathDir = { x: 0, z: 1 }; this.model.deadT = 1.2; }
    if (!this.model.deathDir) {
      if (attacker && attacker !== this && attacker.pos) this.model.die(this.pos.x - attacker.pos.x, this.pos.z - attacker.pos.z);
      else this.model.die();
    }
    this.deadT = 0; this.kdT = 0;
    const cb = this.game.combat; if (cb && cb.onActorDeath) cb.onActorDeath(this, attacker, kind); // [savaş] ölüm stili + ceset yerleşmesi
    this.onDeath && this.onDeath(attacker, kind);
  }

  // Animasyon durumu (CharacterModel.animate'e gider). Nesne yeniden kullanılır: her karede bellek ayırmaz.
  animState() {
    const st = this._st || (this._st = {});
    const def = this.wdef;
    st.speed = this.speed;
    st.moveX = this.moveLocalX !== undefined ? this.moveLocalX : 0;
    st.moveZ = this.moveLocalZ !== undefined ? this.moveLocalZ : 1;
    st.aim = this.aiming && this.weapon !== 'fists' && def.type !== 'melee';
    st.aimPitch = this.aimPitch; st.aimYaw = this.aimYaw || 0;
    st.twoHanded = def && !def.oneHand && def.type !== 'melee' && this.weapon !== 'grenade';
    st.dead = this.dead; st.swim = this.swimming; st.recoil = this.recoil; st.downed = !!this.downed && !this.dead;
    st.reload = this.reloadT > 0 ? 1 - this.reloadT / (def.reload || 1.5) : 0;
    st.weapon = this.weapon; st.crouch = !!this.crouch; st.hands_up = !!this.handsUp; st.sit = !!this.sitting; st.talk = !!this.talking;
    st.air = this.isPlayer ? !this.grounded && !this.swimming : !!(this.jumping && !this.vault && !this.vaultT); st.vy = this.vy;
    // NPC davranış bayrakları (YZ bunları ayarlayabilir; yoksa model kişiliğe göre kendi seçer)
    st.cower = this.state === 'cower'; st.phone = !!this.onPhone; st.smoke = !!this.smoking; st.isPlayer = !!this.isPlayer;
    st.vault = this.vaultT || 0; st.roll = this.rollT || 0;
    st.couple = this.couple || null; // [sevgili] el ele / sarılma / öpüşme pozu
    // kulüp dansçıları (interiors.js ctx.dancers)
    const ii = this.inInterior;
    st.dance = !!(this.dancing || (ii && ii.dancers && ii.dancers.includes(this)));
    if (st.dance) st.talk = false;
    return st;
  }
}
