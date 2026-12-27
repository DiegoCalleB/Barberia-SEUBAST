// Tests unitarios de los handlers de la API (api/_lib/handlers.ts) con
// Gemini SIMULADO: el módulo '@google/genai' se sustituye por un doble
// cuyo generateContent controla el test. Jamás se hace una llamada
// real: la clave del entorno de test es falsa y el cliente es el doble.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { generateContentMock } = vi.hoisted(() => ({
  generateContentMock: vi.fn(),
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent: generateContentMock };
  },
  Type: { OBJECT: 'OBJECT', STRING: 'STRING', ARRAY: 'ARRAY', NUMBER: 'NUMBER' },
}));

import {
  handleAnalyze,
  handleAnalyzeReference,
  handleBookingIntent,
  handleHealth,
  handleTryOn,
} from '../api/_lib/handlers';

const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
const OVERSIZED = 'x'.repeat(4_500_001);

beforeEach(() => {
  generateContentMock.mockReset();
  process.env.GEMINI_API_KEY = 'clave-falsa-solo-para-tests';
  delete process.env.FRESHA_BOOKING_URL;
  delete process.env.VITE_FRESHA_URL;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('handleHealth', () => {
  it('responde 200 con el identificador del servicio', async () => {
    const res = await handleHealth();
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, service: 'barberia-seubast' });
  });
});

describe('handleAnalyze · validación de entrada (sin tocar a Gemini)', () => {
  it('sin foto → 400 «Falta la foto para analizar.»', async () => {
    const res = await handleAnalyze({});
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Falta la foto para analizar.' });
    expect(generateContentMock).not.toHaveBeenCalled();
  });

  it('foto que no es texto → 400', async () => {
    const res = await handleAnalyze({ imageBase64: 12345 });
    expect(res.status).toBe(400);
    expect(generateContentMock).not.toHaveBeenCalled();
  });

  it('foto gigante → 413 con su mensaje, sin llamar al modelo', async () => {
    const res = await handleAnalyze({ imageBase64: OVERSIZED });
    expect(res.status).toBe(413);
    expect(res.body).toEqual({
      error: 'La foto es demasiado grande. Prueba con una foto más ligera.',
    });
    expect(generateContentMock).not.toHaveBeenCalled();
  });
});

describe('handleAnalyze · con Gemini simulado', () => {
  const verdict = {
    faceShape: 'ovalada',
    hairType: 'liso',
    proVerdict: {
      headline: 'Taper limpio',
      whyFaceShape: 'Equilibra',
      whyStyleAndAge: 'Encaja',
      whyMaintenance: 'Fácil',
    },
    recommendations: [{ styleId: 'taper-fade', tag: 'Recomendación Maestra', reason: 'Te sienta' }],
    advice: 'Vuelve en 3 semanas',
  };

  it('camino feliz: 200 y el JSON del modelo tal cual', async () => {
    generateContentMock.mockResolvedValue({ text: JSON.stringify(verdict) });
    const res = await handleAnalyze({ imageBase64: FOTO });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(verdict);
    expect(generateContentMock).toHaveBeenCalledTimes(1);
    expect(generateContentMock.mock.calls[0][0].model).toBe('gemini-4-hydrogen');
  });

  it('si el primer modelo falla, prueba el segundo y acierta', async () => {
    generateContentMock
      .mockRejectedValueOnce(new Error('modelo no disponible'))
      .mockResolvedValueOnce({ text: JSON.stringify(verdict) });
    const res = await handleAnalyze({ imageBase64: FOTO });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(verdict);
    expect(generateContentMock).toHaveBeenCalledTimes(2);
    expect(generateContentMock.mock.calls[1][0].model).toBe('gemini-3.5-flash');
  });

  it('si fallan los dos modelos → 500 humano, sin filtrar el error interno', async () => {
    generateContentMock.mockRejectedValue(new Error('detalle interno que no debe salir'));
    const res = await handleAnalyze({ imageBase64: FOTO });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: 'No se ha podido analizar la foto. Inténtalo de nuevo en unos segundos.',
    });
    expect(JSON.stringify(res.body)).not.toContain('detalle interno');
  });

  it('respuesta del modelo que no es JSON → 500 humano', async () => {
    generateContentMock.mockResolvedValue({ text: 'esto no es json' });
    const res = await handleAnalyze({ imageBase64: FOTO });
    expect(res.status).toBe(500);
    expect((res.body as { error: string }).error).toContain('No se ha podido analizar');
  });
});

