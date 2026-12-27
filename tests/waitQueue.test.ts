// Tests unitarios de src/lib/waitQueue.ts: franjas de espera,
// estimación determinista, posición en la cola y persistencia con
// poda de días anteriores.
import { describe, expect, it } from 'vitest';

import type { CatalogStyleEntry } from '../src/lib/stylePages';
import {
  baseWaitMinutes,
  estimateWait,
  estimateWaitForNewcomer,
  formatClock,
  joinQueue,
  leaveQueue,
  minutesAhead,
  myQueueEntryStorageKey,
  pruneQueue,
  queueStorageKey,
  readQueue,
  styleDurationMinutes,
  waitBandForHour,
  writeQueue,
  type WaitQueueEntry,
} from '../src/lib/waitQueue';
import { MemoryStorage } from './helpers';

const at = (hour: number, minute = 0, day = 15) => new Date(2026, 0, day, hour, minute, 0);

const entries: CatalogStyleEntry[] = [
  { id: 'crop', category: 'hair', name: 'Crop', description: '', image: '', price: 16.9, duration: 35 },
  { id: 'beard-short', category: 'beard', name: 'Barba', description: '', image: '', price: 9, duration: 15 },
  { id: 'sin-duracion', category: 'hair', name: 'X', description: '', image: '', price: 1, duration: 0 },
];

const queueEntry = (id: string, styleId: string, joinedAt: number, name = 'Cliente'): WaitQueueEntry => ({
  id,
  name,
  styleId,
  joinedAt,
});

describe('waitBandForHour: franjas y bordes', () => {
  it('cada hora del horario cae en su franja', () => {
    expect(waitBandForHour(10).id).toBe('primera-hora');
    expect(waitBandForHour(11).id).toBe('media-manana');
    expect(waitBandForHour(13).id).toBe('media-manana');
    expect(waitBandForHour(14).id).toBe('sobremesa');
    expect(waitBandForHour(16).id).toBe('sobremesa');
    expect(waitBandForHour(17).id).toBe('media-tarde');
    expect(waitBandForHour(19).id).toBe('media-tarde');
    expect(waitBandForHour(20).id).toBe('ultima-hora');
  });

  it('fuera de horario: antes de abrir manda la primera franja; tras cerrar, la última', () => {
    expect(waitBandForHour(0).id).toBe('primera-hora');
    expect(waitBandForHour(9).id).toBe('primera-hora');
    expect(waitBandForHour(21).id).toBe('ultima-hora');
    expect(waitBandForHour(23).id).toBe('ultima-hora');
  });

  it('las franjas punta esperan más que las valle (rangos sin solape)', () => {
    for (const peakHour of [11, 17]) {
      for (const valleyHour of [10, 14]) {
        expect(waitBandForHour(peakHour).minMinutes).toBeGreaterThan(waitBandForHour(valleyHour).maxMinutes);
      }
    }
  });
});

describe('baseWaitMinutes: determinista y dentro de la franja', () => {
  it('misma marca, fecha y franja → mismo valor siempre', () => {
    const a = baseWaitMinutes('salamanca', at(11, 5));
    const b = baseWaitMinutes('salamanca', at(11, 55));
    expect(a).toBe(b);
    expect(baseWaitMinutes('salamanca', at(11, 5))).toBe(a);
  });

  it('el valor cae dentro del rango de su franja a cualquier hora', () => {
    for (let hour = 0; hour < 24; hour++) {
      const band = waitBandForHour(hour);
      const value = baseWaitMinutes('malasana', at(hour));
      expect(value).toBeGreaterThanOrEqual(band.minMinutes);
      expect(value).toBeLessThanOrEqual(band.maxMinutes);
    }
  });

  it('cambia con la marca y con el día (la semilla es slug+fecha+franja)', () => {
    const values = new Set(
      ['salamanca', 'malasana', 'chamberi', 'gracia', 'ruzafa'].map((slug) =>
        baseWaitMinutes(slug, at(11))
      )
    );
    expect(values.size).toBeGreaterThan(1);
  });
});

describe('styleDurationMinutes y minutesAhead', () => {
  it('duración del catálogo; desconocido o no positivo → 30 por defecto', () => {
    expect(styleDurationMinutes(entries, 'crop')).toBe(35);
    expect(styleDurationMinutes(entries, 'no-existe')).toBe(30);
    expect(styleDurationMinutes(entries, 'sin-duracion')).toBe(30);
    expect(styleDurationMinutes([], 'crop')).toBe(30);
  });

  it('minutesAhead suma solo quienes van delante de la posición', () => {
    const queue = [
      queueEntry('a', 'crop', at(11).getTime()),
      queueEntry('b', 'beard-short', at(11).getTime()),
      queueEntry('c', 'crop', at(11).getTime()),
    ];
    expect(minutesAhead(queue, entries, 0)).toBe(0);
    expect(minutesAhead(queue, entries, 1)).toBe(35);
    expect(minutesAhead(queue, entries, 2)).toBe(50);
    expect(minutesAhead(queue, entries, 3)).toBe(85);
  });

  it('la posición se acota: negativa → 0, más allá del final → toda la cola', () => {
    const queue = [queueEntry('a', 'crop', at(11).getTime())];
    expect(minutesAhead(queue, entries, -3)).toBe(0);
    expect(minutesAhead(queue, entries, 99)).toBe(35);
    expect(minutesAhead([], entries, 5)).toBe(0);
  });
});

