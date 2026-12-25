import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Timeout máximo para cada llamada a Gemini (ms), configurable por entorno.
const GEMINI_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS) || 60_000;

function getGenAIClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: GEMINI_TIMEOUT_MS,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// --- Protección de las rutas de IA (Fase 2) ---------------------------------
// La demo es pública y sin login, pero las rutas /api/stylist/* gastan cuota
// de Gemini: rate limit por IP, límite de payload y control de origen.

// Rate limit en memoria: AI_RATE_LIMIT_MAX peticiones por IP y ventana.
const AI_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const AI_RATE_LIMIT_MAX = Number(process.env.AI_RATE_LIMIT_MAX) || 20;
type RateBucket = { count: number; resetAt: number };
const aiRateBuckets = new Map<string, RateBucket>();

function aiRateLimit(req: express.Request, res: express.Response, next: express.NextFunction) {
  const now = Date.now();
  // Limpieza ocasional para que el mapa no crezca sin límite.
  if (aiRateBuckets.size > 500) {
    for (const [ip, bucket] of aiRateBuckets) {
      if (bucket.resetAt <= now) aiRateBuckets.delete(ip);
    }
  }
  const ip = req.ip || req.socket.remoteAddress || 'desconocida';
  const bucket = aiRateBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    aiRateBuckets.set(ip, { count: 1, resetAt: now + AI_RATE_LIMIT_WINDOW_MS });
    next();
    return;
  }
  if (bucket.count >= AI_RATE_LIMIT_MAX) {
    const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      error: 'Has hecho demasiadas peticiones al estilista en poco tiempo. Espera unos minutos y vuelve a intentarlo.',
    });
    return;
  }
  bucket.count += 1;
  next();
}

// Orígenes permitidos para las rutas de IA, desde ALLOWED_ORIGINS
// (lista separada por comas, p. ej. "https://www.lineamagica.es,https://barberia.example").
// Si la variable no está definida NO se bloquea nada: la demo debe seguir
// funcionando y el resto de protecciones (rate limit y payload) siguen activas.
const allowedOrigins = (() => {
  const raw = process.env.ALLOWED_ORIGINS;
  if (!raw) return null;
  const set = new Set(raw.split(',').map((s) => s.trim()).filter(Boolean));
  return set.size > 0 ? set : null;
})();

