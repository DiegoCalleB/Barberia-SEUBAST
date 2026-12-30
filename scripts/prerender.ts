// Prerender de las páginas públicas (postbuild): las de estilos, las
// homes de marca y la landing comercial para barberías.
//
// La app es una SPA: las rutas /estilos, /estilos/:styleId,
// /b/:slug/estilos y /b/:slug/estilos/:styleId renderizaban solo en
// cliente, así que un rastreador (o un lector sin JS) recibía la
// cáscara vacía de index.html. Este script genera, en cada build, un
// HTML estático por cada una de esas rutas con el contenido real de la
// ficha ya pintado dentro de <div id="root">: título, descripción,
// foto, precio/duración, receta y enlaces internos, más el <title>,
// la meta description y el Open Graph propios de la página.
//
// Técnica, sin dependencias nuevas: plantillas de string que espejan
// la estructura y las clases de src/components/StylePages.tsx,
// alimentadas por LAS MISMAS fuentes de datos que la SPA
// (src/lib/stylePages.ts, src/lib/brands.ts, src/lib/catalog.ts). Si
// un estilo o una barbería cambian en los datos, el HTML
// prerenderizado cambia solo en el siguiente build.
//
// Cada archivo generado es una copia de la plantilla construida
// (dist/index.html) con el contenido incrustado: al abrir la URL, el
// navegador pinta la ficha al instante y React monta la SPA encima
// (main.tsx usa createRoot, no hidratación: sustituye el contenido
// del root por la misma vista, sin errores de mismatch). Los archivos
// viven solo en dist/ (artefacto de build, en .gitignore): en Vercel
// se sirven como estáticos antes que las rewrites de la SPA, y las
// rutas no generadas (p. ej. un styleId desconocido) siguen cayendo a
// la SPA, que enseña su aviso amable.
//
// Las homes de marca /b/:slug también se prerenderizan: no la portada
// interactiva del estilista (esa sigue siendo la SPA, que monta
// encima), sino su contenido público — nombre, tagline, dirección y
// la lista de servicios de su catálogo con precios —, que es lo que
// un rastreador necesita para indexar la barbería.
//
// Fuera a propósito: la home global / (la portada completa del
// estilista, con estado y sesión: se queda como SPA) y las
// /embed/<slug> (viven en iframes ajenos).

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findBrandPresetBySlug, type BrandTheme } from '../src/lib/brands';
import { brandThemeStyleText, resolveBrandTheme } from '../src/lib/brandTheme';
import { resolveBrandCatalog } from '../src/lib/catalog';
import {
  FOR_BARBERSHOPS_COMPAT_HEADING,
  FOR_BARBERSHOPS_COMPAT_TEXT,
  FOR_BARBERSHOPS_CTA_PRIMARY,
  FOR_BARBERSHOPS_CTA_SECONDARY,
  FOR_BARBERSHOPS_DEMO_HREF,
  FOR_BARBERSHOPS_DESCRIPTION,
  FOR_BARBERSHOPS_FAQ,
  FOR_BARBERSHOPS_HEADLINE,
  FOR_BARBERSHOPS_INCLUDES,
  FOR_BARBERSHOPS_PATH,
  FOR_BARBERSHOPS_STEPS,
  FOR_BARBERSHOPS_SUBTITLE,
  FOR_BARBERSHOPS_TITLE,
} from '../src/lib/forBarbershops';
import {
  CatalogStyleEntry,
  StyleCategory,
  STYLE_CATEGORY_LABELS,
  allGlobalStyles,
  brandStyleDescription,
  brandStylePath,
  brandStylesIndexPath,
  brandsOfferingStyle,
  catalogEntries,
  findStyleEntry,
  globalStyleDescription,
  mirrorUrlForStyle,
  stylePath,
  stylesIndexPath,
} from '../src/lib/stylePages';
import { SITE_ORIGIN, collectSitemapUrls } from './sitemap-data';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = join(repoRoot, 'dist');

const PRODUCT_NAME = 'Estilista IA para barberías';
const PRODUCT_FOOTER = `${PRODUCT_NAME} · Pruébate un look con IA antes de sentarte en el sillón.`;
const GLOBAL_NAV = [
  { href: '/', label: 'Espejo IA' },
  { href: stylesIndexPath(), label: 'Estilos' },
];

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatPrice(price: number): string {
  return `€${price.toFixed(2)}`;
}

function absoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return `${SITE_ORIGIN}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
}

// Iconos lucide en SVG inline (los mismos trazos que pinta la SPA), para
// que la ficha estática se vea igual antes de que monte React.
const clockSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-primary"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;
const arrowRightSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`;
const arrowLeftSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>`;

// ---------------------------------------------------------------------------
// Estructura común (espejo de PageShell en StylePages.tsx)
// ---------------------------------------------------------------------------

function pageShell(opts: {
  headerTitle: string;
  headerSubtitle: string;
  nav: { href: string; label: string }[];
  footerText: string;
  children: string;
  // Tema de la barbería dueña de la página (solo páginas de marca):
  // el de CONFIGURACIÓN, pintado ya en el HTML como data-ambience y
  // variables en línea — el mismo espejo que PageShell en
  // StylePages.tsx. Sin tema, la cáscara sale sin un solo atributo
  // extra (las páginas globales y la de la marca por defecto quedan
  // byte a byte como antes).
  theme?: BrandTheme | null;
}): string {
  const nav = opts.nav
    .map(
      (item) =>
        `<a href="${esc(item.href)}" class="text-[11px] font-label uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors">${esc(item.label)}</a>`
    )
    .join('');
  const styleText = brandThemeStyleText(opts.theme);
  const themeAttrs = styleText
    ? `${opts.theme?.ambience ? ` data-ambience="${esc(opts.theme.ambience)}"` : ''} style="${esc(styleText)}"`
    : '';
  return `<div class="min-h-screen bg-background flex flex-col"${themeAttrs}><header class="border-b border-outline-variant/15 bg-surface px-4 sm:px-6 py-4"><div class="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3"><div class="min-w-0"><p class="serif-display text-xl leading-tight text-on-surface truncate">${esc(opts.headerTitle)}</p><p class="text-[11px] font-label uppercase tracking-widest text-on-surface-variant truncate">${esc(opts.headerSubtitle)}</p></div><nav class="flex items-center gap-4">${nav}</nav></div></header><main class="flex-1">${opts.children}</main><footer class="border-t border-outline-variant/15 px-4 sm:px-6 py-4 text-center"><p class="text-[11px] text-on-surface-variant">${esc(opts.footerText)}</p><p class="mt-1.5"><a href="${esc(FOR_BARBERSHOPS_PATH)}" class="text-[11px] font-label uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors">¿Tienes una barbería?</a></p></footer></div>`;
}

// ---------------------------------------------------------------------------
// Índice (espejo de StyleCard + StylesIndexView)
// ---------------------------------------------------------------------------

function styleCard(entry: CatalogStyleEntry, href: string): string {
  return `<a href="${esc(href)}" class="group block"><div class="relative overflow-hidden rounded-lg aspect-[4/5] mb-4"><div class="absolute inset-0 bg-black/20 group-hover:bg-black/0 transition-colors duration-500 z-10"></div><img src="${esc(entry.image)}" alt="${esc(entry.name)} — ${esc(STYLE_CATEGORY_LABELS[entry.category])}" loading="lazy" class="w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-700" referrerpolicy="no-referrer"><div class="absolute bottom-4 left-4 z-20 bg-background/90 backdrop-blur-sm px-3 py-1.5 rounded-full flex items-center gap-1.5">${clockSvg}<span class="font-label uppercase tracking-widest text-[9px] font-bold">${entry.duration} min · ${formatPrice(entry.price)}</span></div></div><h3 class="serif-display text-xl md:text-2xl mb-2 group-hover:text-primary transition-colors">${esc(entry.name)}</h3><p class="font-body text-xs md:text-sm text-on-surface-variant font-light leading-relaxed">${esc(entry.description)}</p></a>`;
}

function stylesIndexView(opts: {
  heading: string;
  intro: string;
  entries: CatalogStyleEntry[];
  styleHref: (styleId: string) => string;
}): string {
  const categories: StyleCategory[] = ['hair', 'beard', 'combined'];
  const groups = categories
    .map((category) => {
      const group = opts.entries.filter((entry) => entry.category === category);
      if (group.length === 0) return '';
      const cards = group.map((entry) => styleCard(entry, opts.styleHref(entry.id))).join('');
      return `<div class="mb-14 last:mb-0"><h2 class="serif-display text-2xl md:text-3xl font-bold mb-6">${esc(STYLE_CATEGORY_LABELS[category])}<span class="text-on-surface-variant text-base md:text-lg font-body font-light"> · ${group.length}</span></h2><div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">${cards}</div></div>`;
    })
    .join('');
  return `<section class="py-12 md:py-20 bg-surface-container-lowest"><div class="max-w-7xl mx-auto px-4 sm:px-6 md:px-12"><div class="text-center mb-12 md:mb-16"><span class="text-primary-text font-label uppercase tracking-[0.3em] text-[10px] md:text-xs mb-3 block">Catálogo de estilos</span><h1 class="serif-display text-3xl md:text-5xl font-bold mb-4">${esc(opts.heading)}</h1><p class="font-body text-on-surface-variant max-w-2xl mx-auto text-sm md:text-base leading-relaxed font-light">${esc(opts.intro)}</p></div>${groups}</div></section>`;
}

// ---------------------------------------------------------------------------
// Ficha (espejo de StyleDetailView)
// ---------------------------------------------------------------------------

