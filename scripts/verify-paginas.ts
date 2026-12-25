// Verificación de las páginas de estilos y del sitemap (ronda «más
// páginas, más URLs»). Sin navegador: trabaja sobre los módulos puros
// (stylePages, catalog, brands) y sobre los datos del sitemap.
//
// Comprobaciones:
// 1. El catálogo global tiene las tres categorías y los ids de estilo
//    son únicos entre categorías (si no, /estilos/:styleId sería
//    ambiguo).
// 2. Cada marca: cada estilo de su catálogo resuelto tiene su URL de
//    ficha por marca en el sitemap, y su índice y su home también.
// 3. Un estilo que una marca NO ofrece no aparece en sus URLs del
//    sitemap (ni como ficha suya ni en su índice implícito).
// 4. El recuento total del sitemap cuadra con la fórmula: globales
//    (1 home + 1 índice + N fichas) + 1 landing comercial + por marca
//    (home + índice + fichas de su catálogo).
// 5. Deep link ?estilo=: pelo → pelo, barba → barba, combinado → su
//    pelo+barba, estilo ajeno al catálogo → null, id desconocido →
//    null.
// 6. «Barberías que lo ofrecen»: un estilo del pack clásico aparece en
//    las marcas con ese pack y no en una marca cuyo catálogo no lo
//    incluye.
// 7. El XML del sitemap contiene todas las URLs y robots.txt lo
//    referencia.

import { BRAND_PRESETS, findBrandPresetBySlug } from '../src/lib/brands';
import { resolveBrandCatalog } from '../src/lib/catalog';
import { FOR_BARBERSHOPS_PATH } from '../src/lib/forBarbershops';
import {
  allGlobalStyles,
  brandStylePath,
  brandsOfferingStyle,
  catalogEntries,
  resolveStyleDeepLink,
  stylePath,
} from '../src/lib/stylePages';
import { SITE_ORIGIN, allSitemapUrls, buildRobotsTxt, buildSitemapXml, collectSitemapUrls } from './sitemap-data';

