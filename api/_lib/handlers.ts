import { GoogleGenAI, Type } from '@google/genai';

// Lógica de la API del estilista, compartida entre el servidor Express
// (server.ts, para local/Railway) y las funciones serverless de Vercel
// (api/**). Cada handler recibe el cuerpo ya parseado y devuelve
// { status, body } sin tocar req/res: así la misma lógica sirve en los
// dos entornos y se puede probar con peticiones simuladas.
//
// Los errores internos se registran con console.error en el servidor y
// al cliente solo le llegan mensajes en español, accionables y sin
// detalle técnico (nada de error.message crudos de Gemini).

export interface ApiResult {
  status: number;
  body: unknown;
}

function getGenAIClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not configured on the server.');
  }
  // Timeout máximo para cada llamada a Gemini (ms), configurable por entorno.
  const timeoutMs = Number(process.env.GEMINI_TIMEOUT_MS) || 60_000;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: timeoutMs,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Tamaño máximo de una foto recibida (longitud del data URL en base64).
// Las funciones de Vercel rechazan cuerpos de ~4,5 MB antes de ejecutar
// el código, así que una foto mayor que esto nunca funcionaría allí; en
// Express es el mismo freno que el límite de payload de la ruta, pero
// con un mensaje claro en vez de un corte genérico. El cliente ya
// comprime muy por debajo (retrato normalizado a 960x1280 JPEG y foto
// de referencia recomprimida), así que esto solo salta con clientes
// que no comprimen.
const MAX_IMAGE_DATA_URL_CHARS = 4_500_000;

function imageSizeError(value: unknown): ApiResult | null {
  if (typeof value === 'string' && value.length > MAX_IMAGE_DATA_URL_CHARS) {
    return {
      status: 413,
      body: { error: 'La foto es demasiado grande. Prueba con una foto más ligera.' },
    };
  }
  return null;
}

// GET /api/health — comprobación de vida para el despliegue.
export function handleHealth(): ApiResult {
  return { status: 200, body: { ok: true, service: 'barberia-seubast' } };
}