function styleDetailView(opts: {
  entry: CatalogStyleEntry;
  entries: CatalogStyleEntry[];
  styleHref: (styleId: string) => string;
  ctaHref: string;
  priceLabel: string;
  extra: string;
}): string {
  const { entry, entries } = opts;
  const hairPart = entry.hairId ? findStyleEntry(entries, entry.hairId) : undefined;
  const beardPart = entry.beardId ? findStyleEntry(entries, entry.beardId) : undefined;

  const recipe = entry.recipe
    ? `<div class="border-t border-outline-variant/15 pt-6 mb-10"><h2 class="serif-display text-xl md:text-2xl font-bold mb-4">Receta técnica</h2><dl class="space-y-3 font-body text-sm"><div><dt class="font-label uppercase tracking-widest text-[10px] text-on-surface-variant">Máquina</dt><dd class="text-on-surface">${esc(entry.recipe.clipperGuard)}</dd></div><div><dt class="font-label uppercase tracking-widest text-[10px] text-on-surface-variant">Tijera</dt><dd class="text-on-surface">${esc(entry.recipe.scissorWork)}</dd></div><div><dt class="font-label uppercase tracking-widest text-[10px] text-on-surface-variant">Contornos</dt><dd class="text-on-surface">${esc(entry.recipe.contours)}</dd></div><div><dt class="font-label uppercase tracking-widest text-[10px] text-on-surface-variant">Mantenimiento</dt><dd class="text-on-surface">${esc(entry.recipe.maintenanceDays)}</dd></div></dl></div>`
    : '';

  const parts =
    hairPart || beardPart
      ? `<div class="border-t border-outline-variant/15 pt-6 mb-10"><h2 class="serif-display text-xl md:text-2xl font-bold mb-4">Este look combina</h2><ul class="space-y-2 font-body text-sm">${hairPart ? `<li>Pelo: <a href="${esc(opts.styleHref(hairPart.id))}" class="text-primary hover:underline font-bold">${esc(hairPart.name)}</a></li>` : ''}${beardPart ? `<li>Barba: <a href="${esc(opts.styleHref(beardPart.id))}" class="text-primary hover:underline font-bold">${esc(beardPart.name)}</a></li>` : ''}</ul></div>`
      : '';

  return `<section class="py-10 md:py-16 bg-surface-container-lowest"><div class="max-w-6xl mx-auto px-4 sm:px-6 md:px-12"><div class="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12 items-start"><div class="relative overflow-hidden rounded-lg aspect-[4/5] bg-black"><img src="${esc(entry.image)}" alt="${esc(entry.name)} — ${esc(STYLE_CATEGORY_LABELS[entry.category])}" fetchpriority="high" class="w-full h-full object-cover" referrerpolicy="no-referrer"><div class="absolute bottom-4 left-4 bg-background/90 backdrop-blur-sm px-3 py-1.5 rounded-full flex items-center gap-1.5">${clockSvg}<span class="font-label uppercase tracking-widest text-[9px] font-bold">${entry.duration} min</span></div></div><div><span class="text-primary-text font-label uppercase tracking-[0.3em] text-[10px] md:text-xs mb-3 block">${esc(STYLE_CATEGORY_LABELS[entry.category])}</span><h1 class="serif-display text-3xl md:text-5xl font-bold mb-4">${esc(entry.name)}</h1><p class="font-body text-on-surface-variant leading-relaxed font-light mb-6">${esc(entry.description)}</p><p class="font-body text-sm text-on-surface-variant mb-8">${esc(opts.priceLabel)}: <strong class="text-on-surface text-base">${formatPrice(entry.price)}</strong> · ${entry.duration} min</p><a href="${esc(opts.ctaHref)}" class="inline-flex items-center gap-2 bg-primary text-on-primary px-6 py-3.5 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:bg-primary/90 transition-colors shadow-lg mb-10">Pruébatelo en ti ${arrowRightSvg}</a>${recipe}${parts}${opts.extra}</div></div></div></section>`;
}

// ---------------------------------------------------------------------------
// Páginas: mismo contenido y mismos títulos que pinta la SPA
// (StylePages.tsx + usePageMeta)
// ---------------------------------------------------------------------------

interface PrerenderPage {
  path: string;
  title: string;
  description: string;
  image: string;
  html: string;
  // Datos estructurados (JSON-LD) construidos SOLO con datos reales
  // del catálogo y del registro de marcas: precios y duraciones de la
  // ficha, nombre y dirección de la barbería, y el FAQ literal de la
  // landing. Nada de valoraciones, reseñas ni disponibilidad
  // inventadas: lo que el dato no sostiene, no se declara.
  jsonLd?: Record<string, unknown>[];
}

