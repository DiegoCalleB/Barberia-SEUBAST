// Tests unitarios de src/lib/catalog.ts: resolución del catálogo por
// marca (packs, filtros por ids y estilos propios saneados).
import { describe, expect, it } from 'vitest';

import { BEARD_STYLES, COMBINED_STYLES, HAIRCUT_STYLES } from '../src/constants';
import { CATALOG_PACKS, findBrandPresetBySlug, type CustomBrandStyle } from '../src/lib/brands';
import {
  customCombinedToOption,
  customStyleToOption,
  resolveBrandCatalog,
} from '../src/lib/catalog';

const validCustomHair: CustomBrandStyle = {
  id: 'corte-de-la-casa',
  name: 'Corte de la Casa',
  category: 'hair',
  imageUrl: 'https://example.com/foto.jpg',
  description: 'El corte propio de esta barbería.',
  price: 21,
  duration: 50,
};

describe('resolveBrandCatalog sin catálogo de marca', () => {
  it('devuelve la biblioteca completa', () => {
    const resolved = resolveBrandCatalog({});
    expect(resolved.haircuts).toHaveLength(HAIRCUT_STYLES.length);
    expect(resolved.beards).toHaveLength(BEARD_STYLES.length);
    expect(resolved.combined).toHaveLength(COMBINED_STYLES.length);
  });

  it('devuelve copias: mutar el resultado no toca las constantes globales', () => {
    const resolved = resolveBrandCatalog({});
    resolved.haircuts.push({} as never);
    expect(HAIRCUT_STYLES).toHaveLength(resolved.haircuts.length - 1);
  });
});

describe('resolveBrandCatalog con ids (packs)', () => {
  it('filtra cada grupo por sus ids', () => {
    const resolved = resolveBrandCatalog({
      catalog: { haircutIds: ['crop'], beardIds: ['beard-short'], combinedIds: ['look-executive'] },
    });
    expect(resolved.haircuts.map((s) => s.id)).toEqual(['crop']);
    expect(resolved.beards.map((s) => s.id)).toEqual(['beard-short']);
    expect(resolved.combined.map((s) => s.id)).toEqual(['look-executive']);
  });

  it('el orden es el de la biblioteca, no el de la lista de ids', () => {
    const resolved = resolveBrandCatalog({ catalog: { haircutIds: ['crop', 'fade'] } });
    expect(resolved.haircuts.map((s) => s.id)).toEqual(['fade', 'crop']);
  });

  it('los ids inexistentes se ignoran en silencio', () => {
    const resolved = resolveBrandCatalog({
      catalog: { haircutIds: ['no-existe', 'crop', 'tampoco'] },
    });
    expect(resolved.haircuts.map((s) => s.id)).toEqual(['crop']);
  });

  it('una lista vacía deja el grupo vacío (no es "sin filtro")', () => {
    const resolved = resolveBrandCatalog({ catalog: { haircutIds: [] } });
    expect(resolved.haircuts).toEqual([]);
    expect(resolved.beards).toHaveLength(BEARD_STYLES.length);
  });

  it('un grupo sin ids dentro del catálogo queda completo', () => {
    const resolved = resolveBrandCatalog({ catalog: { beardIds: ['beard-short'] } });
    expect(resolved.haircuts).toHaveLength(HAIRCUT_STYLES.length);
    expect(resolved.combined).toHaveLength(COMBINED_STYLES.length);
  });

  it('los packs reales solo contienen ids de la biblioteca', () => {
    for (const pack of Object.values(CATALOG_PACKS)) {
      const resolved = resolveBrandCatalog({ catalog: pack.catalog });
      const requested =
        (pack.catalog.haircutIds?.length ?? 0) +
        (pack.catalog.beardIds?.length ?? 0) +
        (pack.catalog.combinedIds?.length ?? 0);
      const got = resolved.haircuts.length + resolved.beards.length + resolved.combined.length;
      expect(got).toBe(requested);
    }
  });
});

