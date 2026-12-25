// Verificación de la ronda de pulido de demo (comparador antes/después
// y descargar/compartir el look) sin navegador: se ejercita la lógica
// pura que mueve la cortina (src/lib/beforeAfter.ts) y el nombre de
// archivo del look (src/lib/shareLook.ts). Ejecutar con:
//
//   npx tsx scripts/verify-pulido.ts
//
// Lo que NO se puede probar en Node y queda verificado por revisión de
// código (decirlo así en la PR): el arrastre real con pointer events en
// un navegador, la conversión a JPEG en canvas y la Web Share API.

import {
  sliderPercentFromClientX,
  sliderPercentFromStep,
  SLIDER_INITIAL_PERCENT
} from '../src/lib/beforeAfter';
import { lookFileName, slugifyStyleName } from '../src/lib/shareLook';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) {
    console.log(`  ✔ ${name}`);
  } else {
    failures += 1;
    console.log(`  ✘ ${name} ${detail}`);
  }
}

console.log('Comparador antes/después (posición de la cortina):');
check('centro del contenedor → 50 %', sliderPercentFromClientX(200, 100, 200) === 50);
check('posición inicial es 50', SLIDER_INITIAL_PERCENT === 50);
check(
  'cuarto izquierdo → 25 %',
  sliderPercentFromClientX(150, 100, 200) === 25
);
check(
  'borde izquierdo se limita al 2 %',
  sliderPercentFromClientX(100, 100, 200) === 2
);
check(
  'fuera por la izquierda se limita al 2 %',
  sliderPercentFromClientX(-50, 100, 200) === 2
);
check(
  'borde derecho se limita al 98 %',
  sliderPercentFromClientX(300, 100, 200) === 98
);
check(
  'fuera por la derecha se limita al 98 %',
  sliderPercentFromClientX(999, 100, 200) === 98
);
check(
  'ancho cero no rompe: devuelve la posición inicial',
  sliderPercentFromClientX(10, 0, 0) === SLIDER_INITIAL_PERCENT
);
check('paso de teclado a la derecha suma', sliderPercentFromStep(50, 4) === 54);
check('paso de teclado a la izquierda resta', sliderPercentFromStep(50, -4) === 46);
check('paso de teclado respeta el máximo', sliderPercentFromStep(97, 4) === 98);
check('paso de teclado respeta el mínimo', sliderPercentFromStep(3, -4) === 2);

console.log('Descargar/compartir el look (nombre de archivo):');
check(
  'nombre simple',
  lookFileName('Taper Fade') === 'look-taper-fade.jpg',
  lookFileName('Taper Fade')
);
check(
  'acentos y eñes se normalizan',
  lookFileName('Barba 3 Días «El Madrileño»') === 'look-barba-3-dias-el-madrileno.jpg',
  lookFileName('Barba 3 Días «El Madrileño»')
);
check(
  'símbolos fuera y sin guiones colgantes',
  slugifyStyleName('  Crop!! Urbano  ') === 'crop-urbano',
  slugifyStyleName('  Crop!! Urbano  ')
);
check(
  'nombre vacío cae a personalizado',
  lookFileName('') === 'look-personalizado.jpg',
  lookFileName('')
);

console.log(failures === 0 ? '\nTODO CORRECTO' : `\n${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
