// Tests unitarios de src/lib/catalogOverrides.ts: saneado de los
// overrides del barbero, persistencia en almacenamiento y aplicación
// sobre el catálogo resuelto.
import { describe, expect, it } from 'vitest';

import { resolveBrandCatalog } from '../src/lib/catalog';
import {
  applyCatalogOverrides,
  catalogOverridesKey,
  hasCatalogOverrides,
  readCatalogOverrides,
  sanitizeCatalogOverrides,
  writeCatalogOverrides,
} from '../src/lib/catalogOverrides';
import { MemoryStorage } from './helpers';

describe('sanitizeCatalogOverrides', () => {
  it('lo que no es un objeto plano → {}', () => {
    expect(sanitizeCatalogOverrides(null)).toEqual({});
    expect(sanitizeCatalogOverrides([])).toEqual({});
    expect(sanitizeCatalogOverrides('x')).toEqual({});
  });

  it('precio: fuera de [0, 999] o no numérico se descarta; se redondea a céntimos', () => {
    expect(sanitizeCatalogOverrides({ crop: { price: -1 } })).toEqual({});
    expect(sanitizeCatalogOverrides({ crop: { price: 1000 } })).toEqual({});
    expect(sanitizeCatalogOverrides({ crop: { price: NaN } })).toEqual({});
    expect(sanitizeCatalogOverrides({ crop: { price: '20' as never } })).toEqual({});
    expect(sanitizeCatalogOverrides({ crop: { price: 0 } })).toEqual({ crop: { price: 0 } });
    expect(sanitizeCatalogOverrides({ crop: { price: 999 } })).toEqual({ crop: { price: 999 } });
    expect(sanitizeCatalogOverrides({ crop: { price: 19.999 } })).toEqual({ crop: { price: 20 } });
  });

  it('duración: entera dentro de [5, 240]; fuera, se descarta', () => {
    expect(sanitizeCatalogOverrides({ crop: { duration: 4 } })).toEqual({});
    expect(sanitizeCatalogOverrides({ crop: { duration: 241 } })).toEqual({});
    expect(sanitizeCatalogOverrides({ crop: { duration: 5 } })).toEqual({ crop: { duration: 5 } });
    expect(sanitizeCatalogOverrides({ crop: { duration: 240 } })).toEqual({ crop: { duration: 240 } });
    expect(sanitizeCatalogOverrides({ crop: { duration: 30.6 } })).toEqual({ crop: { duration: 31 } });
  });

  it('active solo vale si es booleano; un override que queda vacío desaparece', () => {
    expect(sanitizeCatalogOverrides({ crop: { active: 'si' as never } })).toEqual({});
    expect(sanitizeCatalogOverrides({ crop: { active: false } })).toEqual({ crop: { active: false } });
    expect(sanitizeCatalogOverrides({ crop: { active: true, price: -3 } })).toEqual({
      crop: { active: true },
    });
  });

  it('las claves se sanean como slugs: mayúsculas bajan, basura fuera', () => {
    expect(sanitizeCatalogOverrides({ CROP: { price: 10 } })).toEqual({ crop: { price: 10 } });
    expect(sanitizeCatalogOverrides({ 'no vale!': { price: 10 } })).toEqual({});
    expect(sanitizeCatalogOverrides({ crop: null, fade: { price: 12 } })).toEqual({
      fade: { price: 12 },
    });
  });
});

