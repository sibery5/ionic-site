// [A2] Ana menü arka planı: İstanbul'un simge noktalarında yavaş sinematik kamera turu.
// Her çekim ~16 sn: kamera iki nokta arasında yumuşakça kayar, hedefe bakar; çekimler arasında kesme.
// Maliyet: yalnız kamera konumu (bellek ayırma yok); çizim ana döngüde 30 FPS sınırıyla yapılır.
const SHOTS = [
  // [kamera başı x,y,z], [kamera sonu x,y,z], [bakış x,y,z]
  [[-270, 95, 170], [-10, 85, 175], [-110, 30, 10]], // Galata Kulesi
  [[120, 28, 135], [-120, 24, 128], [-520, 8, 130]], // Haliç boyunca, köprülerin altından
  [[70, 115, 720], [-250, 105, 735], [-90, 22, 545]], // Sultanahmet ve Ayasofya
  [[320, 55, 420], [315, 62, -120], [300, 18, -720]], // Boğaz boyunca kuzeye
  [[370, 150, -180], [360, 140, -520], [150, 10, -360]], // Dolmabahçe ve Beşiktaş
];
const DUR = 16;
const ease = (x) => x * x * (3 - 2 * x);
export function menuTour(cam, t) {
  const n = SHOTS.length, k = Math.floor(t / DUR) % n, f = ease((t % DUR) / DUR);
  const [a, b, l] = SHOTS[k];
  cam.position.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
  cam.lookAt(l[0], l[1], l[2]);
}
