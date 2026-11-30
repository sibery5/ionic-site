// [Ş4] Adlı tabelalar. Bar sokağındaki barlar "KAFE" genel tabelasıyla çıkıyordu (tür 'kafe', tabela türden seçiliyordu).
// Bar/meyhane ve kafeler artık kendi kurgusal adını taşır. Tabela atlası 4 × 16 = 64 göz: önce barlar, sonra kafeler;
// sığmayan ad genel türe düşer (tabela yine doğru tür adını gösterir).
export const BAR_NAMES = ['Kuzgun Bar', 'Gece Kuşu Meyhanesi', 'Çarşı Birahanesi', 'Kartal Pub', 'Liman Bar'];
export const KAFE_NAMES = ['Kahve Durağı', 'Fincan Kafe', 'Martı Kahvesi', 'Köşebaşı Kafe', 'Lale Kahve', 'Demlik Çay Evi', 'Sahaf Kafe', 'Çınaraltı', 'Mavi Kapı Kafe', 'Kumru Kahve', 'Sedir Kafe', 'Fıstık Kahve', 'Ihlamur Kafe', 'Rıhtım Kahvesi'];
const ATLAS_SLOTS = 64;
const NAMED = new Set();
const up = (s) => s.toLocaleUpperCase('tr');
const barColors = (n) => /meyhane/i.test(n) ? ['#0d2a1f', '#f2e2b0'] : /birahane/i.test(n) ? ['#4a2a08', '#ffd36b'] : ['#1a0d1f', '#ff9d3d'];
export function namedSignEntries(used) {
  const out = [];
  const push = (n, bg, fg) => { if (used + out.length >= ATLAS_SLOTS) return; out.push(['nm:' + n, up(n), bg, fg]); NAMED.add('nm:' + n); };
  out.push(['sp:tunel', 'TÜNEL · 1875', '#1d2a3a', '#f2e2b0'], ['sp:iskele', 'BÜYÜKADA İSKELESİ', '#13294b', '#f2c14e'], ['sp:iskele2', 'HEYBELİADA İSKELESİ', '#13294b', '#f2c14e']); // [Ş4] Tünel, Adalar iskeleleri
  for (const n of BAR_NAMES) push(n, ...barColors(n));
  for (const n of KAFE_NAMES) push(n, '#3a2414', '#f2d9a8');
  return out;
}
// Binanın adlı tabela anahtarı (atlasta yoksa null → tür tabelası)
export function namedSignKey(b) {
  if (!b.name || b.type !== 'kafe') return null;
  const k = 'nm:' + b.name;
  return NAMED.has(k) ? k : null;
}
