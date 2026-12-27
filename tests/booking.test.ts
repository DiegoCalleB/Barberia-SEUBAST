// Tests unitarios de la reserva: bookingStyle.ts (resolución del
// estilo inicial contra el catálogo de la marca), bookingMessage.ts
// (mensaje de WhatsApp enriquecido) y maintenance.ts (recordatorio
// «te tocaría volver sobre el…»).
import { describe, expect, it } from 'vitest';

import { resolveBrandCatalog } from '../src/lib/catalog';
import {
  buildBookingWhatsappMessage,
  formatEuroAmount,
  styleSheetUrl,
} from '../src/lib/bookingMessage';
import { resolveInitialBookingStyle } from '../src/lib/bookingStyle';
import {
  buildMaintenanceReminder,
  maintenanceReturnDate,
  parseMaintenanceDays,
} from '../src/lib/maintenance';

const fullCatalog = resolveBrandCatalog({});

describe('resolveInitialBookingStyle', () => {
  it('un combinado del catálogo cae en el servicio combinado (regresión Fase 9)', () => {
    const resolved = resolveInitialBookingStyle(fullCatalog, 'look-urban-taper');
    expect(resolved.category).toBe('combined');
    expect(resolved.serviceId).toBe('corte-arreglo-barba-tradicional');
    expect(resolved.style?.id).toBe('look-urban-taper');
  });

  it('pelo y barba caen en su servicio', () => {
    const hair = resolveInitialBookingStyle(fullCatalog, 'crop');
    expect(hair.category).toBe('hair');
    expect(hair.serviceId).toBe('corte-pelo');
    const beard = resolveInitialBookingStyle(fullCatalog, 'beard-short');
    expect(beard.category).toBe('beard');
    expect(beard.serviceId).toBe('perfilado-barba-maquina');
  });

  it('precedencia: si un id está en combinados y en pelo, manda combinados', () => {
    const clash = {
      haircuts: [{ id: 'mismo', price: 10, duration: 30 }],
      beards: [],
      combined: [{ id: 'mismo', price: 20, duration: 50, hairId: '', beardId: '' }],
    } as never;
    const resolved = resolveInitialBookingStyle(clash, 'mismo');
    expect(resolved.category).toBe('combined');
    expect(resolved.style?.price).toBe(20);
  });

  it('un estilo que la barbería NO ofrece no se resuelve, aunque exista en la biblioteca', () => {
    const restricted = resolveBrandCatalog({ catalog: { haircutIds: ['fade'] } });
    const resolved = resolveInitialBookingStyle(restricted, 'crop');
    expect(resolved.style).toBeNull();
    expect(resolved.category).toBe('beard');
  });

  it('un estilo propio de la casa sí se resuelve en su marca', () => {
    const withCustom = resolveBrandCatalog({
      catalog: {
        customStyles: [
          {
            id: 'look-de-la-casa',
            name: 'Look de la Casa',
            category: 'combined',
            imageUrl: 'https://example.com/look.jpg',
            price: 30,
            duration: 60,
          },
        ],
      },
    });
    const resolved = resolveInitialBookingStyle(withCustom, 'look-de-la-casa');
    expect(resolved.category).toBe('combined');
    expect(resolved.style?.price).toBe(30);
  });

  it('id «pelo+barba» compone el estilo con el descuento de combinado (15 %) y −10 min con suelo 30', () => {
    const resolved = resolveInitialBookingStyle(fullCatalog, 'crop+beard-short');
    expect(resolved.category).toBe('combined');
    expect(resolved.style?.price).toBe(Math.round((16.9 + 9) * 0.85));
    expect(resolved.style?.duration).toBe(Math.max(35 + 15 - 10, 30));
    expect(resolved.style?.name).toContain('&');
    expect(resolved.style?.id).toBe('crop+beard-short');
  });

  it('id «pelo+barba» con una parte que la barbería no ofrece → estilo null, categoría combinado', () => {
    const resolved = resolveInitialBookingStyle(fullCatalog, 'crop+no-existe');
    expect(resolved.style).toBeNull();
    expect(resolved.category).toBe('combined');
    expect(resolved.serviceId).toBe('corte-arreglo-barba-tradicional');
  });

  it('custom-reference usa la categoría del estilo de referencia parseado', () => {
    const both = resolveInitialBookingStyle(fullCatalog, 'custom-reference', { category: 'both' });
    expect(both.category).toBe('combined');
    const hair = resolveInitialBookingStyle(fullCatalog, 'custom-reference', { category: 'hair' });
    expect(hair.category).toBe('hair');
    expect(hair.serviceId).toBe('corte-pelo');
    const beard = resolveInitialBookingStyle(fullCatalog, 'custom-reference', { category: 'beard' });
    expect(beard.category).toBe('beard');
    const rara = resolveInitialBookingStyle(fullCatalog, 'custom-reference', { category: 'otra' });
    expect(rara.category).toBe('combined');
  });

  it('custom-reference sin estilo parseado y id desconocido → null con el servicio por defecto', () => {
    for (const id of ['custom-reference', 'no-existe', '']) {
      const resolved = resolveInitialBookingStyle(fullCatalog, id);
      expect(resolved.style).toBeNull();
      expect(resolved.category).toBe('beard');
      expect(resolved.serviceId).toBe('perfilado-barba-maquina');
    }
  });
});

