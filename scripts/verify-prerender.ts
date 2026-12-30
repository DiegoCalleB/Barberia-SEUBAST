// Verificación del prerender de las páginas de estilos (postbuild).
//
// Se ejecuta DESPUÉS de `npm run build` (la build corre prebuild →
// vite build → postbuild/prerender). Sin navegador y sin ejecutar JS:
// lee los HTML generados en dist/ y comprueba que el contenido real de
// cada ficha está EN el archivo (eso es lo que lee un rastreador).
//
// Comprobaciones:
// 1. Existe un HTML prerenderizado por cada URL del sitemap que es
//    índice o ficha de estilos (global o de marca), y el recuento
//    cuadra con los grupos del sitemap.
// 2. Cada ficha (global y de marca) contiene en el HTML su nombre, su
//    descripción y su precio formateado, además de su <title> propio.
// 3. Los índices contienen su encabezado y enlaces a sus fichas.
// 4. Las homes de marca SÍ se prerenderizan con su contenido público
//    (nombre, tagline, dirección y servicios con precio); la home
//    global NO (sigue siendo la cáscara SPA de dist/index.html).
// 5. Las rutas prerenderizadas conservan los assets de la SPA (el
//    script del bundle) para que la app monte encima.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findBrandPresetBySlug } from '../src/lib/brands';
import { brandThemeCssVars, resolveBrandTheme } from '../src/lib/brandTheme';
import { resolveBrandCatalog } from '../src/lib/catalog';
import {
  FOR_BARBERSHOPS_COMPAT_HEADING,
  FOR_BARBERSHOPS_CTA_SECONDARY,
  FOR_BARBERSHOPS_DEMO_HREF,
  FOR_BARBERSHOPS_FAQ,
  FOR_BARBERSHOPS_HEADLINE,
  FOR_BARBERSHOPS_PATH,
  FOR_BARBERSHOPS_TITLE,
} from '../src/lib/forBarbershops';
import {
  allGlobalStyles,
  brandStyleDescription,
  brandStylePath,
  brandStylesIndexPath,
  catalogEntries,
  globalStyleDescription,
  stylePath,
  stylesIndexPath,
} from '../src/lib/stylePages';
import { SITE_ORIGIN, collectSitemapUrls } from './sitemap-data';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = join(repoRoot, 'dist');

