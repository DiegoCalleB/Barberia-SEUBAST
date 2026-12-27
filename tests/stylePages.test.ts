// Tests unitarios de src/lib/stylePages.ts: aplanado del catálogo a
// fichas, constructores de meta descriptions (únicas por ficha desde
// la PR #24), rutas públicas y resolución del deep link ?estilo=.
import { describe, expect, it } from 'vitest';

import { resolveBrandCatalog } from '../src/lib/catalog';
import { findBrandPresetBySlug } from '../src/lib/brands';
import {
  allGlobalStyles,
  brandStyleDescription,
  brandStylePath,
  brandStylesIndexPath,
  brandsOfferingStyle,
  catalogEntries,
  findStyleEntry,
  globalStyleDescription,
  mirrorUrlForStyle,
  resolveStyleDeepLink,
  stylePath,
  stylesIndexPath,
} from '../src/lib/stylePages';

const entries = allGlobalStyles();

describe('catalogEntries: aplanado con orden pelo → barba → combinados', () => {
  it('las categorías van agrupadas y en orden', () => {
    const categories = entries.map((e) => e.category);
    const firstBeard = categories.indexOf('beard');
    const firstCombined = categories.indexOf('combined');
    expect(categories.slice(0, firstBeard).every((c) => c === 'hair')).toBe(true);
    expect(categories.slice(firstBeard, firstCombined).every((c) => c === 'beard')).toBe(true);
    expect(categories.slice(firstCombined).every((c) => c === 'combined')).toBe(true);
  });

  it('los combinados conservan hairId/beardId y los de pelo llevan receta', () => {
    const combined = entries.find((e) => e.id === 'look-urban-taper');
    expect(combined?.hairId).toBe('taper-fade');
    expect(combined?.beardId).toBe('beard-short');
    const hair = entries.find((e) => e.id === 'taper-fade');
    expect(hair?.recipe?.maintenanceDays).toBe('Cada 15–20 días');
  });

  it('un combinado propio de la casa entra sin hairId/beardId', () => {
    const catalog = resolveBrandCatalog({
      catalog: {
        customStyles: [
          {
            id: 'look-casa',
            name: 'Look Casa',
            category: 'combined',
            imageUrl: 'https://example.com/l.jpg',
          },
        ],
      },
    });
    const entry = catalogEntries(catalog).find((e) => e.id === 'look-casa');
    expect(entry?.category).toBe('combined');
    expect(entry?.hairId).toBeUndefined();
    expect(entry?.beardId).toBeUndefined();
  });

  it('findStyleEntry: por id; null/undefined/desconocido → undefined', () => {
    expect(findStyleEntry(entries, 'crop')?.name).toBe('French Crop / César');
    expect(findStyleEntry(entries, 'no-existe')).toBeUndefined();
    expect(findStyleEntry(entries, null)).toBeUndefined();
    expect(findStyleEntry(entries, undefined)).toBeUndefined();
    expect(findStyleEntry([], 'crop')).toBeUndefined();
  });
});

describe('meta descriptions de las fichas (PR #24)', () => {
  it('la global: nombre, descripción, precio orientativo con 2 decimales y duración', () => {
    const entry = findStyleEntry(entries, 'taper-fade')!;
    expect(globalStyleDescription(entry)).toBe(
      `Low Taper Fade — ${entry.description} Precio orientativo: €16.90 · 40 min.`
    );
  });

  it('la de marca: nombre, barbería con distrito, precio y duración', () => {
    const salamanca = findBrandPresetBySlug('salamanca')!;
    const brandEntries = catalogEntries(resolveBrandCatalog(salamanca.config));
    const entry = findStyleEntry(brandEntries, 'pompadour')!;
    expect(
      brandStyleDescription(entry, {
        shopName: salamanca.config.shopName,
        shopDistrict: salamanca.config.shopDistrict,
      })
    ).toBe(
      `Pompadour / Tupé Clásico en SALAMANCA CLUB (Barrio de Salamanca · Madrid): ${entry.description} Precio: €${entry.price.toFixed(2)} · ${entry.duration} min.`
    );
  });

  it('TODAS las descriptions globales son distintas entre sí', () => {
    const descriptions = entries.map((e) => globalStyleDescription(e));
    expect(new Set(descriptions).size).toBe(descriptions.length);
  });

  it('TODAS las descriptions de una marca son distintas entre sí', () => {
    const bilbao = findBrandPresetBySlug('bilbao')!;
    const brandEntries = catalogEntries(resolveBrandCatalog(bilbao.config));
    const descriptions = brandEntries.map((e) =>
      brandStyleDescription(e, {
        shopName: bilbao.config.shopName,
        shopDistrict: bilbao.config.shopDistrict,
      })
    );
    expect(new Set(descriptions).size).toBe(descriptions.length);
  });
});

