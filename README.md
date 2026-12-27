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

### Despliegue en Vercel (producción actual)

En Vercel **no se ejecuta `server.ts`**: Vercel sirve la SPA estática y las rutas `/api/*` viven en **funciones serverless** (carpeta `api/`): `api/health.ts`, `api/stylist/analyze.ts`, `api/stylist/analyze-reference.ts`, `api/stylist/try-on.ts` y `api/fresha/booking-intent.ts`. La lógica es la misma que usa Express: vive una sola vez en `api/_lib/handlers.ts` (con las protecciones en `api/_lib/guard.ts` y el puente req/res en `api/_lib/adapter.ts`) y `server.ts` delega en ella, así que local y producción no pueden divergir.

Requisito en el proyecto de Vercel: la variable **`GEMINI_API_KEY`** (Settings → Environment Variables, entornos Production y Preview). Sin ella las funciones responden 500 con un mensaje genérico. Opcionales, con la misma semántica que en Express: `ALLOWED_ORIGINS`, `AI_RATE_LIMIT_MAX`, `GEMINI_TIMEOUT_MS`, `FRESHA_BOOKING_URL`.

Notas del entorno serverless:

- **Payload:** Vercel rechaza cuerpos de ~4,5 MB antes de ejecutar la función. El cliente ya comprime muy por debajo: el retrato se normaliza a 960×1280 en JPEG (≈0,2–0,6 MB en base64) y la foto de referencia se recomprime a 2,4 MB de data URL como máximo (en la práctica ~0,3 MB). Los handlers además cortan cualquier foto de más de 4,5 M de caracteres con un 413 en español.
- **Rate limit:** en funciones es en memoria **por instancia** (best effort: Vercel puede levantar varias instancias y reciclarlas, así que no es una cuota global). En Express, con proceso único, sí es un límite firme por servidor.
- **Duración:** las funciones del estilista piden `maxDuration: 60` y cada llamada a Gemini lleva timeout de 60 s (`GEMINI_TIMEOUT_MS`); el límite efectivo depende del plan de Vercel.
- **Errores:** la API responde siempre en JSON y con mensajes en español pensados para el usuario; el detalle técnico solo queda en los logs del servidor.

Verificación sin desplegar: `npx tsx scripts/verify-api.ts` ejecuta las funciones con peticiones simuladas (health 200, validaciones 400, foto gigante 413, fallo de Gemini → 500 genérico, rate limit a la 21ª petición, booking-intent 200).

El Express de `server.ts` sigue siendo el servidor para local y para un despliegue con proceso persistente (Railway): mismo arranque de siempre (`npm run dev` / `npm start`).

## Enlaces de marca blanca

Cada barbería tiene un enlace propio que abre la app ya vestida con su marca, sin depender del navegador de quien lo abre:

- **Ruta canónica (presets):** `/b/<slug>` — la marca sale del registro de presets en `src/lib/brands.ts` (fuente única). Slugs disponibles: `seubast`, `salamanca`, `malasana`, `chamberi`. Un slug desconocido no rompe nada: se abre la app con la marca por defecto o la que traiga la query string.
- **Marca personalizada (query string):** `?shop=…&barrio=…&wa=…&dir=…&logo=…`, compatible con los enlaces generados hasta ahora. Si la configuración coincide exactamente con un preset, el generador de enlaces usa la ruta canónica en vez de la query string.
- **Origen del cartel QR:** el estudio de carteles añade `?origen=…` según la ubicación del cartel (`espera` en sala de espera, `espejo` en el espejo del sillón, `escaparate` en el escaparate). La app captura ese valor al abrirse y lo guarda en el store de marca (`brandOrigen`, junto al slug en `brandSlug`) para que una futura analítica pueda atribuir visitas a cada cartel; de momento no se envía a ningún sitio.

**Saneado de lo que entra por URL** (funciones en `src/lib/brands.ts`, verificables con `npx tsx scripts/verify-fase5.ts`): todo valor de la ruta o la query pasa por una función de saneado única antes de tocar la marca. Textos con longitud máxima por campo (nombre 60, barrio 80, dirección 120), sin caracteres de control y sin `<` ni `>`; WhatsApp reducido a dígitos y validado (móvil/fijo español o internacional de 10 a 15 dígitos); logo solo con URL `http`/`https` (los logos subidos desde la app como data URL no pasan por la URL); slug y origen solo con `[a-z0-9-_]` en minúsculas. Un valor inválido se ignora campo a campo y se usa el preset o el valor por defecto: la página nunca se rompe por un enlace manipulado.

En producción, Express sirve la SPA con fallback a `index.html` para cualquier ruta que no sea de API (por eso `/b/<slug>` funciona sin ruta nueva en el servidor), las rutas `/api/*` desconocidas devuelven 404 en JSON, y `vercel.json` declara el mismo rewrite `/b/:slug → /index.html` para el despliegue en Vercel.

