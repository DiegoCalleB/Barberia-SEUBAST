// Verificación de la Fase 9 (parte del BARBERO): panel del barbero
// (punto 1: agenda del día, validación del catálogo con overrides y
// «lo más probado»), WhatsApp de reserva enriquecido (punto 2) y
// recordatorio de mantenimiento (punto 5).
//
// Uso: npx tsx scripts/verify-fase9-barbero.ts
// Sale con código 1 si alguna comprobación falla.
//
// Se comprueba con código, sobre las funciones REALES que consume la
// app:
// - applyCatalogOverrides (src/lib/catalogOverrides.ts): apagar un
//   estilo lo elimina del catálogo resuelto que ven espejo, reserva,
//   banda de espera y repetir-corte; el precio/duración corregidos
//   ganan a los del pack; sin overrides se devuelve el mismo objeto y
//   restablecer deja el catálogo generado intacto. Y su almacenamiento
//   (clave `barberia:<slug>:catalog-overrides`, saneado incluido).
// - La agenda (src/lib/barberAgenda.ts): reservas demo deterministas
//   (misma semilla → mismas reservas) mezcladas en orden horario con
//   la cola real de `barberia:<slug>:queue`.
// - El contador de try-ons (src/lib/tryonStats.ts).
// - El mensaje de WhatsApp (src/lib/bookingMessage.ts): estilo,
//   precio, duración y enlace absoluto a la ficha del estilo.
// - El recordatorio (src/lib/maintenance.ts): la cadencia sale del
//   `maintenanceDays` real de las recetas; sin dato, no hay línea.
// - El enlace de reservas propio (src/lib/brandOverrides.ts): sin
//   enlace no hay botón; el override del panel gana a la
//   configuración de la marca; la etiqueta del botón sale del
//   dominio (fresha.com → «Reservar en Fresha», booksy → «Reservar
//   en Booksy», otro → «Reservar tu cita»); restablecer borra la
//   clave; y ninguna marca demo trae el enlace relleno.
// - El tema por barbería (src/lib/brandTheme.ts + el campo theme de
//   brandOverrides): saneado estricto del acento (#RRGGBB) y del
//   ambiente (lista blanca), resolución configuración → override
//   campo a campo, null sin tema (= diseño de siempre, sin
//   variables), variables CSS derivadas del acento y los temas demo
//   repartidos en los tres ambientes con seubast sin tema.
// - El cableado, por lectura de fuentes: ruta perezosa del panel en
//   App (y el panel FUERA del sitemap), consumo de overrides en
//   espejo/reserva/banda, incremento del contador en AIStylist y uso
//   del mensaje enriquecido en el paso final de la reserva.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { BRAND_PRESETS, DEFAULT_BRAND, findBrandPresetBySlug } from '../src/lib/brands';
import {
  bookingButtonLabel,
  brandOverridesKey,
  hasBrandOverrides,
  readBrandOverrides,
  resolveBookingUrl,
  writeBrandOverrides,
} from '../src/lib/brandOverrides';
import {
  ACCENT_PALETTE,
  AMBIENCE_META,
  brandThemeCssVars,
  brandThemeStyleText,
  effectiveAccent,
  resolveBrandTheme,
  sanitizeAccentColor,
  sanitizeAmbience,
  sanitizeBrandTheme,
} from '../src/lib/brandTheme';
import { resolveBrandCatalog } from '../src/lib/catalog';
import { catalogEntries } from '../src/lib/stylePages';
import {
  applyCatalogOverrides,
  catalogOverridesKey,
  readCatalogOverrides,
  writeCatalogOverrides,
  type CatalogOverrides,
} from '../src/lib/catalogOverrides';
import { buildDayAgenda, demoBookingsForDay } from '../src/lib/barberAgenda';
import { rankTryOns, readTryOnCounts, recordTryOn, totalTryOns, tryonStatsKey } from '../src/lib/tryonStats';
import {
  buildBookingWhatsappMessage,
  formatEuroAmount,
  styleSheetUrl,
} from '../src/lib/bookingMessage';
import {
  buildMaintenanceReminder,
  maintenanceReturnDate,
  parseMaintenanceDays,
} from '../src/lib/maintenance';
import {
  estimateWait,
  joinQueue,
  readQueue,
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

function memoryStorage(): KeyValueStorage & { has: (key: string) => boolean } {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, value); },
    removeItem: (key) => { map.delete(key); },
    has: (key) => map.has(key),
  };
}