describe('formatEuroAmount', () => {
  it('enteros sin decimales; con céntimos, dos decimales', () => {
    expect(formatEuroAmount(18)).toBe('18');
    expect(formatEuroAmount(0)).toBe('0');
    expect(formatEuroAmount(18.9)).toBe('18.90');
    expect(formatEuroAmount(18.95)).toBe('18.95');
  });
});

describe('styleSheetUrl', () => {
  const origin = 'https://barberia-seubast.vercel.app';

  it('con marca → /b/<slug>/estilos/<id>; sin marca → /estilos/<id>', () => {
    expect(styleSheetUrl({ origin, brandSlug: 'salamanca', styleId: 'pompadour' })).toBe(
      'https://barberia-seubast.vercel.app/b/salamanca/estilos/pompadour'
    );
    expect(styleSheetUrl({ origin, styleId: 'pompadour' })).toBe(
      'https://barberia-seubast.vercel.app/estilos/pompadour'
    );
  });

  it('el origen se limpia de barras finales y espacios', () => {
    expect(styleSheetUrl({ origin: ' https://x.es/// ', styleId: 'crop' })).toBe(
      'https://x.es/estilos/crop'
    );
  });

  it('sin ficha no hay enlace: combinado dinámico, referencia propia, sin id o sin origen', () => {
    expect(styleSheetUrl({ origin, styleId: 'crop+beard-short' })).toBeNull();
    expect(styleSheetUrl({ origin, styleId: 'custom-reference' })).toBeNull();
    expect(styleSheetUrl({ origin, styleId: null })).toBeNull();
    expect(styleSheetUrl({ origin, styleId: undefined })).toBeNull();
    expect(styleSheetUrl({ origin: '', styleId: 'crop' })).toBeNull();
    expect(styleSheetUrl({ origin: '   ', styleId: 'crop' })).toBeNull();
  });
});