**Catálogo por barbería (Fase 8: ya se consume).** Cada barbería tiene sus propios cortes y barbas, así que `BrandConfig` incluye un campo opcional `catalog` con los ids de estilos activos por grupo (`haircutIds`, `beardIds`, `combinedIds`, referenciando `HAIRCUT_STYLES`, `BEARD_STYLES` y `COMBINED_STYLES` de `src/constants.ts`). Si el campo falta significa «catálogo por defecto completo». El catálogo se define en el registro de marcas, no por URL. Desde la Fase 8, el estilista (`AIStylist`), la reserva (`BookingModal`) y la vitrina de estilos (`Styles`) consumen las listas ya filtradas por la marca activa a través de un único resolvedor (`src/lib/catalog.ts`): un estilo que la barbería no ofrece no se muestra, no se recomienda como selección y no se puede reservar desde su enlace. Si la selección en curso queda fuera del catálogo al cambiar de marca, se mueve sola al primer estilo disponible.

**Packs por tipo de local.** Como las barberías no tienen un catálogo hecho, el catálogo se genera, no se les pide: el registro define tres packs reutilizables (`CATALOG_PACKS` en `src/lib/brands.ts`) con ids reales de la biblioteca — `clasica`, `urbana` (degradados) y `unisex` (tendencias) — y cada preset arranca con el suyo (Salamanca → clásica, Malasaña → urbana, Chamberí → unisex; SEUBAST, la demo original, sin pack: biblioteca completa). Una barbería nueva funciona el día uno con su pack y solo tiene que validar qué quita o añade. Además, cada marca puede declarar `customStyles`: sus estilos propios con la foto que ya publica (p. ej. en su Instagram), su nombre y su descripción; se sanean igual que los logos (foto solo `http`/`https`), se fusionan en la lista de su categoría y se pueden elegir y reservar como un estilo más. Matiz honesto: el try-on de un estilo propio funciona a través de su prompt de texto (nombre + descripción); su foto se enseña en el catálogo como referencia visual pero no se envía como imagen de referencia a la IA (descargarla desde el navegador chocaría con el CORS de esas webs). Para probar desde una foto concreta, el propio estilista ya tiene el flujo «trae tu foto de referencia». La generación automática del catálogo desde el Instagram de la barbería (etiquetado por IA de sus fotos y de su lista de precios) es de momento un proceso asistido al darla de alta en el registro, no una automatización dentro de la app.

## Páginas de estilos y sitemap

Cada estilo tiene su propia URL pública, global y por barbería, para poder enlazar fichas concretas (desde Instagram, un QR o la web de la barbería) en vez de mandar siempre a la portada:

- `/estilos` — índice global con la biblioteca completa, agrupada por cortes de pelo, arreglos de barba y looks combinados.
- `/estilos/<styleId>` — ficha global: foto, descripción, precio orientativo y duración del catálogo por defecto, receta técnica (los combinados enseñan el pelo y la barba que los forman) y el bloque «Barberías que lo ofrecen».
- `/b/<slug>/estilos` — índice con solo los estilos del catálogo resuelto de esa barbería.
- `/b/<slug>/estilos/<styleId>` — la ficha en esa barbería, con su precio y su duración. Si la barbería no ofrece ese estilo, la página lo dice («Esta barbería no ofrece este estilo») y enlaza a su índice: nunca se presenta como suyo un estilo ajeno.

El botón «Pruébatelo en ti» de cada ficha lleva al espejo de esa marca (o al global) con el estilo preseleccionado, vía deep link `?estilo=<id>` que `AIStylist` resuelve contra el catálogo de la marca activa (`resolveStyleDeepLink` en `src/lib/stylePages.ts`): un combinado preselecciona su pelo y su barba, y un estilo ajeno al catálogo se ignora sin romper el flujo. En el catálogo del espejo, cada tarjeta lleva además un enlace discreto «Ver ficha» a su ficha (en contexto de marca, a la ficha de esa marca).

**Sitemap en build.** `scripts/generate-sitemap.ts` corre como `prebuild` y escribe `public/sitemap.xml` y `public/robots.txt` desde el registro de marcas y los catálogos resueltos (101 URLs con el registro actual: home, índice global, 27 fichas globales y, por marca, su home, su índice y las fichas de su catálogo). No se editan a mano: están en `.gitignore` y se regeneran en cada build. En Vercel se sirven como archivos estáticos antes que las rewrites de la SPA, igual que `embed.js`; las vistas `/embed/<slug>` quedan fuera del sitemap a propósito (viven dentro del iframe de la web de cada barbería). Verificación: `npx tsx scripts/verify-paginas.ts`.

