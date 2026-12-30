// Tema visual por barbería: color de acento + ambiente.
//
// La identidad de cada barbería (su logo, su color, su tipo de
// titular) vive sobre UNA estructura compartida: no hay un diseño a
// mano por barbería — inmantenible —, hay TOKENS. Este módulo es la
// única fuente de esa lógica, y es puro a propósito (sin window ni
// React) para poder verificarlo fuera del navegador en
// scripts/verify-fase9-barbero.ts:
//
// - Saneado: el acento solo vale como #RRGGBB exacto y el ambiente
//   solo si está en la lista blanca; lo demás se descarta entero.
// - Resolución: el tema efectivo de una superficie es el de la
//   configuración de la marca (lib/brands.ts) con el override que el
//   barbero se probó en su panel (lib/brandOverrides.ts) ganando
//   campo a campo — la misma regla que el catálogo y el enlace de
//   reservas. Sin tema en ninguno de los dos → null → la superficie
//   se renderiza EXACTAMENTE como el diseño de siempre, sin
//   variables ni atributos extra (así quedan la marca por defecto y
//   la home global).
// - Traducción a tokens: el tema se aplica redefiniendo las variables
//   CSS del sistema de diseño (--color-primary y sus derivados, y
//   --font-headline según el ambiente) en la raíz de la superficie
//   de marca. Los componentes no se reescriben: ya consumen esos
//   tokens (bg-primary, text-primary, font-headline…). El ambiente
//   añade su carácter con el atributo data-ambience y dos reglas
//   pequeñas en index.css (mayúsculas contundentes en urbano, aire
//   en minimal; el clásico es el ADN actual: serif y dorado).
//
// Las fichas públicas (/b/<slug>/estilos…) enseñan SOLO el tema de
// configuración — como enseñan el catálogo sin overrides — y el
// prerender nace con esos tokens ya pintados en el HTML.

import type { BrandAmbience, BrandTheme } from './brands';

export type { BrandAmbience, BrandTheme };

export const BRAND_AMBIENCES: readonly BrandAmbience[] = ['clasico', 'urbano', 'minimal'];

export interface AmbienceMeta {
  label: string;
  description: string;
  // Acento que se usa cuando el tema trae ambiente pero no color.
  defaultAccent: string;
  // Familia de los titulares en ese ambiente (token --font-headline).
  headlineFont: string;
}

export const AMBIENCE_META: Record<BrandAmbience, AmbienceMeta> = {
  clasico: {
    label: 'Clásico',
    description: 'Titulares con serif y dorados cálidos: la barbería de toda la vida.',
    defaultAccent: '#C9A227',
    headlineFont: '"Noto Serif", serif',
  },
  urbano: {
    label: 'Urbano',
    description: 'Sans contundente en mayúsculas y contraste alto: estudio de degradados.',
    defaultAccent: '#E4572E',
    headlineFont: '"Manrope", sans-serif',
  },
  minimal: {
    label: 'Minimal',
    description: 'Limpio, claro y con mucho aire: titulares sans suaves y tonos piedra.',
    defaultAccent: '#CFC9BE',
    headlineFont: '"Manrope", sans-serif',
  },
};

// Paleta curada de acentos que el barbero puede elegir en su panel
// (más un hex propio, saneado igual). Pensada sobre el fondo oscuro
// del diseño: todos se leen bien como botón y como titular.
export const ACCENT_PALETTE: readonly { hex: string; label: string }[] = [
  { hex: '#E9C176', label: 'Dorado suave' },
  { hex: '#C9A227', label: 'Oro viejo' },
  { hex: '#B08D57', label: 'Bronce' },
  { hex: '#C0392B', label: 'Rojo barbero' },
  { hex: '#E4572E', label: 'Naranja urbano' },
  { hex: '#2F6690', label: 'Azul acero' },
  { hex: '#386641', label: 'Verde inglés' },
  { hex: '#CFC9BE', label: 'Piedra' },
];

// ---------------------------------------------------------------------------
// Saneado
// ---------------------------------------------------------------------------

const ACCENT_HEX = /^#[0-9a-fA-F]{6}$/;

// Solo #RRGGBB exacto (seis dígitos hex, con almohadilla). Ni nombres
// de color, ni #RGB corto, ni rgb(): lo que no pase se descarta
// entero y el llamador cae al siguiente valor (override →
// configuración → defecto del ambiente). Se normaliza a mayúsculas
// para que el mismo color se escriba siempre igual.
export function sanitizeAccentColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim();
  if (!ACCENT_HEX.test(clean)) return null;
  return clean.toUpperCase();
}

// Lista blanca de ambientes: cualquier otra cosa se descarta.
export function sanitizeAmbience(value: unknown): BrandAmbience | null {
  if (typeof value !== 'string') return null;
  return (BRAND_AMBIENCES as readonly string[]).includes(value)
    ? (value as BrandAmbience)
    : null;
}

