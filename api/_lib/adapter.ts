// Puente entre las funciones serverless de Vercel (req/res estilo Node)
// y los handlers puros de handlers.ts. Se definen tipos estructurales
// propios en vez de importar '@vercel/node' para no añadir dependencias:
// los objetos que Vercel pasa a la función cumplen esta forma.
//
// Vercel ya parsea el cuerpo JSON a req.body cuando el Content-Type es
// application/json; si llegara como string se parsea aquí, y cualquier
// cuerpo irreconocible se trata como {} (los handlers validan y
// responden 400 en JSON, nunca HTML).

import type { ApiResult } from './handlers.js';
import { checkAiGuard } from './guard.js';

export interface VercelRequestLike {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}

export interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export function parseJsonBody(req: VercelRequestLike): Record<string, any> {
  const raw: unknown = req.body;
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, any>) : {};
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' ? (raw as Record<string, any>) : {};
}

function send(res: VercelResponseLike, result: ApiResult): void {
  res.status(result.status).json(result.body);
}

type Handler = (body: any) => Promise<ApiResult>;

// POST de una ruta de IA (/api/stylist/*): método, origen y rate limit
// (guard.ts) antes de ejecutar el handler, como en Express.
export async function handleAiPost(
  req: VercelRequestLike,
  res: VercelResponseLike,
  handler: Handler
): Promise<void> {
  if (req.method && req.method !== 'POST') {
    send(res, { status: 405, body: { error: 'Método no permitido.' } });
    return;
  }
  const guard = checkAiGuard(req.headers || {}, req.socket?.remoteAddress);
  if (guard.blocked) {
    if (guard.retryAfterSec) res.setHeader('Retry-After', String(guard.retryAfterSec));
    send(res, { status: guard.status, body: { error: guard.error } });
    return;
  }
  send(res, await handler(parseJsonBody(req)));
}

// POST sin cuota de IA (booking-intent): solo método y handler, como en
// Express, donde esa ruta solo lleva el límite general de payload.
export async function handleSimplePost(
  req: VercelRequestLike,
  res: VercelResponseLike,
  handler: Handler
): Promise<void> {
  if (req.method && req.method !== 'POST') {
    send(res, { status: 405, body: { error: 'Método no permitido.' } });
    return;
  }
  send(res, await handler(parseJsonBody(req)));
}
