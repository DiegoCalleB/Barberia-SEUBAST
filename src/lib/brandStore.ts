import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  BrandConfig,
  DEFAULT_BRAND,
  buildBrandUrl,
  findBrandPresetBySlug,
  sanitizeBrandPartial,
  sanitizeOrigen,
  sanitizeSlug,
} from './brands';

// La definición de marcas, presets y el saneado viven en ./brands (módulo
// puro y verificable). Aquí se re-exporta para no romper imports existentes.
export type { BrandConfig, BrandPreset, BrandTheme, BrandAmbience } from './brands';
export { DEFAULT_BRAND, BRAND_PRESETS, MADRID_BRAND_PRESETS } from './brands';

interface BrandStore extends BrandConfig {
  // Atribución de la visita: slug canónico resuelto (/b/:slug) y origen
  // medible del cartel QR (?origen=espejo, ?origen=espera...). Se captura
  // al hidratar desde la URL para que una futura analítica lo consuma;
  // de momento no se envía a ningún sitio.
  brandSlug: string | null;
  brandOrigen: string | null;
  updateBrand: (partial: Partial<BrandConfig>) => void;
  applyPreset: (config: BrandConfig, slug?: string | null) => void;
  setBrandAttribution: (slug: string | null, origen: string | null) => void;
  resetBrand: () => void;
}

export const useBrandStore = create<BrandStore>()(
  persist(
    (set) => ({
      ...DEFAULT_BRAND,
      brandSlug: null,
      brandOrigen: null,
      updateBrand: (partial) => set((state) => ({ ...state, ...partial })),
      applyPreset: (config, slug) =>
        set(() => ({
          ...config,
          // El tema se fija SIEMPRE desde el preset aplicado: como es
          // opcional, un preset sin tema tiene que limpiar el de la
          // marca anterior (el merge de zustand conservaría la clave
          // ausente y Salamanca heredaría el color de otra barbería).
          theme: config.theme,
          ...(slug !== undefined ? { brandSlug: slug } : {}),
        })),
      setBrandAttribution: (brandSlug, brandOrigen) => set(() => ({ brandSlug, brandOrigen })),
      resetBrand: () =>
        set(() => ({ ...DEFAULT_BRAND, theme: undefined, brandSlug: null, brandOrigen: null })),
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

export function buildBrandedAppUrl(
  brand: BrandConfig,
  customBaseUrl?: string,
  options?: { origen?: string | null }
): string {
  const origin =
    (customBaseUrl || '').trim().replace(/\/+$/, '') ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://seubast.es');
  return buildBrandUrl(brand, origin, options);
}

// Hidrata la marca desde la URL actual, con saneado de todo lo que entra:
// 1. Ruta canónica /b/:slug (y la vista integrable /embed/:slug, Fase 8)
//    → aplica el preset completo del registro, sin depender de
//    localStorage.
// 2. Query string (?shop=…&barrio=…&wa=…&dir=…&logo=…) → compatibilidad
//    con los enlaces ya generados; cada valor se sanea y los inválidos
//    se ignoran campo a campo.
// 3. ?origen=… → se captura saneado en el store (brandOrigen) junto al
//    slug resuelto (brandSlug) para futura analítica.
export function hydrateBrandFromUrl(): void {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(window.location.search);

  const pathMatch = window.location.pathname.match(/^\/(?:b|embed)\/([^/]+)\/?$/);
  const pathSlug = pathMatch ? sanitizeSlug(decodeURIComponent(pathMatch[1])) : null;
  const preset = pathSlug ? findBrandPresetBySlug(pathSlug) : undefined;

  const partial = sanitizeBrandPartial({
    shop: params.get('shop'),
    barrio: params.get('barrio'),
    wa: params.get('wa'),
    dir: params.get('dir'),
    logo: params.get('logo'),
  });
  const origen = sanitizeOrigen(params.get('origen'));

  const store = useBrandStore.getState();
  if (preset) {
    store.applyPreset(preset.config, preset.slug);
  }
  if (Object.keys(partial).length > 0) {
    store.updateBrand(partial);
  }
  store.setBrandAttribution(preset ? preset.slug : null, origen);
}