describe('handleAnalyzeReference · validación y camino feliz simulado', () => {
  it('sin foto de referencia → 400 con su mensaje', async () => {
    const res = await handleAnalyzeReference({});
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Falta la foto de referencia para analizar.' });
    expect(generateContentMock).not.toHaveBeenCalled();
  });

  it('referencia gigante → 413 sin llamar al modelo', async () => {
    const res = await handleAnalyzeReference({ referenceImageBase64: OVERSIZED });
    expect(res.status).toBe(413);
    expect(generateContentMock).not.toHaveBeenCalled();
  });

  it('camino feliz: 200 con la receta parseada', async () => {
    const recipe = {
      styleName: 'Taper con Textura',
      category: 'hair',
      summary: 'Degradado bajo con textura arriba',
      aiPrompt: 'low taper fade with textured top',
      recommendedProductId: 'cera-mate',
      barberRecipe: {
        clipperGuard: '1 a 2',
        scissorWork: '5 cm',
        contours: 'Limpios',
        maintenanceDays: 'Cada 15–20 días',
      },
    };
    generateContentMock.mockResolvedValue({ text: JSON.stringify(recipe) });
    const res = await handleAnalyzeReference({ referenceImageBase64: FOTO });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(recipe);
  });
});

describe('handleTryOn · validación de entrada (sin tocar a Gemini)', () => {
  it('sin foto → 400 con su mensaje', async () => {
    const res = await handleTryOn({ styleName: 'Taper' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: 'Faltan la foto y el nombre del estilo para generar la vista previa.',
    });
    expect(generateContentMock).not.toHaveBeenCalled();
  });

  it('sin nombre de estilo → 400', async () => {
    const res = await handleTryOn({ imageBase64: FOTO });
    expect(res.status).toBe(400);
    expect(generateContentMock).not.toHaveBeenCalled();
  });

  it('foto gigante → 413; foto de referencia gigante → 413', async () => {
    const big = await handleTryOn({ imageBase64: OVERSIZED, styleName: 'Taper' });
    expect(big.status).toBe(413);
    const bigRef = await handleTryOn({
      imageBase64: FOTO,
      styleName: 'Taper',
      referenceImageBase64: OVERSIZED,
    });
    expect(bigRef.status).toBe(413);
    expect(generateContentMock).not.toHaveBeenCalled();
  });
});

