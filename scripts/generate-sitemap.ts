// Genera public/sitemap.xml y public/robots.txt desde el registro de
// marcas y los catálogos resueltos. Se ejecuta solo en cada build
// (script `prebuild` de package.json), así el sitemap nunca se queda
// desfasado al añadir una barbería o un estilo: no se edita a mano.
//
// Los archivos generados están en .gitignore: son artefactos del build,
// no fuente. Vercel los sirve como estáticos de public/ antes de las
// rewrites de la SPA, igual que embed.js.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { allSitemapUrls, buildRobotsTxt, buildSitemapXml } from './sitemap-data';

const publicDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
mkdirSync(publicDir, { recursive: true });

writeFileSync(join(publicDir, 'sitemap.xml'), buildSitemapXml(), 'utf8');
writeFileSync(join(publicDir, 'robots.txt'), buildRobotsTxt(), 'utf8');

console.log(`[sitemap] ${allSitemapUrls().length} URLs → public/sitemap.xml (+ robots.txt)`);
