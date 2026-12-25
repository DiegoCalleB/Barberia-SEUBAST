// Datos del sitemap: la lista canónica de URLs públicas del sitio.
//
// La comparten el generador (scripts/generate-sitemap.ts, que escribe
// public/sitemap.xml y public/robots.txt en cada build) y la
// verificación (scripts/verify-paginas.ts). Todo sale del registro de
// marcas y de su catálogo resuelto: si mañana entra una barbería o un
// estilo nuevo, el sitemap lo recoge solo en el siguiente build.
//
// Fuera a propósito: las vistas /embed/<slug> (van dentro del iframe de
// la web de cada barbería, no son páginas para buscadores).

import { BRAND_PRESETS } from '../src/lib/brands';
import { resolveBrandCatalog } from '../src/lib/catalog';
import { FOR_BARBERSHOPS_PATH } from '../src/lib/forBarbershops';
import {
  allGlobalStyles,
  brandStylePath,
  brandStylesIndexPath,
  catalogEntries,
  stylePath,
  stylesIndexPath,
} from '../src/lib/stylePages';

export const SITE_ORIGIN = 'https://barberia-seubast.vercel.app';

export interface SitemapUrlGroups {
  home: string[];
  stylesIndex: string[];
  styleDetails: string[];
  brandHomes: string[];
  brandStylesIndex: string[];
  brandStyleDetails: string[];
  landing: string[];
}

export function collectSitemapUrls(): SitemapUrlGroups {
  const globalEntries = allGlobalStyles();

  const groups: SitemapUrlGroups = {
    home: [`${SITE_ORIGIN}/`],
    stylesIndex: [`${SITE_ORIGIN}${stylesIndexPath()}`],
    styleDetails: globalEntries.map((entry) => `${SITE_ORIGIN}${stylePath(entry.id)}`),
    brandHomes: [],
    brandStylesIndex: [],
    brandStyleDetails: [],
    landing: [`${SITE_ORIGIN}${FOR_BARBERSHOPS_PATH}`],
  };

  for (const preset of BRAND_PRESETS) {
    groups.brandHomes.push(`${SITE_ORIGIN}/b/${preset.slug}`);
    groups.brandStylesIndex.push(`${SITE_ORIGIN}${brandStylesIndexPath(preset.slug)}`);
    for (const entry of catalogEntries(resolveBrandCatalog(preset.config))) {
      groups.brandStyleDetails.push(`${SITE_ORIGIN}${brandStylePath(preset.slug, entry.id)}`);
    }
  }

  return groups;
}

export function allSitemapUrls(): string[] {
  const groups = collectSitemapUrls();
  return [
    ...groups.home,
    ...groups.stylesIndex,
    ...groups.styleDetails,
    ...groups.brandHomes,
    ...groups.brandStylesIndex,
    ...groups.brandStyleDetails,
    ...groups.landing,
  ];
}

export function buildSitemapXml(): string {
  const urls = allSitemapUrls();
  const body = urls
    .map((url) => `  <url>\n    <loc>${url}</loc>\n  </url>`)
    .join('\n');
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`
  );
}

export function buildRobotsTxt(): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`;
}