// POST /api/stylist/analyze — Motor de Visagismo & Veredicto Barbero Pro
export async function handleAnalyze(body: any): Promise<ApiResult> {
  try {
    const {
      imageBase64,
      category = 'both',
      ageGroup = 'auto',
      styleVibe = 'auto',
      maintenanceLevel = 'medio'
    } = body;

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return { status: 400, body: { error: 'Falta la foto para analizar.' } };
    }

    const sizeError = imageSizeError(imageBase64);
    if (sizeError) return sizeError;

    const ai = getGenAIClient();

    const profileContext = `
PERFIL DEL CLIENTE:
- Franja de edad indicada: ${ageGroup === 'auto' ? 'Estímala visualmente en una de estas franjas: 16–25, 26–39, 40–54, 55+' : `${ageGroup} años`}
- Estilo personal deseado: ${styleVibe === 'auto' ? 'El que mejor potencie su imagen natural' : styleVibe}
- Mantenimiento diario deseado: ${maintenanceLevel} (bajo = <2 min, medio = 5 min, alto = peinado elaborado)
`;

    const catalogHair = `
CATÁLOGO EXACTO DE CABELLO TOP MADRID (usa solo estos IDs):
- taper-fade: Low Taper Fade (#1 más pedido en Madrid, degradado limpio solo en patillas y nuca, 16-54 años)
- fade: Low / Mid Fade Clásico (el degradado madrileño por excelencia en laterales y nuca, 16-54 años)
- crop: French Crop / César (flequillo corto texturizado mate, ideal para disimular entradas y mantenimiento rápido, 16-54 años)
- drop-fade: Drop Fade + Textura (degradado con caída curva detrás de la oreja y textura rizada/esponjada arriba, 16-39 años)
- side-part: Ejecutivo / Raya Lateral (top Barrio de Salamanca y Chamberí, pulido y profesional, 26-55+ años)
- mullet: Modern Mullet / Shaggy (estrella urbana en Malasaña y Centro, textura frontal y caída larga en nuca, 16-39 años)
- burst-fade: Burst Fade / Mohicano Corto (degradado semicircular alrededor de la oreja con franja central ancha, 16-39 años)
- classic: Clásico Español a Tijera (estilo Old Money Madrid 100% tijera sin rapados, 26-55+ años)
- quiff: Tupé Texturizado / Quiff (volumen frontal despeinado mate que alarga rostros redondos/cuadrados, 16-54 años)
- buzz: Buzz Cut + Skin Fade (rapado minimalista con degradado limpio, mantenimiento cero, todas las edades)
- textured-fringe: Flequillo Largo en Capas (cabello medio a tijera con flequillo en diagonal, 16-39 años)
- pompadour: Pompadour / Tupé Clásico (volumen clásico estructurado con degradado lateral, 26-54 años)
- slick-back: Undercut / Slick Back (peinado hacia atrás pulido para eventos y ejecutivos, 26-55+ años)
- flow: Media Melena / Flow Capas (media melena natural en capas largas detrás de las orejas, 16-54 años)
`;

    const catalogBeard = `
CATÁLOGO EXACTO DE BARBA TOP MADRID (usa solo estos IDs):
- beard-short: Barba 3 Días «El Madrileño» (#1 en Madrid, sombreado 3-4mm perfilado a navaja, marca mandíbula, todas las edades)
- beard-boxed: Barba Corta Degradada / Boxed (tupida 8-10mm, patilla degradada y geometría limpia, 16-54 años)
- beard-chevron: Beardstache (Bigote Chevron + Sombra de 2 días, tendencia top en Malasaña y Chamberí, 16-54 años)
- beard-corporate: Barba Media / Ejecutiva (llena 12-18mm y formal, top Salamanca, 26-55+ años)
- beard-vandyke: Van Dyke Moderno / Degradado (bigote y mentón marcados con mejillas rebajadas para afilar rostro, 26-54 años)
- beard-clean-shave: Sin Barba / Afeitado Clásico (rostro despejado a toalla caliente, rejuvenecedor, todas las edades)
- beard-goatee: Perilla / Candado Ejecutivo (enmarca mentón y bigote con mejillas limpias, 26-55+ años)
- beard-balbo: Barba Ancla / Balbo (sin patillas, ideal si hay poca densidad en mejillas, 26-54 años)
- beard-viking: Barba Larga / Esculpida (robusta y cuadrada a tijera con patilla degradada, 26-54 años)
`;

    const formatRule =
      category === 'hair'
        ? `Devuelve exactamente 3 recomendaciones usando SOLO IDs del catálogo de CABELLO.`
        : category === 'beard'
          ? `Devuelve exactamente 3 recomendaciones usando SOLO IDs del catálogo de BARBA.`
          : `Devuelve exactamente 3 combinaciones usando el formato EXACTO 'hairId+beardId' (por ejemplo: 'taper-fade+beard-short', 'side-part+beard-boxed' o 'crop+beard-chevron').`;

    const prompt = `
Eres el Maestro Barbero Pro y Visagista Jefe en Madrid (especialista en tendencias de Salamanca, Chamberí, Malasaña y barbería clásica española).
Analiza la foto del cliente y su perfil para dar el veredicto más certero, BREVE y CONCISO posible.

${profileContext}
${catalogHair}
${catalogBeard}

REGLAS DE ORO DE BREVEDAD Y CALIDAD:
1. SÉ DIRECTO, CONCISO Y PROFESIONAL. Nada de rodeos ni párrafos largos.
2. Ten muy en cuenta la franja de edad, la forma del rostro (ovalada, cuadrada, redonda, diamante, alargada, triangular), la línea frontal/entradas, el grosor del cabello y la densidad de barba.
3. En "proVerdict":
 - "headline": 1 sola frase potente (máx. 14 palabras) resumiendo el look ganador y el efecto principal que logra.
 - "whyFaceShape": 1 frase breve (máx. 20 palabras) explicando por qué ese corte y/o barba equilibra su forma de cara.
 - "whyStyleAndAge": 1 frase breve (máx. 20 palabras) explicando por qué encaja con su edad y estilo personal.
 - "whyMaintenance": 1 frase breve (máx. 18 palabras) sobre facilidad diaria y producto clave.
4. En "recommendations":
 - ${formatRule}
 - Orden exacto de etiquetas ("tag"):
   1º: "Recomendación Maestra" (la opción #1 absoluta para él)
   2º: "Alternativa Clásica" (opción más sobria/conservadora)
   3º: "Opción Tendencia" (opción más actual/atrevida acorde a su edad)
 - Cada "reason" debe tener MÁXIMO 15 palabras, explicando el beneficio directo.
5. En "recommendedExtras": sugiere de 0 a 2 IDs reales de extras de barbería SOLO si le aportan valor visible a su caso: ['eyebrow-sculpt', 'gray-camouflage-hair', 'gray-camouflage-beard', 'black-mask', 'facial-wax', 'spa-wash'].
6. En "barberTechnicalTip": 1 frase técnica directa para el barbero en el sillón (sienes, coronilla, altura del degradado o línea de mejilla).

Responde ÚNICAMENTE en JSON válido siguiendo el esquema proporcionado.
`;

    const base64Data = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
    const mimeType = imageBase64.match(/^data:(image\/[a-zA-Z0-9.\-]+);base64,/)?.[1] || 'image/jpeg';

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        faceShape: { type: Type.STRING },
        hairType: { type: Type.STRING },
        hairThickness: { type: Type.STRING },
        stylingProduct: { type: Type.STRING },
        beardDensity: { type: Type.STRING },
        estimatedAgeRange: { type: Type.STRING },
        barberTechnicalTip: { type: Type.STRING },
        proVerdict: {
          type: Type.OBJECT,
          properties: {
            headline: { type: Type.STRING },
            whyFaceShape: { type: Type.STRING },
            whyStyleAndAge: { type: Type.STRING },
            whyMaintenance: { type: Type.STRING }
          },
          required: ['headline', 'whyFaceShape', 'whyStyleAndAge', 'whyMaintenance']
        },
        recommendedExtras: {
          type: Type.ARRAY,
          items: { type: Type.STRING }
        },
        recommendations: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              styleId: { type: Type.STRING },
              tag: { type: Type.STRING },
              reason: { type: Type.STRING }
            },
            required: ['styleId', 'tag', 'reason']
          }
        },
        advice: { type: Type.STRING }
      },
      required: ['faceShape', 'hairType', 'proVerdict', 'recommendations', 'advice']
    };

    const modelsToTry = ['gemini-4-hydrogen', 'gemini-3.5-flash'];
    let responseText: string | undefined;
    let lastError: any;

    for (const modelName of modelsToTry) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: [
            {
              parts: [
                { inlineData: { data: base64Data, mimeType } },
                { text: prompt }
              ]
            }
          ],
          config: {
            responseMimeType: 'application/json',
            responseSchema
          }
        });
        responseText = response.text;
        if (responseText) break;
      } catch (err) {
        lastError = err;
      }
    }

    if (!responseText) {
      throw lastError || new Error('No se recibió respuesta del motor de visagismo.');
    }

    const parsed = JSON.parse(responseText);
    return { status: 200, body: parsed };
  } catch (error: any) {
    console.error('[api] stylist/analyze error:', error);
    return { status: 500, body: { error: 'No se ha podido analizar la foto. Inténtalo de nuevo en unos segundos.' } };
  }
}

