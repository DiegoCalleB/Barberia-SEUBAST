// Registro único de marcas (presets) y saneado de entradas por URL.
//
// Este módulo es puro a propósito: no importa zustand ni toca `window`,
// para que la lógica de URL/saneado se pueda verificar fuera del navegador
// (ver scripts/verify-fase5.ts). `brandStore.ts` lo consume y re-exporta
// los tipos y presets para no romper los imports existentes.

// Catálogo de estilos propio de cada barbería (Fase 8: ya se consume).
// Los ids referencian las constantes globales de src/constants.ts:
// haircutIds → HAIRCUT_STYLES, beardIds → BEARD_STYLES,
// combinedIds → COMBINED_STYLES (p. ej. 'taper-fade', 'beard-short',
// 'look-urban-taper').
// Semántica: si `catalog` falta, o falta un grupo dentro de él, ese grupo
// usa el catálogo por defecto completo (todas las constantes actuales).
// El catálogo se define aquí, en el registro, y NO se acepta por URL.
// La resolución a listas de estilos vive en src/lib/catalog.ts
// (resolveBrandCatalog), que es lo que consumen AIStylist, BookingModal
// y Styles.

// Estilo propio de la barbería: un corte suyo que no está en la biblioteca
// común. La `imageUrl` es la foto que la barbería ya publica (p. ej. en su
// Instagram); al resolverse el catálogo se sanea con el mismo criterio que
// los logos (solo http/https) y el estilo se fusiona en la lista de su
// categoría, así se muestra en el catálogo y se puede elegir para reservar.
// El try-on lo trata como un estilo más a través de su prompt de texto
// (nombre + descripción); la imagen remota no se envía como foto de
// referencia a la IA (ver nota en catalog.ts).
export interface CustomBrandStyle {
  id: string;
  name: string;
  category: 'hair' | 'beard' | 'combined';
  imageUrl: string;
  description?: string;
  price?: number;
  duration?: number;
}

export interface BrandCatalog {
  haircutIds?: string[];
  beardIds?: string[];
  combinedIds?: string[];
  customStyles?: CustomBrandStyle[];
}

// ---------------------------------------------------------------------------
// Packs de catálogo por tipo de local (Fase 8).
//
// Son el mecanismo del «catálogo generado»: las barberías no tienen un
// catálogo hecho, así que una barbería nueva arranca el día uno con un
// pack entero que encaja con su posicionamiento, y solo tiene que validar
// («esto sí, esto no»). Cada pack es una selección de ids REALES de
// src/constants.ts (verificado en scripts/verify-fase8.ts).
// ---------------------------------------------------------------------------

export type CatalogPackId = 'clasica' | 'urbana' | 'unisex';

export const CATALOG_PACKS: Record<CatalogPackId, { label: string; catalog: BrandCatalog }> = {
  clasica: {
    label: 'Barbería clásica',
    catalog: {
      haircutIds: ['classic', 'side-part', 'pompadour', 'slick-back', 'taper-fade', 'quiff'],
      beardIds: ['beard-short', 'beard-boxed', 'beard-corporate', 'beard-clean-shave', 'beard-goatee'],
      combinedIds: ['look-classic-clean', 'look-executive'],
    },
  },
  urbana: {
    label: 'Urbana · degradados',
    catalog: {
      haircutIds: ['taper-fade', 'fade', 'crop', 'drop-fade', 'burst-fade', 'mullet', 'buzz', 'textured-fringe'],
      beardIds: ['beard-short', 'beard-chevron', 'beard-balbo', 'beard-vandyke'],
      combinedIds: ['look-urban-taper', 'look-malasana-crop'],
    },
  },
  unisex: {
    label: 'Unisex · tendencias',
    catalog: {
      haircutIds: ['crop', 'textured-fringe', 'flow', 'quiff', 'classic', 'taper-fade'],
      beardIds: ['beard-clean-shave', 'beard-short'],
      combinedIds: ['look-executive', 'look-classic-clean'],
    },
  },
};

// Tema visual de la barbería: su color de acento y su ambiente. Es la
// identidad que el cliente reconoce (logo, color, tipo de titular)
// sobre UNA estructura compartida: no hay un diseño a mano por
// barbería, hay tokens. La lógica (saneado, paleta, resolución
// configuración → override del panel y traducción a variables CSS)
// vive en src/lib/brandTheme.ts. Como el catálogo, el tema se define
// aquí, en el registro, y NO se acepta por URL; el barbero puede
// probarse otro en su panel como override de este aparato
// (lib/brandOverrides.ts), pero el tema «oficial» — el que enseñan
// sus fichas públicas — es el de esta configuración.
export type BrandAmbience = 'clasico' | 'urbano' | 'minimal';

