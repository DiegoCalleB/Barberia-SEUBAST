// Tests unitarios de src/lib/brandOverrides.ts: enlace de reservas y
// tema del panel comparten UNA clave de almacenamiento.
//
// REGRESIÓN FIJADA AQUÍ: enlace y tema viven en el mismo objeto de
// overrides; guardar uno pisando el objeto entero sin fusionar lo
// leído borraba el otro (bug real cazado en la PR #21). Estos tests
// fijan el flujo correcto del panel: leer → fusionar el campo que
// cambia → guardar, en los dos órdenes.
import { describe, expect, it } from 'vitest';

import {
  bookingButtonLabel,
  brandOverridesKey,
  hasBrandOverrides,
  readBrandOverrides,
  resolveBookingUrl,
  sanitizeBrandOverrides,
  writeBrandOverrides,
} from '../src/lib/brandOverrides';
import { MemoryStorage } from './helpers';

const FRESHA = 'https://www.fresha.com/a/mi-barberia';

describe('sanitizeBrandOverrides', () => {
  it('lo que no es un objeto plano → {}', () => {
    expect(sanitizeBrandOverrides(null)).toEqual({});
    expect(sanitizeBrandOverrides([])).toEqual({});
    expect(sanitizeBrandOverrides('x')).toEqual({});
  });

  it('el enlace solo vale http/https; el resto se descarta entero', () => {
    expect(sanitizeBrandOverrides({ bookingUrl: FRESHA }).bookingUrl).toContain('fresha.com');
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'ftp://x.es', 'www.fresha.com', '', 42]) {
      expect(sanitizeBrandOverrides({ bookingUrl: bad as never })).toEqual({});
    }
  });

  it('el tema se sanea con las reglas de brandTheme', () => {
    expect(sanitizeBrandOverrides({ theme: { accent: '#c9a227', ambience: 'neon' } })).toEqual({
      theme: { accent: '#C9A227' },
    });
    expect(sanitizeBrandOverrides({ theme: {} })).toEqual({});
    expect(sanitizeBrandOverrides({ theme: 'urbano' as never })).toEqual({});
  });

  it('enlace y tema conviven en el mismo objeto saneado', () => {
    const clean = sanitizeBrandOverrides({
      bookingUrl: FRESHA,
      theme: { ambience: 'urbano' },
    });
    expect(clean.bookingUrl).toContain('fresha.com');
    expect(clean.theme).toEqual({ ambience: 'urbano' });
  });
});

describe('persistencia y regresión del borrado cruzado', () => {
  it('la clave es por marca: barberia:<slug>:brand-overrides', () => {
    expect(brandOverridesKey('salamanca')).toBe('barberia:salamanca:brand-overrides');
  });

  it('guardar el tema DESPUÉS del enlace (fusionando lo leído) no pierde el enlace', () => {
    const storage = new MemoryStorage();
    writeBrandOverrides(storage, 'salamanca', { bookingUrl: FRESHA });
    const current = readBrandOverrides(storage, 'salamanca');
    writeBrandOverrides(storage, 'salamanca', { ...current, theme: { ambience: 'urbano' } });
    const after = readBrandOverrides(storage, 'salamanca');
    expect(after.bookingUrl).toContain('fresha.com');
    expect(after.theme).toEqual({ ambience: 'urbano' });
  });

  it('guardar el enlace DESPUÉS del tema (fusionando lo leído) no pierde el tema', () => {
    const storage = new MemoryStorage();
    writeBrandOverrides(storage, 'salamanca', { theme: { accent: '#2F6690' } });
    const current = readBrandOverrides(storage, 'salamanca');
    writeBrandOverrides(storage, 'salamanca', { ...current, bookingUrl: FRESHA });
    const after = readBrandOverrides(storage, 'salamanca');
    expect(after.theme).toEqual({ accent: '#2F6690' });
    expect(after.bookingUrl).toContain('fresha.com');
  });

  it('guardar vacío borra la clave (restablecer sin rastro)', () => {
    const storage = new MemoryStorage();
    writeBrandOverrides(storage, 'salamanca', { bookingUrl: FRESHA });
    writeBrandOverrides(storage, 'salamanca', {});
    expect(storage.has(brandOverridesKey('salamanca'))).toBe(false);
    expect(readBrandOverrides(storage, 'salamanca')).toEqual({});
  });

  it('almacenamiento corrupto → {} sin lanzar; los overrides son por marca', () => {
    const storage = new MemoryStorage();
    storage.setItem(brandOverridesKey('salamanca'), '{roto');
    expect(readBrandOverrides(storage, 'salamanca')).toEqual({});
    writeBrandOverrides(storage, 'salamanca', { bookingUrl: FRESHA });
    expect(readBrandOverrides(storage, 'malasana')).toEqual({});
    expect(hasBrandOverrides(readBrandOverrides(storage, 'salamanca'))).toBe(true);
    expect(hasBrandOverrides({})).toBe(false);
  });
});

describe('resolveBookingUrl', () => {
  it('el override del panel gana a la configuración de la marca', () => {
    expect(
      resolveBookingUrl({ bookingUrl: 'https://booksy.com/marca' }, { bookingUrl: FRESHA })
    ).toContain('fresha.com');
  });

  it('sin override válido cae a la configuración; sin ninguno, null', () => {
    expect(resolveBookingUrl({ bookingUrl: 'https://booksy.com/marca' }, {})).toContain('booksy.com');
    expect(resolveBookingUrl({}, {})).toBeNull();
    expect(resolveBookingUrl({ bookingUrl: undefined }, { bookingUrl: undefined })).toBeNull();
  });

  it('un override inválido no tapa la configuración válida', () => {
    expect(
      resolveBookingUrl(
        { bookingUrl: 'https://booksy.com/marca' },
        { bookingUrl: 'javascript:alert(1)' }
      )
    ).toContain('booksy.com');
  });
});

describe('bookingButtonLabel', () => {
  it('dice el sistema cuando el dominio es Fresha o Booksy (también subdominios)', () => {
    expect(bookingButtonLabel('https://www.fresha.com/a/x')).toBe('Reservar en Fresha');
    expect(bookingButtonLabel('https://fresha.com')).toBe('Reservar en Fresha');
    expect(bookingButtonLabel('https://mi-salon.booksy.com/reserva')).toBe('Reservar en Booksy');
  });

  it('dominios que solo PARECEN Fresha/Booksy no se anuncian como tales', () => {
    expect(bookingButtonLabel('https://fresha.com.evil.com/x')).toBe('Reservar tu cita');
    expect(bookingButtonLabel('https://mifresha.com')).toBe('Reservar tu cita');
    expect(bookingButtonLabel('https://booksy-falso.es')).toBe('Reservar tu cita');
  });

  it('cualquier otro sistema o una URL inválida → etiqueta neutra', () => {
    expect(bookingButtonLabel('https://miagenda.es/reservas')).toBe('Reservar tu cita');
    expect(bookingButtonLabel('no es una url')).toBe('Reservar tu cita');
    expect(bookingButtonLabel('')).toBe('Reservar tu cita');
  });
});
