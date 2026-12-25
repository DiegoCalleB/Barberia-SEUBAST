// Verificación de las funciones serverless de Vercel (api/**) sin
// desplegar: importa los handlers por defecto de cada función y los
// ejecuta con req/res simulados. Ejecutar con:
//
//   npx tsx scripts/verify-api.ts
//
// Comprueba que la API responde SIEMPRE en JSON (nunca HTML), que las
// validaciones devuelven 400 en español, que un fallo de Gemini se
// traduce en un 500 genérico sin filtrar el error interno, que el rate
// limit salta a la petición 21 y que booking-intent responde 200.

import healthHandler from '../api/health';
import analyzeHandler from '../api/stylist/analyze';
import analyzeReferenceHandler from '../api/stylist/analyze-reference';
import tryOnHandler from '../api/stylist/try-on';
import bookingIntentHandler from '../api/fresha/booking-intent';

class MockRes {
  statusCode = 0;
  body: any = undefined;
  headers: Record<string, string> = {};
  status(code: number) {
    this.statusCode = code;
    return this;
  }
  json(body: unknown) {
    this.body = body;
    return this;
  }
  setHeader(name: string, value: string) {
    this.headers[name] = value;
    return this;
  }
}

function mockReq(body: unknown, ip: string, method = 'POST') {
  return {
    method,
    body,
    headers: { 'x-forwarded-for': ip },
    socket: { remoteAddress: ip },
  } as any;
}

let failures = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) {
    console.log(`  OK  ${name}`);
  } else {
    failures += 1;
    console.log(`  FAIL ${name}${detail !== undefined ? ` -> ${JSON.stringify(detail)}` : ''}`);
  }
}

// Foto JPEG 1x1 válida en base64 (para llegar hasta la llamada a Gemini).
const TINY_JPEG =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AvwH/2Q==';

async function main() {
  // Timeout corto para que la prueba con clave dummy no se eternice.
  process.env.GEMINI_TIMEOUT_MS = '10000';

  console.log('health:');
  {
    const res = new MockRes();
    await healthHandler(mockReq(undefined, '10.1.0.1', 'GET'), res as any);
    check('GET /api/health -> 200', res.statusCode === 200, res.statusCode);
    check('cuerpo JSON {ok:true}', res.body?.ok === true && res.body?.service === 'barberia-seubast', res.body);
  }

  console.log('validaciones 400 (JSON, en español, nunca HTML):');
  {
    const res = new MockRes();
    await analyzeHandler(mockReq({}, '10.1.0.2'), res as any);
    check('analyze sin foto -> 400', res.statusCode === 400, res.statusCode);
    check('mensaje: Falta la foto', res.body?.error === 'Falta la foto para analizar.', res.body);
  }
  {
    const res = new MockRes();
    await analyzeReferenceHandler(mockReq({}, '10.1.0.3'), res as any);
    check('analyze-reference sin foto -> 400', res.statusCode === 400, res.statusCode);
    check('mensaje en español', typeof res.body?.error === 'string' && res.body.error.includes('Falta la foto de referencia'), res.body);
  }
  {
    const res = new MockRes();
    await tryOnHandler(mockReq({ imageBase64: TINY_JPEG }, '10.1.0.4'), res as any);
    check('try-on sin styleName -> 400', res.statusCode === 400, res.statusCode);
  }

  console.log('foto demasiado grande -> 413 sin llamar a Gemini:');
  {
    const res = new MockRes();
    const huge = 'data:image/jpeg;base64,' + 'A'.repeat(4_600_000);
    await analyzeHandler(mockReq({ imageBase64: huge }, '10.1.0.5'), res as any);
    check('analyze con foto de 4,6M chars -> 413', res.statusCode === 413, res.statusCode);
    check('mensaje claro', typeof res.body?.error === 'string' && res.body.error.includes('demasiado grande'), res.body);
  }

  console.log('fallo de Gemini -> 500 genérico en español (sin filtrar el error interno):');
  {
    process.env.GEMINI_API_KEY = 'clave-dummy-invalida-para-la-prueba';
    const res = new MockRes();
    await analyzeHandler(mockReq({ imageBase64: TINY_JPEG }, '10.1.0.6'), res as any);
    check('analyze con clave dummy -> 500', res.statusCode === 500, res.statusCode);
    check(
      'mensaje genérico exacto',
      res.body?.error === 'No se ha podido analizar la foto. Inténtalo de nuevo en unos segundos.',
      res.body
    );
    const raw = JSON.stringify(res.body || {});
    check('no filtra detalle interno (API_KEY/Unexpected/Token)', !/api[_ ]?key|unexpected|token/i.test(raw), raw);
    delete process.env.GEMINI_API_KEY;
  }

  console.log('booking-intent:');
  {
    const res = new MockRes();
    await bookingIntentHandler(
      mockReq(
        {
          clientName: 'Cliente Prueba',
          clientPhone: '+34 600 000 000',
          serviceName: 'Corte + Barba',
          styleName: 'Low Taper Fade',
          barberName: 'Seubas',
          dateFormatted: 'viernes, 26 de diciembre',
          timeSlot: '11:30',
          estimatedPrice: 27,
        },
        '10.1.0.7'
      ),
      res as any
    );
    check('booking-intent válido -> 200', res.statusCode === 200, res.statusCode);
    check('ok:true y código SB-', res.body?.ok === true && /^SB-/.test(res.body?.referenceCode || ''), res.body);
    check('freshaUrl presente', typeof res.body?.freshaUrl === 'string' && res.body.freshaUrl.length > 0, res.body);
  }

  console.log('rate limit (misma IP, cuerpos inválidos para no llamar a Gemini):');
  {
    const ip = '10.1.0.99';
    let lastStatus = 0;
    let lastRetryAfter: string | undefined;
    for (let i = 0; i < 21; i++) {
      const res = new MockRes();
      await analyzeHandler(mockReq({}, ip), res as any);
      lastStatus = res.statusCode;
      lastRetryAfter = res.headers['Retry-After'];
      if (i < 20 && res.statusCode !== 400) {
        check(`petición ${i + 1} debería ser 400`, false, res.statusCode);
      }
    }
    check('petición 21 -> 429', lastStatus === 429, lastStatus);
    check('cabecera Retry-After presente', Boolean(lastRetryAfter), lastRetryAfter);
  }

  console.log(failures === 0 ? '\nTODO CORRECTO' : `\n${failures} FALLOS`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('Error ejecutando la verificación:', err);
  process.exit(1);
});