function serviceJsonLd(entry: CatalogStyleEntry): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: entry.name,
    description: entry.description,
    serviceType: STYLE_CATEGORY_LABELS[entry.category],
    ...(entry.image ? { image: absoluteUrl(entry.image) } : {}),
  };
}

function brandServiceJsonLd(
  entry: CatalogStyleEntry,
  brand: { shopName: string; shopAddress: string },
  slug: string
): Record<string, unknown> {
  return {
    ...serviceJsonLd(entry),
    provider: {
      '@type': 'BarberShop',
      name: brand.shopName,
      url: `${SITE_ORIGIN}/b/${slug}`,
      address: { '@type': 'PostalAddress', streetAddress: brand.shopAddress },
    },
    offers: {
      '@type': 'Offer',
      price: entry.price.toFixed(2),
      priceCurrency: 'EUR',
    },
  };
}

function brandHomeJsonLd(
  brand: { shopName: string; shopSubtitle: string; shopAddress: string },
  slug: string,
  image: string
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BarberShop',
    name: brand.shopName,
    description: brand.shopSubtitle,
    url: `${SITE_ORIGIN}/b/${slug}`,
    address: { '@type': 'PostalAddress', streetAddress: brand.shopAddress },
    ...(image ? { image: absoluteUrl(image) } : {}),
  };
}

function landingFaqJsonLd(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FOR_BARBERSHOPS_FAQ.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  };
}

function globalPages(): PrerenderPage[] {
  const entries = allGlobalStyles();
  const pages: PrerenderPage[] = [];

  pages.push({
    path: stylesIndexPath(),
    title: `Estilos · ${PRODUCT_NAME}`,
    description:
      'Catálogo completo de cortes de pelo, arreglos de barba y looks combinados que puedes probarte con IA antes de ir a la barbería.',
    image: entries[0]?.image ?? '',
    html: pageShell({
      headerTitle: PRODUCT_NAME,
      headerSubtitle: 'Catálogo de estilos',
      nav: GLOBAL_NAV,
      footerText: PRODUCT_FOOTER,
      children: stylesIndexView({
        heading: 'Todos los estilos',
        intro:
          'El catálogo completo de la biblioteca: cortes de pelo, arreglos de barba y looks combinados. Abre la ficha de un estilo para ver su receta técnica y probártelo en el espejo con IA.',
        entries,
        styleHref: stylePath,
      }),
    }),
  });

  for (const entry of entries) {
    const offering = brandsOfferingStyle(entry.id);
    const offeringBlock =
      offering.length > 0
        ? `<div class="border-t border-outline-variant/15 pt-6"><h2 class="serif-display text-xl md:text-2xl font-bold mb-4">Barberías que lo ofrecen</h2><ul class="space-y-2 font-body text-sm">${offering
            .map(
              (preset) =>
                `<li><a href="${esc(brandStylePath(preset.slug, entry.id))}" class="text-primary hover:underline font-bold">${esc(preset.config.shopName)}</a><span class="text-on-surface-variant"> · ${esc(preset.config.shopDistrict)}</span></li>`
            )
            .join('')}</ul></div>`
        : '';
    pages.push({
      path: stylePath(entry.id),
      title: `${entry.name} · ${PRODUCT_NAME}`,
      description: globalStyleDescription(entry),
      image: entry.image,
      jsonLd: [serviceJsonLd(entry)],
      html: pageShell({
        headerTitle: PRODUCT_NAME,
        headerSubtitle: 'Ficha de estilo',
        nav: GLOBAL_NAV,
        footerText: PRODUCT_FOOTER,
        children: styleDetailView({
          entry,
          entries,
          styleHref: stylePath,
          ctaHref: mirrorUrlForStyle(entry.id),
          priceLabel: 'Precio orientativo',
          extra: offeringBlock,
        }),
      }),
    });
  }

  return pages;
}