describe('estilos propios (customStyles)', () => {
  it('un estilo propio válido se añade al final de su categoría', () => {
    const resolved = resolveBrandCatalog({ catalog: { customStyles: [validCustomHair] } });
    const last = resolved.haircuts[resolved.haircuts.length - 1];
    expect(last.id).toBe('corte-de-la-casa');
    expect(last.price).toBe(21);
    expect(last.duration).toBe(50);
    expect(resolved.haircuts).toHaveLength(HAIRCUT_STYLES.length + 1);
  });

  it('sin foto válida no hay estilo propio (http/https solamente)', () => {
    for (const imageUrl of ['javascript:alert(1)', 'data:image/png;base64,xx', 'ftp://x/y.jpg', '', 'no-es-url']) {
      const resolved = resolveBrandCatalog({
        catalog: { customStyles: [{ ...validCustomHair, imageUrl }] },
      });
      expect(resolved.haircuts.some((s) => s.id === 'corte-de-la-casa')).toBe(false);
    }
  });

  it('un id propio nunca pisa un estilo de la biblioteca ni a otro propio', () => {
    const resolved = resolveBrandCatalog({
      catalog: {
        customStyles: [
          { ...validCustomHair, id: 'crop' },
          validCustomHair,
          { ...validCustomHair, name: 'Duplicado' },
        ],
      },
    });
    expect(resolved.haircuts.filter((s) => s.id === 'crop')).toHaveLength(1);
    expect(resolved.haircuts.find((s) => s.id === 'crop')?.name).toBe(HAIRCUT_STYLES.find((s) => s.id === 'crop')?.name);
    expect(resolved.haircuts.filter((s) => s.id === 'corte-de-la-casa')).toHaveLength(1);
  });

  it('un combinado propio va a combinados, con hairId/beardId vacíos', () => {
    const resolved = resolveBrandCatalog({
      catalog: { customStyles: [{ ...validCustomHair, id: 'look-casa', category: 'combined' }] },
    });
    const combined = resolved.combined.find((s) => s.id === 'look-casa');
    expect(combined).toBeDefined();
    expect(combined?.hairId).toBe('');
    expect(combined?.beardId).toBe('');
    expect(resolved.haircuts.some((s) => s.id === 'look-casa')).toBe(false);
  });

  it('los estilos propios de un preset real (Bilbao) resuelven', () => {
    const bilbao = findBrandPresetBySlug('bilbao');
    const resolved = resolveBrandCatalog(bilbao!.config);
    expect(resolved.haircuts.find((s) => s.id === 'corte-somera')?.price).toBe(19);
    expect(resolved.beards.find((s) => s.id === 'barba-del-nervion')?.duration).toBe(30);
  });
});

describe('customStyleToOption: saneado campo a campo', () => {
  it('categoría inválida → null', () => {
    expect(customStyleToOption({ ...validCustomHair, category: 'extra' as never })).toBeNull();
  });

  it('id no-slug o nombre vacío → null', () => {
    expect(customStyleToOption({ ...validCustomHair, id: 'No Vale!' })).toBeNull();
    expect(customStyleToOption({ ...validCustomHair, name: '   ' })).toBeNull();
    expect(customStyleToOption(null as never)).toBeNull();
    expect(customStyleToOption(undefined as never)).toBeNull();
  });

  it('precio inválido cae a 0 y duración inválida a 40', () => {
    for (const price of [-5, NaN, Infinity, '20' as never]) {
      expect(customStyleToOption({ ...validCustomHair, price: price as number })?.price).toBe(0);
    }
    for (const duration of [0, -10, NaN, 'x' as never]) {
      expect(customStyleToOption({ ...validCustomHair, duration: duration as number })?.duration).toBe(40);
    }
  });

  it('la duración se redondea y el precio 0 es válido', () => {
    expect(customStyleToOption({ ...validCustomHair, duration: 33.6 })?.duration).toBe(34);
    expect(customStyleToOption({ ...validCustomHair, price: 0 })?.price).toBe(0);
  });

  it('nombre y descripción se acotan; sin descripción hay texto de la casa', () => {
    const long = customStyleToOption({
      ...validCustomHair,
      name: 'N'.repeat(120),
      description: undefined,
    });
    expect(long?.name).toHaveLength(60);
    expect(long?.description).toBe('Estilo propio de la casa, definido por la barbería.');
  });

  it('el prompt de IA nace del nombre y la descripción saneados', () => {
    const option = customStyleToOption(validCustomHair);
    expect(option?.aiPrompt).toContain('«Corte de la Casa»');
    expect(option?.aiPrompt).toContain('El corte propio de esta barbería.');
  });

  it('customCombinedToOption reutiliza el saneado y descarta igual', () => {
    expect(customCombinedToOption({ ...validCustomHair, imageUrl: 'data:x' })).toBeNull();
    expect(customCombinedToOption(validCustomHair)?.id).toBe('corte-de-la-casa');
  });
});