const bilbao = findBrandPresetBySlug('bilbao')!;
const salamanca = findBrandPresetBySlug('salamanca')!;
const zaragoza = findBrandPresetBySlug('zaragoza')!;
const at = (hour: number, minute = 0) => new Date(2026, 0, 15, hour, minute, 0);

// ===========================================================================
// Punto 1b — applyCatalogOverrides sobre el catálogo resuelto
// ===========================================================================

const bilbaoCatalog = resolveBrandCatalog(bilbao.config);
const bilbaoEntries = catalogEntries(bilbaoCatalog);

checkTrue(
  'sin overrides se devuelve el MISMO objeto (memoización intacta)',
  applyCatalogOverrides(bilbaoCatalog, {}) === bilbaoCatalog
);

// Apagar el estilo propio de Bilbao: desaparece del resuelto.
const sinSomera = applyCatalogOverrides(bilbaoCatalog, { 'corte-somera': { active: false } });
checkTrue(
  'apagar el Corte Somera lo elimina del catálogo resuelto',
  !sinSomera.haircuts.some((style) => style.id === 'corte-somera')
);
checkTrue(
  'apagar un estilo no toca a los demás',
  sinSomera.haircuts.length === bilbaoCatalog.haircuts.length - 1 &&
    sinSomera.beards.length === bilbaoCatalog.beards.length
);
checkTrue(
  'el catálogo generado NO se muta al aplicar overrides',
  bilbaoCatalog.haircuts.some((style) => style.id === 'corte-somera')
);

// El precio corregido gana al del pack (Salamanca, pack clásica).
const salamancaCatalog = resolveBrandCatalog(salamanca.config);
const pompadourBase = salamancaCatalog.haircuts.find((style) => style.id === 'pompadour')!;
const corregido = applyCatalogOverrides(salamancaCatalog, {
  pompadour: { price: 25, duration: 50 },
});
const pompadourCorregido = corregido.haircuts.find((style) => style.id === 'pompadour')!;
check('el precio corregido gana al del pack', pompadourCorregido.price, 25);
check('la duración corregida gana a la del pack', pompadourCorregido.duration, 50);
check('el resto del estilo queda igual', pompadourCorregido.name, pompadourBase.name);

// También en combinados (el propio Look Pilar de Zaragoza).
const zaragozaCatalog = resolveBrandCatalog(zaragoza.config);
const pilarCorregido = applyCatalogOverrides(zaragozaCatalog, {
  'look-pilar': { price: 30 },
}).combined.find((style) => style.id === 'look-pilar')!;
check('el precio corregido gana también en combinados', pilarCorregido.price, 30);

// Restablecer = borrar los overrides guardados y volver a resolver el
// catálogo generado sin ellos: queda intacto, ids y cifras.
const restablecido = applyCatalogOverrides(resolveBrandCatalog(bilbao.config), {});
check(
  'restablecer deja las ids del catálogo generado',
  catalogEntries(restablecido).map((entry) => entry.id),
  bilbaoEntries.map((entry) => entry.id)
);
check(
  'restablecer deja precios y duraciones del generado',
  catalogEntries(restablecido).map((entry) => [entry.price, entry.duration]),
  bilbaoEntries.map((entry) => [entry.price, entry.duration])
);

// ===========================================================================
// Punto 1b — Los overrides en almacenamiento (clave, saneado, borrado)
// ===========================================================================

check('clave de overrides', catalogOverridesKey('bilbao'), 'barberia:bilbao:catalog-overrides');

const store = memoryStorage();
const misOverrides: CatalogOverrides = {
  'corte-somera': { active: false },
  pompadour: { price: 22.5, duration: 55 },
};
writeCatalogOverrides(store, 'bilbao', misOverrides);
check('ida y vuelta por almacenamiento', readCatalogOverrides(store, 'bilbao'), misOverrides);

writeCatalogOverrides(store, 'bilbao', {});
check('restablecer borra la clave entera', store.has(catalogOverridesKey('bilbao')), false);
check('tras restablecer no hay overrides', readCatalogOverrides(store, 'bilbao'), {});

const dirtyStore = memoryStorage();
dirtyStore.setItem(
  catalogOverridesKey('bilbao'),
  JSON.stringify({
    'corte-somera': { price: -5, duration: 0, active: 'sí' },
    'barba-del-nervion': { price: 12, duration: 25.6 },
    'id con espacios': { price: 10 },
  })
);
check(
  'el saneado descarta precio negativo, duración imposible y active no booleano',
  readCatalogOverrides(dirtyStore, 'bilbao'),
  { 'barba-del-nervion': { price: 12, duration: 26 } }
);

