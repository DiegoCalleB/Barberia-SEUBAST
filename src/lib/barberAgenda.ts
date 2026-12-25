// Agenda del día del panel del barbero (Fase 9, punto 1a): la cola en
// vivo de este navegador mezclada, en orden horario, con las reservas
// demo del día.
//
// Las reservas demo son DETERMINISTAS: salen de una semilla
// (slug + fecha) con un generador propio, así que el barbero ve la
// misma agenda todo el día y en cada recarga — como la espera base de
// waitQueue.ts, pero para reservas. Son datos de demostración y el
// panel lo dice: enseñan cómo le llegarían las reservas de verdad, sin
// prometer ningún backend (la Fase 4 sigue aparcada).
//
// La cola, en cambio, es real dentro de la demo: son las entradas de
// `barberia:<slug>:queue` (la clave de la parte del cliente), y su hora
// en la agenda es la hora estimada de su turno (estimateWait de
// waitQueue.ts, con las duraciones del catálogo ya validado).
//
// Módulo puro, verificable en scripts/verify-fase9-barbero.ts.

import type { CatalogStyleEntry } from './stylePages';
import { estimateWait, type WaitQueueEntry } from './waitQueue';

export type DemoBookingOrigin = 'espejo' | 'espera' | 'web';

export interface DemoBooking {
  id: string;
  name: string;
  styleId: string;
  /** Minutos desde medianoche (hora local) de la reserva. */
  minutes: number;
  origin: DemoBookingOrigin;
}

export type AgendaItemKind = 'reserva' | 'cola';

export interface AgendaItem {
  kind: AgendaItemKind;
  name: string;
  styleId: string;
  styleName: string;
  /** Minutos desde medianoche: la agenda se ordena por aquí. */
  minutes: number;
  /** Hora visible, «HH:MM». */
  timeLabel: string;
  /** Solo en reservas demo: por dónde entró la reserva. */
  origin?: DemoBookingOrigin;
}

// Hash FNV-1a: el mismo algoritmo que usa waitQueue.ts para su espera
// determinista (allí no se exporta; se repite aquí a propósito para no
// tocar ese módulo, que es de la parte del cliente ya mergeada).
function hashSeed(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

// Generador pseudoaleatorio con semilla (mulberry32): misma semilla →
// misma secuencia, en cualquier navegador y en Node.
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function localDateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

// Nombres de clientes de demostración (ficticios, sin datos reales).
const DEMO_CLIENT_NAMES = [
  'Lucía G.',
  'Marco P.',
  'Hugo R.',
  'Carmen S.',
  'Iker M.',
  'Nerea L.',
  'Rubén T.',
  'Aitana V.',
  'Óscar B.',
  'Marta F.',
  'Diego A.',
  'Leire Z.',
  'Pablo N.',
  'June E.',
  'Álvaro C.',
  'Sara D.',
];

const DEMO_ORIGINS: DemoBookingOrigin[] = ['espejo', 'espera', 'web'];

// Horas de reserva posibles: de 10:00 a 19:30, cada media hora.
const FIRST_SLOT = 10 * 60;
const LAST_SLOT = 19 * 60 + 30;
const SLOT_STEP = 30;

// Reservas demo del día para una barbería: entre 4 y 6, a horas
// distintas y ordenadas, con estilos de SU catálogo (el ya validado:
// un estilo apagado por el barbero no recibe reservas demo).
export function demoBookingsForDay(
  slug: string,
  date: Date,
  entries: readonly CatalogStyleEntry[]
): DemoBooking[] {
  if (entries.length === 0) return [];
  const random = seededRandom(hashSeed(`${slug}|${localDateKey(date)}|agenda`));
  const count = 4 + Math.floor(random() * 3);

  const slotCount = Math.floor((LAST_SLOT - FIRST_SLOT) / SLOT_STEP) + 1;
  const usedSlots = new Set<number>();
  const bookings: DemoBooking[] = [];
  for (let i = 0; i < count; i++) {
    let slot = Math.floor(random() * slotCount);
    // Sin dos reservas a la misma hora: se avanza hasta un hueco libre.
    while (usedSlots.has(slot) && usedSlots.size < slotCount) {
      slot = (slot + 1) % slotCount;
    }
    usedSlots.add(slot);
    const name = DEMO_CLIENT_NAMES[Math.floor(random() * DEMO_CLIENT_NAMES.length)];
    const style = entries[Math.floor(random() * entries.length)];
    const origin = DEMO_ORIGINS[Math.floor(random() * DEMO_ORIGINS.length)];
    bookings.push({
      id: `demo-${i}`,
      name,
      styleId: style.id,
      minutes: FIRST_SLOT + slot * SLOT_STEP,
      origin,
    });
  }
  return bookings.sort((a, b) => a.minutes - b.minutes);
}

function styleName(entries: readonly CatalogStyleEntry[], styleId: string): string {
  return entries.find((entry) => entry.id === styleId)?.name || styleId;
}

// La agenda completa del panel: reservas demo + cola en vivo, mezcladas
// en orden horario. La hora de cada persona de la cola es la estimada
// para su posición (la misma que le enseña la banda de espera).
export function buildDayAgenda(params: {
  slug: string;
  now: Date;
  queue: readonly WaitQueueEntry[];
  entries: readonly CatalogStyleEntry[];
}): AgendaItem[] {
  const { slug, now, queue, entries } = params;
  const items: AgendaItem[] = demoBookingsForDay(slug, now, entries).map((booking) => ({
    kind: 'reserva',
    name: booking.name,
    styleId: booking.styleId,
    styleName: styleName(entries, booking.styleId),
    minutes: booking.minutes,
    timeLabel: formatMinutes(booking.minutes),
    origin: booking.origin,
  }));

  queue.forEach((entry, position) => {
    const estimate = estimateWait({ slug, now, queue, entries, position });
    const minutes = estimate.eta.getHours() * 60 + estimate.eta.getMinutes();
    items.push({
      kind: 'cola',
      name: entry.name,
      styleId: entry.styleId,
      styleName: styleName(entries, entry.styleId),
      minutes,
      timeLabel: formatMinutes(minutes),
    });
  });

  // Orden horario; a la misma hora, primero la reserva (ya estaba
  // citada) y después la cola, para que la lista sea estable.
  return items.sort(
    (a, b) => a.minutes - b.minutes || (a.kind === b.kind ? 0 : a.kind === 'reserva' ? -1 : 1)
  );
}
