import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface BrandConfig {
  shopName: string;
  shopSubtitle: string;
  shopDistrict: string;
  shopAddress: string;
  shopWhatsapp: string;
  shopLogoUrl: string | null;
}

export const DEFAULT_BRAND: BrandConfig = {
  shopName: 'SEUBAST',
  shopSubtitle: 'Barbería Selecta · Madrid',
  shopDistrict: 'Madrid · Estudio de Autor',
  shopAddress: 'C. de Suecia, 73 · 28022 Madrid',
  shopWhatsapp: '+34 611 000 000',
  shopLogoUrl: null,
};

export const MADRID_BRAND_PRESETS: { label: string; config: BrandConfig }[] = [
  {
    label: 'SEUBAST Madrid (Original)',
    config: DEFAULT_BRAND,
  },
  {
    label: 'Salamanca Barber Club',
    config: {
      shopName: 'SALAMANCA CLUB',
      shopSubtitle: 'Alta Barbería · Barrio de Salamanca',
      shopDistrict: 'Barrio de Salamanca · Madrid',
      shopAddress: 'C. de Claudio Coello, 48 · 28001 Madrid',
      shopWhatsapp: '+34 611 000 000',
      shopLogoUrl: null,
    },
  },
  {
    label: 'Malasaña Cuts Studio',
    config: {
      shopName: 'MALASAÑA CUTS',
      shopSubtitle: 'Urban Grooming & Fade Studio',
      shopDistrict: 'Malasaña · Madrid Centro',
      shopAddress: 'C. del Pez, 24 · 28004 Madrid',
      shopWhatsapp: '+34 611 000 000',
      shopLogoUrl: null,
    },
  },
  {
    label: 'Chamberí Gentleman',
    config: {
      shopName: 'CHAMBERÍ 1984',
      shopSubtitle: 'Barbería Clásica y Tendencias',
      shopDistrict: 'Chamberí · Ponzano, Madrid',
      shopAddress: 'C. de Ponzano, 52 · 28003 Madrid',
      shopWhatsapp: '+34 611 000 000',
      shopLogoUrl: null,
    },
  },
];

interface BrandStore extends BrandConfig {
  updateBrand: (partial: Partial<BrandConfig>) => void;
  applyPreset: (config: BrandConfig) => void;
  resetBrand: () => void;
}

export const useBrandStore = create<BrandStore>()(
  persist(
    (set) => ({
      ...DEFAULT_BRAND,
      updateBrand: (partial) => set((state) => ({ ...state, ...partial })),
      applyPreset: (config) => set(() => ({ ...config })),
      resetBrand: () => set(() => ({ ...DEFAULT_BRAND })),
    }),
    {
      name: 'seubast-white-label-brand',
    }
  )
);

export function normalizeSpanishWhatsapp(rawPhone: string): string {
  const digits = (rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 9 && (digits.startsWith('6') || digits.startsWith('7') || digits.startsWith('9'))) {
    return `34${digits}`;
  }
  return digits;
}

export function buildWhatsappDirectUrl(rawPhone: string, message: string): string {
  const normalized = normalizeSpanishWhatsapp(rawPhone);
  const encoded = encodeURIComponent(message);
  if (normalized) {
    return `https://wa.me/${normalized}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

export function buildBrandedAppUrl(brand: BrandConfig, customBaseUrl?: string): string {
  const origin =
    (customBaseUrl || '').trim().replace(/\/+$/, '') ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://seubast.es');

  const params = new URLSearchParams();
  if (brand.shopName && brand.shopName !== DEFAULT_BRAND.shopName) {
    params.set('shop', brand.shopName.trim());
  }
  if (brand.shopDistrict && brand.shopDistrict !== DEFAULT_BRAND.shopDistrict) {
    params.set('barrio', brand.shopDistrict.trim());
  }
  if (brand.shopWhatsapp && brand.shopWhatsapp !== DEFAULT_BRAND.shopWhatsapp) {
    params.set('wa', normalizeSpanishWhatsapp(brand.shopWhatsapp));
  }
  if (brand.shopAddress && brand.shopAddress !== DEFAULT_BRAND.shopAddress) {
    params.set('dir', brand.shopAddress.trim());
  }

  const qs = params.toString();
  return `${origin}/${qs ? `?${qs}` : ''}#ai-stylist`;
}

export function hydrateBrandFromUrl(): void {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(window.location.search);
  const shop = params.get('shop');
  const barrio = params.get('barrio');
  const wa = params.get('wa');
  const dir = params.get('dir');

  if (!shop && !barrio && !wa && !dir) return;

  const partial: Partial<BrandConfig> = {};
  if (shop) partial.shopName = shop;
  if (barrio) partial.shopDistrict = barrio;
  if (wa) partial.shopWhatsapp = wa.startsWith('+') ? wa : `+${wa}`;
  if (dir) partial.shopAddress = dir;

  useBrandStore.getState().updateBrand(partial);
}