// ===========================================================================
// Punto 1a — Agenda del día: reservas demo deterministas + cola en vivo
// ===========================================================================

const dayA = demoBookingsForDay('bilbao', at(10, 0), bilbaoEntries);
const dayB = demoBookingsForDay('bilbao', at(18, 30), bilbaoEntries);
check('determinismo: misma semilla, mismas reservas', dayA, dayB);
checkTrue('entre 4 y 6 reservas demo', dayA.length >= 4 && dayA.length <= 6, dayA.length);
checkTrue(
  'todas las reservas son de estilos del catálogo de la marca',
  dayA.every((booking) => bilbaoEntries.some((entry) => entry.id === booking.styleId))
);
checkTrue(
  'las reservas salen ordenadas por hora y sin repetir hora',
  dayA.every((booking, i) => i === 0 || booking.minutes > dayA[i - 1].minutes)
);
checkTrue(
  'los orígenes son espejo/espera/web',
  dayA.every((booking) => ['espejo', 'espera', 'web'].includes(booking.origin))
);
const otroDia = demoBookingsForDay('bilbao', new Date(2026, 0, 16, 10, 0), bilbaoEntries);
checkTrue('otro día, otra agenda', JSON.stringify(otroDia) !== JSON.stringify(dayA));

// La cola real de este navegador, con la clave de la parte del cliente.
const queueStore = memoryStorage();
const now = at(12, 0);
joinQueue(queueStore, 'bilbao', { id: 'q1', name: 'Ane', styleId: 'corte-somera', joinedAt: now.getTime() }, now);
joinQueue(queueStore, 'bilbao', { id: 'q2', name: 'Jon', styleId: 'barba-del-nervion', joinedAt: now.getTime() }, now);
const liveQueue = readQueue(queueStore, 'bilbao', now);
check('la cola de ejemplo tiene 2 personas', liveQueue.length, 2);

const agenda = buildDayAgenda({ slug: 'bilbao', now, queue: liveQueue, entries: bilbaoEntries });
const queueItems = agenda.filter((item) => item.kind === 'cola');
const bookingItems = agenda.filter((item) => item.kind === 'reserva');
check('la agenda mezcla las 2 de la cola', queueItems.length, 2);
check('la agenda mezcla las reservas demo', bookingItems.length, dayA.length);
checkTrue(
  'la agenda completa va en orden horario',
  agenda.every((item, i) => i === 0 || item.minutes >= agenda[i - 1].minutes)
);
const expectedEta = estimateWait({ slug: 'bilbao', now, queue: liveQueue, entries: bilbaoEntries, position: 0 });
check(
  'la hora del primero de la cola es su hora estimada',
  queueItems[0]?.minutes,
  expectedEta.eta.getHours() * 60 + expectedEta.eta.getMinutes()
);
check('la cola conserva su estilo', queueItems[0]?.styleName, 'Corte Somera');
checkTrue(
  'las reservas llevan su origen y la cola no',
  bookingItems.every((item) => item.origin !== undefined) &&
    queueItems.every((item) => item.origin === undefined)
);

// Un estilo apagado por el barbero no recibe reservas demo.
const sinSomeraEntries = catalogEntries(sinSomera);
checkTrue(
  'con el Corte Somera apagado, ninguna reserva demo lo trae',
  demoBookingsForDay('bilbao', at(10, 0), sinSomeraEntries).every(
    (booking) => booking.styleId !== 'corte-somera'
  )
);

// ===========================================================================
// Punto 1c — «Lo más probado»: contador y ranking
// ===========================================================================

check('clave del contador', tryonStatsKey('bilbao'), 'barberia:bilbao:tryons');
const statsStore = memoryStorage();
check('sin pruebas, contador vacío (nada inventado)', readTryOnCounts(statsStore, 'bilbao'), {});
recordTryOn(statsStore, 'bilbao', 'corte-somera');
recordTryOn(statsStore, 'bilbao', 'corte-somera');
recordTryOn(statsStore, 'bilbao', 'beard-short');
check('cada try-on suma una', readTryOnCounts(statsStore, 'bilbao'), {
  'corte-somera': 2,
  'beard-short': 1,
});
check('el ranking va de más a menos probado', rankTryOns(readTryOnCounts(statsStore, 'bilbao')), [
  { styleId: 'corte-somera', count: 2 },
  { styleId: 'beard-short', count: 1 },
]);
check('el total suma todas las pruebas', totalTryOns(readTryOnCounts(statsStore, 'bilbao')), 3);