describe('estimateWait / estimateWaitForNewcomer', () => {
  it('espera = base de la franja + trabajo por delante; la ETA es ahora + espera', () => {
    const now = at(11, 0);
    const queue = [queueEntry('a', 'crop', now.getTime())];
    const estimate = estimateWait({ slug: 'salamanca', now, queue, entries, position: 1 });
    expect(estimate.waitMinutes).toBe(baseWaitMinutes('salamanca', now) + 35);
    expect(estimate.eta.getTime()).toBe(now.getTime() + estimate.waitMinutes * 60_000);
  });

  it('el recién llegado va detrás de toda la cola', () => {
    const now = at(11, 0);
    const queue = [
      queueEntry('a', 'crop', now.getTime()),
      queueEntry('b', 'beard-short', now.getTime()),
    ];
    const newcomer = estimateWaitForNewcomer({ slug: 'salamanca', now, queue, entries });
    expect(newcomer.waitMinutes).toBe(baseWaitMinutes('salamanca', now) + 50);
    const empty = estimateWaitForNewcomer({ slug: 'salamanca', now, queue: [], entries });
    expect(empty.waitMinutes).toBe(baseWaitMinutes('salamanca', now));
  });

  it('formatClock rellena a dos dígitos', () => {
    expect(formatClock(at(9, 5))).toBe('09:05');
    expect(formatClock(at(20, 30))).toBe('20:30');
    expect(formatClock(at(0, 0))).toBe('00:00');
  });
});

describe('la cola en almacenamiento', () => {
  it('las claves son por marca y estables', () => {
    expect(queueStorageKey('salamanca')).toBe('barberia:salamanca:queue');
    expect(myQueueEntryStorageKey('salamanca')).toBe('barberia:salamanca:queue:me');
  });

  it('sin nada guardado → cola vacía; JSON corrupto o no-array → cola vacía', () => {
    const storage = new MemoryStorage();
    expect(readQueue(storage, 'salamanca', at(11))).toEqual([]);
    storage.setItem(queueStorageKey('salamanca'), '{roto');
    expect(readQueue(storage, 'salamanca', at(11))).toEqual([]);
    storage.setItem(queueStorageKey('salamanca'), '{"no":"array"}');
    expect(readQueue(storage, 'salamanca', at(11))).toEqual([]);
  });

  it('las entradas inválidas se descartan al leer y las válidas se sanean', () => {
    const storage = new MemoryStorage();
    const now = at(11);
    writeQueue(storage, 'salamanca', [
      queueEntry('ok', 'crop', now.getTime(), '  Ana   María  '),
      { id: '', name: 'Sin id', styleId: 'crop', joinedAt: now.getTime() },
      { id: 'x', name: 'Sin estilo válido', styleId: 'No Vale!', joinedAt: now.getTime() },
      { id: 'y', name: 'Sin fecha', styleId: 'crop', joinedAt: NaN },
    ]);
    const read = readQueue(storage, 'salamanca', now);
    expect(read).toHaveLength(1);
    expect(read[0].id).toBe('ok');
  });

  it('la poda deja solo las entradas de hoy (por fecha local)', () => {
    const now = at(11, 0, 15);
    const queue = [
      queueEntry('hoy-temprano', 'crop', at(0, 1, 15).getTime()),
      queueEntry('ayer', 'crop', at(23, 59, 14).getTime()),
      queueEntry('manana', 'crop', at(0, 1, 16).getTime()),
    ];
    expect(pruneQueue(queue, now).map((e) => e.id)).toEqual(['hoy-temprano']);
  });

  it('joinQueue añade al final, devuelve la entrada saneada y persiste', () => {
    const storage = new MemoryStorage();
    const now = at(11);
    const first = joinQueue(storage, 'salamanca', queueEntry('a', 'crop', now.getTime(), 'Luis'), now);
    expect(first.entry?.name).toBe('Luis');
    const second = joinQueue(storage, 'salamanca', queueEntry('b', 'beard-short', now.getTime()), now);
    expect(second.queue.map((e) => e.id)).toEqual(['a', 'b']);
    expect(readQueue(storage, 'salamanca', now).map((e) => e.id)).toEqual(['a', 'b']);
    // La cola es por marca: otra barbería no la ve.
    expect(readQueue(storage, 'malasana', now)).toEqual([]);
  });

  it('joinQueue con entrada inválida → entry null y la cola queda como estaba', () => {
    const storage = new MemoryStorage();
    const now = at(11);
    joinQueue(storage, 'salamanca', queueEntry('a', 'crop', now.getTime()), now);
    const result = joinQueue(
      storage,
      'salamanca',
      queueEntry('b', 'crop', now.getTime(), '   '),
      now
    );
    expect(result.entry).toBeNull();
    expect(result.queue.map((e) => e.id)).toEqual(['a']);
  });

  it('joinQueue poda las entradas de ayer antes de añadir', () => {
    const storage = new MemoryStorage();
    const now = at(11, 0, 15);
    writeQueue(storage, 'salamanca', [queueEntry('ayer', 'crop', at(12, 0, 14).getTime())]);
    const result = joinQueue(storage, 'salamanca', queueEntry('hoy', 'crop', now.getTime()), now);
    expect(result.queue.map((e) => e.id)).toEqual(['hoy']);
  });

  it('leaveQueue quita solo esa entrada; salir dos veces no rompe nada', () => {
    const storage = new MemoryStorage();
    const now = at(11);
    joinQueue(storage, 'salamanca', queueEntry('a', 'crop', now.getTime()), now);
    joinQueue(storage, 'salamanca', queueEntry('b', 'crop', now.getTime()), now);
    expect(leaveQueue(storage, 'salamanca', 'a', now).map((e) => e.id)).toEqual(['b']);
    expect(leaveQueue(storage, 'salamanca', 'a', now).map((e) => e.id)).toEqual(['b']);
    expect(leaveQueue(storage, 'salamanca', 'nadie', now).map((e) => e.id)).toEqual(['b']);
  });
});
