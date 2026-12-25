// POST /api/stylist/try-on — función serverless de Vercel.
// La lógica vive en api/_lib/handlers.ts y la comparte el Express de
// server.ts; aquí solo se aplican las protecciones (adapter + guard).
import { handleTryOn } from '../_lib/handlers.js';
import { handleAiPost, type VercelRequestLike, type VercelResponseLike } from '../_lib/adapter.js';

// La generación de imagen es la llamada más lenta a Gemini: se pide el
// máximo razonable de duración de función (el límite efectivo depende
// del plan de Vercel).
export const config = { maxDuration: 60 };

export default async function handler(req: VercelRequestLike, res: VercelResponseLike): Promise<void> {
  await handleAiPost(req, res, handleTryOn);
}
