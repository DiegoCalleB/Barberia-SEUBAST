// Protecciones de las rutas de IA (Fase 2) trasladadas a las funciones
// serverless de Vercel: control de origen y rate limit por IP.
//
// OJO, límite honesto del serverless: el rate limit vive en la memoria
// de cada instancia de función. Vercel puede levantar varias instancias
// y reciclarlas, así que el contador NO es global ni persistente: es un
// freno básico contra el abuso casual, no una cuota garantizada. En el
// Express de server.ts (proceso único) el mismo código de buckets sí
// actúa como límite firme por instancia de servidor.

const AI_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const AI_RATE_LIMIT_MAX = Number(process.env.AI_RATE_LIMIT_MAX) || 20;

type RateBucket = { count: number; resetAt: number };
const aiRateBuckets = new Map<string, RateBucket>();

export type GuardResult =
  | { blocked: false }
  | { blocked: true; status: number; error: string; retryAfterSec?: number };

type HeadersLike = Record<string, string | string[] | undefined>;

function firstHeader(headers: HeadersLike, name: string): string | undefined {
  const value = headers[name];
  if (Array.isArray(value)) return value[0];
  return value;
}

export function getClientIp(headers: HeadersLike, remoteAddress?: string): string {
  const forwarded = firstHeader(headers, 'x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return remoteAddress || 'desconocida';
}

// Orígenes permitidos para las rutas de IA, desde ALLOWED_ORIGINS
// (lista separada por comas). Si la variable no está definida NO se
// bloquea nada: la demo debe seguir funcionando y el resto de
// protecciones (rate limit y payload) siguen activas. Misma semántica
// que checkAiOrigin en server.ts.
function getAllowedOrigins(): Set<string> | null {
  const raw = process.env.ALLOWED_ORIGINS;
  if (!raw) return null;
  const set = new Set(raw.split(',').map((s) => s.trim()).filter(Boolean));
  return set.size > 0 ? set : null;
}

function checkOrigin(headers: HeadersLike): GuardResult {
  const allowedOrigins = getAllowedOrigins();
  if (!allowedOrigins) return { blocked: false };

  const originHeader = firstHeader(headers, 'origin') || firstHeader(headers, 'referer');
  // Sin cabecera de origen (curl, healthchecks, llamadas servidor a
  // servidor) no se bloquea aquí: esas peticiones quedan bajo el rate limit.
  if (!originHeader) return { blocked: false };

  try {
    const origin = new URL(originHeader).origin;
    const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    if (allowedOrigins.has(origin) || (process.env.NODE_ENV !== 'production' && isLocalhost)) {
      return { blocked: false };
    }
  } catch {
    // Origen mal formado: cae al bloqueo de abajo.
  }
  return { blocked: true, status: 403, error: 'Este origen no tiene permiso para usar el estilista.' };
}

function checkRateLimit(ip: string): GuardResult {
  const now = Date.now();
  // Limpieza ocasional para que el mapa no crezca sin límite.
  if (aiRateBuckets.size > 500) {
    for (const [key, bucket] of aiRateBuckets) {
      if (bucket.resetAt <= now) aiRateBuckets.delete(key);
    }
  }
  const bucket = aiRateBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    aiRateBuckets.set(ip, { count: 1, resetAt: now + AI_RATE_LIMIT_WINDOW_MS });
    return { blocked: false };
  }
  if (bucket.count >= AI_RATE_LIMIT_MAX) {
    const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    return {
      blocked: true,
      status: 429,
      error: 'Has hecho demasiadas peticiones al estilista en poco tiempo. Espera unos minutos y vuelve a intentarlo.',
      retryAfterSec,
    };
  }
  bucket.count += 1;
  return { blocked: false };
}

// Guarda completa para las rutas /api/stylist/* en funciones: primero
// origen, después rate limit (el mismo orden que los middlewares de
// Express en server.ts).
export function checkAiGuard(headers: HeadersLike, remoteAddress?: string): GuardResult {
  const origin = checkOrigin(headers);
  if (origin.blocked) return origin;
  return checkRateLimit(getClientIp(headers, remoteAddress));
}