describe('persistencia (read/write)', () => {
  it('la clave es por marca: barberia:<slug>:catalog-overrides', () => {
    expect(catalogOverridesKey('salamanca')).toBe('barberia:salamanca:catalog-overrides');
  });

  it('ida y vuelta: lo guardado saneado se lee igual', () => {
    const storage = new MemoryStorage();
    writeCatalogOverrides(storage, 'salamanca', { crop: { price: 18, active: true } });
    expect(readCatalogOverrides(storage, 'salamanca')).toEqual({ crop: { price: 18, active: true } });
    expect(readCatalogOverrides(storage, 'malasana')).toEqual({});
  });

  it('guardar vacío borra la clave entera (restablecer sin rastro)', () => {
    const storage = new MemoryStorage();
    writeCatalogOverrides(storage, 'salamanca', { crop: { price: 18 } });
    expect(storage.has(catalogOverridesKey('salamanca'))).toBe(true);
    writeCatalogOverrides(storage, 'salamanca', {});
    expect(storage.has(catalogOverridesKey('salamanca'))).toBe(false);
  });

  it('guardar algo que se sanea a vacío también borra la clave', () => {
    const storage = new MemoryStorage();
    writeCatalogOverrides(storage, 'salamanca', { crop: { price: -50 } });
    expect(storage.has(catalogOverridesKey('salamanca'))).toBe(false);
  });

  it('almacenamiento corrupto → {} sin lanzar', () => {
    const storage = new MemoryStorage();
    storage.setItem(catalogOverridesKey('salamanca'), '{json roto');
    expect(readCatalogOverrides(storage, 'salamanca')).toEqual({});
    storage.setItem(catalogOverridesKey('salamanca'), '["un","array"]');
    expect(readCatalogOverrides(storage, 'salamanca')).toEqual({});
    storage.setItem(catalogOverridesKey('salamanca'), '{"crop":{"price":"gratis"}}');
    expect(readCatalogOverrides(storage, 'salamanca')).toEqual({});
  });

  it('un almacenamiento que lanza al escribir no rompe la app', () => {
    const throwing = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceeded');
      },
      removeItem: () => {
        throw new Error('bloqueado');
      },
    };
    expect(() => writeCatalogOverrides(throwing, 'x', { crop: { price: 1 } })).not.toThrow();
    expect(() => writeCatalogOverrides(throwing, 'x', {})).not.toThrow();
  });

  it('hasCatalogOverrides refleja si queda algo aplicable', () => {
    expect(hasCatalogOverrides({})).toBe(false);
    expect(hasCatalogOverrides({ crop: { active: true } })).toBe(true);
  });
});

describe('applyCatalogOverrides', () => {
  const catalog = resolveBrandCatalog({});

  it('sin overrides devuelve EL MISMO objeto (los consumidores memoizan)', () => {
    expect(applyCatalogOverrides(catalog, {})).toBe(catalog);
  });

  it('active:false apaga el estilo en su lista; el resto queda intacto', () => {
    const applied = applyCatalogOverrides(catalog, { crop: { active: false } });
    expect(applied.haircuts.some((s) => s.id === 'crop')).toBe(false);
    expect(applied.haircuts).toHaveLength(catalog.haircuts.length - 1);
    expect(applied.beards).toEqual(catalog.beards);
    expect(applied.combined).toEqual(catalog.combined);
  });

  it('precio y duración del override ganan campo a campo', () => {
    const applied = applyCatalogOverrides(catalog, {
      crop: { price: 20 },
      'beard-short': { duration: 25 },
    });
    expect(applied.haircuts.find((s) => s.id === 'crop')?.price).toBe(20);
    expect(applied.haircuts.find((s) => s.id === 'crop')?.duration).toBe(
      catalog.haircuts.find((s) => s.id === 'crop')?.duration
    );
    expect(applied.beards.find((s) => s.id === 'beard-short')?.duration).toBe(25);
  });

  it('también aplica a combinados', () => {
    const applied = applyCatalogOverrides(catalog, {
      'look-executive': { active: false, price: 30 },
    });
    expect(applied.combined.some((s) => s.id === 'look-executive')).toBe(false);
  });

  it('un override para un id inexistente no crea estilos fantasma', () => {
    const applied = applyCatalogOverrides(catalog, { fantasma: { price: 1 } });
    expect(applied.haircuts).toHaveLength(catalog.haircuts.length);
    expect(applied.beards).toHaveLength(catalog.beards.length);
    expect(applied.combined).toHaveLength(catalog.combined.length);
  });

  it('el catálogo de entrada no se muta', () => {
    const before = JSON.stringify(catalog);
    applyCatalogOverrides(catalog, { crop: { price: 1, active: false } });
    expect(JSON.stringify(catalog)).toBe(before);
  });
});