// ===========================================================================
// Punto 2 — WhatsApp de reserva enriquecido
// ===========================================================================

const origin = 'https://barberia-seubast.vercel.app';
check(
  'enlace a la ficha con marca',
  styleSheetUrl({ origin, brandSlug: 'salamanca', styleId: 'pompadour' }),
  'https://barberia-seubast.vercel.app/b/salamanca/estilos/pompadour'
);
check(
  'enlace a la ficha sin marca (ficha global)',
  styleSheetUrl({ origin, brandSlug: null, styleId: 'pompadour' }),
  'https://barberia-seubast.vercel.app/estilos/pompadour'
);
check('un combinado dinámico no tiene ficha', styleSheetUrl({ origin, brandSlug: 'bilbao', styleId: 'corte-somera+beard-short' }), null);
check('la referencia del cliente no tiene ficha', styleSheetUrl({ origin, brandSlug: 'bilbao', styleId: 'custom-reference' }), null);
check('formato de precio con decimales', formatEuroAmount(18.9), '18.90');
check('formato de precio entero', formatEuroAmount(22), '22');

const message = buildBookingWhatsappMessage({
  shopName: 'SALAMANCA CLUB',
  summary: 'Reserva SEUBAST: Corte de Pelo · Estilo: Pompadour / Tupé Clásico · Barbero: Marco',
  styleName: pompadourBase.name,
  stylePrice: pompadourBase.price,
  styleDuration: pompadourBase.duration,
  styleId: 'pompadour',
  brandSlug: 'salamanca',
  origin,
});
checkTrue('el mensaje saluda a la barbería de siempre', message.startsWith('Hola SALAMANCA CLUB 👋'));
checkTrue('el mensaje conserva la ficha técnica', message.includes('Barbero: Marco'));
checkTrue('el mensaje añade el estilo', message.includes(`Estilo: ${pompadourBase.name}`));
checkTrue('el mensaje añade el precio', message.includes(`Precio: ${formatEuroAmount(pompadourBase.price)} €`));
checkTrue('el mensaje añade la duración', message.includes(`Duración: ${pompadourBase.duration} min`));
checkTrue(
  'el mensaje añade el enlace absoluto a la ficha',
  message.includes('Ficha del estilo: https://barberia-seubast.vercel.app/b/salamanca/estilos/pompadour')
);

const plainMessage = buildBookingWhatsappMessage({
  shopName: 'SALAMANCA CLUB',
  summary: 'Reserva sin estilo',
  origin,
});
checkTrue('sin estilo no se inventa ningún enlace', !plainMessage.includes('Ficha del estilo'));
checkTrue('sin estilo no se inventa ningún precio', !plainMessage.includes('Precio:'));

// ===========================================================================
// Punto 5 — Recordatorio de mantenimiento
// ===========================================================================

check('cadencia «Cada 15–20 días» → día mayor', parseMaintenanceDays('Cada 15–20 días'), 20);
check('cadencia «Cada 21 días»', parseMaintenanceDays('Cada 21 días'), 21);
check('sin texto no hay cadencia', parseMaintenanceDays(''), null);
check('texto sin números no hay cadencia', parseMaintenanceDays('Cuando se vea largo'), null);
check('sin dato no hay cadencia', parseMaintenanceDays(undefined), null);

const bookingDay = new Date(2026, 0, 15);
check(
  'la fecha de vuelta es la de la cita + la cadencia',
  maintenanceReturnDate(bookingDay, 20).getTime(),
  new Date(2026, 1, 4).getTime()
);

const styleWithRecipe = salamancaCatalog.haircuts[0];
const reminder = buildMaintenanceReminder(styleWithRecipe, bookingDay);
const expectedDays = parseMaintenanceDays(styleWithRecipe.barberRecipe.maintenanceDays)!;
const expectedDate = maintenanceReturnDate(bookingDay, expectedDays);
checkTrue('el recordatorio empieza como debe', reminder?.startsWith('Te tocaría volver sobre el ') ?? false, reminder);
checkTrue(
  'el recordatorio cae en la fecha calculada',
  reminder?.includes(`${expectedDate.getDate()} de`) ?? false,
  reminder
);
const combinedStyle = salamancaCatalog.combined[0] as unknown as { barberRecipe?: unknown };
checkTrue('los combinados no traen receta en los datos', combinedStyle.barberRecipe === undefined);
check('sin receta no hay recordatorio', buildMaintenanceReminder(combinedStyle as never, bookingDay), null);
check('sin fecha de cita no hay recordatorio', buildMaintenanceReminder(styleWithRecipe, null), null);

