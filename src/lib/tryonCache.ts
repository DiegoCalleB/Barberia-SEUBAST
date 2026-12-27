// Caché local de resultados del try-on + deduplicación de llamadas en
// curso + registro ligero de tiempos de la sesión.
//
// Por qué existe: generar un look con Gemini tarda lo que tarda el modelo
// (~8-20 s) y eso no se puede bajar desde el código. Lo que sí se puede
// es (a) no generar nunca dos veces lo mismo y (b) que la generación del
// look recomendado arranque mientras el cliente lee el diagnóstico. Este
// módulo es la pieza que lo hace posible:
//
//   - buildTryOnKey: clave determinista de una generación (foto + estilo
//     + categoría + perspectiva + etapa de crecimiento + instrucciones).
//   - requestTryOn: sirve el resultado desde la caché persistente si ya
//     existe; si hay una generación idéntica en curso, se suma a ESA
//     misma promesa (nunca lanza una segunda llamada); si no, ejecuta la
//     fábrica una sola vez y guarda el resultado.
//   - recordTiming / getTimingStats: tiempos de analyze,
//     analyze-reference y try-on en memoria de sesión (con console.info),
//     sin enviar nada a ningún servidor. La Fase 7 decidirá el sistema
//     de medición serio; esto es solo para poder decir «el try-on tarda
//     X s de media» con datos de la propia sesión.
//
// PRIVACIDAD: la caché guarda fotos del cliente y looks generados SOLO
// en su propio navegador (IndexedDB de este origen). No se sube nada a
// ningún sitio nuevo: es una caché técnica para no regenerar, NO es la
// lista de «guardados» del usuario (esa vive en su cuenta, aparte).

export type TryOnCategory = 'hair' | 'beard' | 'both';
export type TryOnPerspective = 'front' | 'side' | 'back';

export interface TryOnKeyParams {
  image: string;
  styleId: string;
  styleName?: string;
  category: TryOnCategory;
  styleInstruction?: string;
  customInstructions?: string;
  perspective: TryOnPerspective;
  aspectRatio?: string;
  growthStage?: string;
  referenceImage?: string;
}

// --- Hash (cyrb53 x2) -------------------------------------------------------
// Suficientemente fuerte para una clave de caché local: dos huellas de
// 53 bits sobre la cadena completa (la foto normalizada incluida). Se
// hashea por partes con separador para no mezclar fronteras entre campos.

function hashString(str: string, seed = 0): string {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

export function buildTryOnKey(params: TryOnKeyParams): string {
  const parts = [
    params.image,
    params.styleId,
    params.styleName || '',
    params.category,
    params.styleInstruction || '',
    params.customInstructions || '',
    params.perspective,
    params.aspectRatio || '3:4',
    params.growthStage || 'fresh',
    params.referenceImage || '',
  ];
  return `tryon:v1:${hashString(parts.join(''))}`;
}

// --- Almacén persistente (IndexedDB con respaldo en memoria) ----------------

interface CacheEntry {
  key: string;
  imageUrl: string;
  createdAt: number;
  lastUsedAt: number;
  size: number;
}

const MAX_CACHE_ENTRIES = 24;
const MAX_CACHE_TOTAL_SIZE = 48_000_000; // caracteres de data URL (~48 MB)

const DB_NAME = 'seubast-tryon-cache';
const STORE_NAME = 'looks';

let idbBroken = false;
const memoryStore = new Map<string, CacheEntry>();

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function idbRequest<T>(run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    db =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const request = run(tx.objectStore(STORE_NAME));
        request.onsuccess = () => {
          db.close();
          resolve(request.result);
        };
        request.onerror = () => {
          db.close();
          reject(request.error);
        };
      })
  );
}

async function storeGet(key: string): Promise<CacheEntry | null> {
  if (!idbBroken && typeof indexedDB !== 'undefined') {
    try {
      const entry = await idbRequest<CacheEntry | undefined>(store => store.get(key));
      return entry || null;
    } catch {
      idbBroken = true;
    }
  }
  return memoryStore.get(key) || null;
}

async function storePut(entry: CacheEntry): Promise<void> {
  if (!idbBroken && typeof indexedDB !== 'undefined') {
    try {
      await idbRequest(store => store.put(entry));
      return;
    } catch {
      idbBroken = true;
    }
  }
  memoryStore.set(entry.key, entry);
}

async function storeDelete(key: string): Promise<void> {
  if (!idbBroken && typeof indexedDB !== 'undefined') {
    try {
      await idbRequest(store => store.delete(key));
      return;
    } catch {
      idbBroken = true;
    }
  }
  memoryStore.delete(key);
}

async function storeAll(): Promise<CacheEntry[]> {
  if (!idbBroken && typeof indexedDB !== 'undefined') {
    try {
      return await idbRequest<CacheEntry[]>(store => store.getAll());
    } catch {
      idbBroken = true;
    }
  }
  return Array.from(memoryStore.values());
}

// Tamaño de una entrada a efectos de la poda: una entrada dañada o de
// una versión antigua puede traer un size que no es un número finito;
// cuenta como 0. Sin este saneado, un solo size corrupto volvía el
// total NaN y la poda vaciaba la caché entera (hallazgo de los tests
// de la capa DOM, 27 dic).
function entrySize(entry: CacheEntry): number {
  return typeof entry.size === 'number' && Number.isFinite(entry.size) ? entry.size : 0;
}

