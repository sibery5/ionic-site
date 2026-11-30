// [Ş4] Havalimanı yaklaşma koridoru (engel sınırlama yüzeyi). Pist 1/2'ye güneyden (+z → −z) inen uçağın süzülüş hattının
// altındaki yapılar kısaltılır. Önceden koridorda 20 m'lik apartmanlar ve üstündeki çatı eşyası süzülüş hattına giriyordu
// (UÇ: z ≈ −100'de 27 m'lik engel uçağı durduruyordu).
// Süzülüş: teker koyma tdZ (eşikten 85 m içeride: ICAO kaydırılmış eşik gibi), eğim glide (≈ 3°). Yüzey: süzülüş hattının CLEAR m altı; koridor eşikte ±HW0, her metrede
// DIV kadar genişler (ICAO yaklaşma yüzeyinin oyun ölçeği).
export const APPROACH = { xc: 935, hw0: 36, div: 0.1, zT: -415, tdZ: -500, glide: 0.052, clear: 4, zEnd: 1000 };
// (x, z) noktasında yapıların çıkabileceği en büyük yükseklik; koridor dışında Infinity
export function approachCeiling(x, z) {
  const A = APPROACH;
  if (z < A.zT - 40 || z > A.zEnd) return Infinity;
  const d = Math.max(0, z - A.zT);
  if (Math.abs(x - A.xc) > A.hw0 + A.div * d) return Infinity;
  return Math.max(0, (z - A.tdZ) * A.glide - A.clear);
}
// Dikdörtgen (x0..x1, z0..z1) için en sıkı tavan (kuzey, yani piste yakın kenar belirleyici)
export function approachCeilingRect(x0, z0, x1, z1) {
  const A = APPROACH, z = Math.max(z0, A.zT - 40);
  if (z > z1) return Infinity;
  const d = Math.max(0, z - A.zT), hw = A.hw0 + A.div * d;
  if (x1 < A.xc - hw || x0 > A.xc + hw) {
    // uzak kenarda koridor daha geniş: güney kenarını da dene
    const d1 = Math.max(0, z1 - A.zT), hw1 = A.hw0 + A.div * d1;
    if (x1 < A.xc - hw1 || x0 > A.xc + hw1) return Infinity;
  }
  return Math.max(0, (z - A.tdZ) * A.glide - A.clear);
}
