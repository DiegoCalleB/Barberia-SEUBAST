// Barrido del sitio completo sobre el build servido (vite preview +
// el servidor Express local para la API). Reutilizable tras cada build:
//
//   npm run build && npx tsx scripts/verify-sitio.ts
//
// Recorre TODAS las URLs del sitemap y comprueba:
// 1. HTTP 200 en cada URL del sitemap.
// 2. En las prerenderizadas, que el HTML servido contiene su contenido
//    propio (nombre del estilo/marca esperado según la ruta), no la
//    cáscara vacía de la SPA.
// 3. Que los enlaces internos de las páginas prerenderizadas apuntan
//    a rutas del sitemap, a rutas SPA válidas (/embed/<slug>) o a
//    archivos que existen en dist/.
// 4. Que /embed/<slug> responde 200 para todas las marcas.
// 5. Que /api/health responde en el servidor local (Express).
// 6. Que el chunk de Firebase NO ha vuelto a la carga inicial (Fase 6).
//
// Además MIDE (informe, no fallo) la velocidad: JS inicial de la home
// y de una home de marca, chunk mayor, peso de imágenes por tipo de
// página, imágenes pesadas (>150 KB) e imágenes sin loading="lazy"
// fuera de la primera pantalla; y anota fricciones de uso evidentes
// (CTA a probarse el estilo en cada ficha, textos de enlace genéricos).
//
// Salida: informe de fallos con URL y causa. Cero fallos silenciosos:
// si algo no cuadra, sale en la lista y el proceso termina con error.

import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAND_PRESETS, findBrandPresetBySlug } from '../src/lib/brands';
import { brandThemeCssVars, resolveBrandTheme } from '../src/lib/brandTheme';
import { resolveBrandCatalog } from '../src/lib/catalog';
import {
  FOR_BARBERSHOPS_COMPAT_HEADING,
  FOR_BARBERSHOPS_HEADLINE,
  FOR_BARBERSHOPS_PATH,
} from '../src/lib/forBarbershops';
import {
  allGlobalStyles,
  brandStylePath,
  catalogEntries,
  stylePath,
} from '../src/lib/stylePages';
import { SITE_ORIGIN, allSitemapUrls, collectSitemapUrls } from './sitemap-data';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = join(repoRoot, 'dist');
const PREVIEW_PORT = 4173;
const API_PORT = 3210;
const PREVIEW = `http://127.0.0.1:${PREVIEW_PORT}`;
const API = `http://127.0.0.1:${API_PORT}`;

const failures: string[] = [];
function fail(url: string, cause: string) {
  failures.push(`${url} — ${cause}`);
  console.log(`  ✗ ${url} — ${cause}`);
}
function ok(msg: string) {
  console.log(`  ✓ ${msg}`);
}
function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function kb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

// ---------------------------------------------------------------------------
// Arranque y parada de servidores
// ---------------------------------------------------------------------------

function startServer(command: string, args: string[], env: NodeJS.ProcessEnv): ChildProcess {
  const child = spawn(command, args, {
    cwd: repoRoot,
    env: { ...process.env, ...env },
    stdio: 'ignore',
  });
  child.on('error', (err) => console.log(`  (aviso) no se pudo arrancar ${command}: ${err.message}`));
  return child;
}

async function waitFor(url: string, timeoutMs = 30000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (res.status > 0) return true;
    } catch {
      /* aún no */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

async function get(url: string): Promise<{ status: number; body: string }> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  return { status: res.status, body: await res.text() };
}

// ---------------------------------------------------------------------------
// Contenido esperado por ruta (mismas fuentes que el prerender)
// ---------------------------------------------------------------------------