// Poda LRU sencilla: fuera las entradas menos usadas recientemente hasta
// quedar dentro del número máximo de looks y del tamaño total máximo.
async function pruneCache(): Promise<void> {
  const entries = await storeAll();
  let totalSize = entries.reduce((acc, e) => acc + entrySize(e), 0);
  if (entries.length <= MAX_CACHE_ENTRIES && totalSize <= MAX_CACHE_TOTAL_SIZE) return;
  const byLeastUsed = [...entries].sort((a, b) => a.lastUsedAt - b.lastUsedAt);
  let remaining = entries.length;
  for (const entry of byLeastUsed) {
    if (remaining <= MAX_CACHE_ENTRIES && totalSize <= MAX_CACHE_TOTAL_SIZE) break;
    await storeDelete(entry.key);
    totalSize -= entrySize(entry);
    remaining -= 1;
  }
}

export async function getCachedTryOn(key: string): Promise<string | null> {
  const entry = await storeGet(key);
  if (!entry) return null;
  if (typeof entry.imageUrl !== 'string') {
    // Entrada dañada o de una versión antigua: se borra y cuenta como
    // no encontrada, en vez de devolver undefined a quien espera
    // string | null (hallazgo de los tests de la capa DOM, 27 dic).
    void storeDelete(key);
    return null;
  }
  // Actualiza el último uso para la poda LRU (sin bloquear al llamante).
  void storePut({ ...entry, lastUsedAt: Date.now() });
  return entry.imageUrl;
}

export async function putCachedTryOn(key: string, imageUrl: string): Promise<void> {
  const now = Date.now();
  await storePut({
    key,
    imageUrl,
    createdAt: now,
    lastUsedAt: now,
    size: imageUrl.length,
  });
  await pruneCache();
}

// --- Registro de tiempos de la sesión ----------------------------------------

export type TimingOp = 'analyze' | 'analyze-reference' | 'try-on';
export type TimingSource = 'network' | 'cache' | 'pregen' | 'inflight';

export interface TimingStat {
  count: number;
  totalMs: number;
  lastMs: number;
  maxMs: number;
  avgMs: number;
}

const timingStats = new Map<string, TimingStat>();

export function recordTiming(op: TimingOp, durationMs: number, source: TimingSource): void {
  const id = `${op}:${source}`;
  const prev = timingStats.get(id) || { count: 0, totalMs: 0, lastMs: 0, maxMs: 0, avgMs: 0 };
  const next: TimingStat = {
    count: prev.count + 1,
    totalMs: prev.totalMs + durationMs,
    lastMs: durationMs,
    maxMs: Math.max(prev.maxMs, durationMs),
    avgMs: 0,
  };
  next.avgMs = next.totalMs / next.count;
  timingStats.set(id, next);
  // eslint-disable-next-line no-console
  console.info(
    `[seubast:timing] ${op} ${Math.round(durationMs)} ms (${source}) · media de sesión ${Math.round(next.avgMs)} ms en ${next.count} llamada(s)`
  );
}

export function getTimingStats(): Record<string, TimingStat> {
  const out: Record<string, TimingStat> = {};
  timingStats.forEach((stat, id) => {
    out[id] = { ...stat };
  });
  return out;
}

// Consultable desde la consola del navegador en la demo:
//   __seubastTimings() → { 'try-on:network': { count, avgMs, ... }, ... }
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__seubastTimings = getTimingStats;
}

// --- Deduplicación de generaciones en curso ----------------------------------

interface InflightEntry {
  promise: Promise<string>;
  origin: 'pregen' | 'user';
}

const inflight = new Map<string, InflightEntry>();

export interface RequestTryOnOptions {
  /** true = regeneración explícita: ignora caché y no se suma a una en curso. */
  force?: boolean;
  /** 'pregen' = lanzada en segundo plano (p. ej. el look recomendado nº 1). */
  origin?: 'pregen' | 'user';
}

/**
 * Devuelve el look para esos parámetros exactos, generando como mucho
 * una vez por clave:
 *  - Si ya está en la caché persistente → respuesta inmediata ('cache').
 *  - Si hay una generación idéntica en curso → se espera a ESA promesa
 *    ('pregen' si la lanzó la pre-generación, 'inflight' si la lanzó el
 *    usuario). Nunca se duplica la llamada a Gemini.
 *  - Si no → se ejecuta `factory` una vez y el resultado queda cacheado.
 * Un fallo no se cachea y la clave queda libre: el siguiente intento
 * vuelve a llamar como una petición normal.
 */
export async function requestTryOn(
  params: TryOnKeyParams,
  factory: () => Promise<string>,
  options: RequestTryOnOptions = {}
): Promise<string> {
  const key = buildTryOnKey(params);
  const startedAt = performance.now();

  if (!options.force) {
    const cached = await getCachedTryOn(key);
    if (cached) {
      recordTiming('try-on', performance.now() - startedAt, 'cache');
      return cached;
    }
    const existing = inflight.get(key);
    if (existing) {
      const result = await existing.promise;
      recordTiming('try-on', performance.now() - startedAt, existing.origin === 'pregen' ? 'pregen' : 'inflight');
      return result;
    }
  }

  const entry: InflightEntry = {
    origin: options.origin || 'user',
    promise: (async () => {
      const imageUrl = await factory();
      await putCachedTryOn(key, imageUrl);
      return imageUrl;
    })(),
  };
  inflight.set(key, entry);
  try {
    return await entry.promise;
  } finally {
    if (inflight.get(key) === entry) {
      inflight.delete(key);
    }
  }
}

/** Solo para los scripts de verificación: limpia el estado en memoria. */
export function resetTryOnStateForTests(): void {
  inflight.clear();
  timingStats.clear();
  memoryStore.clear();
}
