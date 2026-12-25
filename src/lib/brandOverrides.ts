// Ajustes de marca que pone el barbero desde su panel: su enlace
// de reservas propio (Fresha, Booksy o el sistema que ya use) y su
// tema visual (color de acento + ambiente, lib/brandTheme.ts).
//
// El producto NO compite con el sistema de reservas de la barbería:
// la reserva aterriza en él. La marca puede traer `bookingUrl` en su
// configuración (lib/brands.ts) y el barbero puede ponerlo o
// corregirlo desde su panel (/b/<slug>/panel) sin tocar el registro:
// se guarda como OVERRIDE en localStorage de este navegador, en la
// clave `barberia:<slug>:brand-overrides`, con la misma mecánica que
// los overrides del catálogo (lib/catalogOverrides.ts): clave por
// marca, saneado al leer y al guardar, y restablecer = borrar la
// clave entera, sin rastro.
//
// La marca efectiva (la que consume la reserva) se resuelve con
// resolveBookingUrl: el override del panel gana a la configuración;
// sin ninguno de los dos, no hay enlace y el flujo de reserva queda
// exactamente como siempre (WhatsApp), sin rastro del botón nuevo.
//
// Este módulo es puro (el almacenamiento entra por la interfaz
// KeyValueStorage de waitQueue.ts) para poder verificarlo fuera del
// navegador en scripts/verify-fase9-barbero.ts. La lectura desde
// React vive en useBrandOverrides.ts: una sola lectura por marca.

import { sanitizeBookingUrl, type BrandConfig, type BrandTheme } from './brands';
import { sanitizeBrandTheme } from './brandTheme';
import type { KeyValueStorage } from './waitQueue';

export interface BrandOverride {
  bookingUrl?: string;
  // Tema que el barbero se probó en su panel: gana campo a campo al
  // de la configuración en SU espejo y SU reserva de este aparato
  // (resolveBrandTheme). Las fichas públicas no lo ven: enseñan el
  // tema de configuración, como enseñan el catálogo sin overrides.
  theme?: BrandTheme;
}

export type BrandOverrides = BrandOverride;

export function brandOverridesKey(slug: string): string {
  return `barberia:${slug}:brand-overrides`;
}

export function sanitizeBrandOverrides(raw: unknown): BrandOverrides {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const candidate = raw as Partial<BrandOverride>;
  const clean: BrandOverrides = {};
  const bookingUrl = sanitizeBookingUrl(candidate.bookingUrl);
  if (bookingUrl) clean.bookingUrl = bookingUrl;
  const theme = sanitizeBrandTheme(candidate.theme);
  if (theme.accent !== undefined || theme.ambience !== undefined) clean.theme = theme;
  return clean;
}

export function readBrandOverrides(storage: KeyValueStorage, slug: string): BrandOverrides {
  try {
    const raw = storage.getItem(brandOverridesKey(slug));
    if (!raw) return {};
    return sanitizeBrandOverrides(JSON.parse(raw));
  } catch {
    return {};
  }
}

// Guarda los ajustes ya saneados; si no queda ninguno, la clave se
// borra entera (restablecer = volver a la configuración de la marca).
export function writeBrandOverrides(
  storage: KeyValueStorage,
  slug: string,
  overrides: BrandOverrides
): void {
  const clean = sanitizeBrandOverrides(overrides);
  try {
    if (Object.keys(clean).length === 0) {
      storage.removeItem(brandOverridesKey(slug));
    } else {
      storage.setItem(brandOverridesKey(slug), JSON.stringify(clean));
    }
  } catch {
    // Almacenamiento lleno o bloqueado: el enlace es un extra; la
    // app sigue con la configuración de la marca.
  }
}

export function hasBrandOverrides(overrides: BrandOverrides): boolean {
  return Object.keys(overrides).length > 0;
}

// La URL de reservas efectiva de una marca: primero el enlace que el
// barbero puso en su panel (override), después el de la configuración
// de la marca. Ambos pasan el mismo saneado http/https; sin enlace
// válido, null — y sin enlace no hay botón en el paso final.
export function resolveBookingUrl(
  brand: Pick<BrandConfig, 'bookingUrl'>,
  overrides: BrandOverrides
): string | null {
  const fromPanel = sanitizeBookingUrl(overrides.bookingUrl);
  if (fromPanel) return fromPanel;
  return sanitizeBookingUrl(brand.bookingUrl);
}

// La etiqueta del botón según el dominio del enlace: si la barbería
// reserva en Fresha, el botón lo dice; si es Booksy, también; con
// cualquier otro sistema, una etiqueta neutra. Es solo el nombre del
// destino: el botón abre el enlace de SU agenda, sin prometer
// ninguna integración técnica más allá de eso.
export function bookingButtonLabel(bookingUrl: string): string {
  let hostname = '';
  try {
    hostname = new URL(bookingUrl).hostname.toLowerCase();
  } catch {
    return 'Reservar tu cita';
  }
  if (hostname === 'fresha.com' || hostname.endsWith('.fresha.com')) return 'Reservar en Fresha';
  if (hostname === 'booksy.com' || hostname.endsWith('.booksy.com')) return 'Reservar en Booksy';
  return 'Reservar tu cita';
}
