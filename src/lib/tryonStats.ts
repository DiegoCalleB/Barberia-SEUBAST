// «Lo más probado» (Fase 9, punto 1c): contador local de try-ons por
// barbería y por estilo, para que el barbero vea qué viene pidiendo la
// gente en su espejo.
//
// Sin backend: el contador vive en localStorage de este navegador, en
// la clave `barberia:<slug>:tryons`, con la forma { [styleId]: nº }.
// Suma AIStylist cuando un try-on termina con éxito (una sola vez por
// generación: ver el guardado por clave en AIStylist, pensado para la
// deduplicación de la PR #7) y lee el panel del barbero. Sin pruebas
// todavía, el contador es {} y el panel lo dice tal cual: no se
// inventa ni una cifra.
//
// Módulo puro con la interfaz KeyValueStorage de waitQueue.ts, para
// verificarlo fuera del navegador en scripts/verify-fase9-barbero.ts.

import { sanitizeSlug } from './brands';
import type { KeyValueStorage } from './waitQueue';

export type TryOnCounts = Record<string, number>;

export function tryonStatsKey(slug: string): string {
  return `barberia:${slug}:tryons`;
}

// Las claves válidas son ids de estilo (slug), combinados dinámicos
// «pelo+barba» del espejo y la referencia propia del cliente.
function sanitizeStyleKey(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const parts = value.split('+');
  if (parts.length > 2) return null;
  const clean = parts.map((part) => sanitizeSlug(part));
  if (clean.some((part) => !part)) return null;
  return clean.join('+');
}

export function sanitizeTryOnCounts(raw: unknown): TryOnCounts {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: TryOnCounts = {};
  for (const [rawId, rawCount] of Object.entries(raw as Record<string, unknown>)) {
    const id = sanitizeStyleKey(rawId);
    if (!id) continue;
    if (typeof rawCount !== 'number' || !Number.isFinite(rawCount)) continue;
    const count = Math.floor(rawCount);
    if (count > 0) out[id] = count;
  }
  return out;
}

export function readTryOnCounts(storage: KeyValueStorage, slug: string): TryOnCounts {
  try {
    const raw = storage.getItem(tryonStatsKey(slug));
    if (!raw) return {};
    return sanitizeTryOnCounts(JSON.parse(raw));
  } catch {
    return {};
  }
}

// Suma una prueba al estilo y persiste. Devuelve el contador resultante.
export function recordTryOn(
  storage: KeyValueStorage,
  slug: string,
  styleId: string
): TryOnCounts {
  const cleanId = sanitizeStyleKey(styleId);
  const counts = readTryOnCounts(storage, slug);
  if (!cleanId) return counts;
  counts[cleanId] = (counts[cleanId] || 0) + 1;
  try {
    storage.setItem(tryonStatsKey(slug), JSON.stringify(counts));
  } catch {
    // Sin almacenamiento, el contador es lo primero prescindible.
  }
  return counts;
}

export interface RankedTryOn {
  styleId: string;
  count: number;
}

// Ranking para el panel: más probados primero; a igual número, orden
// alfabético por id para que la lista sea estable entre lecturas.
export function rankTryOns(counts: TryOnCounts): RankedTryOn[] {
  return Object.entries(counts)
    .map(([styleId, count]) => ({ styleId, count }))
    .sort((a, b) => b.count - a.count || a.styleId.localeCompare(b.styleId));
}

export function totalTryOns(counts: TryOnCounts): number {
  return Object.values(counts).reduce((sum, count) => sum + count, 0);
}
