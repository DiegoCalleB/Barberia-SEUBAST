// GET /api/health — función serverless de Vercel.
// La lógica vive en api/_lib/handlers.ts y la comparte el Express de
// server.ts, para que local y producción respondan lo mismo.
import { handleHealth } from './_lib/handlers.js';
import type { VercelRequestLike, VercelResponseLike } from './_lib/adapter.js';

export default function handler(_req: VercelRequestLike, res: VercelResponseLike): void {
  const result = handleHealth();
  res.status(result.status).json(result.body);
}
