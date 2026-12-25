// Verificación de la Fase 9 (parte del cliente): espera en vivo +
// cola desde casa (punto 3) y «Repetir mi corte» (punto 4).
//
// Uso: npx tsx scripts/verify-fase9.ts
// Sale con código 1 si alguna comprobación falla.
//
// Punto 3 (src/lib/waitQueue.ts): determinismo de la espera base
// (misma semilla → mismo valor), coherencia de franjas (media mañana
// y media tarde por encima de primera hora y sobremesa), cálculo de
// posición y hora estimada con una cola de ejemplo, y la cola en
// almacenamiento (clave `barberia:<slug>:queue`, saneado y poda de
// días anteriores) con un stub en memoria.
//
// Punto 4 (src/lib/bookingStyle.ts, la función REAL que consume
// BookingModal): el estilo de un look guardado se resuelve contra el
// catálogo RESUELTO de la marca activa — incluido un estilo propio —
// y NO contra las constantes globales: un estilo de la biblioteca que
// la barbería no ofrece no se resuelve. Se comprueba también el
// cableado completo del flujo con lectura de fuentes: panel de
// guardados → onBookStyle(look.styleId) → App initialStyleId →
// BookingModal → resolveInitialBookingStyle.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { findBrandPresetBySlug } from '../src/lib/brands';
import { resolveBrandCatalog } from '../src/lib/catalog';
import { catalogEntries } from '../src/lib/stylePages';
import { resolveInitialBookingStyle } from '../src/lib/bookingStyle';
import {
  baseWaitMinutes,
  estimateWait,
  estimateWaitForNewcomer,
  formatClock,
  joinQueue,
  leaveQueue,
  minutesAhead,
  myQueueEntryStorageKey,
  queueStorageKey,
  readQueue,
  waitBandForHour,
  type KeyValueStorage,
  type WaitQueueEntry,
} from '../src/lib/waitQueue';

let failures = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label} → ${JSON.stringify(actual)}${ok ? '' : ` (esperado ${JSON.stringify(expected)})`}`);
}
function checkTrue(label: string, cond: boolean, detail?: unknown) {
  if (!cond) failures++;
  console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${detail !== undefined ? ` → ${JSON.stringify(detail)}` : ''}`);
}

const at = (hour: number, minute = 0) => new Date(2026, 0, 15, hour, minute, 0);

// ===========================================================================
// Punto 3 — Espera determinista y franjas coherentes
// ===========================================================================

check('franja 10h', waitBandForHour(10).id, 'primera-hora');
check('franja 12h', waitBandForHour(12).id, 'media-manana');
check('franja 15h', waitBandForHour(15).id, 'sobremesa');
check('franja 18h', waitBandForHour(18).id, 'media-tarde');
check('franja 20h', waitBandForHour(20).id, 'ultima-hora');

const base1210a = baseWaitMinutes('salamanca', at(12, 10));
const base1210b = baseWaitMinutes('salamanca', at(12, 10));
check('determinismo: misma semilla, mismo valor', base1210a, base1210b);
check('estable dentro de la franja (12:10 = 12:45)', baseWaitMinutes('salamanca', at(12, 45)), base1210a);

const basePrimera = baseWaitMinutes('salamanca', at(10, 15));
const baseSobremesa = baseWaitMinutes('salamanca', at(15, 0));
const baseTarde = baseWaitMinutes('salamanca', at(18, 30));
checkTrue('primera hora es valle (≤10)', basePrimera <= 10, basePrimera);
checkTrue('sobremesa es valle (≤14)', baseSobremesa <= 14, baseSobremesa);
checkTrue('media mañana es punta (≥20)', base1210a >= 20, base1210a);
checkTrue('media tarde es punta (≥20)', baseTarde >= 20, baseTarde);
checkTrue('coherencia: media mañana > primera hora', base1210a > basePrimera, `${base1210a} > ${basePrimera}`);
checkTrue('coherencia: media tarde > sobremesa', baseTarde > baseSobremesa, `${baseTarde} > ${baseSobremesa}`);

// ===========================================================================
// Punto 3 — Posición y hora estimada con una cola de ejemplo
// ===========================================================================

const bilbao = findBrandPresetBySlug('bilbao')!;
const bilbaoEntries = catalogEntries(resolveBrandCatalog(bilbao.config));
const now = at(12, 0);
const baseBilbao = baseWaitMinutes('bilbao', now);

const entryA: WaitQueueEntry = { id: 'a', name: 'Ane', styleId: 'corte-somera', joinedAt: now.getTime() };
const entryB: WaitQueueEntry = { id: 'b', name: 'Jon', styleId: 'barba-del-nervion', joinedAt: now.getTime() };
const sampleQueue = [entryA, entryB];

