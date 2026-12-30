// Verificación de la cabecera en móvil (pulido 26 dic): la fila de la
// Navbar (home global y home de marca /b/:slug) desbordaba a 360-390px
// — el bloque de marca era shrink-0 con el nombre capado a 170px y los
// dos botones también shrink-0, así que la fila pedía ~460px y el
// botón «Reservar» salía cortado por el borde derecho.
//
// Sin navegador no se puede medir el layout real; lo que SÍ se puede
// afirmar por el código (y es lo que garantiza el no-desbordamiento)
// es la cadena flex: el ÚNICO elemento flexible de la fila es el
// bloque de marca (min-w-0 + truncate en el nombre), y todo lo demás
// es rígido (shrink-0 / flex-none), así que la fila nunca puede pedir
// más que el viewport: lo que sobra lo absorbe el nombre reduciéndose
// (tamaño y tracking menores en móvil) y, como último remedio, con
// elipsis. Este script fija esas invariantes sobre las fuentes, y de
// paso que las demás cabeceras (PageShell de fichas e índices, la de
// /para-barberias y la del embed) conservan sus propias guardas
// (min-w-0 + truncate, y flex-wrap donde hay nav a la derecha).
//
// Segunda pasada (30 dic, demo incrustada en el portfolio): a ~400px
// de ancho útil el nombre entraba con cero holgura y el navegador
// móvil lo truncaba («SALAMANCA C…», «RESERVA»); el nombre baja a
// text-sm / tracking 0.07em en móvil y la fila respira menos (px-3,
// gap-1.5, botones más compactos). La medición real en Chromium a
// 360/400/443px (cabecera, subtítulo del espejo y pestañas del
// panel) acompaña a la PR que introdujo estos valores.
//
// Ejecutar con: npx tsx scripts/verify-cabecera.ts

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) {
    console.log(`  ✔ ${name}`);
  } else {
    failures += 1;
    console.log(`  ✘ ${name} ${detail}`);
  }
}

const navbar = read('src/components/Navbar.tsx');

console.log('Navbar — la marca es el único elemento flexible de la fila:');
const anchorMatch = navbar.match(/<a href="#ai-stylist" className="([^"]*)"/);
check('el enlace de marca existe', !!anchorMatch);
const anchorCls = anchorMatch?.[1] ?? '';
check('el enlace de marca lleva min-w-0', anchorCls.includes('min-w-0'), anchorCls);
check(
  'el enlace de marca NO es shrink-0 (puede ceder espacio)',
  !anchorCls.includes('shrink-0'),
  anchorCls
);

console.log('Navbar — el nombre se reduce antes de recurrir a la elipsis:');
const nameMatch = navbar.match(/<span className="([^"]*uppercase[^"]*)">/);
check('el span del nombre existe', !!nameMatch);
const nameCls = nameMatch?.[1] ?? '';
check('el nombre lleva truncate + min-w-0', nameCls.includes('truncate') && nameCls.includes('min-w-0'), nameCls);
check(
  'el nombre ya NO está capado a 170px en móvil',
  !nameCls.includes('max-w-[170px]'),
  nameCls
);
check(
  'el nombre reduce tamaño en móvil (text-sm) y lo recupera en sm (sm:text-xl)',
  nameCls.includes('text-sm') && nameCls.includes('sm:text-xl'),
  nameCls
);
check(
  'el nombre reduce tracking en móvil y lo recupera en sm',
  nameCls.includes('tracking-[0.07em]') && nameCls.includes('sm:tracking-[0.2em]'),
  nameCls
);
check(
  'el tope de escritorio del nombre se mantiene (sm:max-w-[260px])',
  nameCls.includes('sm:max-w-[260px]'),
  nameCls
);

console.log('Navbar — los botones van siempre enteros:');
const buttonsMatch = navbar.match(/<div className="(flex items-center gap-2[^"]*)">/);
check('el contenedor de botones es shrink-0', !!buttonsMatch && buttonsMatch[1].includes('shrink-0'), buttonsMatch?.[1] ?? '');
const reservarIdx = navbar.indexOf('>Reservar<');
const reservarBtn = reservarIdx >= 0 ? navbar.slice(Math.max(0, reservarIdx - 600), reservarIdx) : '';
check(
  'el botón «Reservar» es shrink-0 y flex-none',
  reservarBtn.includes('shrink-0') && reservarBtn.includes('flex-none')
);
check(
  'el botón QR acorta su etiqueta en móvil (QR) y la completa en sm',
  navbar.includes('sm:hidden">QR<') && navbar.includes('hidden sm:inline">Mi Barbería · QR<')
);
check(
  'el diseño de escritorio no cambia (nav con md:px-10, Reservar con sm:px-5)',
  navbar.includes('md:px-10') && reservarBtn.includes('sm:px-5')
);

console.log('Otras cabeceras — sus guardas anti-desbordamiento siguen:');
const stylePages = read('src/components/StylePages.tsx');
check(
  'PageShell (fichas e índices): título con min-w-0 + truncate y fila flex-wrap',
  stylePages.includes('flex flex-wrap items-center justify-between') &&
    stylePages.includes('serif-display text-xl leading-tight text-on-surface truncate')
);
const forBarbershops = read('src/components/ForBarbershopsPage.tsx');
check(
  'Landing /para-barberias: misma cáscara con flex-wrap y truncate',
  forBarbershops.includes('flex flex-wrap items-center justify-between') &&
    forBarbershops.includes('truncate')
);
const embed = read('src/components/EmbedStylist.tsx');
check(
  'Embed: nombre con min-w-0 + truncate',
  embed.includes('<div className="min-w-0">') && embed.includes('text-on-surface truncate')
);

if (failures > 0) {
  console.log(`\nverify-cabecera: ${failures} FALLO(S)`);
  process.exit(1);
}
console.log('\nverify-cabecera: TODO CORRECTO');
