// Mensaje de WhatsApp de la reserva (Fase 9, punto 2): la ficha que el
// cliente envía a la barbería para confirmar su cita, enriquecida con
// el estilo elegido, su precio, su duración y el enlace a su ficha
// pública, para que el barbero lo vea todo antes de que el cliente se
// siente.
//
// El número NO se toca aquí: sigue siendo el WhatsApp de la marca
// (buildWhatsappDirectUrl de brandStore.ts, con su saneado de siempre)
// y el flujo tampoco cambia: este módulo solo construye el TEXTO, como
// función pura verificable en scripts/verify-fase9-barbero.ts.
//
// El enlace solo se añade cuando el estilo tiene ficha propia: un
// estilo del catálogo (pelo, barba o combinado de la casa) la tiene en
// /b/<slug>/estilos/<id> — o en /estilos/<id> si la marca no es un
// preset —; un combinado dinámico «pelo+barba» y la foto de referencia
// del cliente no tienen ficha y el mensaje va sin enlace, sin inventar
// ninguna URL.

import { brandStylePath, stylePath } from './stylePages';

export interface BookingWhatsappDetails {
  shopName: string;
  /** El resumen/ficha técnica que ya generaba la reserva. */
  summary: string;
  styleName?: string | null;
  /** Precio del estilo elegido (sin extras), en euros. */
  stylePrice?: number | null;
  /** Duración del estilo elegido, en minutos. */
  styleDuration?: number | null;
  /** Id del estilo elegido, para construir el enlace a su ficha. */
  styleId?: string | null;
  /** Slug de la marca activa, si es un preset del registro. */
  brandSlug?: string | null;
  /** Origen absoluto del sitio (window.location.origin en el navegador). */
  origin: string;
}

export function formatEuroAmount(value: number): string {
  return value % 1 === 0 ? `${value}` : value.toFixed(2);
}

// URL absoluta de la ficha del estilo, o null si ese estilo no tiene
// ficha (combinado dinámico «a+b» o referencia propia del cliente).
export function styleSheetUrl(params: {
  origin: string;
  brandSlug?: string | null;
  styleId?: string | null;
}): string | null {
  const { origin, brandSlug, styleId } = params;
  if (!styleId) return null;
  if (styleId.includes('+') || styleId === 'custom-reference') return null;
  const base = (origin || '').trim().replace(/\/+$/, '');
  if (!base) return null;
  return brandSlug ? `${base}${brandStylePath(brandSlug, styleId)}` : `${base}${stylePath(styleId)}`;
}

export function buildBookingWhatsappMessage(details: BookingWhatsappDetails): string {
  const lines: string[] = [
    `Hola ${details.shopName || 'SEUBAST'} 👋`,
    'Quiero confirmar mi cita con esta Ficha Técnica:',
    '',
    details.summary || '',
  ];

  const styleLines: string[] = [];
  if (details.styleName) styleLines.push(`Estilo: ${details.styleName}`);
  if (typeof details.stylePrice === 'number' && Number.isFinite(details.stylePrice)) {
    styleLines.push(`Precio: ${formatEuroAmount(details.stylePrice)} €`);
  }
  if (
    typeof details.styleDuration === 'number' &&
    Number.isFinite(details.styleDuration) &&
    details.styleDuration > 0
  ) {
    styleLines.push(`Duración: ${Math.round(details.styleDuration)} min`);
  }
  const url = styleSheetUrl(details);
  if (url) styleLines.push(`Ficha del estilo: ${url}`);

  if (styleLines.length > 0) {
    lines.push('', ...styleLines);
  }
  return lines.join('\n');
}