export interface BrandTheme {
  // Color de acento en formato #RRGGBB (saneado en brandTheme.ts).
  accent?: string;
  ambience?: BrandAmbience;
}

export interface BrandConfig {
  shopName: string;
  shopSubtitle: string;
  shopDistrict: string;
  shopAddress: string;
  shopWhatsapp: string;
  shopLogoUrl: string | null;
  catalog?: BrandCatalog;
  // Tema visual propio (color + ambiente). Sin tema, la marca se ve
  // EXACTAMENTE como el diseño de siempre: la marca por defecto no
  // define ninguno a propósito.
  theme?: BrandTheme;
  // Enlace de reservas PROPIO de la barbería (su agenda en Fresha,
  // Booksy o el sistema que ya use). El producto no compite con su
  // sistema de reservas: la reserva ATERRIZA en él. Sin rellenar en
  // ninguna marca demo (nada de enlaces reales de nadie); el barbero
  // lo pone desde su panel como override (lib/brandOverrides.ts) y,
  // cuando existe, el paso final de la reserva ofrece como acción
  // principal el botón que abre ese enlace.
  bookingUrl?: string;
}

// La marca por defecto (SEUBAST) no define `catalog` a propósito: es la
// demo original y muestra la biblioteca completa de estilos.
export const DEFAULT_BRAND: BrandConfig = {
  shopName: 'SEUBAST',
  shopSubtitle: 'Barbería Selecta · Madrid',
  shopDistrict: 'Madrid · Estudio de Autor',
  shopAddress: 'C. de Suecia, 73 · 28022 Madrid',
  shopWhatsapp: '+34 611 000 000',
  shopLogoUrl: null,
};

export interface BrandPreset {
  slug: string;
  label: string;
  config: BrandConfig;
}

