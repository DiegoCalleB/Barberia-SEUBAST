// Tests unitarios de src/lib/brandTheme.ts: saneado de acento y
// ambiente, resolución config → override y derivados de color (WCAG).
import { describe, expect, it } from 'vitest';

import {
  ACCENT_PALETTE,
  AMBIENCE_META,
  brandThemeCssVars,
  brandThemeStyleText,
  effectiveAccent,
  hasBrandTheme,
  readableInkOn,
  relativeLuminance,
  resolveBrandTheme,
  sanitizeAccentColor,
  sanitizeAmbience,
  sanitizeBrandTheme,
  shade,
} from '../src/lib/brandTheme';

describe('sanitizeAccentColor', () => {
  it('acepta #RRGGBB y normaliza a mayúsculas', () => {
    expect(sanitizeAccentColor('#c9a227')).toBe('#C9A227');
    expect(sanitizeAccentColor('#E4572E')).toBe('#E4572E');
    expect(sanitizeAccentColor('  #2f6690  ')).toBe('#2F6690');
  });

  it('rechaza todo lo que no sea #RRGGBB exacto', () => {
    for (const bad of ['#FFF', '#C9A22', '#C9A2270', 'C9A227', 'gold', 'rgb(201,162,39)', '#GGGGGG', '', 123, null, undefined, {}]) {
      expect(sanitizeAccentColor(bad)).toBeNull();
    }
  });
});

describe('sanitizeAmbience', () => {
  it('acepta solo la lista blanca, tal cual', () => {
    expect(sanitizeAmbience('clasico')).toBe('clasico');
    expect(sanitizeAmbience('urbano')).toBe('urbano');
    expect(sanitizeAmbience('minimal')).toBe('minimal');
  });

  it('rechaza variantes y desconocidos', () => {
    for (const bad of ['URBANO', 'Clasico', 'vintage', '', ' urbano', 42, null, undefined]) {
      expect(sanitizeAmbience(bad)).toBeNull();
    }
  });
});

describe('sanitizeBrandTheme', () => {
  it('lo que no es un objeto plano → tema vacío', () => {
    expect(sanitizeBrandTheme(null)).toEqual({});
    expect(sanitizeBrandTheme('urbano')).toEqual({});
    expect(sanitizeBrandTheme([])).toEqual({});
    expect(sanitizeBrandTheme(7)).toEqual({});
  });

  it('conserva los campos válidos y descarta los inválidos, campo a campo', () => {
    expect(sanitizeBrandTheme({ accent: '#c9a227', ambience: 'urbano' })).toEqual({
      accent: '#C9A227',
      ambience: 'urbano',
    });
    expect(sanitizeBrandTheme({ accent: 'red', ambience: 'urbano' })).toEqual({ ambience: 'urbano' });
    expect(sanitizeBrandTheme({ accent: '#C9A227', ambience: 'neon' })).toEqual({ accent: '#C9A227' });
    expect(sanitizeBrandTheme({ accent: 'red', ambience: 'neon' })).toEqual({});
  });
});

describe('resolveBrandTheme: el override gana campo a campo', () => {
  it('sin tema en ningún sitio → null (diseño de siempre)', () => {
    expect(resolveBrandTheme({})).toBeNull();
    expect(resolveBrandTheme({}, null)).toBeNull();
    expect(resolveBrandTheme({}, {})).toBeNull();
    expect(resolveBrandTheme({ theme: {} }, {})).toBeNull();
  });

  it('solo configuración → ese tema', () => {
    expect(resolveBrandTheme({ theme: { ambience: 'clasico', accent: '#C9A227' } })).toEqual({
      ambience: 'clasico',
      accent: '#C9A227',
    });
  });

  it('el override gana solo el campo que trae; el resto cae a la configuración', () => {
    const resolved = resolveBrandTheme(
      { theme: { ambience: 'clasico', accent: '#C9A227' } },
      { accent: '#E4572E' }
    );
    expect(resolved).toEqual({ ambience: 'clasico', accent: '#E4572E' });
  });

  it('un override inválido no borra la configuración: se descarta y cae a ella', () => {
    const resolved = resolveBrandTheme(
      { theme: { ambience: 'minimal', accent: '#CFC9BE' } },
      { accent: 'no-es-hex' } as never
    );
    expect(resolved).toEqual({ ambience: 'minimal', accent: '#CFC9BE' });
  });

  it('la configuración también se sanea al resolver', () => {
    expect(resolveBrandTheme({ theme: { accent: '#c9a227' } })).toEqual({ accent: '#C9A227' });
    expect(resolveBrandTheme({ theme: { accent: 'gold' } as never })).toBeNull();
  });
});