function buildExpectedContent(): Map<string, string[]> {
  const groups = collectSitemapUrls();
  const expected = new Map<string, string[]>();
  const globalEntries = allGlobalStyles();

  for (const url of groups.stylesIndex) {
    expected.set(url.replace(SITE_ORIGIN, ''), ['Todos los estilos']);
  }
  for (const entry of globalEntries) {
    expected.set(stylePath(entry.id), [esc(entry.name)]);
  }
  for (const preset of BRAND_PRESETS) {
    const brand = preset.config;
    const entries = catalogEntries(resolveBrandCatalog(brand));
    // El tema de CONFIGURACIÓN de la marca nace pintado en el HTML
    // de sus páginas públicas (como su catálogo, sin overrides): el
    // ambiente como atributo y su acento como variable en línea.
    const theme = resolveBrandTheme(brand);
    const themeNeedles = theme
      ? [
          ...(theme.ambience ? [`data-ambience="${theme.ambience}"`] : []),
          `--color-primary:${brandThemeCssVars(theme)!['--color-primary']}`,
        ]
      : [];
    expected.set(`/b/${preset.slug}`, [esc(brand.shopName), esc(brand.shopAddress), ...themeNeedles]);
    expected.set(`/b/${preset.slug}/estilos`, [esc(`Estilos de ${brand.shopName}`), ...themeNeedles]);
    for (const entry of entries) {
      expected.set(brandStylePath(preset.slug, entry.id), [
        esc(entry.name),
        esc(brand.shopName),
        ...themeNeedles,
      ]);
    }
  }
  expected.set(FOR_BARBERSHOPS_PATH, [esc(FOR_BARBERSHOPS_HEADLINE), esc(FOR_BARBERSHOPS_COMPAT_HEADING)]);
  return expected;
}

// ---------------------------------------------------------------------------
// Velocidad: utilidades de medición sobre dist/
// ---------------------------------------------------------------------------

function distFileSize(urlPath: string): number | null {
  const file = join(distDir, urlPath);
  if (!existsSync(file)) return null;
  return statSync(file).size;
}

function initialJsOf(html: string): { files: string[]; bytes: number } {
  const files = new Set<string>();
  for (const m of html.matchAll(/<script[^>]+src="([^"]+\.js)"/g)) files.add(m[1]);
  for (const m of html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+\.js)"/g)) files.add(m[1]);
  let bytes = 0;
  for (const f of files) bytes += distFileSize(f) ?? 0;
  return { files: [...files], bytes };
}

function imgSrcsOf(html: string): string[] {
  return [...html.matchAll(/<img[^>]+src="([^"]+)"/g)].map((m) => m[1]).filter((s) => s.startsWith('/'));
}