**Prerender en build.** `scripts/prerender.ts` corre como `postbuild` y genera en `dist/` un HTML estático por cada índice y ficha de estilos (global y por marca) y por cada home de marca (191 páginas con el registro actual), con el contenido real ya pintado (título, descripción, foto, precio/duración, receta y enlaces), su `<title>`, meta description, canonical y Open Graph propios. Las plantillas espejan `src/components/StylePages.tsx` y se alimentan de las mismas fuentes de datos, así que si cambia un estilo o una barbería, el HTML cambia solo en el siguiente build. Cada página se escribe dos veces con el mismo contenido — `dist/<ruta>/index.html` y `dist/<ruta>.html` — para que cualquier servidor de estáticos resuelva la ruta limpia. Cada archivo es una copia de la plantilla construida con el contenido dentro de `#root`: el navegador pinta la ficha al instante y la SPA monta encima (React sustituye el contenido del root por la misma vista). En Vercel el filesystem se sirve antes que las rewrites, así que la ficha prerenderizada gana en su ruta exacta y la SPA sigue ganando en el resto (un `styleId` desconocido cae a la SPA y enseña su aviso amable). Fuera del prerender: la home global y las `/embed/<slug>`. Las `/b/<slug>` se prerenderizan con su contenido público (nombre, tagline, dirección y lista de servicios de su catálogo con precios y enlaces a sus fichas); la portada interactiva del estilista sigue siendo la SPA, que monta encima igual que en las fichas. Los HTML generados son artefacto de build (viven en `dist/`, en `.gitignore`): al repo solo sube el generador. Verificación tras el build: `npx tsx scripts/verify-prerender.ts`. Nota honesta: el prerender deja el contenido en el HTML inicial, que es lo que un rastreador necesita; que Google lo indexe ya depende también de dar de alta el sitemap en Search Console y de que el sitio gane señales con el tiempo.

## Componente integrable (widget)

La barbería pega **una sola línea** en su web y le aparece un botón fijo «Pruébate un look con IA» que abre el estilista en un modal, sin sacar al cliente de su página:

```html
<script src="https://SU-DOMINIO/embed.js" data-shop="salamanca" data-name="SALAMANCA CLUB"></script>
```

- `public/embed.js` es un script estático vanilla, sin librerías: lee el slug de `data-shop` (y el nombre de `data-name`, o el texto del botón de `data-label`), deduce el dominio base de su propio `src` (sirve igual en cualquier despliegue) e inyecta el botón y el modal con iframe a `/embed/<slug>?origen=web`. Va namespaciado con el prefijo `seubast-embed-` y envuelto para no romper nunca la web anfitriona; sin un slug válido, no pinta nada.
- `/embed/<slug>` es la vista ligera del producto: solo el estilista IA con la marca de ese slug (cabecera mínima y pie con la dirección), sin la portada comercial. Acepta la misma personalización por query y el mismo saneado que `/b/<slug>`. En Express la sirve el fallback de la SPA y en Vercel el rewrite declarado en `vercel.json`, con la misma cabecera de embebido.
- El snippet listo para copiar, ya con el slug y el dominio del despliegue, se genera en la propia app: modal comercial B2B → pestaña **«Ponlo en tu web»**, que también enseña la alternativa para barberías sin web.

**Pensada para embeberse y para ser la web de quien no tiene.** La ruta `/b/<slug>` es la mini-web de la barbería (su marca, su catálogo, su WhatsApp, su carta): vale como página para quien no tiene web, enlazable desde su ficha de Google o su Instagram. Por eso las rutas de la app permiten el enmarcado desde cualquier dominio: el servidor envía `Content-Security-Policy: frame-ancestors *` en las rutas de la app (nunca en `/api/*`) y no envía `X-Frame-Options`; `vercel.json` declara la misma cabecera para `/`, `/b/:slug` y `/embed/:slug` en el despliegue de Vercel. Es una decisión deliberada: dentro de la app no ocurre ninguna acción sensible (la reserva sale hacia WhatsApp o Fresha).

## Tests

Tres capas de unitarios y una de humo, con papeles distintos:

- **Tests unitarios** (`npm test`, Vitest, carpeta `tests/`): la lógica pura crítica de `src/lib` aislada por módulo — resolución del catálogo por marca, temas (saneado y WCAG), overrides de catálogo y de marca, cola de espera, resolución del estilo de reserva, mensaje de WhatsApp, recordatorio de mantenimiento y descripciones/rutas de las fichas. Se ejecutan en cada cambio; la funcionalidad nueva que toque lógica crítica nace con sus tests.
- **Tests de API** (`tests/api-*.test.ts`, dentro del mismo `npm test`): la guarda de las rutas de IA (rate limit por IP con su ventana, control de origen) y los handlers del estilista con Gemini **simulado** por un doble — validaciones 400/413, método 405, camino feliz y errores humanos sin filtrar detalle interno. Nunca se hace una llamada real al modelo.
- **Tests DOM** (`tests/dom-*.test.ts`, jsdom + fake-indexeddb, dentro del mismo `npm test`): la caché de looks del try-on sobre IndexedDB (guardar/recuperar, poda LRU de 24 y por tamaño, datos corruptos, deduplicación de generaciones) y el hook `useBrandOverrides`. Los componentes visuales completos quedan fuera de esta capa a propósito.
- **Verificaciones de humo/integración** (`npx tsx scripts/verify-*.ts`): comprueban el cableado entre piezas, leen fuentes y barren el sitio construido/servido (enlaces, prerender, rutas). Complementan a los unitarios, no los sustituyen.

## CI

GitHub Actions (`.github/workflows/ci.yml`) ejecuta en cada push y pull request: `npm ci`, `npm run typecheck` y `npm run build`.