describe('buildBookingWhatsappMessage', () => {
  const base = {
    shopName: 'ZAZPI KALEAK',
    summary: 'Resumen de la ficha técnica.',
    origin: 'https://barberia-seubast.vercel.app',
  };

  it('mensaje mínimo: saludo, instrucción y resumen, sin bloque de estilo', () => {
    const message = buildBookingWhatsappMessage(base);
    expect(message.split('\n')).toEqual([
      'Hola ZAZPI KALEAK 👋',
      'Quiero confirmar mi cita con esta Ficha Técnica:',
      '',
      'Resumen de la ficha técnica.',
    ]);
  });

  it('sin nombre de tienda saluda a SEUBAST (la marca por defecto)', () => {
    expect(buildBookingWhatsappMessage({ ...base, shopName: '' }).split('\n')[0]).toBe(
      'Hola SEUBAST 👋'
    );
  });

  it('con estilo: nombre, precio formateado, duración redondeada y enlace a su ficha', () => {
    const message = buildBookingWhatsappMessage({
      ...base,
      styleName: 'Corte Somera',
      stylePrice: 19,
      styleDuration: 45.4,
      styleId: 'corte-somera',
      brandSlug: 'bilbao',
    });
    expect(message).toContain('Estilo: Corte Somera');
    expect(message).toContain('Precio: 19 €');
    expect(message).toContain('Duración: 45 min');
    expect(message).toContain(
      'Ficha del estilo: https://barberia-seubast.vercel.app/b/bilbao/estilos/corte-somera'
    );
  });

  it('precio con céntimos sale con dos decimales; precio 0 también se anuncia', () => {
    expect(buildBookingWhatsappMessage({ ...base, stylePrice: 18.9 })).toContain('Precio: 18.90 €');
    expect(buildBookingWhatsappMessage({ ...base, stylePrice: 0 })).toContain('Precio: 0 €');
  });

  it('valores que no valen no salen: precio NaN, duración 0 o negativa', () => {
    const message = buildBookingWhatsappMessage({
      ...base,
      stylePrice: NaN,
      styleDuration: 0,
    });
    expect(message).not.toContain('Precio:');
    expect(message).not.toContain('Duración:');
    expect(buildBookingWhatsappMessage({ ...base, styleDuration: -20 })).not.toContain('Duración:');
  });

  it('un combinado dinámico no lleva enlace inventado', () => {
    const message = buildBookingWhatsappMessage({
      ...base,
      styleName: 'Crop & Barba',
      styleId: 'crop+beard-short',
    });
    expect(message).toContain('Estilo: Crop & Barba');
    expect(message).not.toContain('Ficha del estilo:');
  });
});

describe('maintenance: recordatorio de vuelta', () => {
  it('parseMaintenanceDays toma el día mayor de la horquilla', () => {
    expect(parseMaintenanceDays('Cada 15–20 días')).toBe(20);
    expect(parseMaintenanceDays('Cada 10-14 días')).toBe(14);
    expect(parseMaintenanceDays('Cada 7 días')).toBe(7);
  });

  it('sin números (o solo ceros) no hay recordatorio', () => {
    expect(parseMaintenanceDays('Cuando lo notes')).toBeNull();
    expect(parseMaintenanceDays('Cada 0 días')).toBeNull();
    expect(parseMaintenanceDays('')).toBeNull();
    expect(parseMaintenanceDays(null)).toBeNull();
    expect(parseMaintenanceDays(undefined)).toBeNull();
  });

  it('maintenanceReturnDate suma días sin mutar la fecha de la cita', () => {
    const booking = new Date(2026, 0, 15);
    const back = maintenanceReturnDate(booking, 20);
    expect(back.getFullYear()).toBe(2026);
    expect(back.getMonth()).toBe(1);
    expect(back.getDate()).toBe(4);
    expect(booking.getDate()).toBe(15);
  });

  it('buildMaintenanceReminder: línea completa o null si falta algo', () => {
    const style = { barberRecipe: { maintenanceDays: 'Cada 15–20 días' } };
    const reminder = buildMaintenanceReminder(style, new Date(2026, 0, 15));
    expect(reminder).toMatch(/^Te tocaría volver sobre el /);
    expect(reminder).toContain('4 de febrero');
    expect(buildMaintenanceReminder(null, new Date())).toBeNull();
    expect(buildMaintenanceReminder(style, null)).toBeNull();
    expect(buildMaintenanceReminder({}, new Date())).toBeNull();
    expect(buildMaintenanceReminder({ barberRecipe: null }, new Date())).toBeNull();
    expect(
      buildMaintenanceReminder({ barberRecipe: { maintenanceDays: 'Sin cadencia' } }, new Date())
    ).toBeNull();
  });
});