// ===========================================================================
// Enlace de reservas propio (Fresha, Booksy…): la reserva aterriza en
// la agenda de la barbería, no en un sistema nuestro
// ===========================================================================

// Ninguna marca demo trae el enlace relleno: nada de agendas reales
// de nadie (la Fase 3 sigue congelada).
checkTrue(
  'ninguna marca demo trae bookingUrl relleno',
  BRAND_PRESETS.every((preset) => preset.config.bookingUrl === undefined)
);

// Sin enlace en la configuración ni en el panel → null → el paso
// final no enseña el botón nuevo y el flujo queda como siempre.
check('sin enlace no hay URL de reserva', resolveBookingUrl(salamanca.config, {}), null);
check(
  'un enlace no http(s) en la configuración se descarta entero',
  resolveBookingUrl({ bookingUrl: 'javascript:alert(1)' }, {}),
  null
);

// El enlace de la configuración se usa cuando el panel no dice nada.
check(
  'la configuración manda si no hay override',
  resolveBookingUrl({ bookingUrl: 'https://www.fresha.com/es/a/ejemplo' }, {}),
  'https://www.fresha.com/es/a/ejemplo'
);

// La etiqueta del botón sale del dominio: Fresha dice Fresha, Booksy
// dice Booksy y cualquier otro sistema, una etiqueta neutra.
check(
  'dominio fresha.com → «Reservar en Fresha»',
  bookingButtonLabel('https://www.fresha.com/es/a/ejemplo'),
  'Reservar en Fresha'
);
check(
  'dominio booksy → «Reservar en Booksy»',
  bookingButtonLabel('https://booksy.com/es-es/ejemplo'),
  'Reservar en Booksy'
);
check(
  'otro dominio → «Reservar tu cita»',
  bookingButtonLabel('https://agenda.ejemplo.com/reservas'),
  'Reservar tu cita'
);
check('una URL imposible → etiqueta neutra', bookingButtonLabel('no-es-una-url'), 'Reservar tu cita');

// Almacenamiento del panel: clave por marca, saneado al guardar, el
// override gana a la configuración y restablecer borra la clave.
const linkStorage = memoryStorage();
check('la clave del enlace es por marca', brandOverridesKey('salamanca'), 'barberia:salamanca:brand-overrides');
writeBrandOverrides(linkStorage, 'salamanca', { bookingUrl: 'https://booksy.com/es-es/ejemplo' });
const savedLink = readBrandOverrides(linkStorage, 'salamanca');
check('el override se guarda y se relee', savedLink.bookingUrl, 'https://booksy.com/es-es/ejemplo');
checkTrue('hay override tras guardar', hasBrandOverrides(savedLink));
check(
  'el override del panel gana a la configuración',
  resolveBookingUrl({ bookingUrl: 'https://www.fresha.com/es' }, savedLink),
  'https://booksy.com/es-es/ejemplo'
);
check(
  'con override de booksy el botón dice «Reservar en Booksy»',
  bookingButtonLabel(resolveBookingUrl({ bookingUrl: 'https://www.fresha.com/es' }, savedLink)!),
  'Reservar en Booksy'
);
const freshaStorage = memoryStorage();
writeBrandOverrides(freshaStorage, 'salamanca', { bookingUrl: 'https://www.fresha.com/es/a/ejemplo' });
check(
  'con override de fresha.com el botón dice «Reservar en Fresha»',
  bookingButtonLabel(resolveBookingUrl({}, readBrandOverrides(freshaStorage, 'salamanca'))!),
  'Reservar en Fresha'
);
check('el enlace de una marca no se filtra a otra', readBrandOverrides(linkStorage, 'bilbao').bookingUrl, undefined);
writeBrandOverrides(linkStorage, 'salamanca', { bookingUrl: 'ftp://ejemplo.com/agenda' });
check('un enlace no http(s) no se guarda', readBrandOverrides(linkStorage, 'salamanca').bookingUrl, undefined);
writeBrandOverrides(linkStorage, 'salamanca', { bookingUrl: 'https://www.fresha.com/es/a/ejemplo' });
writeBrandOverrides(linkStorage, 'salamanca', {});
checkTrue('restablecer borra la clave entera', !linkStorage.has(brandOverridesKey('salamanca')));
check(
  'tras restablecer, Salamanca vuelve a no tener enlace (como la demo)',
  resolveBookingUrl(salamanca.config, readBrandOverrides(linkStorage, 'salamanca')),
  null
);