let failures = 0;
function check(name: string, ok: boolean, detail?: string) {
  if (ok) {
    console.log(`  ✓ ${name}`);
  } else {
    failures += 1;
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

console.log('== Catálogo global ==');
const globalEntries = allGlobalStyles();
const byCategory = {
  hair: globalEntries.filter((e) => e.category === 'hair'),
  beard: globalEntries.filter((e) => e.category === 'beard'),
  combined: globalEntries.filter((e) => e.category === 'combined'),
};
check(`pelo: ${byCategory.hair.length} estilos`, byCategory.hair.length > 0);
check(`barba: ${byCategory.beard.length} estilos`, byCategory.beard.length > 0);
check(`combinados: ${byCategory.combined.length} estilos`, byCategory.combined.length > 0);
const allIds = globalEntries.map((e) => e.id);
check('ids únicos entre categorías', new Set(allIds).size === allIds.length);
check(
  'toda ficha global tiene foto, precio y duración',
  globalEntries.every((e) => e.image && e.price >= 0 && e.duration > 0)
);
check(
  'pelo y barba traen receta; los combinados traen sus partes',
  byCategory.hair.every((e) => e.recipe) &&
    byCategory.beard.every((e) => e.recipe) &&
    byCategory.combined.every((e) => e.hairId || e.beardId)
);

console.log('== Sitemap por marca ==');
const groups = collectSitemapUrls();
const urlSet = new Set(allSitemapUrls());
check('sin URLs duplicadas en el sitemap', urlSet.size === allSitemapUrls().length);

// La landing comercial cuenta como UNA URL suelta más en la fórmula.
let expectedTotal = 1 + 1 + globalEntries.length + 1;
check(
  'la landing comercial /para-barberias está en el sitemap',
  urlSet.has(`${SITE_ORIGIN}${FOR_BARBERSHOPS_PATH}`)
);
for (const preset of BRAND_PRESETS) {
  const entries = catalogEntries(resolveBrandCatalog(preset.config));
  expectedTotal += 2 + entries.length;
  check(
    `${preset.slug}: home + índice en el sitemap`,
    urlSet.has(`${SITE_ORIGIN}/b/${preset.slug}`) &&
      urlSet.has(`${SITE_ORIGIN}/b/${preset.slug}/estilos`)
  );
  const missing = entries.filter(
    (e) => !urlSet.has(`${SITE_ORIGIN}${brandStylePath(preset.slug, e.id)}`)
  );
  check(
    `${preset.slug}: sus ${entries.length} fichas están en el sitemap`,
    missing.length === 0,
    missing.map((e) => e.id).join(', ')
  );
  // Estilos globales que esta marca NO ofrece: ninguno puede tener
  // ficha bajo su slug.
  const notOffered = globalEntries.filter((g) => !entries.some((e) => e.id === g.id));
  const leaked = notOffered.filter((g) =>
    urlSet.has(`${SITE_ORIGIN}${brandStylePath(preset.slug, g.id)}`)
  );
  check(
    `${preset.slug}: ${notOffered.length} estilos ajenos NO tienen ficha suya`,
    leaked.length === 0,
    leaked.map((e) => e.id).join(', ')
  );
}
check(
  `recuento total: ${allSitemapUrls().length} URLs = fórmula (${expectedTotal})`,
  allSitemapUrls().length === expectedTotal
);
check(
  'todas las fichas globales están en el sitemap',
  globalEntries.every((e) => urlSet.has(`${SITE_ORIGIN}${stylePath(e.id)}`))
);

console.log('== Deep link ?estilo= ==');
const hair = byCategory.hair[0];
const beard = byCategory.beard[0];
const combined = byCategory.combined.find((e) => e.hairId && e.beardId) ?? byCategory.combined[0];
const dlHair = resolveStyleDeepLink(globalEntries, hair.id);
check(`pelo (${hair.id}) → pelo + categoría hair`, dlHair?.hairId === hair.id && dlHair?.category === 'hair');
const dlBeard = resolveStyleDeepLink(globalEntries, beard.id);
check(`barba (${beard.id}) → barba + categoría beard`, dlBeard?.beardId === beard.id && dlBeard?.category === 'beard');
const dlCombined = resolveStyleDeepLink(globalEntries, combined.id);
check(
  `combinado (${combined.id}) → su pelo+barba + categoría both`,
  dlCombined?.category === 'both' &&
    dlCombined?.hairId === (combined.hairId ?? null) &&
    dlCombined?.beardId === (combined.beardId ?? null)
);
check('id desconocido → null', resolveStyleDeepLink(globalEntries, 'no-existe-este-estilo') === null);
check('sin parámetro → null', resolveStyleDeepLink(globalEntries, null) === null && resolveStyleDeepLink(globalEntries, undefined) === null);

// Una marca con catálogo reducido: un estilo suyo resuelve, uno ajeno no.
const salamanca = findBrandPresetBySlug('salamanca');
if (!salamanca) throw new Error('Falta el preset salamanca');
const salamancaEntries = catalogEntries(resolveBrandCatalog(salamanca.config));
const ownStyle = salamancaEntries[0];
const foreignStyle = globalEntries.find((g) => !salamancaEntries.some((e) => e.id === g.id));
check(
  `salamanca: su estilo (${ownStyle.id}) resuelve en su catálogo`,
  resolveStyleDeepLink(salamancaEntries, ownStyle.id) !== null
);
check(
  `salamanca: estilo ajeno (${foreignStyle?.id}) → null en su catálogo`,
  foreignStyle ? resolveStyleDeepLink(salamancaEntries, foreignStyle.id) === null : false
);

console.log('== Barberías que lo ofrecen ==');
// 'pompadour' está en el pack clásico (salamanca) y en el catálogo
// completo (seubast), pero no en el urbano (malasana) ni en el unisex
// (chamberi), según los packs de brands.ts.
const offering = brandsOfferingStyle('pompadour').map((p) => p.slug);
check(
  `pompadour lo ofrecen: ${offering.join(', ')}`,
  offering.includes('salamanca') && offering.includes('seubast') && !offering.includes('malasana') && !offering.includes('chamberi'),
  offering.join(', ')
);

console.log('== XML y robots ==');
const xml = buildSitemapXml();
check('el XML contiene todas las URLs', allSitemapUrls().every((u) => xml.includes(`<loc>${u}</loc>`)));
check('el XML es un urlset válido en forma', xml.startsWith('<?xml') && xml.includes('</urlset>'));
check('robots.txt referencia el sitemap', buildRobotsTxt().includes(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`));

console.log(failures === 0 ? '\nTODO CORRECTO' : `\n${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
