// POST /api/fresha/booking-intent — función serverless de Vercel.
// La lógica vive en api/_lib/handlers.ts y la comparte el Express de
// server.ts. Esta ruta no gasta cuota de IA: sin rate limit de IA,
// como en Express.
import { handleBookingIntent } from '../_lib/handlers.js';
import { handleSimplePost, type VercelRequestLike, type VercelResponseLike } from '../_lib/adapter.js';

export default async function handler(req: VercelRequestLike, res: VercelResponseLike): Promise<void> {
  await handleSimplePost(req, res, handleBookingIntent);
}