function imgWeightOf(html: string): { count: number; bytes: number } {
  let bytes = 0;
  const srcs = imgSrcsOf(html);
  for (const s of srcs) bytes += distFileSize(s) ?? 0;
  return { count: srcs.length, bytes };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  if (!existsSync(join(distDir, 'index.html'))) {
    console.log('Falta dist/: ejecuta antes `npm run build`.');
    process.exit(1);
  }

  const bin = (name: string) => join(repoRoot, 'node_modules', '.bin', name);
  const preview = startServer(
    bin('vite'),
    ['preview', '--port', String(PREVIEW_PORT), '--strictPort', '--host', '127.0.0.1'],
    {}
  );
  const api = startServer(bin('tsx'), ['server.ts'], { PORT: String(API_PORT), NODE_ENV: 'production' });

  try {
    const upPreview = await waitFor(`${PREVIEW}/`);
    const upApi = await waitFor(`${API}/api/health`);
    if (!upPreview) fail(PREVIEW, 'vite preview no arrancó');
    if (!upApi) fail(`${API}/api/health`, 'el servidor local (Express) no arrancó');

    const urls = allSitemapUrls();
    const sitemapPaths = new Set(urls.map((u) => u.replace(SITE_ORIGIN, '') || '/'));
    const expected = buildExpectedContent();
    const knownSlugs = new Set(BRAND_PRESETS.map((p) => p.slug));

    console.log(`== Barrido de ${urls.length} URLs del sitemap ==`);
    const htmlByPath = new Map<string, string>();
    let statusFailures = 0;
    for (const url of urls) {
      const path = url.replace(SITE_ORIGIN, '') || '/';
      const { status, body } = await get(`${PREVIEW}${path}`);
      if (status !== 200) {
        statusFailures += 1;
        fail(url, `HTTP ${status}`);
        continue;
      }
      htmlByPath.set(path, body);
    }
    if (statusFailures === 0) ok(`${urls.length}/${urls.length} URLs con HTTP 200`);

    console.log('== Contenido propio en las prerenderizadas ==');
    let contentChecked = 0;
    for (const [path, needles] of expected) {
      const html = htmlByPath.get(path);
      if (!html) continue; // ya contado como fallo de estado
      contentChecked += 1;
      for (const needle of needles) {
        if (!html.includes(needle)) {
          fail(`${SITE_ORIGIN}${path}`, `el HTML servido no contiene su contenido esperado: «${needle}»`);
        }
      }
    }
    ok(`${contentChecked} páginas prerenderizadas comprobadas por contenido`);

    console.log('== Tema solo donde toca ==');
    const homeServed = htmlByPath.get('/');
    if (homeServed && homeServed.includes('data-ambience')) {
      fail(`${SITE_ORIGIN}/`, 'la home global se sirve con un tema pintado y no debe llevar ninguno');
    } else {
      ok('la home global se sirve sin tema (sin data-ambience)');
    }
    const seubastServed = htmlByPath.get('/b/seubast');
    if (seubastServed && seubastServed.includes('data-ambience')) {
      fail(`${SITE_ORIGIN}/b/seubast`, 'la marca por defecto se sirve con tema y debe ir sin ninguno');
    } else {
      ok('la marca por defecto (seubast) se sirve sin tema');
    }

    console.log('== Enlaces internos de las prerenderizadas ==');
    let linksChecked = 0;
    const brokenLinks = new Set<string>();
    for (const [path, html] of htmlByPath) {
      if (path === '/') continue;
      for (const m of html.matchAll(/href="([^"]+)"/g)) {
        const raw = m[1];
        if (!raw.startsWith('/')) continue;
        const target = raw.split(/[?#]/)[0] || '/';
        linksChecked += 1;
        if (sitemapPaths.has(target)) continue;
        const embedMatch = target.match(/^\/embed\/([a-z0-9-]+)$/);
        if (embedMatch && knownSlugs.has(embedMatch[1])) continue;
        if (
          existsSync(join(distDir, target)) ||
          existsSync(join(distDir, `${target}.html`)) ||
          existsSync(join(distDir, target, 'index.html'))
        ) {
          continue;
        }
        brokenLinks.add(`${SITE_ORIGIN}${path} → ${raw}`);
      }
    }
    for (const link of brokenLinks) fail(link, 'enlace interno a una ruta que no existe');
    if (brokenLinks.size === 0) ok(`${linksChecked} enlaces internos válidos`);

    console.log('== Embeds por marca ==');
    for (const preset of BRAND_PRESETS) {
      const { status } = await get(`${PREVIEW}/embed/${preset.slug}`);
      if (status !== 200) fail(`${SITE_ORIGIN}/embed/${preset.slug}`, `HTTP ${status}`);
    }
    ok(`/embed/<slug> comprobado para ${BRAND_PRESETS.length} marcas`);

    console.log('== Rutas SPA en vercel.json ==');
    // vite preview sirve la SPA en cualquier ruta, pero Vercel solo aplica el
    // fallback a las rutas listadas en rewrites: una ruta SPA nueva sin su
    // rewrite da 404 en producción (pasó con /b/:slug/panel, PR #16).
    const vercelCfg = JSON.parse(readFileSync(join(repoRoot, 'vercel.json'), 'utf8')) as {
      rewrites?: { source: string }[];
    };
    const rewriteSources = new Set((vercelCfg.rewrites ?? []).map((r) => r.source));
    const SPA_ROUTES = [
      '/b/:slug',
      '/b/:slug/panel',
      '/embed/:slug',
      '/estilos',
      '/estilos/:styleId',
      '/b/:slug/estilos',
      '/b/:slug/estilos/:styleId',
      '/para-barberias',
    ];
    for (const route of SPA_ROUTES) {
      if (!rewriteSources.has(route)) {
        fail('vercel.json', `falta el rewrite de la ruta SPA ${route} (en Vercel daría 404)`);
      }
    }
    ok(`vercel.json cubre las ${SPA_ROUTES.length} rutas SPA`);

    console.log('== Cabeceras de caché en vercel.json ==');
    // Los assets de Vite llevan hash en el nombre: un año inmutable es
    // seguro y es la mayor ganancia de caché del sitio. Las fotos de
    // public/ conservan su nombre al sustituirse (p. ej. la del
    // afeitado), así que su caché es de una semana, no inmutable.
    const headerCfg = JSON.parse(readFileSync(join(repoRoot, 'vercel.json'), 'utf8')) as {
      headers?: { source: string; headers: { key: string; value: string }[] }[];
    };
    const cacheOf = (source: string) =>
      (headerCfg.headers ?? [])
        .find((h) => h.source === source)
        ?.headers.find((h) => h.key.toLowerCase() === 'cache-control')?.value;
    const cacheExpectations: [string, string][] = [
      ['/assets/(.*)', 'public, max-age=31536000, immutable'],
      ['/cortes_pelo/(.*)', 'public, max-age=604800'],
      ['/cortes_barba/(.*)', 'public, max-age=604800'],
      ['/boutique/(.*)', 'public, max-age=604800'],
      ['/embed.js', 'public, max-age=3600'],
    ];
    for (const [source, expected] of cacheExpectations) {
      if (cacheOf(source) !== expected) {
        fail('vercel.json', `cabecera de caché de ${source}: esperado «${expected}», encontrado «${cacheOf(source) ?? '—'}»`);
      }
    }
    ok(`vercel.json declara la caché de assets, fotos y embed.js (${cacheExpectations.length} reglas)`);

    console.log('== API local ==');
    if (upApi) {
      const { status, body } = await get(`${API}/api/health`);
      let parsed: { ok?: boolean } = {};
      try {
        parsed = JSON.parse(body);
      } catch {
        /* se reporta abajo */
      }
      if (status !== 200 || parsed.ok !== true) {
        fail(`${API}/api/health`, `HTTP ${status}, cuerpo: ${body.slice(0, 120)}`);
      } else {
        ok('/api/health responde 200 con ok:true en el servidor local');
      }
    }

    // ------------------------------------------------------------------
    // Velocidad (medición e informe; solo lo de Firebase es fallo)
    // ------------------------------------------------------------------
    console.log('\n== Velocidad (medido sobre el build servido) ==');
    const homeHtml = htmlByPath.get('/') ?? '';
    const salamancaHtml = htmlByPath.get('/b/salamanca') ?? '';
    const homeJs = initialJsOf(homeHtml);
    const brandJs = initialJsOf(salamancaHtml);
    console.log(`  · JS inicial de / : ${kb(homeJs.bytes)} en ${homeJs.files.length} archivo(s)`);
    console.log(`  · JS inicial de /b/salamanca : ${kb(brandJs.bytes)} en ${brandJs.files.length} archivo(s)`);
    const assetFiles = readdirSync(join(distDir, 'assets')).filter((f) => f.endsWith('.js'));
    let largest = { name: '', bytes: 0 };
    for (const f of assetFiles) {
      const size = statSync(join(distDir, 'assets', f)).size;
      if (size > largest.bytes) largest = { name: f, bytes: size };
    }
    console.log(`  · Chunk mayor: ${largest.name} (${kb(largest.bytes)})`);
    const firebaseInitial = [...homeJs.files, ...brandJs.files].filter((f) => f.includes('firebase'));
    if (firebaseInitial.length > 0) {
      fail('carga inicial', `el chunk de Firebase volvió al HTML inicial: ${firebaseInitial.join(', ')}`);
    } else {
      ok('el chunk de Firebase sigue fuera de la carga inicial (perezoso, Fase 6)');
    }

    const indexHtml = htmlByPath.get('/estilos') ?? '';
    const indexImgs = imgWeightOf(indexHtml);
    console.log(
      `  · Imágenes del índice global /estilos: ${indexImgs.count} fotos, ${kb(indexImgs.bytes)} en total (con loading="lazy": se descargan al acercarse, no de golpe)`
    );
    const brandIndexHtml = htmlByPath.get('/b/salamanca/estilos') ?? '';
    const brandImgs = imgWeightOf(brandIndexHtml);
    console.log(`  · Imágenes del índice de Salamanca: ${brandImgs.count} fotos, ${kb(brandImgs.bytes)} en total`);

    // La ficha con la foto más pesada del catálogo, como peor caso.
    let heaviest: { entry: string; image: string; bytes: number } | null = null;
    for (const entry of allGlobalStyles()) {
      const size = distFileSize(entry.image);
      if (size !== null && (!heaviest || size > heaviest.bytes)) {
        heaviest = { entry: entry.id, image: entry.image, bytes: size };
      }
    }
    if (heaviest) {
      const fichaHtml = htmlByPath.get(stylePath(heaviest.entry)) ?? '';
      const fichaImgs = imgWeightOf(fichaHtml);
      console.log(
        `  · Ficha con la foto más pesada (${heaviest.entry}): ${fichaImgs.count} imagen(es), ${kb(fichaImgs.bytes)}; la foto principal pesa ${kb(heaviest.bytes)} (${heaviest.image})`
      );
    }
    const heavyImages = new Map<string, number>();
    for (const entry of allGlobalStyles()) {
      const size = distFileSize(entry.image);
      if (size !== null && size > 150 * 1024) heavyImages.set(entry.image, size);
    }
    if (heavyImages.size > 0) {
      console.log('  · IMÁGENES PESADAS (>150 KB) — candidatas a recomprimir:');
      for (const [img, size] of heavyImages) console.log(`      ${img}: ${kb(size)}`);
    } else {
      console.log('  · Sin imágenes de catálogo por encima de 150 KB');
    }

    // Lazy fuera de la primera pantalla: en fichas, la primera <img>
    // es la principal (LCP, no debe ser lazy); el resto debería serlo.
    let lazyIssues = 0;
    for (const [path, html] of htmlByPath) {
      if (path === '/') continue;
      const imgs = [...html.matchAll(/<img[^>]*>/g)].map((m) => m[0]);
      imgs.forEach((tag, i) => {
        const isHero = path.includes('/estilos/') && i === 0;
        if (!isHero && !tag.includes('loading="lazy"')) {
          lazyIssues += 1;
          console.log(`  · Sin loading="lazy" fuera de la primera pantalla: ${path} → ${tag.slice(0, 110)}…`);
        }
      });
    }
    if (lazyIssues === 0) console.log('  · Todas las imágenes fuera de la primera pantalla llevan loading="lazy"');

    // ------------------------------------------------------------------
    // Fricciones de uso evidentes (informe)
    // ------------------------------------------------------------------
    console.log('\n== Fricciones de uso (observaciones del barrido) ==');
    let fichasSinCta = 0;
    let fichasTotal = 0;
    for (const [path, html] of htmlByPath) {
      if (/^\/estilos\/[^/]+$/.test(path) || /^\/b\/[^/]+\/estilos\/[^/]+$/.test(path)) {
        fichasTotal += 1;
        if (!html.includes('Pruébatelo en ti') || !html.includes('?estilo=')) fichasSinCta += 1;
      }
    }
    console.log(
      `  · Fichas con CTA claro a probarse el estilo («Pruébatelo en ti» → espejo con el estilo): ${fichasTotal - fichasSinCta}/${fichasTotal}`
    );
    const anchorTexts = new Map<string, number>();
    for (const [path, html] of htmlByPath) {
      if (path === '/') continue;
      for (const m of html.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
        const text = m[2].replace(/<[^>]+>/g, '').trim().replace(/\s+/g, ' ');
        if (text) anchorTexts.set(text, (anchorTexts.get(text) ?? 0) + 1);
      }
    }
    const generic = [...anchorTexts.keys()].filter((t) =>
      /^(aquí|click|clic|ver|ver más|más|enlace|link)$/i.test(t)
    );
    console.log(
      generic.length > 0
        ? `  · Textos de enlace genéricos detectados: ${generic.join(', ')}`
        : '  · Sin textos de enlace genéricos («aquí», «ver más»…) en las páginas prerenderizadas'
    );
    const distinct = [...anchorTexts.keys()].sort();
    console.log(`  · Textos de enlace distintos en el sitio prerenderizado: ${distinct.length}`);
  } finally {
    preview.kill('SIGTERM');
    api.kill('SIGTERM');
    // Los wrappers de .bin pueden tardar en morir: fuerza bruta tras
    // un respiro para no dejar puertos ocupados al siguiente barrido.
    await new Promise((r) => setTimeout(r, 500));
    preview.kill('SIGKILL');
    api.kill('SIGKILL');
  }

  console.log('');
  if (failures.length > 0) {
    console.log(`BARRIDO CON FALLOS: ${failures.length}`);
    for (const f of failures) console.log(`  - ${f}`);
    process.exit(1);
  }
  console.log('BARRIDO COMPLETO: 0 fallos');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
