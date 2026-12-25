import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

// La lógica de las rutas de la API vive en api/_lib/handlers.ts y la
// comparten este Express (local/Railway) y las funciones serverless
// de Vercel (api/**): una sola implementación para los dos despliegues.
import {
  handleAnalyze,
  handleAnalyzeReference,
  handleBookingIntent,
  handleHealth,
  handleTryOn,
} from './api/_lib/handlers.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
    const result = handleHealth();
    res.status(result.status).json(result.body);
  });

    // POST /api/stylist/analyze — Motor de Visagismo & Veredicto Barbero Pro
  app.post('/api/stylist/analyze', async (req, res) => {
    const result = await handleAnalyze(req.body ?? {});
    res.status(result.status).json(result.body);
  });

  // POST /api/stylist/analyze-reference — Extrae receta técnica y prompt de una foto de referencia (Instagram/Pinterest)
    // POST /api/stylist/analyze-reference — Extrae receta técnica y prompt de una foto de referencia (Instagram/Pinterest)
  app.post('/api/stylist/analyze-reference', async (req, res) => {
    const result = await handleAnalyzeReference(req.body ?? {});
    res.status(result.status).json(result.body);
  });

    // POST /api/stylist/try-on — Vista previa del look sobre la foto del cliente
  app.post('/api/stylist/try-on', async (req, res) => {
    const result = await handleTryOn(req.body ?? {});
    res.status(result.status).json(result.body);
  });

    // POST /api/fresha/booking-intent — Prepara el resumen y el enlace de reserva de Fresha
  app.post('/api/fresha/booking-intent', async (req, res) => {
    const result = await handleBookingIntent(req.body ?? {});
    res.status(result.status).json(result.body);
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
