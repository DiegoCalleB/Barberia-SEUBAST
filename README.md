# Barberia-SEUBAST

Web con estilista de IA para barberías: el cliente se hace una foto, la IA analiza su rostro (visagismo), le recomienda cortes/barba con su ficha técnica y genera una vista previa del look. Desde ahí puede reservar enviando la ficha a la barbería por WhatsApp o a través de Fresha.

Incluye un modo demo B2B marca blanca: la marca (nombre, barrio, dirección, WhatsApp y logo) se puede personalizar desde la propia app o por parámetros de URL (`?shop=…&barrio=…&wa=…&dir=…`), con un estudio de carteles QR para el local y una calculadora de ROI para enseñar el producto a otras barberías.

## Stack

React 19 + TypeScript + Vite 6 + Tailwind CSS 4 en el frontend, servidor Express (`server.ts`) que protege la clave de Gemini y expone la API del estilista, y Firebase (Auth + Firestore) para cuentas y looks guardados.

## Arranque en local

Requisitos: Node.js 22+

1. Instala dependencias: `npm install`
2. Copia `.env.example` a `.env.local` y pon tu `GEMINI_API_KEY`.
3. Desarrollo: `npm run dev` (servidor con Vite integrado, puerto 3000).

## Producción

1. `npm run build` — genera `dist/`; la comprobación de tipos va aparte con `npm run typecheck`.
2. `npm start` — arranca el servidor en modo producción (`NODE_ENV=production tsx server.ts`) sirviendo `dist/`.
3. Comprobación de vida: `GET /api/health` → `{ "ok": true, "service": "barberia-seubast" }`.

Variables de entorno: ver `.env.example` (`GEMINI_API_KEY` es la única imprescindible; `FRESHA_BOOKING_URL` activa el enlace real de reserva de Fresha).

## CI

GitHub Actions (`.github/workflows/ci.yml`) ejecuta en cada push y pull request: `npm ci`, `npm run typecheck` y `npm run build`.
