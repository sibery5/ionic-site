# İstanbul Mafya — Mimari ve Kurallar

Three.js r160 + Electron 30. Kaynak: `src/`, derleme: `node scripts/build.js` (veya `--dev`) -> `app/`.
Masaüstü: `npx electron .` · Windows kurulum: `npm run dist:win`.

## Kurallar
- HİÇBİR hazır varlık (model, doku, ikon, ses) yok. Her şey kodla üretilir (canvas dokular, BufferGeometry, WebAudio).
- Ağdan varlık yükleme yok; oyun çevrimdışı çalışır.
- Arayüz metinleri ve yorumlar Türkçe.
- Performans: InstancedMesh / birleştirilmiş geometri tercih et, her karede bellek ayırma yapma, draw call sayısını düşük tut.
- Koordinatlar: Y yukarı, -Z kuzey. Yön açısı θ için ileri = (sin θ, cos θ). Sağ = (-cos θ, sin θ) yani (-fz, fx).
- Modeller +Z'ye bakar şekilde kurulur; `rotation.y = heading`.

## Modüller
- `core/` util, input, audio (prosedürel), textures (canvas), particles
- `world/` map (yerleşim, yol grafiği, semtler), physics (AABB ızgarası, raycast), city (zemin, binalar, sokak eşyası), landmarks, sky (gün/gece/hava), animals
- Zemin yüksekliği (YK): `world/ground.js` tek kaynak `groundY(x, z)` — düz şehir 0, Aydos Dağı (`terrain.js`), Beyoğlu yokuşu (Galata–Cihangir–Karaköy, Galata terası, merdivenli sokaklar). Şehir kurulurken `YK.active` iken örnekleyici/birleştirici/çarpışma kutuları `liftAt` ile yokuşa oturur; görüntü `world/yokus.js`.
- `entities/` character (insan modeli + animasyon), actor (can/silah), player, npc (+NPCManager), vehicles (+VehicleManager, trafik AI)
- Araçlar: `entities/vehicles.js` (şablon/gövde, sürüş, süspansiyon, cam, hasar, patlama), `two_wheelers.js` (bisiklet/motosiklet), `military_vehicles.js` (tank, zırhlı, kamyon + `spawnWorldVehicles`), `aircraft.js` (helikopter, taarruz helikopteri, jet), `boats.js`. Yolcu API: `v.seats`, `v.addPassenger(actor)`, `v.removePassenger(actor)` (actor.passengerOf iken NPC YZ'si atlanmalı); `v.riderPose`.
- `game/` weapons, combat, pickups, wanted, missions, interiors, economy, save
- Hikâye dalgası: `game/social.js` (sevgili + ödül avı + J kısayolu; main yalnız `social.update/prompt` çağırır),
  `game/romance.js` (Defne/Selin: flört, kalp ölçeri, randevu sahnesi, el ele/sarılma/öpüşme, yolcu koltuğu),
  `game/bounties.js` (aranan suçlular), `ui/journal.js` (J: telefon görünümlü görev defteri).
  Kapkaç: `side_missions.js` ('mugging' olayı + `prompt()`). Telefon çağrısı: `dialogue.ring(caller, onAnswer, t, {lines, ring})`.
  Ek harita işaretçileri: `missions.addMarkerSet({list, version})`; işaretçi alanları `blink, icon, label, area, mmHide`.
- Çift pozu: `actor.couple = {kind:'hand'|'hug'|'kiss', side:±1}` (character.js katman 5b). Ayak kilidi: duruştaki ayak
  dünyada sabit; animasyon hızı kökün gerçek hareketinden ölçülür (duvara yürürken yerinde koşmaz).
- Mekanik tepki: `actor.knockdown(dx, dz, sn)` (yere savrulma, `kdT`; model `knockdown/hitZone`), `npc.onNearMiss(saldırgan, d)`
  (combat.nearMiss her atışta bir kez çağırır), `combat.trafficPanic` (silah sesinde sürücüler), `animals.onBullet`.
  Kolluk/asker `engageRange` etkili menzilinin ötesinde ateş etmez; `npc._face` ayarlıyken yol bulma tehdide dönük yürütür.
- `ui/` ui (HUD, menüler, dükkânlar), icons (SVG)
- Hikâye 1.4: `game/story_acts.js` (yeni görevler, 6 perde), `game/baba.js` (Reis ile güven/şüphe `storyFlags.trust/susp`,
  görev notu, görev sonu çağrısı, konakta değerlendirme + yeni iş sahnesi; `missions.baba`). Eski kayıt: `missions.syncStoryIndex()`
  yeni ('added') görevleri oyuncunun geçtiği yerin önündeyse atlar.
- Telefon: `ui/phone.js` (`game.phone.notify(başlık, metin, {from, kind, silent})` → Mesajlar + kayan bildirim; `game.phone.open(app)`).
  Büyük harita / mini harita tabanı: `ui/bigmap.js` (`mapBase(game)` önbellekli 2048 tuval).
- Şehir hayatı (B3): `world/city_shops.js` (harita sonrası bakkal/market/kafe/AVM yerleşimi, kafe cephesi geri çekilir → teras
  parselin içinde), `game/citylife.js` (alışveriş menüsü, kafe terasları + oturan gruplar, iç mekân oturma/yatma `ctx.furnSeats`,
  silah sesi → `ctx.onNoise`), `game/interior_kit.js` (birleşik statik geometri + örneklenmiş ürünler), `game/shop_interiors.js`
  (bakkal, market, kafe, silahçı süsü), `game/home_interior.js` (daire), `game/mall.js` (3 katlı AVM), `game/crowd.js` (hafif
  kalabalık ajanları). Çok katlı iç mekân kamera sınırı: `ctx.camMaxY(y)`. Model ek jest kancası: `CharacterModel.post(dt, st)`.
- `main.js` Game sınıfı: tüm sistemleri bağlar; `game.updateGame(dt,t)` her kare.

## Game nesnesi API (sık kullanılanlar)
`game.scene, camera, map, physics, city, env, particles, audio, ui, player, npcs, vehicles, combat, pickups, wanted, missions, interiors, state, settings`
`game.activeScene()`, `game.allActors()`, `game.cameraShake(k)`, `game.setGps(x,z)`, `game.enterVehicle(v)`, `game.state.money` ...

## Test
Bkz. `scripts/test/README.md`.
