export interface BackgroundColorOption {
  hex: string;
  name: string;
}

export const DEFAULT_BG_COLOR = '#020617';

export const BACKGROUND_COLOR_OPTIONS: BackgroundColorOption[] = [
  { hex: '#020617', name: 'Varsayılan Gece' },
  { hex: '#000000', name: 'Siyah' },
  { hex: '#1F2937', name: 'Antrasit' },
  { hex: '#333333', name: 'Koyu Gri' },
  { hex: '#808080', name: 'Gri' },
  { hex: '#C0C0C0', name: 'Gümüş' },
  { hex: '#F5F5F5', name: 'Kırık Beyaz' },
  { hex: '#FFFFFF', name: 'Beyaz' },
  { hex: '#0F172A', name: 'Koyu Lacivert' },
  { hex: '#000080', name: 'Lacivert' },
  { hex: '#1E3A8A', name: 'Gece Mavisi' },
  { hex: '#0000FF', name: 'Mavi' },
  { hex: '#1F91DC', name: 'Açık Mavi' },
  { hex: '#38BDF8', name: 'Gök Mavisi' },
  { hex: '#00CED1', name: 'Turkuaz' },
  { hex: '#00FFFF', name: 'Camgöbeği' },
  { hex: '#006400', name: 'Koyu Yeşil' },
  { hex: '#10B981', name: 'Zümrüt Yeşili' },
  { hex: '#00FF00', name: 'Yeşil' },
  { hex: '#84CC16', name: 'Limon Yeşili' },
  { hex: '#556B2F', name: 'Zeytin Yeşili' },
  { hex: '#FFFF00', name: 'Sarı' },
  { hex: '#FFD700', name: 'Altın Sarısı' },
  { hex: '#FFA500', name: 'Turuncu' },
  { hex: '#FF7F50', name: 'Mercan' },
  { hex: '#ED9277', name: 'Somon' },
  { hex: '#FF0000', name: 'Kırmızı' },
  { hex: '#991B1B', name: 'Koyu Kırmızı' },
  { hex: '#800000', name: 'Bordo' },
  { hex: '#FF00FF', name: 'Magenta' },
  { hex: '#EC4899', name: 'Pembe' },
  { hex: '#FBCFE8', name: 'Açık Pembe' },
  { hex: '#800080', name: 'Mor' },
  { hex: '#A855F7', name: 'Eflatun' },
  { hex: '#4F46E5', name: 'İndigo' },
  { hex: '#E6E6FA', name: 'Lavanta' },
  { hex: '#8B4513', name: 'Kahverengi' },
  { hex: '#5C4033', name: 'Çikolata' },
  { hex: '#D6C1A6', name: 'Bej' },
  { hex: '#FFFDD0', name: 'Krem' },
];

/**
 * Verilen #HEX arka plan renginin açık (siyah yazı gerektiren) olup olmadığını hesaplar.
 */
export function isLightColor(hex?: string | null): boolean {
  if (!hex || typeof hex !== 'string') return false;
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (full.length !== 6) return false;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return false;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  return luminance > 145;
}

export function getBackgroundColorName(hex: string): string {
  const upper = hex.trim().toUpperCase();
  const found = BACKGROUND_COLOR_OPTIONS.find((c) => c.hex.toUpperCase() === upper);
  return found ? found.name : 'Özel Renk';
}