let failures = 0;
function check(name: string, ok: boolean, detail?: string) {
  if (ok) {
    console.log(`  ✓ ${name}`);
  } else {
    failures += 1;
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function readDistPage(path: string): string | null {
  const file = join(distDir, path, 'index.html');
  if (!existsSync(file)) return null;
  return readFileSync(file, 'utf8');
}

function readDistFlatPage(path: string): string | null {
  const file = join(distDir, `${path}.html`);
  if (!existsSync(file)) return null;
  return readFileSync(file, 'utf8');
}

function formatPrice(price: number): string {
  return `€${price.toFixed(2)}`;
}

// Los textos se comparan en su forma escapada para HTML: es la forma
// correcta de que un nombre con «&» (p. ej. «Raya Lateral & Boxed»)
// aparezca en el archivo, y la que un rastreador lee como «&».
function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const groups = collectSitemapUrls();
const targetPaths = [
  ...groups.stylesIndex,
  ...groups.styleDetails,
  ...groups.brandHomes,
  ...groups.brandStylesIndex,
  ...groups.brandStyleDetails,
  ...groups.landing,
].map((url) => url.replace(SITE_ORIGIN, ''));

console.log('== Existencia y recuento ==');
const missingPages = targetPaths.filter((path) => readDistPage(path) === null);
check(
  `${targetPaths.length} páginas prerenderizadas (índices + fichas + homes de marca)`,
  missingPages.length === 0,
  missingPages.length > 0 ? `faltan: ${missingPages.slice(0, 5).join(', ')}` : undefined
);
const missingFlat = targetPaths.filter((path) => readDistFlatPage(path) === null);
check(
  `${targetPaths.length} copias planas <ruta>.html junto a cada carpeta`,
  missingFlat.length === 0,
  missingFlat.length > 0 ? `faltan: ${missingFlat.slice(0, 5).join(', ')}` : undefined
);

console.log('== Accesibilidad estructural de cada página prerenderizada ==');
{
  // Guardia de la auditoría de calidad (dic 2026): cada página
  // prerenderizada lleva exactamente un <h1> y un <main>, el documento
  // declara lang="es" y ninguna imagen va sin alt con texto. La
  // cáscara SPA (dist/index.html) no entra: no es una página
  // prerenderizada.
  const sinUnH1: string[] = [];
  const sinUnMain: string[] = [];
  const sinLang: string[] = [];
  const imgSinAlt: string[] = [];
  for (const path of targetPaths) {
    const html = readDistPage(path);
    if (html === null) continue;
    if ((html.match(/<h1[\s>]/g) ?? []).length !== 1) sinUnH1.push(path);
    if ((html.match(/<main[\s>]/g) ?? []).length !== 1) sinUnMain.push(path);
    if (!html.includes('<html lang="es"')) sinLang.push(path);
    const imgs = html.match(/<img[^>]*>/g) ?? [];
    if (imgs.some((tag) => !/alt="[^"]+"/.test(tag))) imgSinAlt.push(path);
  }
  check('un solo <h1> por página', sinUnH1.length === 0, sinUnH1.slice(0, 5).join(', '));
  check('un solo <main> por página', sinUnMain.length === 0, sinUnMain.slice(0, 5).join(', '));
  check('<html lang="es"> en todas', sinLang.length === 0, sinLang.slice(0, 5).join(', '));
  check('ningún <img> sin alt con texto', imgSinAlt.length === 0, imgSinAlt.slice(0, 5).join(', '));
}

console.log('== Fichas globales: contenido en el HTML, sin JS ==');
const globalEntries = allGlobalStyles();
let globalOk = true;
for (const entry of globalEntries) {
  const html = readDistPage(stylePath(entry.id));
  if (
    !html ||
    !html.includes(esc(entry.name)) ||
    !html.includes(esc(entry.description)) ||
    !html.includes(formatPrice(entry.price)) ||
    !html.includes(`<title>${esc(entry.name)} · Estilista IA para barberías</title>`)
  ) {
    globalOk = false;
    console.log(`    ✗ ficha global incompleta: ${entry.id}`);
  }
}
check(`${globalEntries.length} fichas globales con nombre, descripción, precio y title`, globalOk);

console.log('== Fichas por marca: contenido en el HTML, sin JS ==');
let brandDetailCount = 0;
let brandOk = true;
for (const homeUrl of groups.brandHomes) {
  const slug = homeUrl.replace(`${SITE_ORIGIN}/b/`, '');
  const preset = findBrandPresetBySlug(slug);
  if (!preset) {
    brandOk = false;
    continue;
  }
  const entries = catalogEntries(resolveBrandCatalog(preset.config));
  for (const entry of entries) {
    brandDetailCount += 1;
    const html = readDistPage(brandStylePath(slug, entry.id));
    if (
      !html ||
      !html.includes(esc(entry.name)) ||
      !html.includes(esc(entry.description)) ||
      !html.includes(formatPrice(entry.price)) ||
      !html.includes(esc(preset.config.shopName)) ||
      !html.includes(`<title>${esc(entry.name)} en ${esc(preset.config.shopName)} · Estilista IA para barberías</title>`)
    ) {
      brandOk = false;
      console.log(`    ✗ ficha de marca incompleta: ${slug}/${entry.id}`);
    }
  }
}
check(`${brandDetailCount} fichas de marca con su contenido y su marca`, brandOk);
check('el recuento de fichas de marca cuadra con el sitemap', brandDetailCount === groups.brandStyleDetails.length);

console.log('== Índices ==');
const globalIndex = readDistPage(stylesIndexPath());
check(
  'índice global con encabezado y enlaces a fichas',
  !!globalIndex &&
    globalIndex.includes('Todos los estilos') &&
    globalEntries.every((entry) => globalIndex.includes(`href="${stylePath(entry.id)}"`))
);
let brandIndexOk = true;
for (const indexUrl of groups.brandStylesIndex) {
  const path = indexUrl.replace(SITE_ORIGIN, '');
  const slug = path.split('/')[2];
  const preset = findBrandPresetBySlug(slug);
  const html = readDistPage(path);
  if (!preset || !html || !html.includes(esc(`Estilos de ${preset.config.shopName}`))) {
    brandIndexOk = false;
    console.log(`    ✗ índice de marca incompleto: ${path}`);
  }
}
check(`${groups.brandStylesIndex.length} índices de marca con su encabezado`, brandIndexOk);

console.log('== Homes de marca: contenido en el HTML, sin JS ==');
let brandHomeContentOk = true;
for (const homeUrl of groups.brandHomes) {
  const path = homeUrl.replace(SITE_ORIGIN, '');
  const slug = path.replace('/b/', '');
  const preset = findBrandPresetBySlug(slug);
  const html = readDistPage(path);
  if (!preset || !html) {
    brandHomeContentOk = false;
    console.log(`    ✗ home de marca sin prerender: ${path}`);
    continue;
  }
  const entries = catalogEntries(resolveBrandCatalog(preset.config));
  const ok =
    html.includes(esc(preset.config.shopName)) &&
    html.includes(esc(preset.config.shopSubtitle)) &&
    html.includes(esc(preset.config.shopAddress)) &&
    html.includes(`<title>${esc(preset.config.shopName)} · Estilista IA para barberías</title>`) &&
    html.includes(`href="${brandStylesIndexPath(slug)}"`) &&
    entries.every(
      (entry) =>
        html.includes(esc(entry.name)) &&
        html.includes(formatPrice(entry.price)) &&
        html.includes(`href="${brandStylePath(slug, entry.id)}"`)
    );
  if (!ok) {
    brandHomeContentOk = false;
    console.log(`    ✗ home de marca incompleta: ${path}`);
  }
}
check(`${groups.brandHomes.length} homes de marca con nombre, tagline, dirección y servicios con precio`, brandHomeContentOk);

console.log('== Landing comercial: contenido en el HTML, sin JS ==');
const landingHtml = readDistPage(FOR_BARBERSHOPS_PATH);
check(
  'la landing trae su title, su titular y el bloque de compatibilidad',
  !!landingHtml &&
    landingHtml.includes(`<title>${esc(FOR_BARBERSHOPS_TITLE)}</title>`) &&
    landingHtml.includes(esc(FOR_BARBERSHOPS_HEADLINE)) &&
    landingHtml.includes(esc(FOR_BARBERSHOPS_COMPAT_HEADING))
);
check(
  'la landing enlaza a la demo real de una barbería',
  !!landingHtml &&
    landingHtml.includes(`href="${FOR_BARBERSHOPS_DEMO_HREF}"`) &&
    landingHtml.includes(esc(FOR_BARBERSHOPS_CTA_SECONDARY))
);
check(
  'la landing no promete precio ni usa el nombre descartado',
  !!landingHtml && !landingHtml.includes('€') && !/navaja/i.test(landingHtml)
);

console.log('== Tema por barbería: pintado en el HTML desde la configuración ==');
let themedHomesOk = true;
let themedCount = 0;
for (const homeUrl of groups.brandHomes) {
  const path = homeUrl.replace(SITE_ORIGIN, '');
  const slug = path.replace('/b/', '');
  const preset = findBrandPresetBySlug(slug);
  const html = readDistPage(path);
  if (!preset || !html) {
    themedHomesOk = false;
    continue;
  }
  const theme = resolveBrandTheme(preset.config);
  if (!theme) {
    // Sin tema de configuración, la home sale sin un solo atributo
    // extra: el diseño de siempre, byte a byte.
    if (html.includes('data-ambience') || html.includes('--color-primary:')) {
      themedHomesOk = false;
      console.log(`    ✗ home sin tema con tokens pintados: ${path}`);
    }
    continue;
  }
  themedCount += 1;
  const vars = brandThemeCssVars(theme)!;
  const indexHtml = readDistPage(`${path}/estilos`);
  const ambienceAttr = theme.ambience ? `data-ambience="${theme.ambience}"` : null;
  const okHome =
    (ambienceAttr === null || html.includes(ambienceAttr)) &&
    html.includes(`--color-primary:${vars['--color-primary']}`);
  const okIndex =
    !!indexHtml &&
    (ambienceAttr === null || indexHtml.includes(ambienceAttr)) &&
    indexHtml.includes(`--color-primary:${vars['--color-primary']}`);
  if (!okHome || !okIndex) {
    themedHomesOk = false;
    console.log(`    ✗ home o índice sin su tema: ${path} (home ${okHome}, índice ${okIndex})`);
  }
}
check(`${themedCount} homes de marca (y sus índices) nacen con su tema pintado`, themedHomesOk);
const malasanaHtml = readDistPage('/b/malasana') ?? '';
const chamberiHtml = readDistPage('/b/chamberi') ?? '';
check(
  'dos marcas de ambientes distintos traen tokens distintos',
  malasanaHtml.includes('data-ambience="urbano"') &&
    chamberiHtml.includes('data-ambience="minimal"') &&
    malasanaHtml.includes('--color-primary:#E4572E') &&
    chamberiHtml.includes('--color-primary:#CFC9BE')
);
const globalFicha = readDistPage(stylePath(globalEntries[0].id)) ?? '';
check(
  'las fichas globales no llevan tema de nadie',
  !globalFicha.includes('data-ambience') && !globalFicha.includes('--color-primary:')
);

console.log('== SEO: Twitter Card, descriptions únicas y JSON-LD ==');
function metaContent(html: string, attr: string, name: string): string | null {
  const m = html.match(new RegExp(`<meta ${attr}="${name}" content="([\\s\\S]*?)" />`));
  return m ? m[1] : null;
}
function jsonLdBlocks(html: string): Record<string, unknown>[] {
  const blocks: Record<string, unknown>[] = [];
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      blocks.push(JSON.parse(m[1]) as Record<string, unknown>);
    } catch {
      // Un bloque que no parsea cuenta como ausente: los checks de
      // abajo lo cazan al no encontrar su @type.
    }
  }
  return blocks;
}

// Twitter Card en TODAS las páginas prerenderizadas, espejo del OG.
let twitterOk = true;
for (const path of targetPaths) {
  const html = readDistPage(path);
  const title = html?.match(/<title>([\s\S]*?)<\/title>/)?.[1];
  if (
    !html ||
    !metaContent(html, 'name', 'twitter:card') ||
    metaContent(html, 'name', 'twitter:title') !== title ||
    !metaContent(html, 'name', 'twitter:description')
  ) {
    twitterOk = false;
    console.log(`    ✗ Twitter Card incompleta: ${path}`);
  }
}
check(`${targetPaths.length} páginas con Twitter Card completa y espejo del título`, twitterOk);

// Meta descriptions: la de cada ficha es la de su constructor
// compartido (SPA y prerender no divergen) y ninguna página repite la
// de otra.
const descriptions = new Map<string, string>();
let descExactOk = true;
for (const entry of globalEntries) {
  const html = readDistPage(stylePath(entry.id)) ?? '';
  const desc = metaContent(html, 'name', 'description');
  if (desc !== esc(globalStyleDescription(entry))) descExactOk = false;
  if (desc) descriptions.set(stylePath(entry.id), desc);
}
for (const homeUrl of groups.brandHomes) {
  const slug = homeUrl.replace(`${SITE_ORIGIN}/b/`, '');
  const preset = findBrandPresetBySlug(slug);
  if (!preset) continue;
  for (const entry of catalogEntries(resolveBrandCatalog(preset.config))) {
    const html = readDistPage(brandStylePath(slug, entry.id)) ?? '';
    const desc = metaContent(html, 'name', 'description');
    if (desc !== esc(brandStyleDescription(entry, preset.config))) descExactOk = false;
    if (desc) descriptions.set(brandStylePath(slug, entry.id), desc);
  }
}
for (const path of targetPaths) {
  if (descriptions.has(path)) continue;
  const html = readDistPage(path) ?? '';
  const desc = metaContent(html, 'name', 'description');
  if (desc) descriptions.set(path, desc);
}
check('las fichas llevan la meta description de su constructor compartido', descExactOk);
const descValues = [...descriptions.values()];
check(
  `las ${descValues.length} meta descriptions prerenderizadas son todas distintas`,
  new Set(descValues).size === descValues.length,
  `${descValues.length - new Set(descValues).size} repetidas`
);

// JSON-LD con datos reales: Service en fichas, Service+Offer en las de
// marca, BarberShop en las homes y FAQPage en la landing.
const sampleGlobal = jsonLdBlocks(readDistPage(stylePath(globalEntries[0].id)) ?? '');
check(
  'la ficha global trae JSON-LD Service con su nombre',
  sampleGlobal.some((b) => b['@type'] === 'Service' && b.name === globalEntries[0].name)
);
const firstSlug = groups.brandHomes[0].replace(`${SITE_ORIGIN}/b/`, '');
const firstPreset = findBrandPresetBySlug(firstSlug)!;
const firstEntries = catalogEntries(resolveBrandCatalog(firstPreset.config));
const sampleBrand = jsonLdBlocks(readDistPage(brandStylePath(firstSlug, firstEntries[0].id)) ?? '');
const brandLd = sampleBrand.find((b) => b['@type'] === 'Service') as
  | { offers?: { price?: string; priceCurrency?: string }; provider?: { name?: string } }
  | undefined;
check(
  'la ficha de marca trae Service con Offer de su precio real y su BarberShop',
  !!brandLd &&
    brandLd.offers?.price === firstEntries[0].price.toFixed(2) &&
    brandLd.offers?.priceCurrency === 'EUR' &&
    brandLd.provider?.name === firstPreset.config.shopName
);
const sampleHome = jsonLdBlocks(readDistPage(`/b/${firstSlug}`) ?? '');
check(
  'la home de marca trae JSON-LD BarberShop con su dirección',
  sampleHome.some(
    (b) =>
      b['@type'] === 'BarberShop' &&
      b.name === firstPreset.config.shopName &&
      (b.address as { streetAddress?: string } | undefined)?.streetAddress === firstPreset.config.shopAddress
  )
);
const landingLd = jsonLdBlocks(landingHtml ?? '');
const faqLd = landingLd.find((b) => b['@type'] === 'FAQPage') as
  | { mainEntity?: { name: string }[] }
  | undefined;
check(
  'la landing trae FAQPage con las preguntas literales de su FAQ',
  !!faqLd &&
    faqLd.mainEntity?.length === FOR_BARBERSHOPS_FAQ.length &&
    faqLd.mainEntity[0]?.name === FOR_BARBERSHOPS_FAQ[0].question
);
check(
  'ningún JSON-LD promete reseñas ni valoraciones inventadas',
  [...sampleGlobal, ...sampleBrand, ...sampleHome, ...landingLd].every(
    (b) => !('aggregateRating' in b) && !('review' in b)
  )
);

// Enlazado interno: el pie de cada página prerenderizada enlaza a la
// landing comercial (antes solo la enlazaba el pie de la home SPA).
let footerLinkOk = true;
for (const path of targetPaths) {
  const html = readDistPage(path);
  if (!html || !html.includes(`href="${FOR_BARBERSHOPS_PATH}"`)) {
    footerLinkOk = false;
    console.log(`    ✗ sin enlace a ${FOR_BARBERSHOPS_PATH}: ${path}`);
  }
}
check(`${targetPaths.length} páginas enlazan a /para-barberias desde el pie`, footerLinkOk);

console.log('== Lo que NO se prerenderiza ==');
const homeHtml = readFileSync(join(distDir, 'index.html'), 'utf8');
check('la home sigue siendo la cáscara SPA (sin marcador de prerender)', !homeHtml.includes('scripts/prerender.ts'));
check(
  'sin carpeta ni archivo embed prerenderizado',
  !existsSync(join(distDir, 'embed')) && !existsSync(join(distDir, 'embed.html'))
);

console.log('== La SPA sigue montando encima ==');
const sample = readDistPage(stylePath(globalEntries[0].id)) ?? '';
check(
  'la ficha prerenderizada conserva el script del bundle y el root',
  sample.includes('<script type="module"') && sample.includes('<div id="root">') && sample.includes('id="root"')
);
check(
  'la ficha trae canonical y og:image absolutos',
  sample.includes(`<link rel="canonical" href="${SITE_ORIGIN}${stylePath(globalEntries[0].id)}"`) &&
    sample.includes('<meta property="og:image" content="https://')
);

if (failures > 0) {
  console.log(`\nTODO MAL: ${failures} comprobación(es) fallaron`);
  process.exit(1);
}
console.log('\nTODO CORRECTO');
