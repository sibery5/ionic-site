// [V2] Camlardan dışarısı: iç mekânlar dış dünyadan ayrı sahnede kurulur (interiors.js). Pencereden dışarısını göstermenin
// en ucuz inandırıcı yolu: kapıdan girerken şehir sahnesini binanın içinden BİR KEZ küçük bir küp haritaya çizmek
// (6 × 128² — kapı geçişinde tek seferlik iş, kare başına maliyet sıfır). Pencere düzlemi bu küpü bakış yönüyle örnekler
// (kırılma oranı 1 → bakış yönü aynen geçer): uzak manzara için paralaks hatası yok, yakın komşu duvarlar hafif kayar.
// Seçilmeyenler: canlı görünüm (her karede ikinci şehir çizimi — iç mekânın bütün kazancını yer), önceden çizilmiş tek
// panorama (gece/gündüz, hava ve konum tutmaz). Küp, iç mekân çerçevesine döndürülerek çizilir: iç mekânda kapı hep +z'dedir,
// dünyada kapının normali (nx, nz) yönündedir.
import * as THREE from 'three';

let RT = null, CAM = null, PEND = [], GAME = null;
const _bg = new THREE.Color();

// Dış görüntüyü yakala. at: { x, y, z } dünya konumu; yaw: iç mekân +z → dünya kapı yönü dönüşü.
// Dönen doku sonraki girişte yeniden kullanılır (tek hedef; bellek sabit).
export function captureOutside(g, at, yaw, size) {
  const r = g.renderer;
  if (!r || !g.scene) return null;
  const q = g.settings && g.settings.quality;
  const res = size || (q === 'high' ? 256 : q === 'low' ? 96 : 128);
  if (!RT || RT.width !== res) {
    if (RT) RT.dispose();
    RT = new THREE.WebGLCubeRenderTarget(res, { type: THREE.HalfFloatType, generateMipmaps: false });
    RT.texture.mapping = THREE.CubeRefractionMapping;
    CAM = new THREE.CubeCamera(0.5, 1200, RT);
  }
  if (CAM.coordinateSystem !== r.coordinateSystem) { CAM.coordinateSystem = r.coordinateSystem; CAM.updateCoordinateSystem(); } // yüz kameralarının yönleri
  CAM.position.set(at.x, at.y, at.z);
  CAM.rotation.set(0, yaw || 0, 0);
  CAM.updateMatrixWorld(true);
  // Yüzler kare kare çizilir (kare başına 1 yüz): kapı geçişinde tek karede 6 şehir çizimi yerine 6 karede birer çizim.
  // İlk iki yüz (kapı yönü +z ve yanları) hemen; kalan dördü stepOutside ile sonraki karelerde.
  PEND = [4, 0, 1, 5, 2, 3]; GAME = g;
  captureOutside.lastMs = 0;
  stepOutside(); stepOutside();
  return RT.texture;
}

// Bekleyen bir küp yüzünü çiz (iç mekân güncellemesinden her kare çağrılır; iş bitince maliyetsiz).
// Yüz sırası CubeCamera çocuklarıyla aynı: 0 +x, 1 -x, 2 +y, 3 -y, 4 +z, 5 -z.
export function stepOutside() {
  if (!PEND.length || !GAME) return;
  const g = GAME, r = g.renderer, f = PEND.shift(), t0 = performance.now();
  const p = g.player, root = p && p.model ? p.model.root : null, inCity = root && root.parent === g.scene, pv = root ? root.visible : true;
  if (inCity) root.visible = false; // kapıdaki oyuncu görüntüye girmesin
  const sm = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; // gölge haritası yeniden çizilmesin
  const prev = r.getRenderTarget(), prevFace = r.getActiveCubeFace(), prevMip = r.getActiveMipmapLevel();
  try { r.setRenderTarget(RT, f); r.render(g.scene, CAM.children[f]); } catch (e) { console.warn('dış görüntü yakalanamadı', e); PEND.length = 0; }
  r.setRenderTarget(prev, prevFace, prevMip);
  r.shadowMap.autoUpdate = sm;
  if (inCity) root.visible = pv;
  captureOutside.lastMs = (captureOutside.lastMs || 0) + performance.now() - t0;
  if (typeof window !== 'undefined') window.__ovMs = captureOutside.lastMs; // ölçüm (test): toplam yakalama süresi
}

// Pencere camı: dış görüntüyü bakış yönüyle gösterir; hafif soğuk ton ve kararma (ışıma eşiğini aşmasın).
export function windowMaterial(tex, tint = 0xd6dde2) {
  if (!tex) return new THREE.MeshBasicMaterial({ color: 0x9cb4c8 });
  const m = new THREE.MeshBasicMaterial({ envMap: tex, refractionRatio: 0.995, color: tint });
  m.toneMapped = true;
  return m;
}

// Gece/gündüz uyumlu yedek renk (yakalama başarısızsa sahne arka planı)
export function fallbackSky(g) { return _bg.set(g.env && g.env.nightFactor > 0.5 ? 0x0a0f1a : 0x9cc8e8); }