describe('rutas públicas', () => {
  it('índices y fichas, globales y de marca', () => {
    expect(stylesIndexPath()).toBe('/estilos');
    expect(stylePath('crop')).toBe('/estilos/crop');
    expect(brandStylesIndexPath('salamanca')).toBe('/b/salamanca/estilos');
    expect(brandStylePath('salamanca', 'crop')).toBe('/b/salamanca/estilos/crop');
  });

  it('mirrorUrlForStyle: ancla del estilista y estilo codificado en la query', () => {
    expect(mirrorUrlForStyle('crop')).toBe('/?estilo=crop#ai-stylist');
    expect(mirrorUrlForStyle('crop', 'salamanca')).toBe('/b/salamanca?estilo=crop#ai-stylist');
    expect(mirrorUrlForStyle('crop+beard-short')).toBe('/?estilo=crop%2Bbeard-short#ai-stylist');
    expect(mirrorUrlForStyle('crop', null)).toBe('/?estilo=crop#ai-stylist');
  });
});

describe('brandsOfferingStyle', () => {
  it('un estilo de la biblioteca lo ofrece al menos la marca por defecto', () => {
    const offering = brandsOfferingStyle('taper-fade');
    expect(offering.length).toBeGreaterThanOrEqual(1);
    expect(offering.some((p) => p.slug === 'seubast')).toBe(true);
  });

  it('un estilo propio solo lo ofrece su barbería', () => {
    expect(brandsOfferingStyle('corte-somera').map((p) => p.slug)).toEqual(['bilbao']);
  });

  it('un id inexistente no lo ofrece nadie', () => {
    expect(brandsOfferingStyle('no-existe')).toEqual([]);
  });
});

describe('resolveStyleDeepLink: ?estilo= → selección del espejo', () => {
  it('pelo → solo pelo; barba → solo barba', () => {
    expect(resolveStyleDeepLink(entries, 'crop')).toEqual({
      hairId: 'crop',
      beardId: null,
      category: 'hair',
    });
    expect(resolveStyleDeepLink(entries, 'beard-short')).toEqual({
      hairId: null,
      beardId: 'beard-short',
      category: 'beard',
    });
  });

  it('combinado de biblioteca → las dos partes, categoría both', () => {
    expect(resolveStyleDeepLink(entries, 'look-urban-taper')).toEqual({
      hairId: 'taper-fade',
      beardId: 'beard-short',
      category: 'both',
    });
  });

  it('combinado propio sin partes en el catálogo → null (el espejo ignora el parámetro)', () => {
    const catalog = resolveBrandCatalog({
      catalog: {
        customStyles: [
          { id: 'look-casa', name: 'Look Casa', category: 'combined', imageUrl: 'https://e.com/l.jpg' },
        ],
      },
    });
    expect(resolveStyleDeepLink(catalogEntries(catalog), 'look-casa')).toBeNull();
  });

  it('combinado con solo una parte presente en este catálogo → solo esa parte', () => {
    const partial = entries.filter((e) => e.id !== 'beard-short');
    expect(resolveStyleDeepLink(partial, 'look-urban-taper')).toEqual({
      hairId: 'taper-fade',
      beardId: null,
      category: 'both',
    });
  });

  it('estilo ausente o parámetro vacío → null', () => {
    expect(resolveStyleDeepLink(entries, 'no-existe')).toBeNull();
    expect(resolveStyleDeepLink(entries, null)).toBeNull();
    expect(resolveStyleDeepLink(entries, undefined)).toBeNull();
    expect(resolveStyleDeepLink(entries, '')).toBeNull();
  });
});