// ===========================================================================
// Tema por barbería (color + ambiente): tokens sobre la estructura
// compartida, override del panel en el MISMO brandOverrides
// ===========================================================================

// Saneado del acento: solo #RRGGBB exacto; todo lo demás se descarta.
check('un #RRGGBB vale', sanitizeAccentColor('#C9A227'), '#C9A227');
check('un #rrggbb se normaliza a mayúsculas', sanitizeAccentColor('#c9a227'), '#C9A227');
check('sin almohadilla no vale', sanitizeAccentColor('C9A227'), null);
check('un #RGB corto no vale', sanitizeAccentColor('#C92'), null);
check('un #RRGGBBAA no vale', sanitizeAccentColor('#C9A227FF'), null);
check('letras fuera de hex no valen', sanitizeAccentColor('#GGGGGG'), null);
check('un nombre de color no vale', sanitizeAccentColor('gold'), null);
check('un rgb() no vale', sanitizeAccentColor('rgb(201,162,39)'), null);
check('un no-string no vale', sanitizeAccentColor(123456), null);

// Lista blanca de ambientes.
check('ambiente de la lista vale', sanitizeAmbience('urbano'), 'urbano');
check('ambiente fuera de la lista se descarta', sanitizeAmbience('neon'), null);
check('ambiente vacío se descarta', sanitizeAmbience(''), null);

// El saneado de tema descarta campo a campo.
check(
  'el tema se sanea campo a campo',
  sanitizeBrandTheme({ accent: '#c0392b', ambience: 'clasico' }),
  { accent: '#C0392B', ambience: 'clasico' }
);
check(
  'un tema todo inválido queda vacío',
  sanitizeBrandTheme({ accent: 'red', ambience: 'fluo' }),
  {}
);
check('un no-objeto no es tema', sanitizeBrandTheme('urbano'), {});

// Sin tema en la configuración ni en el panel → null → la superficie
// se renderiza EXACTAMENTE como siempre (sin variables extra). La
// marca por defecto no define tema a propósito.
check('la marca por defecto no tiene tema', resolveBrandTheme(DEFAULT_BRAND), null);
check('sin tema no hay variables que escribir', brandThemeCssVars(null), null);
check('sin tema no hay texto de estilo', brandThemeStyleText(null), null);
check('sin tema no hay acento efectivo', effectiveAccent(null), null);

// Resolución: la configuración manda sin override; el override gana
// campo a campo (puede cambiar solo el color y heredar el ambiente).
check(
  'la configuración manda si no hay override',
  resolveBrandTheme(salamanca.config),
  { ambience: 'clasico', accent: '#C9A227' }
);
check(
  'el override gana solo en el campo que trae',
  resolveBrandTheme(salamanca.config, { accent: '#2F6690' }),
  { ambience: 'clasico', accent: '#2F6690' }
);
check(
  'el override puede poner tema a una marca sin tema',
  resolveBrandTheme(DEFAULT_BRAND, { ambience: 'minimal' }),
  { ambience: 'minimal' }
);
check(
  'un override inválido no crea tema de la nada',
  resolveBrandTheme(DEFAULT_BRAND, { accent: 'red' as never }),
  null
);

// Acento efectivo: el propio, o el del ambiente si solo hay ambiente.
check('el acento propio manda', effectiveAccent({ accent: '#386641', ambience: 'urbano' }), '#386641');
check(
  'solo ambiente → su acento por defecto',
  effectiveAccent({ ambience: 'urbano' }),
  AMBIENCE_META.urbano.defaultAccent
);