// ---------------------------------------------------------------------------------------------------------------
// [YP] Canlı dış görünüm — tüm iç mekânlar için ortak yardımcı (villadaki [V3] yönteminin genelleştirilmiş hâli).
// İç mekân sahnesi kendi yerel çerçevesinde kurulur (kapı +z duvarında). ctx.liveOut = { off, yaw } bu çerçeveyi dünyaya
// bağlar: dünya = R(yaw)·yerel + off. Çizim geçişi önce ŞEHRİ aynı kameranın dünya karşılığıyla çizer, derinliği temizler,
// sonra iç mekânı üstüne çizer. Cam yerine "derinlik maskesi" düzlemi çizilir (renk yazmaz, derinlik yazar, duvardan önce):
// duvar kutusu cam alanında elenir, arkadaki gerçek şehir görünür. Küp yakalama yok (ilk giriş işi yok), trafik/gün/hava canlı.
// Şehrin bu binası örneklenmiş kabuk olduğundan gizlenemez; kabuk yalnız ön yüzlü çizildiği için içeriden görünmez.
const _cp = new THREE.Vector3(), _cq = new THREE.Quaternion(), _yq = new THREE.Quaternion(), _Y = new THREE.Vector3(0, 1, 0), _pv = new THREE.Vector3();
let LIVE_RP = null;

// İç mekânı dünyadaki binaya bağla (kurucudan sonra: ctx.d bilinir). Kapı duvarının dış yüzü bina cephesine oturur.
export function bindLiveOutside(ctx, door) {
  const b = ctx.building || {}, dn = b.door || door || {};
  const nx = dn.nx || 0, nz = dn.nz === undefined && !dn.nx ? 1 : dn.nz || 0;
  // cephe noktası: binanın kapı kaydı (cepheden 0,05 m dışarıda) ya da kapı etkileşim noktası (cepheden 0,8 m dışarıda)
  const fx = b.door ? b.door.x : door.x - nx * 0.8, fz = b.door ? b.door.z : door.z - nz * 0.8;
  const yaw = Math.atan2(nx, nz), c = Math.cos(yaw), s = Math.sin(yaw), wz = (ctx.d || 10) / 2 + 0.3;
  // R(yaw)·(0,0,wz) = (s·wz, 0, c·wz) → off = cephe − bu
  ctx.liveOut = { off: new THREE.Vector3(fx - s * wz, (ctx.floorY || 0), fz - c * wz), yaw };
  _yq.setFromAxisAngle(_Y, yaw); ctx.liveOut.q = _yq.clone();
  return ctx.liveOut;
}

// Yerel → dünya (konum): v'yi yerinde dönüştürür
function toWorld(L, v) { return v.applyQuaternion(L.q).add(L.off); }
function toLocal(L, v) { _yq.copy(L.q).invert(); return v.sub(L.off).applyQuaternion(_yq); }

// Çizim geçişine kanca (bir kez). Villanın [V3] kancasıyla zincirlenir: ctx.liveOut yoksa önceki çizim aynen çalışır.
export function installLiveOutside(g) {
  const rp = g.renderPass;
  if (!rp || rp.__yp) return;
  rp.__yp = true; LIVE_RP = rp;
  const orig = rp.render.bind(rp);
  rp.render = function (r, wb, rb, dt, mask) {
    const ctx = g.player && g.player.inInterior, L = ctx && ctx.liveOut;
    if (!L || rp.scene !== ctx.scene) return orig(r, wb, rb, dt, mask);
    const cam = rp.camera;
    _cp.copy(cam.position); _cq.copy(cam.quaternion);
    cam.position.applyQuaternion(L.q).add(L.off); cam.quaternion.premultiply(L.q); cam.updateMatrixWorld();
    const pr = g.player.model && g.player.model.root;
    rp.scene = g.scene;
    try { orig(r, wb, rb, dt, mask); } finally {
      rp.scene = ctx.scene;
      cam.position.copy(_cp); cam.quaternion.copy(_cq); cam.updateMatrixWorld();
    }
    void pr;
    const ac = r.autoClear; r.autoClear = false;
    r.setRenderTarget(rp.renderToScreen ? null : rb);
    r.clearDepth();
    r.render(ctx.scene, cam);
    r.autoClear = ac;
  };
}

// İç mekândayken dış dünya durmaz (pencereden görünen trafik, tekne, sokak ışıkları): bu sistemler oyuncu/kamera konumunu
// dünya çerçevesinde bekler; o süre için konumlar dünyaya taşınır, fizik şehir çarpışmasına, NPC listesi saklı şehir listesine döner.
export function liveOutsideTick(g, ctx, dt) {
  const L = ctx.liveOut; if (!L) return;
  const p = g.player, ph = g.physics, N = g.npcs, cam = g.camera.position;
  const act = ph.active, im = ph.interiorMode, list = N.list, grp = N.group;
  _pv.copy(p.pos); const cv = cam.clone();
  toWorld(L, p.pos); toWorld(L, cam);
  ph.active = ph.city; ph.interiorMode = false;
  N.list = N.saved || []; N.group = N.cityGroup;
  p.inInterior = null;
  try {
    g.vehicles.update(dt); g.traffic.update(dt); if (g.boats) g.boats.update(dt); if (g.ships) g.ships.update(dt);
    if (g.nightLights) g.nightLights.update(dt, cam);
  } catch (e) { console.warn('iç mekân dünya adımı', e); }
  p.inInterior = ctx;
  N.list = list; N.group = grp;
  ph.active = act; ph.interiorMode = im;
  p.pos.copy(_pv); cam.copy(cv);
}

// Canlı pencere: derinlik maskesi (cam alanı) + çok hafif soğuk cam tonu (yansıma hissi). Maske duvar kutusundan ÖNCE çizilir.
let MASK = null, TINT = null;
export function liveWindowMats() {
  if (!MASK) {
    MASK = new THREE.MeshBasicMaterial({ colorWrite: false });
    TINT = new THREE.MeshBasicMaterial({ color: 0xcfe0ea, transparent: true, opacity: 0.1, depthWrite: false });
    MASK.userData.shared = TINT.userData.shared = true;
  }
  return { mask: MASK, tint: TINT };
}
void toLocal;