describe('handleTryOn · con Gemini simulado', () => {
  const imageResponse = {
    candidates: [
      {
        finishReason: 'STOP',
        content: { parts: [{ inlineData: { data: 'AAAA', mimeType: 'image/png' } }] },
      },
    ],
  };

  it('camino feliz: 200 con el data URL de la imagen generada', async () => {
    generateContentMock.mockResolvedValue(imageResponse);
    const res = await handleTryOn({ imageBase64: FOTO, styleName: 'Taper Fade' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ imageUrl: 'data:image/png;base64,AAAA' });
    expect(generateContentMock.mock.calls[0][0].model).toBe('gemini-2.5-flash-image');
  });

  it('un aspectRatio fuera de la lista blanca cae a 3:4; uno válido se respeta', async () => {
    generateContentMock.mockResolvedValue(imageResponse);
    await handleTryOn({ imageBase64: FOTO, styleName: 'Taper', aspectRatio: '7:5' });
    expect(generateContentMock.mock.calls[0][0].config.imageConfig.aspectRatio).toBe('3:4');
    generateContentMock.mockClear();
    await handleTryOn({ imageBase64: FOTO, styleName: 'Taper', aspectRatio: '16:9' });
    expect(generateContentMock.mock.calls[0][0].config.imageConfig.aspectRatio).toBe('16:9');
  });

  it('si el primer intento (con config) lanza, el reintento simple puede acertar', async () => {
    generateContentMock
      .mockRejectedValueOnce(new Error('config rechazada'))
      .mockResolvedValueOnce(imageResponse);
    const res = await handleTryOn({ imageBase64: FOTO, styleName: 'Taper' });
    expect(res.status).toBe(200);
    expect(generateContentMock).toHaveBeenCalledTimes(2);
  });

  it('bloqueo de seguridad del modelo → 422 con el mensaje de seguridad', async () => {
    generateContentMock.mockResolvedValue({
      candidates: [{ finishReason: 'SAFETY', content: { parts: [] } }],
    });
    const res = await handleTryOn({ imageBase64: FOTO, styleName: 'Taper' });
    expect(res.status).toBe(422);
    expect((res.body as { error: string }).error).toContain('políticas de seguridad');
  });

  it('sin imagen y sin motivo → 422 genérico de vista previa', async () => {
    generateContentMock.mockResolvedValue({
      candidates: [{ content: { parts: [] } }],
    });
    const res = await handleTryOn({ imageBase64: FOTO, styleName: 'Taper' });
    expect(res.status).toBe(422);
    expect((res.body as { error: string }).error).toContain('No se pudo generar la vista previa');
  });

  it('si el reintento también lanza → 500 humano, sin filtrar el error interno', async () => {
    generateContentMock.mockRejectedValue(new Error('detalle interno que no debe salir'));
    const res = await handleTryOn({ imageBase64: FOTO, styleName: 'Taper' });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: 'No se ha podido generar la vista previa. Inténtalo de nuevo en unos segundos.',
    });
    expect(JSON.stringify(res.body)).not.toContain('detalle interno');
  });
});

describe('handleBookingIntent · sin Gemini, lógica pura', () => {
  it('sin datos: 200, URL por defecto de Fresha y código SB-…', async () => {
    const res = await handleBookingIntent({});
    expect(res.status).toBe(200);
    const body = res.body as { ok: boolean; freshaUrl: string; bookingSummary: string; referenceCode: string };
    expect(body.ok).toBe(true);
    expect(body.freshaUrl).toBe('https://www.fresha.com/es');
    expect(body.bookingSummary).toContain('Servicio de Barbería');
    expect(body.referenceCode).toMatch(/^SB-[A-Z0-9]{5}$/);
    expect(generateContentMock).not.toHaveBeenCalled();
  });

  it('compone el resumen con estilo, extras, barbero, horario y precio', async () => {
    const res = await handleBookingIntent({
      clientName: 'Cliente Demo',
      serviceName: 'Corte + Barba',
      styleName: 'Taper Fade',
      selectedExtras: ['Diseño de cejas'],
      barberName: 'Barbero Demo',
      dateFormatted: 'lunes 29',
      timeSlot: '10:30',
      estimatedPrice: 25,
      customFreshaUrl: 'https://www.fresha.com/es/a/mi-barberia',
    });
    const body = res.body as { freshaUrl: string; bookingSummary: string };
    expect(body.freshaUrl).toBe('https://www.fresha.com/es/a/mi-barberia');
    expect(body.bookingSummary).toContain('Estilo: Taper Fade');
    expect(body.bookingSummary).toContain('Extras: Diseño de cejas');
    expect(body.bookingSummary).toContain('Horario solicitado: lunes 29 a las 10:30');
    expect(body.bookingSummary).toContain('Total estimado: €25');
  });

  it('extras que no son una lista se ignoran sin romper', async () => {
    const res = await handleBookingIntent({ selectedExtras: 'no-es-lista' });
    expect(res.status).toBe(200);
    expect((res.body as { bookingSummary: string }).bookingSummary).not.toContain('Extras:');
  });
});