// Duraciones reales del catálogo de Bilbao: Corte Somera 45, Barba del Nervión 30.
check('delante de la posición 0 no hay nadie', minutesAhead(sampleQueue, bilbaoEntries, 0), 0);
check('delante de la posición 1 va el Corte Somera (45)', minutesAhead(sampleQueue, bilbaoEntries, 1), 45);
check('delante de la posición 2 van 45+30', minutesAhead(sampleQueue, bilbaoEntries, 2), 75);

const first = estimateWait({ slug: 'bilbao', now, queue: sampleQueue, entries: bilbaoEntries, position: 0 });
check('el primero espera solo la base', first.waitMinutes, baseBilbao);
check('su hora es ahora + base', first.eta.getTime(), now.getTime() + baseBilbao * 60_000);

const second = estimateWait({ slug: 'bilbao', now, queue: sampleQueue, entries: bilbaoEntries, position: 1 });
check('el segundo espera base + 45', second.waitMinutes, baseBilbao + 45);

const newcomer = estimateWaitForNewcomer({ slug: 'bilbao', now, queue: sampleQueue, entries: bilbaoEntries });
check('el recién llegado espera base + 75', newcomer.waitMinutes, baseBilbao + 75);
check('su hora es ahora + base + 75', newcomer.eta.getTime(), now.getTime() + (baseBilbao + 75) * 60_000);
const expectedClock = `${String(newcomer.eta.getHours()).padStart(2, '0')}:${String(newcomer.eta.getMinutes()).padStart(2, '0')}`;
check('formatClock de la hora estimada', formatClock(newcomer.eta), expectedClock);

// ===========================================================================
// Punto 3 — La cola en almacenamiento (stub en memoria)
// ===========================================================================

function memoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, value); },
    removeItem: (key) => { map.delete(key); },
  };
}

check('clave de la cola', queueStorageKey('bilbao'), 'barberia:bilbao:queue');
check('clave de mi entrada', myQueueEntryStorageKey('bilbao'), 'barberia:bilbao:queue:me');

const storage = memoryStorage();
check('cola vacía al principio', readQueue(storage, 'bilbao', now), []);

const joined = joinQueue(storage, 'bilbao', { id: 'me', name: '  Diego  ', styleId: 'corte-somera', joinedAt: now.getTime() }, now);
check('entrar devuelve la entrada saneada', joined.entry?.name, 'Diego');
check('la cola tiene 1 tras entrar', readQueue(storage, 'bilbao', now).length, 1);

joinQueue(storage, 'bilbao', { id: 'otro', name: '<b>Jon</b>', styleId: 'barba-del-nervion', joinedAt: now.getTime() }, now);
const queueAfterTwo = readQueue(storage, 'bilbao', now);
check('la cola tiene 2 tras el segundo', queueAfterTwo.length, 2);
check('el nombre entra sin HTML', queueAfterTwo[1]?.name, 'bJon/b');

const afterLeave = leaveQueue(storage, 'bilbao', 'me', now);
check('salir deja la cola en 1', afterLeave.length, 1);
check('queda el otro', afterLeave[0]?.id, 'otro');

const staleStorage = memoryStorage();
joinQueue(staleStorage, 'bilbao', { id: 'ayer', name: 'Ayer', styleId: 'corte-somera', joinedAt: at(10, 0).getTime() - 24 * 60 * 60_000 }, now);
check('las entradas de ayer se podan al leer', readQueue(staleStorage, 'bilbao', now), []);

// ===========================================================================
// Punto 4 — «Repetir mi corte»: resolución contra el catálogo de marca
// ===========================================================================

const seubast = findBrandPresetBySlug('seubast')!;
const zaragoza = findBrandPresetBySlug('zaragoza')!;
const globalCatalog = resolveBrandCatalog(seubast.config);
const bilbaoCatalog = resolveBrandCatalog(bilbao.config);
const zaragozaCatalog = resolveBrandCatalog(zaragoza.config);

// En casa (sin catálogo en la marca = biblioteca completa).
const home = resolveInitialBookingStyle(globalCatalog, 'taper-fade');
check('casa: taper-fade se resuelve', home.style?.name, 'Low Taper Fade');
check('casa: categoría pelo', home.category, 'hair');
check('casa: servicio de corte', home.serviceId, 'corte-pelo');