// Sanea un tema venga de donde venga (registro, almacenamiento del
// panel…): campo a campo, y lo inválido simplemente no aparece.
export function sanitizeBrandTheme(raw: unknown): BrandTheme {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const candidate = raw as Partial<BrandTheme>;
  const clean: BrandTheme = {};
  const accent = sanitizeAccentColor(candidate.accent);
  if (accent) clean.accent = accent;
  const ambience = sanitizeAmbience(candidate.ambience);
  if (ambience) clean.ambience = ambience;
  return clean;
}

export function hasBrandTheme(theme: BrandTheme | null | undefined): boolean {
  return !!theme && (theme.accent !== undefined || theme.ambience !== undefined);
}

// ---------------------------------------------------------------------------
// Resolución: configuración de la marca + override del panel
// ---------------------------------------------------------------------------

// El tema efectivo de una superficie de marca: el override que el
// barbero se probó en su panel gana campo a campo a la configuración
// del registro. Devuelve null cuando no hay tema en ningún sitio —
// y null significa «sin variables ni atributos»: el diseño de
// siempre, byte a byte.
export function resolveBrandTheme(
  brand: { theme?: BrandTheme },
  overrideTheme?: BrandTheme | null
): BrandTheme | null {
  const fromConfig = sanitizeBrandTheme(brand?.theme);
  const fromPanel = sanitizeBrandTheme(overrideTheme ?? undefined);
  const merged: BrandTheme = {
    ambience: fromPanel.ambience ?? fromConfig.ambience,
    accent: fromPanel.accent ?? fromConfig.accent,
  };
  if (merged.ambience === undefined) delete merged.ambience;
  if (merged.accent === undefined) delete merged.accent;
  return hasBrandTheme(merged) ? merged : null;
}

// El acento efectivo de un tema: el suyo, o el del ambiente si solo
// trae ambiente. Sin tema no hay acento (null).
export function effectiveAccent(theme: BrandTheme | null | undefined): string | null {
  if (!hasBrandTheme(theme)) return null;
  if (theme!.accent) return theme!.accent;
  if (theme!.ambience) return AMBIENCE_META[theme!.ambience].defaultAccent;
  return null;
}

// ---------------------------------------------------------------------------
// Color: derivados legibles del acento
// ---------------------------------------------------------------------------

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const channel = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0').toUpperCase();
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

// Mezcla el color con negro (amount > 0) o con blanco (amount < 0).
export function shade(hex: string, amount: number): string {
  const { r, g, b } = hexToRgb(hex);
  if (amount >= 0) {
    return rgbToHex(r * (1 - amount), g * (1 - amount), b * (1 - amount));
  }
  const t = -amount;
  return rgbToHex(r + (255 - r) * t, g + (255 - g) * t, b + (255 - b) * t);
}

// Luminancia relativa (WCAG): decide la tinta que se lee encima del
// acento — oscura sobre dorados y piedras, blanca sobre rojos y
// azules — con el mismo criterio para cualquier hex que entre.
export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const linear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

export function readableInkOn(hex: string): string {
  // Umbral 0,19 (antes 0,35): con el antiguo, el naranja urbano y el
  // bronce recibían tinta blanca a 3,7:1 y 3,1:1 — ilegible. Con 0,19
  // reciben la oscura a 5,0:1 y 6,0:1; rojos y azules siguen con
  // blanca (5,4:1 y 6,1:1). Verificado en tests/brandTheme.test.ts.
  return relativeLuminance(hex) > 0.19 ? '#1A1206' : '#FFFFFF';
}

// ---------------------------------------------------------------------------
// Traducción a tokens CSS
// ---------------------------------------------------------------------------

// Las variables que un tema redefine en la raíz de su superficie.
// Solo las del sistema que ya consumen los componentes: el primario
// y sus dos derivados (contenedor y tinta) y, si hay ambiente, la
// familia de los titulares. Sin tema → null: no se escribe nada.
export function brandThemeCssVars(theme: BrandTheme | null | undefined): Record<string, string> | null {
  const accent = effectiveAccent(theme);
  if (!accent) return null;
  const vars: Record<string, string> = {
    '--color-primary': accent,
    '--color-primary-container': shade(accent, 0.18),
    '--color-on-primary': readableInkOn(accent),
    // El acento como TEXTO pequeño sobre el fondo oscuro: el crudo no
    // llega a 4,5:1 en rojos y azules (3,4:1 y 3,0:1); aclarado un
    // 38 % hacia blanco pasa a ~6,6:1 sin cambiar de familia.
    '--color-primary-text': shade(accent, -0.38),
  };
  if (theme!.ambience) {
    vars['--font-headline'] = AMBIENCE_META[theme!.ambience].headlineFont;
  }
  return vars;
}

// El mismo mapa en forma de texto, para el HTML prerenderizado
// (scripts/prerender.ts): `style="--color-primary:…;…"`.
export function brandThemeStyleText(theme: BrandTheme | null | undefined): string | null {
  const vars = brandThemeCssVars(theme);
  if (!vars) return null;
  return Object.entries(vars)
    .map(([name, value]) => `${name}:${value}`)
    .join(';');
}