// Variables CSS: el primario y sus derivados salen del acento, y la
// tinta se lee encima (oscura sobre dorados, blanca sobre rojos).
const goldVars = brandThemeCssVars({ accent: '#C9A227', ambience: 'clasico' })!;
check('la variable del primario es el acento', goldVars['--color-primary'], '#C9A227');
check('sobre el oro la tinta es oscura', goldVars['--color-on-primary'], '#2A1F05');
checkTrue(
  'el contenedor es un derivado más oscuro del acento',
  goldVars['--color-primary-container'] !== '#C9A227' &&
    goldVars['--color-primary-container'].startsWith('#')
);
check('el clásico tiñe los titulares de serif', goldVars['--font-headline'], '"Noto Serif", serif');
const redVars = brandThemeCssVars({ accent: '#C0392B', ambience: 'urbano' })!;
check('sobre el rojo la tinta es blanca', redVars['--color-on-primary'], '#FFFFFF');
check('el urbano tiñe los titulares de sans', redVars['--font-headline'], '"Manrope", sans-serif');
checkTrue(
  'el texto de estilo lleva las variables en línea',
  (brandThemeStyleText({ accent: '#C9A227' }) ?? '').includes('--color-primary:#C9A227')
);
checkTrue(
  'la paleta curada son 8 hex válidos',
  ACCENT_PALETTE.length === 8 &&
    ACCENT_PALETTE.every((swatch) => sanitizeAccentColor(swatch.hex) === swatch.hex)
);

// Las marcas demo enseñan la variedad: tres ambientes repartidos y
// la de siempre (seubast) sin tema.
const bySlug = (slug: string) => findBrandPresetBySlug(slug)!;
check('salamanca es clásica', bySlug('salamanca').config.theme?.ambience, 'clasico');
check('malasana es urbana', bySlug('malasana').config.theme?.ambience, 'urbano');
check('chamberi es minimal', bySlug('chamberi').config.theme?.ambience, 'minimal');
check('seubast sigue sin tema', bySlug('seubast').config.theme, undefined);
checkTrue(
  'los tres ambientes están repartidos en las demo',
  ['clasico', 'urbano', 'minimal'].every((ambience) =>
    BRAND_PRESETS.some((preset) => preset.config.theme?.ambience === ambience)
  )
);
// Comparación insensible al orden de claves (el saneado construye
// el objeto en su propio orden; lo que se verifica es la identidad
// de campos y valores).
const stable = (value: unknown): string =>
  JSON.stringify(value, (_key, val: unknown) =>
    val && typeof val === 'object' && !Array.isArray(val)
      ? Object.fromEntries(
          Object.entries(val as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))
        )
      : val
  );
checkTrue(
  'todo tema del registro pasa su propio saneado tal cual',
  BRAND_PRESETS.every(
    (preset) => stable(sanitizeBrandTheme(preset.config.theme)) === stable(preset.config.theme ?? {})
  )
);

// El tema vive en el MISMO override que el enlace: guardar uno
// conserva el otro, y restablecer el tema no toca el enlace.
const themeStorage = memoryStorage();
writeBrandOverrides(themeStorage, 'salamanca', {
  bookingUrl: 'https://www.fresha.com/es/a/ejemplo',
  theme: { ambience: 'urbano', accent: '#2F6690' },
});
const savedTheme = readBrandOverrides(themeStorage, 'salamanca');
checkTrue(
  'el tema se guarda y se relee en el override',
  stable(savedTheme.theme) === stable({ ambience: 'urbano', accent: '#2F6690' }),
  savedTheme.theme
);
check(
  'el enlace convive con el tema en la misma clave',
  savedTheme.bookingUrl,
  'https://www.fresha.com/es/a/ejemplo'
);
check(
  'el tema guardado gana a la configuración de Salamanca',
  resolveBrandTheme(salamanca.config, savedTheme.theme),
  { ambience: 'urbano', accent: '#2F6690' }
);
writeBrandOverrides(themeStorage, 'salamanca', {
  bookingUrl: 'https://www.fresha.com/es/a/ejemplo',
});
check(
  'guardar sin tema (restablecer) conserva el enlace',
  readBrandOverrides(themeStorage, 'salamanca').bookingUrl,
  'https://www.fresha.com/es/a/ejemplo'
);
check(
  'tras restablecer el tema manda la configuración otra vez',
  resolveBrandTheme(salamanca.config, readBrandOverrides(themeStorage, 'salamanca').theme),
  { ambience: 'clasico', accent: '#C9A227' }
);
writeBrandOverrides(themeStorage, 'bilbao', {
  theme: { accent: 'no-es-un-hex', ambience: 'espacial' } as never,
});
check(
  'un tema imposible no se guarda',
  readBrandOverrides(themeStorage, 'bilbao').theme,
  undefined
);

// ===========================================================================
// Cableado (lectura de fuentes)
// ===========================================================================

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = (relative: string) => readFileSync(join(repoRoot, relative), 'utf8');