// Fuente única de presets. El `slug` es la ruta canónica: /b/<slug>.
export const BRAND_PRESETS: BrandPreset[] = [
  {
    slug: 'seubast',
    label: 'SEUBAST Madrid (Original)',
    config: DEFAULT_BRAND,
  },
  {
    slug: 'salamanca',
    label: 'Salamanca Barber Club',
    config: {
      shopName: 'SALAMANCA CLUB',
      shopSubtitle: 'Alta Barbería · Barrio de Salamanca',
      shopDistrict: 'Barrio de Salamanca · Madrid',
      shopAddress: 'C. de Claudio Coello, 48 · 28001 Madrid',
      shopWhatsapp: '+34 611 000 000',
      shopLogoUrl: null,
      // Alta barbería de barrio premium: pack clásica.
      catalog: CATALOG_PACKS.clasica.catalog,
      // Tema: clásico de manual — serif y oro viejo.
      theme: { ambience: 'clasico', accent: '#C9A227' },
    },
  },
  {
    slug: 'malasana',
    label: 'Malasaña Cuts Studio',
    config: {
      shopName: 'MALASAÑA CUTS',
      shopSubtitle: 'Urban Grooming & Fade Studio',
      shopDistrict: 'Malasaña · Madrid Centro',
      shopAddress: 'C. del Pez, 24 · 28004 Madrid',
      shopWhatsapp: '+34 611 000 000',
      shopLogoUrl: null,
      // Estudio urbano de degradados: pack urbana.
      catalog: CATALOG_PACKS.urbana.catalog,
      // Tema: urbano — titulares sans en mayúsculas y naranja quemado.
      theme: { ambience: 'urbano', accent: '#E4572E' },
    },
  },
  {
    slug: 'chamberi',
    label: 'Chamberí Gentleman',
    config: {
      shopName: 'CHAMBERÍ 1984',
      shopSubtitle: 'Barbería Clásica y Tendencias',
      shopDistrict: 'Chamberí · Ponzano, Madrid',
      shopAddress: 'C. de Ponzano, 52 · 28003 Madrid',
      shopWhatsapp: '+34 611 000 000',
      shopLogoUrl: null,
      // «Clásica y Tendencias» en una calle de público mixto como Ponzano:
      // pack unisex/tendencias (sin barbas largas, foco en corte y flow).
      catalog: CATALOG_PACKS.unisex.catalog,
      // Tema: minimal — limpio, claro, con aire; acento piedra.
      theme: { ambience: 'minimal', accent: '#CFC9BE' },
    },
  },
  {
    slug: 'gracia',
    label: 'Gràcia Barber Co. (Barcelona)',
    config: {
      shopName: 'GRÀCIA BARBER CO.',
      shopSubtitle: 'Barberia i Tendències · Gràcia',
      shopDistrict: 'Gràcia · Barcelona',
      shopAddress: 'Carrer de Verdi, 32 · 08012 Barcelona',
      shopWhatsapp: '+34 611 000 001',
      shopLogoUrl: null,
      // Barrio de público mixto y de tendencias: pack unisex, sin propios.
      catalog: CATALOG_PACKS.unisex.catalog,
      // Tema: minimal con un toque salvia, de estudio de barrio.
      theme: { ambience: 'minimal', accent: '#A3B18A' },
    },
  },
  {
    slug: 'ruzafa',
    label: 'Ruzafa Fade Lab (Valencia)',
    config: {
      shopName: 'RUZAFA FADE LAB',
      shopSubtitle: 'Fade Studio & Urban Grooming',
      shopDistrict: 'Ruzafa · Valencia',
      shopAddress: 'Calle de Sueca, 21 · 46006 Valencia',
      shopWhatsapp: '+34 611 000 002',
      shopLogoUrl: null,
      // Estudio de degradados en el barrio de moda: pack urbana, sin propios.
      catalog: CATALOG_PACKS.urbana.catalog,
      // Tema: urbano en rojo barbero, distinto del naranja de Malasaña.
      theme: { ambience: 'urbano', accent: '#C0392B' },
    },
  },
  {
    slug: 'triana',
    label: 'Triana Clásica (Sevilla)',
    config: {
      shopName: 'TRIANA CLÁSICA',
      shopSubtitle: 'Barbería Clásica de Barrio',
      shopDistrict: 'Triana · Sevilla',
      shopAddress: 'Calle Betis, 14 · 41010 Sevilla',
      shopWhatsapp: '+34 611 000 003',
      shopLogoUrl: null,
      // Barbería de toda la vida a orillas del Guadalquivir: pack clasica.
      catalog: CATALOG_PACKS.clasica.catalog,
      // Tema: clásico en bronce, más sobrio que el oro de Salamanca.
      theme: { ambience: 'clasico', accent: '#B08D57' },
    },
  },
  {
    slug: 'bilbao',
    label: 'Zazpi Kaleak (Bilbao)',
    config: {
      shopName: 'ZAZPI KALEAK',
      shopSubtitle: 'Barbería del Casco Viejo',
      shopDistrict: 'Casco Viejo · Bilbao',
      shopAddress: 'Somera Kalea, 8 · 48005 Bilbao',
      shopWhatsapp: '+34 611 000 004',
      shopLogoUrl: null,
      // Tema: clásico con el acento por defecto del ambiente (oro viejo).
      theme: { ambience: 'clasico' },
      // Pack clasica más dos firmas de la casa (un corte y una barba).
      catalog: {
        ...CATALOG_PACKS.clasica.catalog,
        customStyles: [
          {
            id: 'corte-somera',
            name: 'Corte Somera',
            category: 'hair',
            imageUrl: 'https://images.unsplash.com/photo-1503951914875-452162b0f3f1',
            description: 'Degradado medio con textura natural arriba, el corte de la casa en el Casco Viejo.',
            price: 19,
            duration: 45,
          },
          {
            id: 'barba-del-nervion',
            name: 'Barba del Nervión',
            category: 'beard',
            imageUrl: 'https://images.unsplash.com/photo-1599351431202-1e0f0137899a',
            description: 'Barba cuidada de longitud media, perfilada a navaja con acabado natural.',
            price: 14,
            duration: 30,
          },
        ],
      },
    },
  },
  {
    slug: 'zaragoza',
    label: 'Ebro Cuts (Zaragoza)',
    config: {
      shopName: 'EBRO CUTS',
      shopSubtitle: 'Urban Cuts & Fade Studio',
      shopDistrict: 'Centro · Zaragoza',
      shopAddress: 'Calle de Alfonso I, 17 · 50003 Zaragoza',
      shopWhatsapp: '+34 611 000 005',
      shopLogoUrl: null,
      // Tema: urbano en azul Ebro, el río de la casa.
      theme: { ambience: 'urbano', accent: '#2F6690' },
      // Pack urbana más dos firmas de la casa (un corte y un combinado).
      catalog: {
        ...CATALOG_PACKS.urbana.catalog,
        customStyles: [
          {
            id: 'crop-del-ebro',
            name: 'Crop del Ebro',
            category: 'hair',
            imageUrl: 'https://images.unsplash.com/photo-1585747860715-2ba37e788b70',
            description: 'Crop texturizado con flequillo corto y degradado limpio, el favorito del estudio.',
            price: 17,
            duration: 40,
          },
          {
            id: 'look-pilar',
            name: 'Look Pilar',
            category: 'combined',
            imageUrl: 'https://images.unsplash.com/photo-1622286342621-4bd786c2447c',
            description: 'Look completo de la casa: crop texturizado con barba arreglada y perfilada.',
            price: 26,
            duration: 60,
          },
        ],
      },
    },
  },
  {
    slug: 'lavapies',
    label: 'Lavapiés Studio (Madrid)',
    config: {
      shopName: 'LAVAPIÉS STUDIO',
      shopSubtitle: 'Estudio Unisex de Tendencias',
      shopDistrict: 'Lavapiés · Madrid',
      shopAddress: 'Calle de Argumosa, 11 · 28012 Madrid',
      shopWhatsapp: '+34 611 000 006',
      shopLogoUrl: null,
      // Tema: minimal con el acento por defecto del ambiente (piedra).
      theme: { ambience: 'minimal' },
      // Pack unisex más la firma fluida de la casa.
      catalog: {
        ...CATALOG_PACKS.unisex.catalog,
        customStyles: [
          {
            id: 'flow-lavapies',
            name: 'Flow Lavapiés',
            category: 'hair',
            imageUrl: 'https://images.unsplash.com/photo-1621605815971-fbc98d665033',
            description: 'Melena fluida con movimiento natural y puntas texturizadas, estilo propio del estudio.',
            price: 18,
            duration: 45,
          },
        ],
      },
    },
  },
];

