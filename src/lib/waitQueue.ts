// Espera en vivo y cola desde casa (Fase 9, punto 3) — lógica pura.
//
// La página de cada barbería enseña «Espera estimada ahora: ~X min» y
// deja entrar en la cola desde casa (nombre + estilo). Sin backend
// (la Fase 4 sigue aparcada): la espera base es DETERMINISTA — sale de
// un hash de (slug + fecha + franja horaria), así que todo el que abra
// la página en la misma franja ve la misma cifra y no hace falta
// servidor — y la cola vive en localStorage de este navegador.
//
// ⚠️ CLAVE DE LA COLA: `barberia:<slug>:queue` (y la entrada propia se
// recuerda en `barberia:<slug>:queue:me`). El futuro panel del barbero
// (Fase 9, punto 1) leerá ESTA MISMA clave para enseñar la cola del
// día: no cambiar el formato sin migrarlo allí también. Cada entrada:
// { id, name, styleId, joinedAt } — nombre y estilo saneados al entrar,
// y al leer se descartan las entradas de días anteriores (la cola es
// la de hoy; ayer ya se atendió o se fue).
//
// Las franjas caras son media mañana y media tarde (cuando la gente
// sale a cortarse el pelo); primera hora y sobremesa son valle. Los
// rangos no se solapan entre valle y punta a propósito: la coherencia
// se verifica en scripts/verify-fase9.ts.

import { sanitizeBrandText, sanitizeSlug } from './brands';
import type { CatalogStyleEntry } from './stylePages';

export interface WaitQueueEntry {
  id: string;
  name: string;
  styleId: string;
  joinedAt: number; // epoch ms
}

// Interfaz mínima de almacenamiento: localStorage la cumple tal cual
// y los tests usan un stub en memoria.
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function queueStorageKey(slug: string): string {
  return `barberia:${slug}:queue`;
}

export function myQueueEntryStorageKey(slug: string): string {
  return `barberia:${slug}:queue:me`;
}

// ---------------------------------------------------------------------------
// Espera base determinista por franja
// ---------------------------------------------------------------------------

export type WaitBandId = 'primera-hora' | 'media-manana' | 'sobremesa' | 'media-tarde' | 'ultima-hora';

interface WaitBand {
  id: WaitBandId;
  fromHour: number; // inclusive
  toHour: number; // exclusive
  minMinutes: number;
  maxMinutes: number;
}

// Horario de la casa: 10:00–21:00 (las reservas del modal van de
// 10:00 a 20:00; la última hora de espera llega hasta las 21:00).
const WAIT_BANDS: WaitBand[] = [
  { id: 'primera-hora', fromHour: 10, toHour: 11, minMinutes: 5, maxMinutes: 10 },
  { id: 'media-manana', fromHour: 11, toHour: 14, minMinutes: 20, maxMinutes: 35 },
  { id: 'sobremesa', fromHour: 14, toHour: 17, minMinutes: 8, maxMinutes: 14 },
  { id: 'media-tarde', fromHour: 17, toHour: 20, minMinutes: 20, maxMinutes: 35 },
  { id: 'ultima-hora', fromHour: 20, toHour: 21, minMinutes: 10, maxMinutes: 18 },
];

export function waitBandForHour(hour: number): WaitBand {
  const found = WAIT_BANDS.find((band) => hour >= band.fromHour && hour < band.toHour);
  if (found) return found;
  // Fuera de horario: antes de abrir manda la primera hora; después de
  // cerrar, la última. La estimación sigue siendo estable y honesta.
  return hour < WAIT_BANDS[0].fromHour ? WAIT_BANDS[0] : WAIT_BANDS[WAIT_BANDS.length - 1];
}