// POST /api/stylist/analyze-reference — Receta técnica desde una foto de referencia
export async function handleAnalyzeReference(body: any): Promise<ApiResult> {
  try {
    const { referenceImageBase64 } = body;
    if (!referenceImageBase64 || typeof referenceImageBase64 !== 'string') {
      return { status: 400, body: { error: 'Falta la foto de referencia para analizar.' } };
    }

    const sizeError = imageSizeError(referenceImageBase64);
    if (sizeError) return sizeError;

    const ai = getGenAIClient();
    const base64Data = referenceImageBase64.includes(',')
      ? referenceImageBase64.split(',')[1]
      : referenceImageBase64;
    const mimeType =
      referenceImageBase64.match(/^data:(image\/[a-zA-Z0-9.\-]+);base64,/)?.[1] || 'image/jpeg';

    const prompt = `
Eres el Maestro Barbero Jefe de SEUBAST. El cliente ha traído esta FOTO DE REFERENCIA de un corte de pelo y/o barba que quiere probarse.
Analiza el estilo de cabello y/o barba que aparece en la imagen y devuelve:
1. "styleName": Nombre comercial corto y atractivo en español (ej. "Low Taper con Textura Spiky", "Mullet Moderno & Barba 3 Días").
2. "category": 'hair' si destaca solo el corte de pelo, 'beard' si es solo barba, o 'both' si ambos son protagonistas.
3. "summary": 1 frase concisa en español (máx. 16 palabras) describiendo la clave visual de este estilo.
4. "aiPrompt": Descripción visual precisa en INGLÉS de cómo es este corte de pelo y/o barba (largo arriba, textura, tipo de degradado lateral, forma de barba) para aplicarlo sobre otro retrato. NO describas los rasgos faciales ni la piel ni la ropa de la persona de la foto, SOLO el cabello y la barba.
5. "barberRecipe":
 - "clipperGuard": Números de peine de máquina y tipo de degradado en laterales/nuca (y barba si aplica).
 - "scissorWork": Largo en centímetros y técnica de tijera en la zona superior.
 - "contours": Acabado de patillas, frente, nuca o líneas de mejilla/cuello.
 - "maintenanceDays": Frecuencia ideal de retoque (ej. "Cada 15–20 días").
6. "recommendedProductId": Elige UNO de estos IDs exactos: ['cera-mate', 'polvos-volumen', 'pomada-fuerte', 'aceite-barba', 'aftershave-balm', 'peine-sandalo'].

Responde ÚNICAMENTE en JSON válido siguiendo el esquema.`;

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        styleName: { type: Type.STRING },
        category: { type: Type.STRING },
        summary: { type: Type.STRING },
        aiPrompt: { type: Type.STRING },
        recommendedProductId: { type: Type.STRING },
        barberRecipe: {
          type: Type.OBJECT,
          properties: {
            clipperGuard: { type: Type.STRING },
            scissorWork: { type: Type.STRING },
            contours: { type: Type.STRING },
            maintenanceDays: { type: Type.STRING }
          },
          required: ['clipperGuard', 'scissorWork', 'contours', 'maintenanceDays']
        }
      },
      required: ['styleName', 'category', 'summary', 'aiPrompt', 'recommendedProductId', 'barberRecipe']
    };

    const modelsToTry = ['gemini-4-hydrogen', 'gemini-3.5-flash'];
    let responseText: string | undefined;
    let lastError: any;

    for (const modelName of modelsToTry) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: [
            {
              parts: [
                { inlineData: { data: base64Data, mimeType } },
                { text: prompt }
              ]
            }
          ],
          config: {
            responseMimeType: 'application/json',
            responseSchema
          }
        });
        responseText = response.text;
        if (responseText) break;
      } catch (err) {
        lastError = err;
      }
    }

    if (!responseText) {
      throw lastError || new Error('No se pudo analizar la foto de referencia.');
    }

    return { status: 200, body: JSON.parse(responseText) };
  } catch (error: any) {
    console.error('[api] stylist/analyze-reference error:', error);
    return { status: 500, body: { error: 'No se ha podido analizar la foto de referencia. Inténtalo de nuevo en unos segundos.' } };
  }
}

