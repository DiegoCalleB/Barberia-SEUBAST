// Resolución del catálogo de estilos de la marca activa (Fase 8).
//
// Hasta la Fase 5 los componentes (AIStylist, BookingModal, Styles)
// usaban directamente las constantes globales de src/constants.ts, iguales
// para todas las barberías. Este módulo es el único punto de paso: dada la
// marca activa, devuelve las tres listas ya filtradas por su `catalog`
// (ver BrandCatalog en brands.ts) y con sus estilos propios fusionados.
//
// Semántica:
// - Sin `catalog`, o sin un grupo dentro de él → ese grupo completo.
// - Con ids en un grupo → solo esos estilos, en el orden de la biblioteca.
// - `customStyles` → se sanean (id como slug, nombre como texto acotado e
//   imageUrl solo http/https, igual que los logos) y se añaden al final de
//   la lista de su categoría convertidos a StyleOption. Un custom con la
//   imagen inválida se descarta entero: sin foto no hay estilo propio.
//
// Nota honesta sobre el try-on con estilos propios: el flujo actual de
// generación trabaja con el prompt de texto del estilo (aiPrompt), así que
// un estilo propio SÍ se puede probar a través de su prompt (nombre +
// descripción). Su foto remota se muestra en el catálogo como referencia
// visual, pero NO se descarga ni se envía como imagen de referencia a la
// IA: hacerlo desde el navegador chocaría con el CORS de la mayoría de
// webs de fotos (Instagram incluido). Para probar desde una foto concreta
// ya existe el flujo «trae tu foto de referencia» del propio AIStylist.

import { BEARD_STYLES, COMBINED_STYLES, HAIRCUT_STYLES, StyleOption } from '../constants';
import {
  BrandCatalog,
  BrandConfig,
  CustomBrandStyle,
  sanitizeBrandText,
  sanitizeLogoUrl,
  sanitizeSlug,
} from './brands';

// Los combinados de constants tienen su propia forma (id, nombre, precio,
// duración, imagen y el pelo/barba que los componen); no son StyleOption.
export type CombinedStyle = (typeof COMBINED_STYLES)[number];

export interface ResolvedCatalog {
  haircuts: StyleOption[];
  beards: StyleOption[];
  combined: CombinedStyle[];
}

function filterByIds<T extends { id: string }>(styles: readonly T[], ids?: string[]): T[] {
  // Siempre una copia: los estilos propios se añaden con push sobre estas
  // listas y las constantes globales no deben mutar jamás.
  if (!ids) return [...styles];
  const allowed = new Set(ids);
  return styles.filter((style) => allowed.has(style.id));
}

const CUSTOM_NAME_LIMIT = 60;
const CUSTOM_DESCRIPTION_LIMIT = 240;

export function customStyleToOption(custom: CustomBrandStyle): StyleOption | null {
  const id = sanitizeSlug(custom?.id);
  const name = sanitizeBrandText(custom?.name, CUSTOM_NAME_LIMIT);
  const image = sanitizeLogoUrl(custom?.imageUrl);
  if (!id || !name || !image) return null;
  if (custom.category !== 'hair' && custom.category !== 'beard' && custom.category !== 'combined') {
    return null;
  }
  const description =
    sanitizeBrandText(custom.description, CUSTOM_DESCRIPTION_LIMIT) ||
    'Estilo propio de la casa, definido por la barbería.';
  const price =
    typeof custom.price === 'number' && Number.isFinite(custom.price) && custom.price >= 0
      ? custom.price
      : 0;
  const duration =
    typeof custom.duration === 'number' && Number.isFinite(custom.duration) && custom.duration > 0
      ? Math.round(custom.duration)
      : 40;

  return {
    id,
    name,
    description,
    aiPrompt:
      `Apply the exact hairstyle/beard style shown in the barbershop's own reference photo for «${name}». ` +
      `${description} Keep the person's face, skin tone and features unchanged; change only the hair/beard style.`,
    duration,
    price,
    image,
    recommendedProductId: 'cera-mate',
    ageGroups: ['16-25', '26-39', '40-54', '55+'],
    popularity: 'Estilo propio',
    maintenanceLevel: 'medio',
    barberRecipe: {
      clipperGuard: 'Según la foto de referencia de la casa',
      scissorWork: 'Reproducir el acabado de la foto de referencia',
      contours: 'Perfilados como en la foto de referencia',
      maintenanceDays: 'Cada 15–20 días',
    },
  };
}

// Un estilo propio combinado se convierte a la forma de COMBINED_STYLES.
// No conoce el pelo/barba de la biblioteca que lo componen (es un look
// cerrado de la casa), así que hairId/beardId quedan vacíos: se muestra,
// se elige y se reserva con su precio/duración como cualquier combinado.
export function customCombinedToOption(custom: CustomBrandStyle): CombinedStyle | null {
  const base = customStyleToOption({ ...custom, category: 'combined' });
  if (!base) return null;
  return {
    id: base.id,
    name: base.name,
    description: base.description,
    duration: base.duration,
    price: base.price,
    image: base.image,
    hairId: '',
    beardId: '',
  };
}

export function resolveBrandCatalog(brand: Pick<BrandConfig, 'catalog'>): ResolvedCatalog {
  const catalog: BrandCatalog | undefined = brand?.catalog;

  const haircuts = filterByIds(HAIRCUT_STYLES, catalog?.haircutIds);
  const beards = filterByIds(BEARD_STYLES, catalog?.beardIds);
  const combined = filterByIds(COMBINED_STYLES, catalog?.combinedIds);

  for (const custom of catalog?.customStyles ?? []) {
    if (custom.category === 'combined') {
      const option = customCombinedToOption(custom);
      if (!option) continue;
      if (combined.some((style) => style.id === option.id)) continue;
      combined.push(option);
      continue;
    }
    const option = customStyleToOption(custom);
    if (!option) continue;
    // Un id propio nunca pisa un estilo de la biblioteca ni a otro propio.
    const target = custom.category === 'hair' ? haircuts : beards;
    if (target.some((style) => style.id === option.id)) continue;
    target.push(option);
  }

  return { haircuts, beards, combined };
}