function brandPages(): PrerenderPage[] {
  const pages: PrerenderPage[] = [];

  for (const preset of collectBrandSlugs()) {
    const brand = preset.config;
    const entries = catalogEntries(resolveBrandCatalog(brand));
    const nav = [
      { href: `/b/${preset.slug}`, label: 'Espejo IA' },
      { href: brandStylesIndexPath(preset.slug), label: 'Estilos' },
    ];
    const footerText = `${brand.shopName} · ${brand.shopAddress}`;

    pages.push({
      path: brandStylesIndexPath(preset.slug),
      title: `Estilos de ${brand.shopName} · ${PRODUCT_NAME}`,
      description: `Los estilos que ofrece ${brand.shopName} (${brand.shopDistrict}), con su precio y su duración.`,
      image: entries[0]?.image ?? '',
      html: pageShell({
        headerTitle: brand.shopName,
        headerSubtitle: brand.shopSubtitle,
        nav,
        footerText,
        theme: resolveBrandTheme(brand),
        children: stylesIndexView({
          heading: `Estilos de ${brand.shopName}`,
          intro:
            'Solo los estilos que ofrece esta barbería, con el precio y la duración de su catálogo. Abre una ficha para ver la receta técnica y probártelo en su espejo con IA.',
          entries,
          styleHref: (styleId) => brandStylePath(preset.slug, styleId),
        }),
      }),
    });

    for (const entry of entries) {
      const backBlock = `<div class="border-t border-outline-variant/15 pt-6"><a href="${esc(brandStylesIndexPath(preset.slug))}" class="inline-flex items-center gap-2 text-primary font-label uppercase tracking-widest text-[11px] font-bold hover:underline">${arrowLeftSvg} Todos los estilos de ${esc(brand.shopName)}</a></div>`;
      pages.push({
        path: brandStylePath(preset.slug, entry.id),
        title: `${entry.name} en ${brand.shopName} · ${PRODUCT_NAME}`,
        description: brandStyleDescription(entry, brand),
        image: entry.image,
        jsonLd: [brandServiceJsonLd(entry, brand, preset.slug)],
        html: pageShell({
          headerTitle: brand.shopName,
          headerSubtitle: brand.shopSubtitle,
          nav,
          footerText,
          theme: resolveBrandTheme(brand),
          children: styleDetailView({
            entry,
            entries,
            styleHref: (id) => brandStylePath(preset.slug, id),
            ctaHref: mirrorUrlForStyle(entry.id, preset.slug),
            priceLabel: `Precio en ${brand.shopName}`,
            extra: backBlock,
          }),
        }),
      });
    }
  }

  return pages;
}

// ---------------------------------------------------------------------------
// Home de marca (contenido público de /b/:slug)
// ---------------------------------------------------------------------------

function brandHomeView(opts: {
  slug: string;
  entries: CatalogStyleEntry[];
}): string {
  const preset = findBrandPresetBySlug(opts.slug);
  if (!preset) throw new Error(`[prerender] Marca no encontrada: ${opts.slug}`);
  const brand = preset.config;
  const categories: StyleCategory[] = ['hair', 'beard', 'combined'];
  const groups = categories
    .map((category) => {
      const group = opts.entries.filter((entry) => entry.category === category);
      if (group.length === 0) return '';
      const rows = group
        .map(
          (entry) =>
            `<li class="flex items-baseline justify-between gap-4 py-3 border-b border-outline-variant/10 last:border-b-0"><div class="min-w-0"><a href="${esc(brandStylePath(opts.slug, entry.id))}" class="font-body font-bold text-on-surface hover:text-primary transition-colors">${esc(entry.name)}</a><p class="font-body text-xs text-on-surface-variant font-light leading-relaxed">${esc(entry.description)}</p></div><span class="font-label uppercase tracking-widest text-[10px] font-bold whitespace-nowrap">${entry.duration} min · ${formatPrice(entry.price)}</span></li>`
        )
        .join('');
      return `<div class="mb-12 last:mb-0"><h2 class="serif-display text-2xl md:text-3xl font-bold mb-4">${esc(STYLE_CATEGORY_LABELS[category])}<span class="text-on-surface-variant text-base md:text-lg font-body font-light"> · ${group.length}</span></h2><ul>${rows}</ul></div>`;
    })
    .join('');
  return `<section class="py-12 md:py-20 bg-surface-container-lowest"><div class="max-w-5xl mx-auto px-4 sm:px-6 md:px-12"><div class="text-center mb-12 md:mb-16"><span class="text-primary-text font-label uppercase tracking-[0.3em] text-[10px] md:text-xs mb-3 block">${esc(brand.shopDistrict)}</span><h1 class="serif-display text-3xl md:text-5xl font-bold mb-4">${esc(brand.shopName)}</h1><p class="font-body text-on-surface-variant max-w-2xl mx-auto text-sm md:text-base leading-relaxed font-light mb-2">${esc(brand.shopSubtitle)}</p><p class="font-body text-sm text-on-surface-variant mb-8">${esc(brand.shopAddress)}</p><a href="${esc(`/b/${opts.slug}#ai-stylist`)}" class="inline-flex items-center gap-2 bg-primary text-on-primary px-6 py-3.5 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:bg-primary/90 transition-colors shadow-lg">Pruébate un look con IA ${arrowRightSvg}</a></div><h2 class="serif-display text-2xl md:text-3xl font-bold mb-6">Servicios y precios</h2>${groups}<p class="font-body text-sm mt-10"><a href="${esc(brandStylesIndexPath(opts.slug))}" class="text-primary hover:underline font-bold">Ver el catálogo de estilos de ${esc(brand.shopName)}</a></p></div></section>`;
}