const appSource = source('src/App.tsx');
checkTrue(
  'App carga el panel PEREZOSO (chunk propio)',
  appSource.includes("import('./components/BarberPanel')")
);
checkTrue('App resuelve la ruta /b/<slug>/panel', appSource.includes('brandPanelMatch'));
checkTrue(
  'el panel NO está en el sitemap (no es página pública)',
  !source('scripts/sitemap-data.ts').includes('panel')
);

const panelSource = source('src/components/BarberPanel.tsx');
checkTrue('el panel lee la cola de la clave compartida', panelSource.includes('readQueue'));
checkTrue('el panel valida con overrides', panelSource.includes('readCatalogOverrides'));
checkTrue('el panel enseña «lo más probado» real', panelSource.includes('readTryOnCounts'));
checkTrue('el panel habla llano: «No lo ofrezco»', panelSource.includes('No lo ofrezco'));
checkTrue('el panel habla llano: «Restablecer catálogo»', panelSource.includes('Restablecer catálogo'));

const stylistSource = source('src/components/AIStylist.tsx');
checkTrue('el espejo aplica los overrides del barbero', stylistSource.includes('applyCatalogOverrides'));
checkTrue('el espejo lee los overrides una vez (hook)', stylistSource.includes('useCatalogOverrides'));
checkTrue(
  'el espejo suma el try-on una vez por generación',
  stylistSource.includes('countedTryOnKeysRef') && stylistSource.includes('recordTryOn(')
);

const modalSource = source('src/components/BookingModal.tsx');
checkTrue('la reserva aplica los overrides del barbero', modalSource.includes('applyCatalogOverrides'));
checkTrue('la reserva construye el WhatsApp enriquecido', modalSource.includes('buildBookingWhatsappMessage'));
checkTrue('la reserva calcula el recordatorio', modalSource.includes('buildMaintenanceReminder'));

const readySource = source('src/components/booking/FreshaReadyStep.tsx');
checkTrue(
  'el paso final envía el mensaje enriquecido al WhatsApp de la marca',
  readySource.includes('buildWhatsappDirectUrl(shopWhatsapp, whatsappMessage)')
);
checkTrue('el paso final enseña el recordatorio', readySource.includes('maintenanceReminder'));
checkTrue(
  'el panel deja poner el enlace de reservas de la barbería',
  panelSource.includes('Tu enlace de reservas') && panelSource.includes('writeBrandOverrides')
);
checkTrue(
  'la reserva resuelve el enlace de la marca efectiva',
  modalSource.includes('resolveBookingUrl') && modalSource.includes('bookingLink')
);
checkTrue(
  'el paso final enseña el botón con la etiqueta del sistema de la barbería',
  readySource.includes('bookingLink') && readySource.includes('bookingLink.label')
);
checkTrue(
  'el modal comercial cuenta la compatibilidad con su sistema de reservas',
  source('src/components/B2BDemoModal.tsx').includes('¿Ya reservas con Fresha, Booksy u otro sistema?')
);

checkTrue(
  'la banda de espera aplica los overrides del barbero',
  source('src/components/WaitQueueBand.tsx').includes('applyCatalogOverrides')
);

// Tema por barbería: panel que lo elige, superficies que lo aplican
// y prerender que lo pinta solo desde la configuración.
checkTrue(
  'el panel deja elegir color y ambiente',
  panelSource.includes('Tu color y tu ambiente') && panelSource.includes('Guardar tema')
);
checkTrue(
  'el panel avisa de que el tema oficial de las fichas lo ajusta el alta',
  panelSource.includes('fichas públicas')
);
checkTrue(
  'la portada de marca aplica el tema a la raíz',
  appSource.includes('useBrandThemeRoot') && appSource.includes('resolveBrandTheme')
);
checkTrue(
  'las fichas pintan su tema de configuración',
  source('src/components/StylePages.tsx').includes('data-ambience') &&
    source('src/components/StylePages.tsx').includes('resolveBrandTheme')
);
checkTrue(
  'el embed aplica el tema de su barbería',
  source('src/components/EmbedStylist.tsx').includes('resolveBrandTheme')
);
checkTrue(
  'el prerender nace con el tema de configuración pintado',
  source('scripts/prerender.ts').includes('brandThemeStyleText')
);
checkTrue(
  'los ambientes tienen sus reglas en el CSS',
  source('src/index.css').includes('[data-ambience="urbano"]') &&
    source('src/index.css').includes('[data-ambience="minimal"]')
);

console.log(failures === 0 ? '\nTODO CORRECTO' : `\n${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
