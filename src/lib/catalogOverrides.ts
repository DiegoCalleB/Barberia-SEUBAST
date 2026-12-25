// Validación del catálogo por el barbero (Fase 9, punto 1b): el panel
// de cada barbería deja apagar estilos y corregir su precio y su
// duración sin tocar el registro de marcas. Es el paso «ellas solo
// validan» del principio de la Fase 8, hecho tocable.
//
// Sin backend (la Fase 4 sigue aparcada): los cambios se guardan como
// OVERRIDES en localStorage de este navegador, en la clave
// `barberia:<slug>:catalog-overrides`, con la forma
//   { [styleId]: { active?: boolean, price?: number, duration?: number } }
// y los consumen las vistas del cliente DE ESTE MISMO NAVEGADOR
// (espejo, reserva, banda de espera y «repetir mi corte») a través de
// applyCatalogOverrides, siempre DESPUÉS de resolveBrandCatalog: el
// catálogo generado no se muta jamás; el override gana campo a campo.
//
// Este módulo es puro (el almacenamiento entra por la interfaz
// KeyValueStorage de waitQueue.ts) para poder verificarlo fuera del
// navegador en scripts/verify-fase9-barbero.ts. La lectura desde React
// vive en useCatalogOverrides.ts: una sola lectura por marca, memoizada.

import { sanitizeSlug } from './brands';
import type { CombinedStyle, ResolvedCatalog } from './catalog';
import type { StyleOption } from '../constants';
import type { KeyValueStorage } from './waitQueue';

export interface CatalogOverride {
  active?: boolean;
  price?: number;
  duration?: number;
}

export type CatalogOverrides = Record<string, CatalogOverride>;

export function catalogOverridesKey(slug: string): string {
  return `barberia:${slug}:catalog-overrides`;
}

// Límites de cordura para lo que un barbero puede escribir en el panel:
// un precio negativo o una duración de 3 horas son un dedo mal puesto,
// no una decisión comercial.
const MAX_PRICE = 999;
const MIN_DURATION = 5;
const MAX_DURATION = 240;

function sanitizePrice(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  if (value < 0 || value > MAX_PRICE) return undefined;
  return Math.round(value * 100) / 100;
}

function sanitizeDuration(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  const rounded = Math.round(value);
  if (rounded < MIN_DURATION || rounded > MAX_DURATION) return undefined;
  return rounded;
}

function sanitizeOverride(raw: unknown): CatalogOverride | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<CatalogOverride>;
  const clean: CatalogOverride = {};
  if (typeof candidate.active === 'boolean') clean.active = candidate.active;
  const price = sanitizePrice(candidate.price);
  if (price !== undefined) clean.price = price;
  const duration = sanitizeDuration(candidate.duration);
  if (duration !== undefined) clean.duration = duration;
  return Object.keys(clean).length > 0 ? clean : null;
}

export function sanitizeCatalogOverrides(raw: unknown): CatalogOverrides {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: CatalogOverrides = {};
  for (const [rawId, rawOverride] of Object.entries(raw as Record<string, unknown>)) {
    const id = sanitizeSlug(rawId);
    if (!id) continue;
    const clean = sanitizeOverride(rawOverride);
    if (clean) out[id] = clean;
  }
  return out;
}

export function readCatalogOverrides(storage: KeyValueStorage, slug: string): CatalogOverrides {
  try {
    const raw = storage.getItem(catalogOverridesKey(slug));
    if (!raw) return {};
    return sanitizeCatalogOverrides(JSON.parse(raw));
  } catch {
    return {};
  }
}

// Guarda los overrides ya saneados; si no queda ninguno, la clave se
// borra entera (restablecer = volver al catálogo generado, sin rastro).
export function writeCatalogOverrides(
  storage: KeyValueStorage,
  slug: string,
  overrides: CatalogOverrides
): void {
  const clean = sanitizeCatalogOverrides(overrides);
  try {
    if (Object.keys(clean).length === 0) {
      storage.removeItem(catalogOverridesKey(slug));
    } else {
      storage.setItem(catalogOverridesKey(slug), JSON.stringify(clean));
    }
  } catch {
    // Almacenamiento lleno o bloqueado: la validación es un extra de
    // demo; la app sigue con el catálogo generado.
  }
}

export function hasCatalogOverrides(overrides: CatalogOverrides): boolean {
  return Object.keys(overrides).length > 0;
}

function applyToStyle<T extends { id: string; price: number; duration: number }>(
  style: T,
  overrides: CatalogOverrides
): T | null {
  const override = overrides[style.id];
  if (!override) return style;
  if (override.active === false) return null;
  if (override.price === undefined && override.duration === undefined) return style;
  return {
    ...style,
    price: override.price !== undefined ? override.price : style.price,
    duration: override.duration !== undefined ? override.duration : style.duration,
  };
}

function applyToList<T extends { id: string; price: number; duration: number }>(
  styles: readonly T[],
  overrides: CatalogOverrides
): T[] {
  const out: T[] = [];
  for (const style of styles) {
    const applied = applyToStyle(style, overrides);
    if (applied) out.push(applied);
  }
  return out;
}

// Aplica los overrides del barbero sobre un catálogo YA resuelto.
// Sin overrides devuelve el MISMO objeto (misma referencia): los
// consumidores memoizan sobre él y no deben recalcular nada.
export function applyCatalogOverrides(
  catalog: ResolvedCatalog,
  overrides: CatalogOverrides
): ResolvedCatalog {
  if (!hasCatalogOverrides(overrides)) return catalog;
  const haircuts: StyleOption[] = applyToList(catalog.haircuts, overrides);
  const beards: StyleOption[] = applyToList(catalog.beards, overrides);
  const combined: CombinedStyle[] = applyToList(catalog.combined, overrides);
  return { haircuts, beards, combined };
}
