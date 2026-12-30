// Tests de src/lib/brands.ts: los WhatsApp de las barberías demo.
//
// Las 10 marcas de preset compartían al principio el mismo número de
// relleno (+34 611 000 000 en cuatro de ellas): cualquier prueba de
// «escribir a la barbería» caía en el mismo buzón y las fichas se
// pisaban entre sí. Cada barbería demo lleva el suyo, todos distintos,
// y este test lo bloquea para que no vuelva.
import { describe, expect, it } from 'vitest';

import { BRAND_PRESETS, DEFAULT_BRAND } from '../src/lib/brands';

describe('WhatsApp de las barberías demo: todos distintos', () => {
  it('los 10 presets tienen WhatsApp y ninguno se repite', () => {
    const numbers = BRAND_PRESETS.map((preset) => preset.config.shopWhatsapp);
    expect(numbers).toHaveLength(10);
    for (const number of numbers) {
      expect(number).toMatch(/^\+34 611 000 00\d$/);
    }
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it('la marca por defecto conserva el 000 y no choca con ningún preset salvo Seubast', () => {
    expect(DEFAULT_BRAND.shopWhatsapp).toBe('+34 611 000 000');
    const presetNumbers = BRAND_PRESETS.map((preset) => preset.config.shopWhatsapp);
    // Solo el preset de la propia Seubast puede compartir el 000.
    expect(presetNumbers.filter((n) => n === DEFAULT_BRAND.shopWhatsapp)).toHaveLength(1);
  });
});
