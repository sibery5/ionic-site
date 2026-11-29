// İsteğe bağlı son işlem zinciri: (yüksek kalitede) GTAO ortam kapanması + sinematik renk düzenleme
// (kontrast, doygunluk, gölge/ışık ton ayrımı, vinyet, film greni, hafif renk sapması).
// Kullanım: const fx = addPostFX(composer, renderer, scene, camera, { quality }); her karede fx.update(env, dt)
import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';

export const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uSat: { value: 1.08 }, uContrast: { value: 1.06 }, uVig: { value: 0.32 },
    uShadowTint: { value: new THREE.Vector3(0.96, 1.0, 1.06) }, uHighTint: { value: new THREE.Vector3(1.05, 1.0, 0.94) },
    uGrain: { value: 0.025 }, uCA: { value: 0.0012 }, uFade: { value: 0 }, uPivot: { value: 0.3 }, uLift: { value: new THREE.Vector3(0, 0, 0) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uSat, uContrast, uVig, uGrain, uCA, uFade, uPivot; uniform vec3 uShadowTint, uHighTint, uLift; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5;
      vec3 c = vec3(texture2D(tDiffuse, vUv + d * uCA).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - d * uCA).b);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat);
      // [A5] kontrast logaritmik ve orta griye göre (tampon doğrusal HDR, ton eşleme sonra): eski (c-0.5)*k+0.5
      // HDR'de gölgeleri ezip parlakları sınırsız büyütüyordu; şimdi orta gri sabit, gölge/ışık simetrik açılır
      c = uPivot * pow(max(c, vec3(1e-5)) / uPivot, vec3(uContrast));
      float lp = l / (2.0 * uPivot);
      c *= mix(uShadowTint, uHighTint, smoothstep(0.15, 1.2, lp));
      c += uLift * uPivot * (1.0 - smoothstep(0.0, 0.6, lp)); // gölge tabanına çok hafif renk (gün batımında mor, gece lacivert)
      c *= 1.0 - uVig * smoothstep(0.3, 0.85, length(d) * 1.2);
      c += (h(vUv * 1000.0 + uTime) - 0.5) * uGrain;
      c = mix(c, vec3(0.0), uFade);
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }`,
};

export function addPostFX(composer, renderer, scene, camera, { quality = 'medium', insertAt = 1 } = {}) {
  const passes = [];
  let ao = null;
  if (quality === 'high') {
    const s = renderer.getSize(new THREE.Vector2());
    ao = new GTAOPass(scene, camera, s.x, s.y);
    ao.output = GTAOPass.OUTPUT.Default;
    ao.blendIntensity = 0.8;
    ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.0, scale: 1.0, samples: 12 });
    composer.insertPass(ao, insertAt);
    passes.push(ao);
  }
  // Parlama (bloom) geçişi main.js'te eklenir; eşiğini pozlamaya bağla: yalnız gerçekten parlak ışıklar
  // (güneş diski, lambalar, neon, şimşek) parlasın, gün ışığındaki beyaz duvar/gökyüzü değil.
  const bloom = composer.passes.find((p) => p && 'threshold' in p && 'strength' in p && 'radius' in p) || null;
  // HDR temizleme: parlama bulanıklığı tek bir NaN/Inf pikseli (yarı-float taşması) tüm ekrana yayıp
  // görüntüyü karartabilir; parlamadan önce NaN/Inf'i sıfırla ve aşırı değerleri kırp.
  const clean = new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main(){ vec4 c = texture2D(tDiffuse, vUv);
        if (any(isnan(c.rgb))) c.rgb = vec3(0.0);                           // NaN → 0
        gl_FragColor = vec4(clamp(c.rgb, vec3(0.0), vec3(60.0)), c.a); }`,  // ±Inf ve taşma → [0, 60]: parlak yüzey siyah değil parlak kalır
  });
  const bi = bloom ? composer.passes.indexOf(bloom) : 1;
  composer.insertPass(clean, Math.max(1, bi));
  passes.push(clean);
  const grade = new ShaderPass(GradeShader);
  // OutputPass'tan önce (son geçiş olarak değil) ekle
  composer.insertPass(grade, Math.max(1, composer.passes.length - 1));
  passes.push(grade);
  return {
    passes, grade, ao, bloom, clean,
    update(env, dt) {
      const u = grade.uniforms;
      u.uTime.value += dt || 0.016;
      if (!env) return;
      const n = env.nightFactor, rain = env.rainAmount || 0;
      // [A5] orta gri: ekranda ~%18 griye denk gelen sahne değeri (ACES öncesi pozlama çarpanı)
      u.uPivot.value = 0.18 / Math.max(0.05, env.exposure || 0.62);
      // altın saat: güneş ufka yakınken ışıklar sıcak/turuncu, gölgeler morumsu; bulut/yağmur etkiyi söndürür
      const e = env.sunDir ? env.sunDir.y : 0.5, ovc = Math.min(1, Math.max(0, ((env.cloudCover || 0) - 0.35) / 0.6));
      const gold = Math.max(0, Math.min(1, (0.32 - e) / 0.28)) * (1 - n) * (1 - ovc * 0.8) * (1 - rain);
      const fogK = env.fogK || 0;
      // gece: soğuk gölgeler, sıcak ışıklar; yağmur/sis: daha soluk
      u.uSat.value = 1.07 + gold * 0.08 - rain * 0.18 - n * 0.04 - fogK * 0.15;
      u.uContrast.value = 1.06 + n * 0.04 + gold * 0.03 - fogK * 0.08 - rain * 0.03;
      u.uShadowTint.value.set(0.96 - n * 0.06 + gold * 0.02, 1.0 - gold * 0.03, 1.05 + n * 0.1 + gold * 0.04);
      u.uHighTint.value.set(1.04 + n * 0.04 + gold * 0.08, 1.0 + gold * 0.01, 0.95 - n * 0.04 - gold * 0.1);
      u.uLift.value.set(0.012 * gold + 0.004 * n, 0.004 * gold + 0.006 * n, 0.018 * gold + 0.016 * n);
      if (bloom) {
        // sahne-doğrusal eşik: ekranda ~beyaza ulaşan değerin biraz üstü (ACES: x*pozlama/0.6 ~ 2.2)
        const ex = env.exposure || 0.62;
        bloom.threshold = (2.0 - n * 0.9) * 0.6 / ex;
        bloom.strength = 0.22 + n * 0.3 + rain * 0.1;
        bloom.radius = 0.55;
      }
    },
    setSize(w, h) { if (ao) ao.setSize(w, h); },
  };
}