// Compatibilidad: el modal B2B consume esta forma { label, config }.
export const MADRID_BRAND_PRESETS: BrandPreset[] = BRAND_PRESETS;

export function findBrandPresetBySlug(slug: string | null | undefined): BrandPreset | undefined {
  const clean = sanitizeSlug(slug);
  if (!clean) return undefined;
  return BRAND_PRESETS.find((preset) => preset.slug === clean);
}

// ---------------------------------------------------------------------------
// Saneado de valores que entran por URL (ruta /b/:slug o query string).
// Regla general: un valor inválido devuelve null y el llamador usa el
// preset/defecto para ese campo; nunca se rompe la página.
// ---------------------------------------------------------------------------

export const BRAND_FIELD_LIMITS = {
  shopName: 60,
  shopSubtitle: 80,
  shopDistrict: 80,
  shopAddress: 120,
  shopLogoUrl: 2048,
  bookingUrl: 2048,
  slug: 40,
  origen: 24,
} as const;

const CONTROL_CHARS = /[\u0000-\u001F\u007F]/g;

export function sanitizeBrandText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value
    .replace(CONTROL_CHARS, ' ')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
    .trim();
  return cleaned ? cleaned : null;
}

export function sanitizeSlug(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim().toLowerCase().slice(0, BRAND_FIELD_LIMITS.slug);
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(clean) ? clean : null;
}

// Acepta el mismo criterio que normalizeSpanishWhatsapp (brandStore) pero
// validando: móvil/fijo español de 9 dígitos, español con prefijo 34, o
// internacional de 10 a 15 dígitos. Devuelve el formato visible «+<dígitos>».
export function sanitizeWhatsapp(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const digits = value.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 9 && /^[679]/.test(digits)) return `+34${digits}`;
  if (digits.length === 11 && digits.startsWith('34')) return `+${digits}`;
  if (digits.length >= 10 && digits.length <= 15) return `+${digits}`;
  return null;
}

// Solo se aceptan logos remotos http/https llegados por URL. Los logos
// subidos desde la app (data URL de canvas) no pasan por esta función.
export function sanitizeLogoUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw || raw.length > BRAND_FIELD_LIMITS.shopLogoUrl) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

