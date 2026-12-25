// Verificación puntual de la Fase 8 (componente integrable y catálogo por
// barbería): packs con ids reales, filtrado por marca, estilos propios
// saneados y URL del embed.
//
// Uso: npx tsx scripts/verify-fase8.ts
// Sale con código 1 si alguna comprobación falla.

import { BEARD_STYLES, COMBINED_STYLES, HAIRCUT_STYLES } from '../src/constants';
import {
  BRAND_PRESETS,
  CATALOG_PACKS,
  findBrandPresetBySlug,
} from '../src/lib/brands';
import { customStyleToOption, resolveBrandCatalog } from '../src/lib/catalog';

let failures = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label} → ${JSON.stringify(actual)}${ok ? '' : ` (esperado ${JSON.stringify(expected)})`}`);
}
function checkTrue(label: string, cond: boolean, detail?: unknown) {
  if (!cond) failures++;
  console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${detail !== undefined ? ` → ${JSON.stringify(detail)}` : ''}`);
}

// --- Los packs solo usan ids reales de las constantes ---
const allHair = new Set(HAIRCUT_STYLES.map((s) => s.id));
const allBeard = new Set(BEARD_STYLES.map((s) => s.id));
const allCombined = new Set(COMBINED_STYLES.map((s) => s.id));
for (const [packId, pack] of Object.entries(CATALOG_PACKS)) {
  checkTrue(
    `pack ${packId}: haircutIds existen`,
    (pack.catalog.haircutIds ?? []).every((id) => allHair.has(id)),
    pack.catalog.haircutIds
  );
  checkTrue(
    `pack ${packId}: beardIds existen`,
    (pack.catalog.beardIds ?? []).every((id) => allBeard.has(id)),
    pack.catalog.beardIds
  );
  checkTrue(
    `pack ${packId}: combinedIds existen`,
    (pack.catalog.combinedIds ?? []).every((id) => allCombined.has(id)),
    pack.catalog.combinedIds
  );
}

// --- Cada preset lleva el pack que le toca (seubast: sin catálogo) ---
check('seubast sin catalog = biblioteca completa', findBrandPresetBySlug('seubast')?.config.catalog, undefined);
check('salamanca = pack clasica', findBrandPresetBySlug('salamanca')?.config.catalog, CATALOG_PACKS.clasica.catalog);
check('malasana = pack urbana', findBrandPresetBySlug('malasana')?.config.catalog, CATALOG_PACKS.urbana.catalog);
check('chamberi = pack unisex', findBrandPresetBySlug('chamberi')?.config.catalog, CATALOG_PACKS.unisex.catalog);

// --- Sin catálogo: todo como siempre ---
const full = resolveBrandCatalog({});
check('sin catalog: pelo completo', full.haircuts.length, HAIRCUT_STYLES.length);
check('sin catalog: barba completa', full.beards.length, BEARD_STYLES.length);
check('sin catalog: combinados completos', full.combined.length, COMBINED_STYLES.length);

// --- Con pack restrictivo: solo los ids del pack, en orden de biblioteca ---
const salamanca = findBrandPresetBySlug('salamanca')!;
const resolvedSalamanca = resolveBrandCatalog(salamanca.config);
// La resolución conserva el orden de la biblioteca, no el orden del pack.
check(
  'salamanca: pelo = pack clasica (orden de biblioteca)',
  resolvedSalamanca.haircuts.map((s) => s.id),
  ['taper-fade', 'side-part', 'classic', 'quiff', 'pompadour', 'slick-back']
);
check(
  'salamanca: barba = pack clasica',
  resolvedSalamanca.beards.map((s) => s.id),
  CATALOG_PACKS.clasica.catalog.beardIds
);
check(
  'salamanca: combinados = pack clasica (orden de biblioteca)',
  resolvedSalamanca.combined.map((s) => s.id),
  ['look-executive', 'look-classic-clean']
);
checkTrue(
  'salamanca: un estilo urbano NO está (burst-fade fuera)',
  !resolvedSalamanca.haircuts.some((s) => s.id === 'burst-fade')
);
const malasana = resolveBrandCatalog(findBrandPresetBySlug('malasana')!.config);
checkTrue('malasana: burst-fade SÍ está', malasana.haircuts.some((s) => s.id === 'burst-fade'));
checkTrue('malasana: pompadour clásico NO está', !malasana.haircuts.some((s) => s.id === 'pompadour'));

// --- Grupo ausente dentro del catálogo = grupo completo ---
const partial = resolveBrandCatalog({ catalog: { haircutIds: ['crop'] } });
check('catálogo parcial: pelo solo crop', partial.haircuts.map((s) => s.id), ['crop']);
check('catálogo parcial: barba completa', partial.beards.length, BEARD_STYLES.length);

// --- Estilos propios: válidos se fusionan, hostiles se descartan ---
const withCustom = resolveBrandCatalog({
  catalog: {
    haircutIds: ['taper-fade'],
    customStyles: [
      {
        id: 'corte-de-la-casa',
        name: 'El Especial de la Casa',
        category: 'hair',
        imageUrl: 'https://example.com/fotos/especial.jpg',
        description: 'Degradado con raya marcada, la firma del local.',
        price: 19.9,
        duration: 45,
      },
      {
        id: 'estilo-xss',
        name: 'Trampa',
        category: 'hair',
        imageUrl: 'javascript:alert(1)',
      },
      {
        id: 'sin-foto',
        name: 'Sin foto válida',
        category: 'beard',
        imageUrl: 'data:image/png;base64,iVBORw0KGgo=',
      },
    ],
  },
});
check(
  'custom válido fusionado tras los de biblioteca',
  withCustom.haircuts.map((s) => s.id),
  ['taper-fade', 'corte-de-la-casa']
);
checkTrue('custom con javascript: descartado', !withCustom.haircuts.some((s) => s.id === 'estilo-xss'));
checkTrue('custom con data URL descartado', !withCustom.beards.some((s) => s.id === 'sin-foto'));
const customOption = withCustom.haircuts.find((s) => s.id === 'corte-de-la-casa');
check('custom conserva su foto https', customOption?.image, 'https://example.com/fotos/especial.jpg');
check('custom conserva precio', customOption?.price, 19.9);
checkTrue('custom tiene aiPrompt de texto', (customOption?.aiPrompt ?? '').includes('El Especial de la Casa'));

// --- customStyleToOption sanea nombre e id ---
const dirty = customStyleToOption({
  id: 'Mi Estilo!',
  name: '<b>Corte</b>   Estrella',
  category: 'beard',
  imageUrl: 'https://example.com/a.jpg',
});
check('custom: id saneado a slug o descartado', dirty, null);
const dirtyName = customStyleToOption({
  id: 'corte-estrella',
  name: '<b>Corte</b> Estrella',
  category: 'beard',
  imageUrl: 'https://example.com/a.jpg',
});
check('custom: nombre sin HTML', dirtyName?.name, 'bCorte/b Estrella');

// --- Las constantes globales no mutan al resolver con customs ---
check('HAIRCUT_STYLES intacto tras customs', HAIRCUT_STYLES.some((s) => s.id === 'corte-de-la-casa'), false);
check('nº de presets sigue siendo 10', BRAND_PRESETS.length, 10);

console.log(failures === 0 ? '\nTODO CORRECTO' : `\n${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