function brandHomePages(): PrerenderPage[] {
  const pages: PrerenderPage[] = [];

  for (const preset of collectBrandSlugs()) {
    const brand = preset.config;
    const entries = catalogEntries(resolveBrandCatalog(brand));
    pages.push({
      path: `/b/${preset.slug}`,
      title: `${brand.shopName} · ${PRODUCT_NAME}`,
      description: `${brand.shopSubtitle}. ${brand.shopDistrict} — ${brand.shopAddress}. Consulta sus servicios con precio y pruébate un look con IA antes de sentarte en el sillón.`,
      image: entries[0]?.image ?? '',
      jsonLd: [brandHomeJsonLd(brand, preset.slug, entries[0]?.image ?? '')],
      html: pageShell({
        headerTitle: brand.shopName,
        headerSubtitle: brand.shopSubtitle,
        nav: [
          { href: `/b/${preset.slug}`, label: 'Espejo IA' },
          { href: brandStylesIndexPath(preset.slug), label: 'Estilos' },
        ],
        footerText: `${brand.shopName} · ${brand.shopAddress}`,
        theme: resolveBrandTheme(brand),
        children: brandHomeView({ slug: preset.slug, entries }),
      }),
    });
  }

  return pages;
}

function collectBrandSlugs() {
  // Las marcas salen del mismo registro que usa el sitemap.
  return collectSitemapUrls().brandHomes.map((url) => {
    const slug = url.replace(`${SITE_ORIGIN}/b/`, '');
    const preset = findBrandPresetBySlug(slug);
    if (!preset) throw new Error(`[prerender] Marca del sitemap no encontrada en el registro: ${slug}`);
    return preset;
  });
}

// ---------------------------------------------------------------------------
// Landing comercial para barberías (espejo de ForBarbershopsPage.tsx;
// los textos salen de src/lib/forBarbershops.ts, única fuente)
// ---------------------------------------------------------------------------

function iconSvg(paths: string, size = 18): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-primary shrink-0 mt-0.5">${paths}</svg>`;
}

const sparklesSvg = iconSvg(
  `<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/><path d="M4 17v2"/><path d="M5 18H3"/>`
);
const linkSvg = iconSvg(`<path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 1 1 0 10h-2"/><line x1="8" x2="16" y1="12" y2="12"/>`);
const qrSvg = iconSvg(
  `<rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/><path d="M12 7v3a2 2 0 0 1-2 2H7"/><path d="M3 12h.01"/><path d="M12 3h.01"/><path d="M12 16v.01"/><path d="M16 12h1"/><path d="M21 12v.01"/><path d="M12 21v-1"/>`
);
const clockIncludeSvg = iconSvg(`<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>`);
const dashboardSvg = iconSvg(
  `<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>`
);
const calendarCheckSvg = iconSvg(
  `<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m9 16 2 2 4-4"/>`
);
const calendarCheckBigSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-primary mx-auto mb-4"><path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m9 16 2 2 4-4"/></svg>`;
const instagramSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-primary"><rect width="20" height="20" x="2" y="2" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/></svg>`;

const INCLUDE_ICONS_SVG = [sparklesSvg, linkSvg, qrSvg, clockIncludeSvg, dashboardSvg, calendarCheckSvg];

function landingCtas(): string {
  // En el HTML estático el CTA principal es un enlace a «Cómo
  // funciona»: al montar la SPA se convierte en el botón real que
  // abre el modal B2B (ForBarbershopsPage.tsx).
  return `<div class="flex flex-wrap items-center justify-center gap-3"><a href="#como-funciona" class="inline-flex items-center gap-2 bg-primary text-on-primary px-6 py-3.5 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:bg-primary/90 transition-colors shadow-lg">${esc(FOR_BARBERSHOPS_CTA_PRIMARY)} ${arrowRightSvg}</a><a href="${esc(FOR_BARBERSHOPS_DEMO_HREF)}" class="inline-flex items-center gap-2 border border-outline-variant/40 text-on-surface px-6 py-3.5 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:border-primary hover:text-primary transition-colors">${esc(FOR_BARBERSHOPS_CTA_SECONDARY)}</a></div>`;
}

