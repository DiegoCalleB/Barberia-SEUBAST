// Resolución del estilo inicial de una reserva (Fase 9, punto 4:
// «Repetir mi corte»). Función pura y verificable fuera del navegador
// (scripts/verify-fase9.ts); BookingModal la consume al abrirse con un
// `initialStyleId` — el que trae el botón «Reservar este Estilo» de los
// looks guardados, la tarjeta del barbero o el panel del espejo.
//
// LA BÚSQUEDA ES CONTRA EL CATÁLOGO RESUELTO DE LA MARCA ACTIVA
// (resolveBrandCatalog: biblioteca filtrada por la barbería + sus
// estilos propios fusionados), NO contra las constantes globales. Un
// estilo propio de la casa (p. ej. el «Corte Somera» de Zazpi Kaleak)
// solo existe en el catálogo de su marca: buscarlo en las constantes
// globales no lo encontraría, y buscar un estilo que la barbería no
// ofrece no debe resolverlo aunque exista en la biblioteca.
//
// Comportamiento (el que tenía BookingModal en línea, ahora con dueño
// y tests), en este orden de precedencia:
// - Id directo en combinados/pelo/barba del catálogo → ese estilo y su
//   categoría. NOVEDAD FASE 9: un combinado del catálogo (p. ej. un
//   look propio de la casa) cae en su servicio combinado; antes caía
//   por error en el servicio de barba.
// - 'custom-reference' con el estilo de referencia ya parseado → ese
//   estilo, con su categoría ('both' cuenta como combinado).
// - Id «pelo+barba» → se compone el estilo con las dos partes del
//   catálogo (precio con el descuento de combinado de siempre).
// - Id no encontrado → style null y la categoría/servicio que el modal
//   ya adivinaba (pelo si está en pelo — imposible si no se encontró —,
//   así que barba): el modal abre igual y el cliente elige a mano.

import type { ResolvedCatalog } from './catalog';

export type BookingStyleCategory = 'hair' | 'beard' | 'combined';

export interface InitialBookingStyle {
  // El estilo encontrado o compuesto (forma de StyleOption o de
  // combinado, según la lista de origen); null si no se resolvió.
  style: any | null;
  category: BookingStyleCategory;
  serviceId: string;
}

const SERVICE_ID_BY_CATEGORY: Record<BookingStyleCategory, string> = {
  hair: 'corte-pelo',
  beard: 'perfilado-barba-maquina',
  combined: 'corte-arreglo-barba-tradicional',
};

export function resolveInitialBookingStyle(
  catalog: ResolvedCatalog,
  initialStyleId: string,
  customReferenceStyle?: any | null
): InitialBookingStyle {
  const { haircuts, beards, combined } = catalog;

  const inCombined = combined.find((style) => style.id === initialStyleId);
  const inHair = haircuts.find((style) => style.id === initialStyleId);
  const inBeard = beards.find((style) => style.id === initialStyleId);
  const found = inCombined || inHair || inBeard || null;
  if (found) {
    const category: BookingStyleCategory = inCombined ? 'combined' : inHair ? 'hair' : 'beard';
    return { style: found, category, serviceId: SERVICE_ID_BY_CATEGORY[category] };
  }

  if (initialStyleId === 'custom-reference' && customReferenceStyle) {
    const category: BookingStyleCategory =
      customReferenceStyle.category === 'both'
        ? 'combined'
        : customReferenceStyle.category === 'hair'
          ? 'hair'
          : customReferenceStyle.category === 'beard'
            ? 'beard'
            : 'combined';
    return { style: customReferenceStyle, category, serviceId: SERVICE_ID_BY_CATEGORY[category] };
  }

  if (initialStyleId.includes('+')) {
    const [hairId, beardId] = initialStyleId.split('+');
    const part1 = haircuts.find((style) => style.id === hairId);
    const part2 = beards.find((style) => style.id === beardId);
    let composed: any = null;
    if (part1 && part2) {
      const rawPrice = (part1.price || 0) + (part2.price || 0);
      const rawDuration = (part1.duration || 0) + (part2.duration || 0);
      composed = {
        id: initialStyleId,
        name: `${part1.name} & ${part2.name}`,
        image: part1.image,
        price: Math.round(rawPrice * 0.85),
        duration: Math.max(rawDuration - 10, 30),
      };
    }
    return { style: composed, category: 'combined', serviceId: SERVICE_ID_BY_CATEGORY.combined };
  }

  return { style: null, category: 'beard', serviceId: SERVICE_ID_BY_CATEGORY.beard };
}
