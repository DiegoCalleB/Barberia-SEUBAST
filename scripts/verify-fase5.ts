// Verificación puntual de la Fase 5 (marca blanca): saneado de entradas por
// URL, registro de presets y constructor de URL canónica.
//
// Uso: npx tsx scripts/verify-fase5.ts
// Sale con código 1 si alguna comprobación falla.

import {
  BRAND_PRESETS,
  buildBrandUrl,
  findBrandPresetBySlug,
  sanitizeBrandPartial,
  sanitizeBrandText,
  sanitizeLogoUrl,
  sanitizeOrigen,
  sanitizeSlug,
  sanitizeWhatsapp,
} from '../src/lib/brands';

let failures = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label} → ${JSON.stringify(actual)}${ok ? '' : ` (esperado ${JSON.stringify(expected)})`}`);
}

// --- sanitizeBrandText ---
check('nombre con <script>', sanitizeBrandText('<script>alert(1)</script>', 60), 'scriptalert(1)/script');
check('texto con caracteres de control', sanitizeBrandText('Barbería\u0000\u0007Sol', 60), 'Barbería Sol');
// Se recorta a 120 y el trim posterior deja 119 (el carácter 120 era un espacio).
check('dirección larguísima se recorta al límite', sanitizeBrandText('Calle '.repeat(100), 120)?.length, 119);
check('solo espacios → null', sanitizeBrandText('   ', 60), null);
check('no string → null', sanitizeBrandText(42, 60), null);

// --- sanitizeSlug ---
check('slug válido', sanitizeSlug('Salamanca'), 'salamanca');
check('slug con HTML → null', sanitizeSlug('<b>x</b>'), null);
check('slug con espacios → null', sanitizeSlug('mi barberia'), null);

// --- sanitizeWhatsapp ---
check('wa español con prefijo y espacios', sanitizeWhatsapp('+34 611 22 33 44'), '+34611223344');
check('wa español de 9 dígitos', sanitizeWhatsapp('611223344'), '+34611223344');
check('wa con letras y dígitos cortos → null', sanitizeWhatsapp('llamame-al-611'), null);
check('wa vacío → null', sanitizeWhatsapp(''), null);

// --- sanitizeLogoUrl ---
check('logo https válido', sanitizeLogoUrl('https://example.com/logo.png'), 'https://example.com/logo.png');
check('logo javascript: → null', sanitizeLogoUrl('javascript:alert(1)'), null);
check('logo data URL por query → null (solo http/https)', sanitizeLogoUrl('data:image/png;base64,iVBORw0KGgo='), null);

// --- sanitizeOrigen ---
check('origen válido en mayúsculas', sanitizeOrigen('Espejo'), 'espejo');
check('origen con HTML → null', sanitizeOrigen('<script>'), null);

// --- Registro de presets y ruta canónica ---
check('preset salamanca existe', findBrandPresetBySlug('salamanca')?.config.shopName, 'SALAMANCA CLUB');
check('preset inexistente → undefined', findBrandPresetBySlug('no-existe'), undefined);
check('hay 10 presets con slug', BRAND_PRESETS.map((p) => p.slug), ['seubast', 'salamanca', 'malasana', 'chamberi', 'gracia', 'ruzafa', 'triana', 'bilbao', 'zaragoza', 'lavapies']);

const salamanca = findBrandPresetBySlug('salamanca')!.config;
check(
  'URL canónica de preset con origen espejo',
  buildBrandUrl(salamanca, 'https://demo.example', { origen: 'espejo' }),
  'https://demo.example/b/salamanca?origen=espejo#ai-stylist'
);
check(
  'URL canónica de preset sin origen',
  buildBrandUrl(salamanca, 'https://demo.example'),
  'https://demo.example/b/salamanca#ai-stylist'
);

// --- Marca personalizada: query string de siempre + origen ---
const custom = {
  ...salamanca,
  shopName: 'BARBERÍA NUEVA',
  shopDistrict: 'Retiro · Madrid',
  shopAddress: 'C. de Ibiza, 10 · 28009 Madrid',
  shopWhatsapp: '+34 622 111 222',
};
const customUrl = buildBrandUrl(custom, 'https://demo.example', { origen: 'espera' });
check('URL personalizada usa query shop=', customUrl.includes('shop=BARBER%C3%8DA+NUEVA'), true);
check('URL personalizada conserva origen=espera', customUrl.includes('origen=espera'), true);
check('URL personalizada no usa /b/', customUrl.includes('/b/'), false);

// --- sanitizeBrandPartial con entrada hostil completa ---
check(
  'parcial hostil saneado campo a campo',
  sanitizeBrandPartial({
    shop: '<img src=x onerror=alert(1)> Mi Barbería',
    barrio: 'Retiro',
    wa: 'abc611223344xyz',
    dir: 'Calle Falsa 123',
    logo: 'javascript:alert(1)',
  }),
  {
    shopName: 'img src=x onerror=alert(1) Mi Barbería',
    shopDistrict: 'Retiro',
    shopWhatsapp: '+34611223344',
    shopAddress: 'Calle Falsa 123',
    // logo javascript: descartado: no aparece la clave
  }
);

// --- Catálogo por barbería ---
// Desde la Fase 8 los presets de ejemplo llevan su pack de catálogo (ver
// scripts/verify-fase8.ts); el preset original (seubast) sigue sin
// `catalog`, que significa «catálogo por defecto completo»
// (HAIRCUT_STYLES, BEARD_STYLES y COMBINED_STYLES de constants).
check('preset seubast sin catalog = catálogo por defecto', findBrandPresetBySlug('seubast')?.config.catalog, undefined);
check(
  'salamanca lleva el pack clasica de la Fase 8',
  findBrandPresetBySlug('salamanca')?.config.catalog?.haircutIds,
  ['classic', 'side-part', 'pompadour', 'slick-back', 'taper-fade', 'quiff']
);
check(
  'un preset con catalog propio seguiría resolviendo su slug',
  buildBrandUrl(
    { ...salamanca, catalog: { haircutIds: ['taper-fade'], beardIds: ['beard-short'] } },
    'https://demo.example'
  ),
  'https://demo.example/b/salamanca#ai-stylist'
);

console.log(failures === 0 ? '\nTODO CORRECTO' : `\n${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
