// Datos y rutas de las páginas públicas de estilos (índices y fichas).
//
// Módulo puro a propósito (sin window ni zustand): lo consumen las
// páginas nuevas (src/components/StylePages.tsx), el deep link ?estilo=
// del espejo (AIStylist) y el generador del sitemap
// (scripts/sitemap-data.ts), y se verifica fuera del navegador en
// scripts/verify-paginas.ts.
//
// Todo sale de datos que ya existen: las constantes de src/constants.ts
// resueltas por el catálogo de cada marca (src/lib/catalog.ts). Aquí no
// se inventa ni un precio, ni una duración, ni una receta.

import { BarberRecipe, StyleOption } from '../constants';
import { BrandPreset, BRAND_PRESETS } from './brands';
import { CombinedStyle, ResolvedCatalog, resolveBrandCatalog } from './catalog';

export type StyleCategory = 'hair' | 'beard' | 'combined';

export const STYLE_CATEGORY_LABELS: Record<StyleCategory, string> = {
  hair: 'Cortes de pelo',
  beard: 'Arreglos de barba',
  combined: 'Pelo + barba',
};

// Forma única de estilo para índices y fichas, venga de la biblioteca
// (StyleOption) o de los combinados (que no traen receta propia, pero sí
// el pelo y la barba que los componen).
export interface CatalogStyleEntry {
  id: string;
  category: StyleCategory;
  name: string;
  description: string;
  image: string;
  price: number;
  duration: number;
  recipe?: BarberRecipe;
  // Solo en combinados: los estilos de la biblioteca que lo forman.
  hairId?: string;
  beardId?: string;
}

function optionToEntry(style: StyleOption, category: 'hair' | 'beard'): CatalogStyleEntry {
  return {
    id: style.id,
    category,
    name: style.name,
    description: style.description,
    image: style.image,
    price: style.price,
    duration: style.duration,
    recipe: style.barberRecipe,
  };
}

function combinedToEntry(style: CombinedStyle): CatalogStyleEntry {
  return {
    id: style.id,
    category: 'combined',
    name: style.name,
    description: style.description,
    image: style.image,
    price: style.price,
    duration: style.duration,
    hairId: style.hairId || undefined,
    beardId: style.beardId || undefined,
  };
}

// Aplana un catálogo resuelto a la lista única de fichas, agrupada por
// categoría en el orden pelo → barba → combinados.
export function catalogEntries(catalog: ResolvedCatalog): CatalogStyleEntry[] {
  return [
    ...catalog.haircuts.map((style) => optionToEntry(style, 'hair')),
    ...catalog.beards.map((style) => optionToEntry(style, 'beard')),
    ...catalog.combined.map(combinedToEntry),
  ];
}

// El catálogo global (el de la marca por defecto, sin `catalog` en su
// registro) es la biblioteca completa de constantes.
export function allGlobalStyles(): CatalogStyleEntry[] {
  return catalogEntries(resolveBrandCatalog({}));
}

export function findStyleEntry(
  entries: readonly CatalogStyleEntry[],
  styleId: string | null | undefined
): CatalogStyleEntry | undefined {
  if (!styleId) return undefined;
  return entries.find((entry) => entry.id === styleId);
}

// Marcas cuyo catálogo resuelto incluye el estilo (para el bloque
// «Barberías que lo ofrecen» de la ficha global).
export function brandsOfferingStyle(styleId: string): BrandPreset[] {
  return BRAND_PRESETS.filter((preset) =>
    catalogEntries(resolveBrandCatalog(preset.config)).some((entry) => entry.id === styleId)
  );
}

// ---------------------------------------------------------------------------
// Meta descriptions de las fichas
//
// Única fuente, consumida por la SPA (usePageMeta en StylePages.tsx) y
// por el prerender (scripts/prerender.ts), para que el HTML estático y
// el documento tras montar React digan lo mismo. Antes ambas fichas
// (la global y la de cada barbería) usaban la descripción del catálogo
// a secas, así que el mismo estilo salía con LA MISMA meta description
// en N páginas distintas. Ahora cada ficha lleva la suya, con el
// estilo, la barbería y su ciudad cuando aplica, y el precio y la
// duración reales del catálogo — sin inventar nada.
// ---------------------------------------------------------------------------

function formatPrice(price: number): string {
  return `€${price.toFixed(2)}`;
}

export function globalStyleDescription(entry: CatalogStyleEntry): string {
  return `${entry.name} — ${entry.description} Precio orientativo: ${formatPrice(entry.price)} · ${entry.duration} min.`;
}

export function brandStyleDescription(
  entry: CatalogStyleEntry,
  brand: { shopName: string; shopDistrict: string }
): string {
  return `${entry.name} en ${brand.shopName} (${brand.shopDistrict}): ${entry.description} Precio: ${formatPrice(entry.price)} · ${entry.duration} min.`;
}

// ---------------------------------------------------------------------------
// Rutas públicas
// ---------------------------------------------------------------------------

export function stylesIndexPath(): string {
  return '/estilos';
}

export function stylePath(styleId: string): string {
  return `/estilos/${styleId}`;
}

export function brandStylesIndexPath(slug: string): string {
  return `/b/${slug}/estilos`;
}

export function brandStylePath(slug: string, styleId: string): string {
  return `/b/${slug}/estilos/${styleId}`;
}

// URL del espejo con el estilo preseleccionado (deep link ?estilo=):
// la home de la marca (o la global) con el ancla del estilista, que es
// donde AIStylist lee el parámetro al montar.
export function mirrorUrlForStyle(styleId: string, brandSlug?: string | null): string {
  const base = brandSlug ? `/b/${brandSlug}` : '/';
  return `${base}?estilo=${encodeURIComponent(styleId)}#ai-stylist`;
}

// ---------------------------------------------------------------------------
// Deep link ?estilo= → selección inicial del espejo.
//
// El espejo selecciona pelo y barba por separado, así que la resolución
// traduce cualquier estilo a esa pareja:
// - pelo → se selecciona ese pelo (categoría 'hair').
// - barba → se selecciona esa barba (categoría 'beard').
// - combinado → se seleccionan su pelo y su barba (categoría 'both').
// Devuelve null si el estilo no está en el catálogo dado (p. ej. la
// barbería no lo ofrece): el espejo ignora el parámetro y sigue su
// flujo normal, sin romperse.
// ---------------------------------------------------------------------------

export interface StyleDeepLinkSelection {
  hairId: string | null;
  beardId: string | null;
  category: 'hair' | 'beard' | 'both';
}

export function resolveStyleDeepLink(
  entries: readonly CatalogStyleEntry[],
  styleId: string | null | undefined
): StyleDeepLinkSelection | null {
  const entry = findStyleEntry(entries, styleId);
  if (!entry) return null;

  if (entry.category === 'hair') {
    return { hairId: entry.id, beardId: null, category: 'hair' };
  }
  if (entry.category === 'beard') {
    return { hairId: null, beardId: entry.id, category: 'beard' };
  }
  // Combinado: solo se preselecciona la parte que exista en este
  // catálogo (un combinado propio de la casa puede no componerse de
  // estilos de la biblioteca).
  const hairId = entry.hairId && findStyleEntry(entries, entry.hairId) ? entry.hairId : null;
  const beardId = entry.beardId && findStyleEntry(entries, entry.beardId) ? entry.beardId : null;
  if (!hairId && !beardId) return null;
  return { hairId, beardId, category: 'both' };
}