describe('effectiveAccent y hasBrandTheme', () => {
  it('sin tema o tema vacío → sin acento', () => {
    expect(effectiveAccent(null)).toBeNull();
    expect(effectiveAccent(undefined)).toBeNull();
    expect(effectiveAccent({})).toBeNull();
    expect(hasBrandTheme({})).toBe(false);
  });

  it('con solo ambiente → el acento por defecto del ambiente', () => {
    expect(effectiveAccent({ ambience: 'urbano' })).toBe(AMBIENCE_META.urbano.defaultAccent);
    expect(effectiveAccent({ ambience: 'clasico' })).toBe('#C9A227');
  });

  it('el acento propio manda sobre el del ambiente', () => {
    expect(effectiveAccent({ ambience: 'urbano', accent: '#2F6690' })).toBe('#2F6690');
  });
});

describe('color: luminancia WCAG y tinta legible', () => {
  it('luminancia: negro 0, blanco 1, y crece con la claridad', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1, 10);
    expect(relativeLuminance('#C9A227')).toBeGreaterThan(relativeLuminance('#C0392B'));
  });

  it('sobre claros va tinta oscura; sobre oscuros, blanca', () => {
    expect(readableInkOn('#FFFFFF')).toBe('#1A1206');
    expect(readableInkOn('#C9A227')).toBe('#1A1206'); // oro viejo
    expect(readableInkOn('#CFC9BE')).toBe('#1A1206'); // piedra
    expect(readableInkOn('#000000')).toBe('#FFFFFF');
    expect(readableInkOn('#C0392B')).toBe('#FFFFFF'); // rojo barbero
    expect(readableInkOn('#2F6690')).toBe('#FFFFFF'); // azul acero
  });

  it('naranja urbano y bronce reciben tinta oscura (con el umbral antiguo llevaban blanca a 3,7:1 y 3,1:1)', () => {
    expect(readableInkOn('#E4572E')).toBe('#1A1206'); // Malasaña
    expect(readableInkOn('#B08D57')).toBe('#1A1206'); // Triana
  });

  it('toda la paleta curada produce una tinta definida', () => {
    for (const hex of ['#E9C176', '#B08D57', '#E4572E', '#386641']) {
      expect(['#1A1206', '#FFFFFF']).toContain(readableInkOn(hex));
    }
  });

  // Contraste WCAG entre dos colores a partir de la luminancia del
  // propio módulo: la tinta sobre el acento (botones) y el acento
  // aclarado como texto sobre el fondo oscuro de la app deben pasar
  // 4,5:1 en TODA la paleta curada, no solo en los ejemplos.
  const contrast = (a: string, b: string) => {
    const la = relativeLuminance(a);
    const lb = relativeLuminance(b);
    const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
    return (hi + 0.05) / (lo + 0.05);
  };

  it('contraste ≥ 4,5:1 de la tinta sobre cada acento de la paleta', () => {
    for (const { hex } of ACCENT_PALETTE) {
      expect(contrast(readableInkOn(hex), hex)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('contraste ≥ 4,5:1 del acento aclarado (primary-text) sobre el fondo', () => {
    for (const { hex } of ACCENT_PALETTE) {
      expect(contrast(shade(hex, -0.38), '#131313')).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('shade', () => {
  it('amount 0 devuelve el mismo color normalizado', () => {
    expect(shade('#c9a227', 0)).toBe('#C9A227');
  });

  it('hacia negro y hacia blanco, con tope en los extremos', () => {
    expect(shade('#FFFFFF', 0.5)).toBe('#808080');
    expect(shade('#000000', -0.5)).toBe('#808080');
    expect(shade('#FFFFFF', 1)).toBe('#000000');
    expect(shade('#000000', -1)).toBe('#FFFFFF');
    expect(shade('#123456', 5)).toBe('#000000');
  });
});

describe('brandThemeCssVars / brandThemeStyleText', () => {
  it('sin tema efectivo → null: no se escribe ninguna variable', () => {
    expect(brandThemeCssVars(null)).toBeNull();
    expect(brandThemeCssVars({})).toBeNull();
    expect(brandThemeStyleText(undefined)).toBeNull();
  });

  it('con acento: primario, contenedor derivado y tinta legible', () => {
    const vars = brandThemeCssVars({ accent: '#C9A227' });
    expect(vars?.['--color-primary']).toBe('#C9A227');
    expect(vars?.['--color-primary-container']).toBe(shade('#C9A227', 0.18));
    expect(vars?.['--color-on-primary']).toBe('#1A1206');
    expect(vars?.['--color-primary-text']).toBe(shade('#C9A227', -0.38));
    expect(vars?.['--font-headline']).toBeUndefined();
  });

  it('con ambiente: además la familia de titulares del ambiente', () => {
    const vars = brandThemeCssVars({ ambience: 'urbano' });
    expect(vars?.['--color-primary']).toBe('#E4572E');
    expect(vars?.['--font-headline']).toBe('"Manrope", sans-serif');
  });

  it('el texto de estilo del prerender refleja las mismas variables', () => {
    const text = brandThemeStyleText({ ambience: 'clasico', accent: '#C9A227' });
    expect(text).toContain('--color-primary:#C9A227');
    expect(text).toContain('--font-headline:"Noto Serif", serif');
  });
});
