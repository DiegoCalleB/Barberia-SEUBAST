import { defineConfig } from 'vitest/config';

// Suite de tests unitarios de la lógica pura crítica (src/lib).
// Los módulos bajo test no tocan window ni React: corren en Node tal
// cual, con stubs en memoria para el almacenamiento. Se ejecuta con
// `npm test` en cada cambio; los scripts verify-*.ts siguen siendo la
// capa de humo/integración (fuentes, build y sitio servido).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