function checkAiOrigin(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!allowedOrigins) {
    next();
    return;
  }
  const originHeader = req.get('origin') || req.get('referer');
  // Sin cabecera de origen (curl, healthchecks, llamadas servidor a servidor)
  // no se bloquea aquí: esas peticiones quedan bajo el rate limit.
  if (!originHeader) {
    next();
    return;
  }
  try {
    const origin = new URL(originHeader).origin;
    const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    if (allowedOrigins.has(origin) || (process.env.NODE_ENV !== 'production' && isLocalhost)) {
      next();
      return;
    }
  } catch {
    // Origen mal formado: cae al bloqueo de abajo.
  }
  res.status(403).json({ error: 'Este origen no tiene permiso para usar el estilista.' });
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Detrás del proxy de la plataforma (Vercel/Railway) la IP real del cliente
  // llega en X-Forwarded-For; sin esto el rate limit vería siempre la del proxy.
  app.set('trust proxy', 1);

  // Límites de payload: las rutas de IA reciben la foto en base64 (una foto de
  // móvil pesa 2-4 MB, ~5,5 MB en base64), así que 10 MB dan margen de sobra
  // sin dejar pasar los 50 MB de antes. El resto de rutas, 1 MB.
  const AI_PAYLOAD_LIMIT = process.env.AI_PAYLOAD_LIMIT || '10mb';
  const GENERAL_PAYLOAD_LIMIT = '1mb';

  // Primero origen y rate limit de la IA (antes de parsear el cuerpo),
  // después su parser con el límite grande y por último el parser general.
  app.use('/api/stylist', checkAiOrigin, aiRateLimit);
  app.use('/api/stylist', express.json({ limit: AI_PAYLOAD_LIMIT }));
  app.use(express.json({ limit: GENERAL_PAYLOAD_LIMIT }));
  app.use(express.urlencoded({ limit: GENERAL_PAYLOAD_LIMIT, extended: true }));

  // Respuesta JSON clara cuando el cuerpo supera el límite (413).
  app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err?.type === 'entity.too.large') {
      res.status(413).json({
        error: 'La petición es demasiado grande. Si es una foto, prueba con una más ligera.',
      });
      return;
    }
    next(err);
  });

  // GET /api/health — comprobación de vida para el despliegue (Railway, etc.)
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'barberia-seubast' });
  });

  // POST /api/stylist/analyze — Motor de Visagismo & Veredicto Barbero Pro
  app.post('/api/stylist/analyze', async (req, res) => {
    try {
      const {
        imageBase64,
        category = 'both',
        ageGroup = 'auto',
        styleVibe = 'auto',
        maintenanceLevel = 'medio'
      } = req.body;

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'imageBase64 is required' });
        return;
      }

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
      res.json(parsed);
    } catch (error: any) {
      res.status(500).json({
        error: error?.message || 'Error al analizar la imagen en el servidor.'
      });
    }
  });

  // POST /api/stylist/analyze-reference — Extrae receta técnica y prompt de una foto de referencia (Instagram/Pinterest)
  app.post('/api/stylist/analyze-reference', async (req, res) => {
    try {
      const { referenceImageBase64 } = req.body;
      if (!referenceImageBase64 || typeof referenceImageBase64 !== 'string') {
        res.status(400).json({ error: 'referenceImageBase64 is required' });
        return;
      }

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

      res.json(JSON.parse(responseText));
    } catch (error: any) {
      res.status(500).json({
        error: error?.message || 'Error al analizar la foto de referencia.'
      });
    }
  });

  // POST /api/stylist/try-on
  app.post('/api/stylist/try-on', async (req, res) => {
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
      } = req.body;

      if (!imageBase64 || typeof imageBase64 !== 'string' || !styleName) {
        res.status(400).json({ error: 'imageBase64 and styleName are required' });
        return;
      }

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
              res.json({
                imageUrl: `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`
              });
              return;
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
        res.status(422).json({
          error: 'No se pudo procesar esta imagen por políticas de seguridad. Hazte una foto frontal clara con buena luz e inténtalo de nuevo.'
        });
        return;
      }

      if (lastFinishReason === 'IMAGE_OTHER') {
        res.status(422).json({
          error: 'El modelo IA no pudo editar esta foto (evita fotos de famosos o con poca luz). Hazte una foto frontal con la cámara para probar el estilo.'
        });
        return;
      }

      res.status(422).json({
        error: 'No se pudo generar la vista previa en este intento. Por favor, prueba con una foto frontal bien iluminada.'
      });
    } catch (error: any) {
      res.status(500).json({
        error: error?.message || 'Error al generar el look en el servidor.'
      });
    }
  });

  // POST /api/fresha/booking-intent
  app.post('/api/fresha/booking-intent', async (req, res) => {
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
      } = req.body;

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

      res.json({
        ok: true,
        freshaUrl: baseFreshaUrl,
        bookingSummary,
        referenceCode: `SB-${Math.random().toString(36).substring(2, 7).toUpperCase()}`
      });
    } catch (error: any) {
      res.status(500).json({
        error: error?.message || 'Error al preparar la conexión con Fresha.'
      });
    }
  });

  // Cualquier /api/* no definido es un 404 JSON, nunca el index de la SPA:
  // si el fallback sirviera HTML para rutas de API, los errores de API
  // quedarían enmascarados como si fueran páginas.
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Ruta de API no encontrada.' });
  });

  // Embebido en webs de terceros: la app está pensada para que una
  // barbería la incruste en un iframe en su propia web (y para servir
  // como mini-web de las que no tienen). Se permite el enmarcado de
  // forma explícita en las rutas de la app con frame-ancestors; no se
  // envía X-Frame-Options. Las rutas /api/* responden antes de este
  // punto y no reciben esta cabecera (la comprobación de ruta es una
  // segunda red por si el orden de registro cambiara).
  app.use((req, res, next) => {
    if (!req.path.startsWith('/api')) {
      res.setHeader('Content-Security-Policy', 'frame-ancestors *');
    }
    next();
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