function forBarbershopsView(): string {
  const steps = FOR_BARBERSHOPS_STEPS.map(
    (step, i) =>
      `<div class="bg-surface rounded-2xl border border-outline-variant/15 p-6 md:p-8"><span class="serif-display text-4xl font-bold text-primary block mb-4">${i + 1}</span><h3 class="serif-display text-xl font-bold mb-3">${esc(step.title)}</h3><p class="font-body text-sm text-on-surface-variant font-light leading-relaxed">${esc(step.text)}</p></div>`
  ).join('');
  const includes = FOR_BARBERSHOPS_INCLUDES.map(
    (item, i) =>
      `<li class="flex items-start gap-3 bg-surface rounded-xl border border-outline-variant/15 px-5 py-4">${INCLUDE_ICONS_SVG[i % INCLUDE_ICONS_SVG.length]}<span class="font-body text-sm md:text-base text-on-surface">${esc(item)}</span></li>`
  ).join('');
  const faq = FOR_BARBERSHOPS_FAQ.map(
    (item) =>
      `<details class="group bg-surface rounded-xl border border-outline-variant/15 px-5 py-4"><summary class="cursor-pointer font-body font-bold text-on-surface text-sm md:text-base">${esc(item.question)}</summary><p class="font-body text-sm text-on-surface-variant font-light leading-relaxed mt-3">${esc(item.answer)}</p></details>`
  ).join('');
  return `<section class="py-14 md:py-24 bg-surface-container-lowest"><div class="max-w-4xl mx-auto px-4 sm:px-6 text-center"><span class="text-primary font-label uppercase tracking-[0.3em] text-[10px] md:text-xs mb-4 block">El espejo IA para barberías</span><h1 class="serif-display text-3xl md:text-5xl font-bold mb-6">${esc(FOR_BARBERSHOPS_HEADLINE)}</h1><p class="font-body text-on-surface-variant max-w-2xl mx-auto text-sm md:text-lg leading-relaxed font-light mb-10">${esc(FOR_BARBERSHOPS_SUBTITLE)}</p>${landingCtas()}</div></section><section id="como-funciona" class="py-12 md:py-20"><div class="max-w-7xl mx-auto px-4 sm:px-6 md:px-12"><div class="text-center mb-12"><span class="text-primary-text font-label uppercase tracking-[0.3em] text-[10px] md:text-xs mb-3 block">Alta concierge</span><h2 class="serif-display text-2xl md:text-4xl font-bold">Cómo funciona</h2></div><div class="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8">${steps}</div></div></section><section class="py-12 md:py-20 bg-surface-container-lowest"><div class="max-w-5xl mx-auto px-4 sm:px-6 md:px-12"><div class="text-center mb-12"><span class="text-primary-text font-label uppercase tracking-[0.3em] text-[10px] md:text-xs mb-3 block">Todo incluido</span><h2 class="serif-display text-2xl md:text-4xl font-bold">Qué incluye tu espejo</h2></div><ul class="grid grid-cols-1 sm:grid-cols-2 gap-4">${includes}</ul></div></section><section class="py-12 md:py-16"><div class="max-w-4xl mx-auto px-4 sm:px-6"><div class="bg-primary/10 border border-primary/30 rounded-2xl px-6 py-8 md:px-10 md:py-10 text-center">${calendarCheckBigSvg}<h2 class="serif-display text-2xl md:text-3xl font-bold mb-4">${esc(FOR_BARBERSHOPS_COMPAT_HEADING)}</h2><p class="font-body text-on-surface-variant max-w-2xl mx-auto text-sm md:text-base leading-relaxed">${esc(FOR_BARBERSHOPS_COMPAT_TEXT)}</p></div></div></section><section class="py-12 md:py-20 bg-surface-container-lowest"><div class="max-w-3xl mx-auto px-4 sm:px-6"><div class="text-center mb-10"><span class="text-primary-text font-label uppercase tracking-[0.3em] text-[10px] md:text-xs mb-3 block">Dudas de barbero</span><h2 class="serif-display text-2xl md:text-4xl font-bold">Lo que nos preguntan</h2></div><div class="space-y-3">${faq}</div><p class="font-body text-sm text-on-surface-variant text-center mt-10 flex items-center justify-center gap-2">${instagramSvg} Todo empieza con tu Instagram: es lo único que necesitamos para generar tu catálogo.</p></div></section><section class="py-14 md:py-20"><div class="max-w-4xl mx-auto px-4 sm:px-6 text-center"><h2 class="serif-display text-2xl md:text-4xl font-bold mb-4">Míralo con tus propios ojos</h2><p class="font-body text-on-surface-variant max-w-2xl mx-auto text-sm md:text-base leading-relaxed font-light mb-8">Entra en el espejo de una barbería de verdad y pruébate un corte como lo haría tu cliente. Si te encaja, te montamos el tuyo.</p>${landingCtas()}</div></section>`;
}

function landingPages(): PrerenderPage[] {
  return [
    {
      path: FOR_BARBERSHOPS_PATH,
      title: FOR_BARBERSHOPS_TITLE,
      description: FOR_BARBERSHOPS_DESCRIPTION,
      image: '',
      jsonLd: [landingFaqJsonLd()],
      html: pageShell({
        headerTitle: PRODUCT_NAME,
        headerSubtitle: 'Para barberías',
        nav: GLOBAL_NAV,
        footerText: PRODUCT_FOOTER,
        children: forBarbershopsView(),
      }),
    },
  ];
}

// ---------------------------------------------------------------------------
// Plantilla: dist/index.html con meta propia y contenido en el root
// ---------------------------------------------------------------------------

