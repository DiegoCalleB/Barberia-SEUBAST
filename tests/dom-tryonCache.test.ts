// @vitest-environment jsdom
// Tests de la caché de looks del try-on (src/lib/tryonCache.ts) sobre
// IndexedDB simulada (fake-indexeddb): guardar/recuperar, poda LRU de
// 24 looks, poda por tamaño, datos corruptos en el almacén y la
// deduplicación de generaciones en curso. Sin red y sin Gemini: la
// «fábrica» de looks es un doble del test.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildTryOnKey,
  getCachedTryOn,
  getTimingStats,
  putCachedTryOn,
  recordTiming,
  requestTryOn,
  resetTryOnStateForTests,
  type TryOnKeyParams,
} from '../src/lib/tryonCache';

const DB_NAME = 'seubast-tryon-cache';

function deleteDatabase(): Promise<void> {
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

// Escribe una entrada cruda en el almacén, saltándose el módulo: así se
// simula lo que dejaría una versión antigua o un dato dañado.
function rawPut(entry: Record<string, unknown>): Promise<void> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains('looks')) db.createObjectStore('looks', { keyPath: 'key' });
    };
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('looks', 'readwrite');
      tx.objectStore('looks').put(entry);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
    open.onerror = () => reject(open.error);
  });
}

const baseParams: TryOnKeyParams = {
  image: 'data:image/jpeg;base64,FOTO',
  styleId: 'taper-fade',
  category: 'hair',
  perspective: 'front',
};

beforeEach(async () => {
  await deleteDatabase();
  resetTryOnStateForTests();
  vi.spyOn(console, 'info').mockImplementation(() => {});
});

describe('buildTryOnKey', () => {
  it('es determinista y lleva el prefijo de versión', () => {
    const a = buildTryOnKey(baseParams);
    const b = buildTryOnKey({ ...baseParams });
    expect(a).toBe(b);
    expect(a.startsWith('tryon:v1:')).toBe(true);
  });

  it('cambia con el estilo, la foto o la perspectiva; los defaults equivalen a su valor', () => {
    const base = buildTryOnKey(baseParams);
    expect(buildTryOnKey({ ...baseParams, styleId: 'crop' })).not.toBe(base);
    expect(buildTryOnKey({ ...baseParams, image: 'data:image/jpeg;base64,OTRA' })).not.toBe(base);
    expect(buildTryOnKey({ ...baseParams, perspective: 'side' })).not.toBe(base);
    expect(buildTryOnKey({ ...baseParams, aspectRatio: '3:4', growthStage: 'fresh' })).toBe(base);
  });
});

describe('guardar y recuperar (IndexedDB)', () => {
  it('lo guardado se recupera tal cual; lo que no está devuelve null', async () => {
    await putCachedTryOn('k1', 'data:image/png;base64,LOOK1');
    expect(await getCachedTryOn('k1')).toBe('data:image/png;base64,LOOK1');
    expect(await getCachedTryOn('no-existe')).toBeNull();
  });

  it('sobreescribir una clave actualiza el look', async () => {
    await putCachedTryOn('k1', 'data:image/png;base64,VIEJO');
    await putCachedTryOn('k1', 'data:image/png;base64,NUEVO');
    expect(await getCachedTryOn('k1')).toBe('data:image/png;base64,NUEVO');
  });
});

describe('poda LRU', () => {
  it('a los 24 looks: el 25º expulsa al menos usado recientemente', async () => {
    for (let i = 0; i < 25; i++) {
      await putCachedTryOn(`look-${i}`, `data:image/png;base64,L${i}`);
    }
    expect(await getCachedTryOn('look-0')).toBeNull();
    expect(await getCachedTryOn('look-1')).toBe('data:image/png;base64,L1');
    expect(await getCachedTryOn('look-24')).toBe('data:image/png;base64,L24');
  });

  it('usar un look lo protege de la siguiente poda', async () => {
    for (let i = 0; i < 24; i++) {
      await putCachedTryOn(`look-${i}`, `data:image/png;base64,L${i}`);
    }
    // Tocar look-0 lo convierte en el más reciente; la poda debe
    // llevarse look-1, no look-0.
    expect(await getCachedTryOn('look-0')).toBe('data:image/png;base64,L0');
    await new Promise((r) => setTimeout(r, 25)); // la actualización de uso es asíncrona
    await putCachedTryOn('look-24', 'data:image/png;base64,L24');
    expect(await getCachedTryOn('look-0')).toBe('data:image/png;base64,L0');
    expect(await getCachedTryOn('look-1')).toBeNull();
  });

  it('poda también por tamaño total (~48 MB de data URLs)', async () => {
    const big = 'x'.repeat(20_000_000);
    await putCachedTryOn('big-1', big);
    await putCachedTryOn('big-2', big);
    await putCachedTryOn('big-3', big); // 60 MB en total: fuera la más antigua
    expect(await getCachedTryOn('big-1')).toBeNull();
    expect(await getCachedTryOn('big-2')).toBe(big);
    expect(await getCachedTryOn('big-3')).toBe(big);
  });
});

