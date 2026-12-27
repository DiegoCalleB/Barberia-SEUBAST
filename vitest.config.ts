import { defineConfig } from 'vitest/config';

// Suite de tests unitarios en tres capas, todo con `npm test`:
//  - Lógica pura de src/lib (tests/*.test.ts): entorno Node, con stubs
//    en memoria para el almacenamiento.
//  - API (tests/api-*.test.ts): la guarda y los handlers de api/_lib
//    en Node, con Gemini sustituido por un doble (jamás llamadas
//    reales).
//  - DOM (tests/dom-*.test.ts): entorno jsdom declarado por archivo
//    con la pragma @vitest-environment; IndexedDB se simula con
//    fake-indexeddb. Los componentes visuales completos quedan fuera.
// Los scripts verify-*.ts siguen siendo la capa de humo/integración
// (fuentes, build y sitio servido).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