function buildPageHtml(template: string, page: PrerenderPage): string {
  let html = template;

  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(page.title)}</title>`);
  html = html.replace(
    /<meta name="description" content="[\s\S]*?" \/>/,
    `<meta name="description" content="${esc(page.description)}" />`
  );
  html = html.replace(
    /<meta property="og:title" content="[\s\S]*?" \/>/,
    `<meta property="og:title" content="${esc(page.title)}" />`
  );
  html = html.replace(
    /<meta property="og:description" content="[\s\S]*?" \/>/,
    `<meta property="og:description" content="${esc(page.description)}" />`
  );
  // Twitter Card: la plantilla trae la base de la home; en las
  // páginas prerenderizadas se SUSTITUYE por la de la página (espejo
  // de su title/description), no se duplica.
  html = html.replace(
    /<meta name="twitter:card" content="[\s\S]*?" \/>/,
    `<meta name="twitter:card" content="${page.image ? 'summary_large_image' : 'summary'}" />`
  );
  html = html.replace(
    /<meta name="twitter:title" content="[\s\S]*?" \/>/,
    `<meta name="twitter:title" content="${esc(page.title)}" />`
  );
  html = html.replace(
    /<meta name="twitter:description" content="[\s\S]*?" \/>/,
    `<meta name="twitter:description" content="${esc(page.description)}" />`
  );

  const jsonLdScripts = (page.jsonLd ?? [])
    .map(
      (data) =>
        `    <script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`
    )
    .join('\n');
  const extraHead = [
    `    <link rel="canonical" href="${esc(`${SITE_ORIGIN}${page.path}`)}" />`,
    `    <meta property="og:url" content="${esc(`${SITE_ORIGIN}${page.path}`)}" />`,
    page.image ? `    <meta property="og:image" content="${esc(absoluteUrl(page.image))}" />` : '',
    // La twitter:image no existe en la plantilla base: se añade aquí
    // (card/title/description van sustituidos arriba, no duplicados).
    page.image ? `    <meta name="twitter:image" content="${esc(absoluteUrl(page.image))}" />` : '',
    jsonLdScripts,
  ]
    .filter(Boolean)
    .join('\n');
  html = html.replace('</head>', `${extraHead}\n  </head>`);

  const marker = `<!-- Ficha prerenderizada en build por scripts/prerender.ts (${page.path}): la SPA monta encima de este contenido. -->`;
  html = html.replace('<div id="root"></div>', `<div id="root">${marker}${page.html}</div>`);
  if (!html.includes(marker)) {
    throw new Error('[prerender] No se encontró <div id="root"></div> en dist/index.html');
  }
  return html;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function main(): void {
  const templatePath = join(distDir, 'index.html');
  const template = readFileSync(templatePath, 'utf8');

  const pages = [...globalPages(), ...brandPages(), ...brandHomePages(), ...landingPages()];

  // Coherencia con el sitemap: las rutas prerenderizadas son
  // exactamente las del sitemap menos la home global.
  const groups = collectSitemapUrls();
  const expected = new Set(
    [
      ...groups.stylesIndex,
      ...groups.styleDetails,
      ...groups.brandHomes,
      ...groups.brandStylesIndex,
      ...groups.brandStyleDetails,
      ...groups.landing,
    ].map((url) => url.replace(SITE_ORIGIN, ''))
  );
  const generated = new Set(pages.map((page) => page.path));
  const missing = [...expected].filter((path) => !generated.has(path));
  const extra = [...generated].filter((path) => !expected.has(path));
  if (missing.length > 0 || extra.length > 0) {
    throw new Error(
      `[prerender] Descuadre con el sitemap. Faltan: ${missing.join(', ') || '—'}. Sobran: ${extra.join(', ') || '—'}`
    );
  }

  for (const page of pages) {
    const html = buildPageHtml(template, page);
    // Dos formas del mismo archivo, para que cualquier servidor de
    // estáticos resuelva la ruta limpia: la carpeta con index.html
    // (la canónica en Vercel, cuyo filesystem gana a las rewrites) y
    // el hermano plano <ruta>.html (el que resuelven sirv/vite preview
    // y otros estáticos sin pasar por el índice de carpeta).
    const folderPath = join(distDir, page.path, 'index.html');
    mkdirSync(dirname(folderPath), { recursive: true });
    writeFileSync(folderPath, html, 'utf8');
    writeFileSync(join(distDir, `${page.path}.html`), html, 'utf8');
  }

  console.log(
    `[prerender] ${pages.length} páginas estáticas → dist/<ruta>/index.html + dist/<ruta>.html ` +
      `(1 índice global, ${groups.styleDetails.length} fichas globales, ` +
      `${groups.brandHomes.length} homes de marca, ${groups.brandStylesIndex.length} índices de marca, ` +
      `${groups.brandStyleDetails.length} fichas de marca, ${groups.landing.length} landing comercial)`
  );
}

main();