describe('datos corruptos en el almacén', () => {
  it('una entrada sin imageUrl se trata como no encontrada, sin romper', async () => {
    await rawPut({ key: 'corrupta', createdAt: 1, lastUsedAt: 1, size: 10 });
    await expect(getCachedTryOn('corrupta')).resolves.toBeNull();
  });

  it('una entrada con size no numérico no vacía la caché sana al podar', async () => {
    await putCachedTryOn('sana-1', 'data:image/png;base64,SANA1');
    await rawPut({ key: 'corrupta', imageUrl: 'data:image/png;base64,X', createdAt: 1, lastUsedAt: 1, size: 'basura' });
    // La siguiente escritura dispara la poda: las entradas sanas sobreviven.
    await putCachedTryOn('sana-2', 'data:image/png;base64,SANA2');
    expect(await getCachedTryOn('sana-1')).toBe('data:image/png;base64,SANA1');
    expect(await getCachedTryOn('sana-2')).toBe('data:image/png;base64,SANA2');
  });
});

describe('requestTryOn · deduplicación y caché', () => {
  it('dos peticiones idénticas en curso comparten UNA sola generación', async () => {
    const factory = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 10));
      return 'data:image/png;base64,GENERADO';
    });
    const [a, b] = await Promise.all([
      requestTryOn(baseParams, factory),
      requestTryOn(baseParams, factory),
    ]);
    expect(a).toBe('data:image/png;base64,GENERADO');
    expect(b).toBe(a);
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('la segunda vez sirve de la caché persistente, sin regenerar', async () => {
    const factory = vi.fn(async () => 'data:image/png;base64,GENERADO');
    await requestTryOn(baseParams, factory);
    const again = await requestTryOn(baseParams, factory);
    expect(again).toBe('data:image/png;base64,GENERADO');
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('force:true regenera aunque haya caché', async () => {
    const factory = vi.fn(async () => 'data:image/png;base64,GENERADO');
    await requestTryOn(baseParams, factory);
    await requestTryOn(baseParams, factory, { force: true });
    expect(factory).toHaveBeenCalledTimes(2);
  });

  it('un fallo no se cachea y la clave queda libre para reintentar', async () => {
    const failing = vi.fn(async () => {
      throw new Error('Gemini caído');
    });
    await expect(requestTryOn(baseParams, failing)).rejects.toThrow('Gemini caído');
    expect(await getCachedTryOn(buildTryOnKey(baseParams))).toBeNull();
    const ok = vi.fn(async () => 'data:image/png;base64,TRAS-FALLO');
    await expect(requestTryOn(baseParams, ok)).resolves.toBe('data:image/png;base64,TRAS-FALLO');
    expect(ok).toHaveBeenCalledTimes(1);
  });

  it('parámetros distintos generan por separado', async () => {
    const factory = vi.fn(async () => 'data:image/png;base64,GENERADO');
    await requestTryOn(baseParams, factory);
    await requestTryOn({ ...baseParams, styleId: 'crop' }, factory);
    expect(factory).toHaveBeenCalledTimes(2);
  });
});

describe('recordTiming / getTimingStats', () => {
  it('acumula conteo, media y máximo por operación y origen', () => {
    recordTiming('try-on', 100, 'network');
    recordTiming('try-on', 300, 'network');
    recordTiming('analyze', 50, 'network');
    const stats = getTimingStats();
    expect(stats['try-on:network']).toMatchObject({ count: 2, totalMs: 400, avgMs: 200, maxMs: 300, lastMs: 300 });
    expect(stats['analyze:network'].count).toBe(1);
  });
});