// Estilo propio de pelo (Bilbao): solo existe en el catálogo de su marca.
const somera = resolveInitialBookingStyle(bilbaoCatalog, 'corte-somera');
check('bilbao: el propio Corte Somera se resuelve', somera.style?.name, 'Corte Somera');
check('bilbao: Corte Somera es pelo', somera.category, 'hair');
check('bilbao: Corte Somera → servicio de corte', somera.serviceId, 'corte-pelo');
check('bilbao: Corte Somera conserva su precio', somera.style?.price, 19);
check('bilbao: Corte Somera conserva su duración', somera.style?.duration, 45);

// Estilo propio de barba (Bilbao).
const nervion = resolveInitialBookingStyle(bilbaoCatalog, 'barba-del-nervion');
check('bilbao: la propia Barba del Nervión se resuelve', nervion.style?.name, 'Barba del Nervión');
check('bilbao: Barba del Nervión es barba', nervion.category, 'beard');
check('bilbao: Barba del Nervión → servicio de barba', nervion.serviceId, 'perfilado-barba-maquina');

// Estilo propio combinado (Zaragoza): su servicio es el combinado
// (antes de la Fase 9 caía por error en el de barba).
const pilar = resolveInitialBookingStyle(zaragozaCatalog, 'look-pilar');
check('zaragoza: el propio Look Pilar se resuelve', pilar.style?.name, 'Look Pilar');
check('zaragoza: Look Pilar es combinado', pilar.category, 'combined');
check('zaragoza: Look Pilar → servicio combinado', pilar.serviceId, 'corte-arreglo-barba-tradicional');
check('zaragoza: Look Pilar conserva su precio', pilar.style?.price, 26);

// Combinado «pelo+barba» con una parte propia: se compone del catálogo.
const combo = resolveInitialBookingStyle(bilbaoCatalog, 'corte-somera+beard-short');
const beardShort = bilbaoCatalog.beards.find((style) => style.id === 'beard-short')!;
check('bilbao: combo con parte propia se compone', combo.style?.name, `Corte Somera & ${beardShort.name}`);
check('bilbao: combo → categoría combinada', combo.category, 'combined');
check('bilbao: combo → precio con descuento', combo.style?.price, Math.round((19 + beardShort.price) * 0.85));
check('bilbao: combo → duración compuesta', combo.style?.duration, Math.max(45 + beardShort.duration - 10, 30));

// La prueba de que NO se busca en las constantes globales: 'mullet'
// existe en la biblioteca, pero el pack clásica de Bilbao no lo ofrece.
const notOffered = resolveInitialBookingStyle(bilbaoCatalog, 'mullet');
check('bilbao: un estilo no ofrecido NO se resuelve', notOffered.style, null);

// La referencia personalizada del espejo sigue resolviendo.
const customRef = resolveInitialBookingStyle(bilbaoCatalog, 'custom-reference', {
  id: 'custom-reference',
  name: 'Mi foto de referencia',
  category: 'both',
});
check('custom-reference se resuelve con lo parseado', customRef.style?.name, 'Mi foto de referencia');
check('custom-reference «both» es combinado', customRef.category, 'combined');
const customRefHair = resolveInitialBookingStyle(bilbaoCatalog, 'custom-reference', {
  id: 'custom-reference',
  name: 'Solo pelo',
  category: 'hair',
});
check('custom-reference «hair» → servicio de corte', customRefHair.serviceId, 'corte-pelo');

// ===========================================================================
// Punto 4 — Cableado del flujo completo (lectura de fuentes)
// ===========================================================================

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = (relative: string) => readFileSync(join(repoRoot, relative), 'utf8');

checkTrue(
  'SavedLooksPanel reserva con el styleId del look',
  source('src/components/stylist/SavedLooksPanel.tsx').includes('onBookStyle(look.styleId)')
);
checkTrue(
  'App pasa el estilo elegido como initialStyleId al modal',
  source('src/App.tsx').includes('initialStyleId={preSelectedStyleId}')
);
checkTrue(
  'BookingModal consume resolveInitialBookingStyle',
  source('src/components/BookingModal.tsx').includes("from '../lib/bookingStyle'") &&
    source('src/components/BookingModal.tsx').includes('resolveInitialBookingStyle(')
);
checkTrue(
  'App monta la banda de espera',
  source('src/App.tsx').includes('<WaitQueueBand />')
);
checkTrue(
  'La banda usa la clave compartida de la cola',
  source('src/components/WaitQueueBand.tsx').includes('queueStorageKey') ||
    source('src/lib/waitQueue.ts').includes('barberia:${slug}:queue')
);

console.log(failures === 0 ? '\nTODO CORRECTO' : `\n${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