// POST /api/stylist/try-on — Vista previa del look sobre la foto del cliente
export async function handleTryOn(body: any): Promise<ApiResult> {
  try {
    const {
      imageBase64,
      styleName,
      category = 'hair',
      customInstructions = '',
      styleInstruction = '',
      perspective = 'front',
      aspectRatio = '3:4',
      growthStage = 'fresh',
      referenceImageBase64
    } = body;

    if (!imageBase64 || typeof imageBase64 !== 'string' || !styleName) {
      return { status: 400, body: { error: 'Faltan la foto y el nombre del estilo para generar la vista previa.' } };
    }

    const sizeError = imageSizeError(imageBase64) || imageSizeError(referenceImageBase64);
    if (sizeError) return sizeError;

    const ai = getGenAIClient();
    const model = 'gemini-2.5-flash-image';
    const validRatios = ['1:1', '3:4', '4:3', '9:16', '16:9'];
    const safeAspectRatio = validRatios.includes(aspectRatio) ? aspectRatio : '3:4';

    const identityLockRules = `STRICT BIOMETRIC IDENTITY LOCK (CRITICAL):
- This is a localized photo retouching edit on the FIRST input photo (the client), NOT a new portrait generation.
- Keep the EXACT SAME person from the first photo: do NOT change their face shape, eyes, eyelids, gaze, eyebrows, nose, lips, cheekbones, skin texture, age, wrinkles, expression, head size, or head position.
- Keep the EXACT SAME camera framing, crop, zoom level, lighting, color grading, clothing, and original background pixel-for-pixel.
- Do NOT beautify, smooth, age, de-age, or replace the person's face.`;

    let editScope = '';
    if (category === 'hair') {
      editScope = `ONLY edit the scalp hair on the head to apply this haircut: "${styleName}". Leave the entire face, eyes, eyebrows, nose, mouth, existing facial hair/beard, clothing, and background 100% untouched.`;
    } else if (category === 'beard') {
      editScope = `ONLY edit the facial hair (beard/mustache area on jawline, chin, cheeks, upper lip) to apply this style: "${styleName}". Leave the scalp hair, eyes, eyebrows, nose, upper face, clothing, and background 100% untouched.`;
    } else {
      editScope = `ONLY edit the scalp hair and the facial hair to apply this combination: "${styleName}". Keep the central face (eyes, eyebrows, nose, forehead skin, lips, expression), head proportions, clothing, and original background 100% untouched.`;
    }

    let growthPrompt = '';
    if (growthStage === '2weeks') {
      growthPrompt = `HAIR & BEARD REGROWTH SIMULATION (+2 WEEKS AFTER BARBERSHOP): Show how this "${styleName}" look appears after 14 days of natural hair growth (~5-6mm longer). The side fade is softer and slightly grown in around the temples and nape, top hair has slightly fuller natural volume, and beard cheek/neck contours show subtle 2-week natural softness.`;
    } else if (growthStage === '4weeks') {
      growthPrompt = `HAIR & BEARD REGROWTH SIMULATION (+4 WEEKS AFTER BARBERSHOP): Show how this "${styleName}" look appears after 28 days of natural growth (~12mm longer) needing a barbershop touch-up. The fade on the sides and temples has grown out into fuller short hair, top hair is visibly longer and thicker, and the beard is fuller with grown-out contours.`;
    }

    let perspectivePrompt = '';
    if (perspective === 'side') {
      perspectivePrompt = `Show this exact same person from a natural side-profile view so the side haircut fade and beard line are clearly visible, keeping identical facial likeness, clothing, and room lighting.`;
    } else if (perspective === 'back') {
      perspectivePrompt = `Show the back of this exact same person's head and neck so the rear haircut taper and neckline are clearly visible, keeping identical hair color, texture, clothing, and room lighting.`;
    } else {
      perspectivePrompt = `Maintain exact pixel-aligned front framing with the original photograph so a before/after slider aligns seamlessly.`;
    }

    const safeDetails = `${styleInstruction} ${customInstructions}`
      .replace(/navaja/gi, 'acabado limpio')
      .replace(/afeitados?\s+a\s+cero/gi, 'muy corto y pulido')
      .replace(/skin\s+fade/gi, 'clean gradient fade')
      .trim();

    const referenceNote = referenceImageBase64
      ? `A second reference photo is provided ONLY as a hairstyle/beard style guide. Transfer ONLY the haircut/beard style onto the person in the FIRST photo while preserving 100% of the first person's face, skin, head position, and background.`
      : '';

    const primaryPrompt = `${identityLockRules}

TASK:
${editScope}
${referenceNote}
${safeDetails ? `Styling instructions: ${safeDetails}` : ''}
${growthPrompt}
${perspectivePrompt}
Output ONLY the edited photograph of the person in the first image.`;

    const fallbackPrompt = `Photo retouching task: edit ONLY the ${
      category === 'beard' ? 'facial hair/beard' : category === 'hair' ? 'scalp haircut' : 'scalp haircut and beard'
    } in this exact photograph to "${styleName}"${
      growthStage === '2weeks'
        ? ' with 2 weeks of natural hair regrowth'
        : growthStage === '4weeks'
          ? ' with 4 weeks of natural grown-out hair regrowth'
          : ''
    }. Preserve the exact same person's face, eyes, nose, skin, expression, head position, clothing, lighting, and background completely unchanged.`;

    const base64Data = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
    const mimeType = imageBase64.match(/^data:(image\/[a-zA-Z0-9.\-]+);base64,/)?.[1] || 'image/jpeg';

    const refBase64Data =
      referenceImageBase64 && typeof referenceImageBase64 === 'string'
        ? referenceImageBase64.includes(',')
          ? referenceImageBase64.split(',')[1]
          : referenceImageBase64
        : null;
    const refMimeType =
      referenceImageBase64 && typeof referenceImageBase64 === 'string'
        ? referenceImageBase64.match(/^data:(image\/[a-zA-Z0-9.\-]+);base64,/)?.[1] || 'image/jpeg'
        : 'image/jpeg';

    const attempts: Array<{ prompt: string; useAspectConfig: boolean; includeRefImage: boolean }> = [
      { prompt: primaryPrompt, useAspectConfig: true, includeRefImage: Boolean(refBase64Data) },
      { prompt: fallbackPrompt, useAspectConfig: false, includeRefImage: false }
    ];
    let lastFinishReason = '';

    for (const attempt of attempts) {
      try {
        const contentParts: any[] = [{ inlineData: { data: base64Data, mimeType } }];
        if (attempt.includeRefImage && refBase64Data) {
          contentParts.push({ inlineData: { data: refBase64Data, mimeType: refMimeType } });
        }
        contentParts.push({ text: attempt.prompt });

        const response = await ai.models.generateContent({
          model,
          contents: [{ parts: contentParts }],
          ...(attempt.useAspectConfig
            ? {
                config: {
                  imageConfig: {
                    aspectRatio: safeAspectRatio
                  }
                }
              }
            : {})
        });

        const candidate = response.candidates?.[0];
        const parts = candidate?.content?.parts || [];

        for (const part of parts) {
          if (part.inlineData?.data) {
            return { status: 200, body: { imageUrl: `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}` } };
          }
        }

        if (candidate?.finishReason) {
          lastFinishReason = candidate.finishReason;
        }
      } catch (attemptErr: any) {
        if (!attempt.useAspectConfig) {
          throw attemptErr;
        }
      }
    }

    if (lastFinishReason === 'SAFETY' || lastFinishReason === 'IMAGE_SAFETY') {
      return { status: 422, body: { error: 'No se pudo procesar esta imagen por políticas de seguridad. Hazte una foto frontal clara con buena luz e inténtalo de nuevo.' } };
    }

    if (lastFinishReason === 'IMAGE_OTHER') {
      return { status: 422, body: { error: 'El modelo IA no pudo editar esta foto (evita fotos de famosos o con poca luz). Hazte una foto frontal con la cámara para probar el estilo.' } };
    }

    return { status: 422, body: { error: 'No se pudo generar la vista previa en este intento. Por favor, prueba con una foto frontal bien iluminada.' } };
  } catch (error: any) {
    console.error('[api] stylist/try-on error:', error);
    return { status: 500, body: { error: 'No se ha podido generar la vista previa. Inténtalo de nuevo en unos segundos.' } };
  }
}