// El enlace de reservas de la barbería obedece al mismo criterio que
// los logos: solo http/https y con límite de longitud. Lo que no pase
// se descarta entero (null) y la reserva sigue su flujo de siempre.
export function sanitizeBookingUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw || raw.length > BRAND_FIELD_LIMITS.bookingUrl) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

// Origen medible de los carteles QR (?origen=espejo, ?origen=espera, ...).
// Token corto en minúsculas; cualquier otra cosa se descarta.
export function sanitizeOrigen(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim().toLowerCase().slice(0, BRAND_FIELD_LIMITS.origen);
  return /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(clean) ? clean : null;
}

// Sanea un parcial de marca llegado por query string. Las claves ausentes
// o inválidas simplemente no aparecen en el resultado.
export function sanitizeBrandPartial(raw: {
  shop?: string | null;
  barrio?: string | null;
  wa?: string | null;
  dir?: string | null;
  logo?: string | null;
}): Partial<BrandConfig> {
  const partial: Partial<BrandConfig> = {};
  const shopName = sanitizeBrandText(raw.shop, BRAND_FIELD_LIMITS.shopName);
  if (shopName) partial.shopName = shopName;
  const shopDistrict = sanitizeBrandText(raw.barrio, BRAND_FIELD_LIMITS.shopDistrict);
  if (shopDistrict) partial.shopDistrict = shopDistrict;
  const shopWhatsapp = sanitizeWhatsapp(raw.wa);
  if (shopWhatsapp) partial.shopWhatsapp = shopWhatsapp;
  const shopAddress = sanitizeBrandText(raw.dir, BRAND_FIELD_LIMITS.shopAddress);
  if (shopAddress) partial.shopAddress = shopAddress;
  const shopLogoUrl = sanitizeLogoUrl(raw.logo);
  if (shopLogoUrl) partial.shopLogoUrl = shopLogoUrl;
  return partial;
}

// ¿A qué preset corresponde esta configuración? Se compara por los campos
// visibles (nombre, barrio, dirección y WhatsApp ya saneados).
export function findBrandSlugForConfig(brand: BrandConfig): string | null {
  const digits = (phone: string) => phone.replace(/\D/g, '');
  const match = BRAND_PRESETS.find(
    (preset) =>
      preset.config.shopName === brand.shopName &&
      preset.config.shopDistrict === brand.shopDistrict &&
      preset.config.shopAddress === brand.shopAddress &&
      digits(preset.config.shopWhatsapp) === digits(brand.shopWhatsapp)
  );
  return match ? match.slug : null;
}

// Constructor puro de la URL pública de una marca:
// - Si la configuración es un preset → ruta canónica /b/<slug>.
// - Si es personalizada → query string (?shop=…&barrio=…&wa=…&dir=…&logo=…),
//   como hasta ahora, para no romper enlaces ya generados.
// En ambos casos se añade ?origen=<origen> si se indica, y el ancla
// #ai-stylist que usa la home.
export function buildBrandUrl(
  brand: BrandConfig,
  baseUrl: string,
  options?: { origen?: string | null }
): string {
  const origin = (baseUrl || '').trim().replace(/\/+$/, '');
  const origen = sanitizeOrigen(options?.origen);
  const slug = findBrandSlugForConfig(brand);

  if (slug) {
    const qs = origen ? `?origen=${encodeURIComponent(origen)}` : '';
    return `${origin}/b/${slug}${qs}#ai-stylist`;
  }

  const params = new URLSearchParams();
  if (brand.shopName && brand.shopName !== DEFAULT_BRAND.shopName) {
    params.set('shop', brand.shopName.trim());
  }
  if (brand.shopDistrict && brand.shopDistrict !== DEFAULT_BRAND.shopDistrict) {
    params.set('barrio', brand.shopDistrict.trim());
  }
  if (brand.shopWhatsapp && brand.shopWhatsapp !== DEFAULT_BRAND.shopWhatsapp) {
    params.set('wa', brand.shopWhatsapp.replace(/\D/g, ''));
  }
  if (brand.shopAddress && brand.shopAddress !== DEFAULT_BRAND.shopAddress) {
    params.set('dir', brand.shopAddress.trim());
  }
  const logo = sanitizeLogoUrl(brand.shopLogoUrl);
  if (logo) {
    params.set('logo', logo);
  }
  if (origen) {
    params.set('origen', origen);
  }

  const qs = params.toString();
  return `${origin}/${qs ? `?${qs}` : ''}#ai-stylist`;
}