// Hash FNV-1a: pequeño, estable entre navegadores y ejecuciones.
function hashSeed(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function localDateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

// Espera base (la gente que ya está físicamente en la barbería) para un
// momento dado: misma slug + misma fecha + misma franja → mismo valor.
export function baseWaitMinutes(slug: string, date: Date): number {
  const band = waitBandForHour(date.getHours());
  const span = band.maxMinutes - band.minMinutes + 1;
  return band.minMinutes + (hashSeed(`${slug}|${localDateKey(date)}|${band.id}`) % span);
}

// ---------------------------------------------------------------------------
// Posición y hora estimada
// ---------------------------------------------------------------------------

// Duración de un estilo que no está en el catálogo (no debería pasar:
// el formulario solo ofrece estilos del catálogo de la marca).
export const DEFAULT_STYLE_MINUTES = 30;

export function styleDurationMinutes(
  entries: readonly CatalogStyleEntry[],
  styleId: string
): number {
  const entry = entries.find((candidate) => candidate.id === styleId);
  return entry && entry.duration > 0 ? entry.duration : DEFAULT_STYLE_MINUTES;
}

// Minutos de trabajo que lleva por delante quien ocupa la posición
// `position` (0 = el primero): la suma de duraciones de la cola previa.
export function minutesAhead(
  queue: readonly WaitQueueEntry[],
  entries: readonly CatalogStyleEntry[],
  position: number
): number {
  let total = 0;
  const upto = Math.min(Math.max(position, 0), queue.length);
  for (let i = 0; i < upto; i++) {
    total += styleDurationMinutes(entries, queue[i].styleId);
  }
  return total;
}

export interface WaitEstimate {
  waitMinutes: number;
  eta: Date;
}

// Estimación para quien está en la posición `position` de la cola:
// espera base de la franja + el trabajo de quienes van delante.
export function estimateWait(params: {
  slug: string;
  now: Date;
  queue: readonly WaitQueueEntry[];
  entries: readonly CatalogStyleEntry[];
  position: number;
}): WaitEstimate {
  const waitMinutes =
    baseWaitMinutes(params.slug, params.now) +
    minutesAhead(params.queue, params.entries, params.position);
  return { waitMinutes, eta: new Date(params.now.getTime() + waitMinutes * 60_000) };
}

// Lo que esperaría alguien que llegara ahora mismo sin estar en la
// cola: va detrás de toda la cola local.
export function estimateWaitForNewcomer(params: {
  slug: string;
  now: Date;
  queue: readonly WaitQueueEntry[];
  entries: readonly CatalogStyleEntry[];
}): WaitEstimate {
  return estimateWait({ ...params, position: params.queue.length });
}

export function formatClock(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

// ---------------------------------------------------------------------------
// La cola en almacenamiento local
// ---------------------------------------------------------------------------

function sanitizeQueueEntry(raw: unknown): WaitQueueEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<WaitQueueEntry>;
  const id = typeof candidate.id === 'string' ? candidate.id.trim().slice(0, 64) : '';
  const name = sanitizeBrandText(candidate.name, 60);
  const styleId = sanitizeSlug(candidate.styleId);
  const joinedAt = typeof candidate.joinedAt === 'number' && Number.isFinite(candidate.joinedAt)
    ? candidate.joinedAt
    : NaN;
  if (!id || !name || !styleId || !Number.isFinite(joinedAt)) return null;
  return { id, name, styleId, joinedAt };
}

// La cola es la de HOY: las entradas de días anteriores se descartan
// al leer (o el cliente se fue o ya se le atendió; enseñarlas hoy
// sería mentir sobre la espera).
export function pruneQueue(
  queue: readonly WaitQueueEntry[],
  now: Date
): WaitQueueEntry[] {
  const today = localDateKey(now);
  return queue.filter((entry) => localDateKey(new Date(entry.joinedAt)) === today);
}

export function readQueue(storage: KeyValueStorage, slug: string, now: Date): WaitQueueEntry[] {
  try {
    const raw = storage.getItem(queueStorageKey(slug));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const clean = parsed
      .map(sanitizeQueueEntry)
      .filter((entry): entry is WaitQueueEntry => entry !== null);
    return pruneQueue(clean, now);
  } catch {
    return [];
  }
}

export function writeQueue(storage: KeyValueStorage, slug: string, queue: readonly WaitQueueEntry[]): void {
  try {
    storage.setItem(queueStorageKey(slug), JSON.stringify(queue));
  } catch {
    // Almacenamiento lleno o bloqueado: la cola es un extra de demo,
    // la página sigue funcionando sin ella.
  }
}

// Entra en la cola: sanea la entrada, la añade al final (tras podar
// las de días anteriores) y devuelve la cola resultante y la entrada
// ya saneada tal y como quedó guardada (null si la entrada no vale).
export function joinQueue(
  storage: KeyValueStorage,
  slug: string,
  entry: WaitQueueEntry,
  now: Date
): { queue: WaitQueueEntry[]; entry: WaitQueueEntry | null } {
  const clean = sanitizeQueueEntry(entry);
  if (!clean) return { queue: readQueue(storage, slug, now), entry: null };
  const queue = [...readQueue(storage, slug, now), clean];
  writeQueue(storage, slug, queue);
  return { queue, entry: clean };
}

export function leaveQueue(
  storage: KeyValueStorage,
  slug: string,
  entryId: string,
  now: Date
): WaitQueueEntry[] {
  const queue = readQueue(storage, slug, now).filter((entry) => entry.id !== entryId);
  writeQueue(storage, slug, queue);
  return queue;
}