// POST /api/fresha/booking-intent — Prepara el resumen y el enlace de reserva de Fresha
export async function handleBookingIntent(body: any): Promise<ApiResult> {
  try {
    const {
      clientName,
      clientEmail,
      clientPhone,
      serviceName,
      styleName,
      styleRecipe,
      selectedExtras = [],
      barberName,
      dateFormatted,
      timeSlot,
      estimatedPrice,
      customFreshaUrl
    } = body;

    const baseFreshaUrl =
      customFreshaUrl ||
      process.env.FRESHA_BOOKING_URL ||
      process.env.VITE_FRESHA_URL ||
      'https://www.fresha.com/es';

    const extrasText = Array.isArray(selectedExtras) && selectedExtras.length > 0
      ? `Extras: ${selectedExtras.join(', ')}`
      : null;

    const bookingSummary = [
      `Reserva SEUBAST: ${serviceName || 'Servicio de Barbería'}`,
      styleName ? `Estilo: ${styleName}` : null,
      extrasText,
      styleRecipe ? `Ficha Técnica: ${styleRecipe}` : null,
      barberName ? `Barbero preferido: ${barberName}` : null,
      dateFormatted && timeSlot ? `Horario solicitado: ${dateFormatted} a las ${timeSlot}` : null,
      estimatedPrice ? `Total estimado: €${estimatedPrice}` : null,
      clientName ? `Cliente: ${clientName} (${clientPhone || ''} · ${clientEmail || ''})` : null
    ]
      .filter(Boolean)
      .join(' | ');

    return { status: 200, body: {
      ok: true,
      freshaUrl: baseFreshaUrl,
      bookingSummary,
      referenceCode: `SB-${Math.random().toString(36).substring(2, 7).toUpperCase()}`
    } };
  } catch (error: any) {
    console.error('[api] fresha/booking-intent error:', error);
    return { status: 500, body: { error: 'No se ha podido preparar la reserva. Inténtalo de nuevo en unos segundos.' } };
  }
}
