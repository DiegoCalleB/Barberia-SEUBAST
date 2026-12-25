// Verificación de la pasada de velocidad del try-on (src/lib/tryonCache.ts)
// sin navegador ni red: en Node no hay IndexedDB, así que el módulo usa
// su respaldo en memoria y se ejercita exactamente la misma lógica de
// clave, deduplicación y caché. Ejecutar con:
//
//   npx tsx scripts/verify-tryon.ts
//
// Comprueba: misma clave → una sola llamada a la «fábrica» (Gemini) y
// segundo resultado desde caché; clave distinta → otra llamada;
// force → regenera; un fallo no se cachea y el reintento vuelve a
// llamar; dos peticiones simultáneas a la misma clave comparten UNA
// promesa; y los tiempos quedan registrados por fuente.

import {
  buildTryOnKey,
  requestTryOn,
  getTimingStats,
  resetTryOnStateForTests,
  type TryOnKeyParams,
} from '../src/lib/tryonCache';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) {
    console.log(`  ✔ ${name}`);
  } else {
    failures += 1;
    console.log(`  ✘ ${name} ${detail}`);
  }
}

const baseParams: TryOnKeyParams = {
  image: 'data:image/jpeg;base64,FOTOCLIENTE',
  styleId: 'taper-fade',
  styleName: 'Taper Fade',
  category: 'hair',
  styleInstruction: 'prompt del estilo',
  customInstructions: '',
  perspective: 'front',
  aspectRatio: '3:4',
  growthStage: 'fresh',
};

async function main() {
  console.log('— Claves —');
  check('misma entrada → misma clave', buildTryOnKey(baseParams) === buildTryOnKey({ ...baseParams }));
  check(
    'otra foto → otra clave',
    buildTryOnKey(baseParams) !== buildTryOnKey({ ...baseParams, image: 'data:image/jpeg;base64,OTRAFOTO' })
  );
  check(
    'otro estilo → otra clave',
    buildTryOnKey(baseParams) !== buildTryOnKey({ ...baseParams, styleId: 'mullet' })
  );
  check(
    'otra perspectiva → otra clave',
    buildTryOnKey(baseParams) !== buildTryOnKey({ ...baseParams, perspective: 'side' })
  );
  check(
    'otra etapa de crecimiento → otra clave',
    buildTryOnKey(baseParams) !== buildTryOnKey({ ...baseParams, growthStage: '2weeks' })
  );
  check(
    'otras instrucciones → otra clave',
    buildTryOnKey(baseParams) !== buildTryOnKey({ ...baseParams, customInstructions: 'Degradado alto.' })
  );
  check(
    'con foto de referencia → otra clave',
    buildTryOnKey(baseParams) !== buildTryOnKey({ ...baseParams, referenceImage: 'data:image/jpeg;base64,REF' })
  );

  console.log('— Deduplicación y caché —');
  resetTryOnStateForTests();
  let calls = 0;
  const factory = async () => {
    calls += 1;
    await new Promise(r => setTimeout(r, 30));
    return `data:image/png;base64,LOOK-${calls}`;
  };

  const [a, b] = await Promise.all([
    requestTryOn(baseParams, factory),
    requestTryOn(baseParams, factory),
  ]);
  check('dos peticiones simultáneas → una sola llamada', calls === 1, `(llamadas=${calls})`);
  check('ambas reciben el mismo resultado', a === b && a.endsWith('LOOK-1'));

  const c = await requestTryOn(baseParams, factory);
  check('tercera petición → caché, sin nueva llamada', calls === 1 && c === a, `(llamadas=${calls})`);

  const d = await requestTryOn({ ...baseParams, styleId: 'mullet' }, factory);
  check('clave distinta → segunda llamada', calls === 2 && d.endsWith('LOOK-2'), `(llamadas=${calls})`);

  const e = await requestTryOn(baseParams, factory, { force: true });
  check('force → regenera aunque esté en caché', calls === 3 && e.endsWith('LOOK-3'), `(llamadas=${calls})`);

  const f = await requestTryOn(baseParams, factory);
  check('tras force, la caché guarda el resultado nuevo', calls === 3 && f === e, `(llamadas=${calls})`);

  console.log('— Fallos: no se cachean y se puede reintentar —');
  let failCalls = 0;
  const flakyFactory = async () => {
    failCalls += 1;
    if (failCalls === 1) throw new Error('fallo simulado de Gemini');
    return 'data:image/png;base64,LOOK-OK';
  };
  const failParams = { ...baseParams, styleId: 'estilo-fallido' };
  let threw = false;
  try {
    await requestTryOn(failParams, flakyFactory, { origin: 'pregen' });
  } catch {
    threw = true;
  }
  check('la primera llamada falla y propaga el error', threw && failCalls === 1);
  const retried = await requestTryOn(failParams, flakyFactory);
  check('el reintento vuelve a llamar y acierta', failCalls === 2 && retried.endsWith('LOOK-OK'));
  const afterOk = await requestTryOn(failParams, flakyFactory);
  check('tras el acierto, ya sale de caché', failCalls === 2 && afterOk === retried);

  console.log('— Tiempos registrados —');
  const stats = getTimingStats();
  check('hay tiempos de try-on servidos desde caché', (stats['try-on:cache']?.count || 0) >= 2, JSON.stringify(stats));
  check(
    'hay tiempos de try-on sumándose a una generación en curso',
    (stats['try-on:inflight']?.count || 0) + (stats['try-on:pregen']?.count || 0) >= 1,
    JSON.stringify(stats)
  );

  if (failures > 0) {
    console.log(`\nRESULTADO: ${failures} comprobación(es) FALLARON`);
    process.exit(1);
  }
  console.log('\nRESULTADO: TODO CORRECTO');
}

main().catch(err => {
  console.error('Error inesperado en la verificación:', err);
  process.exit(1);
});
