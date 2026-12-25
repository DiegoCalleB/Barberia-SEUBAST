import { useEffect } from 'react';
import { brandThemeCssVars, type BrandTheme } from './brandTheme';

// Aplica el tema de la marca activa a la raíz del documento
// (documentElement) mientras la superficie de marca está montada.
//
// ¿Por qué la raíz y no un contenedor? La portada de marca monta
// piezas fuera de su <div> principal — el modal de reserva es
// hermano, no hijo — y las variables CSS solo heredan hacia abajo:
// en la raíz, TODO lo de la página (navbar, espejo, banda de espera,
// modales y pie) respira el mismo tema sin tocar cada componente,
// porque todos ya consumen los tokens (--color-primary,
// --font-headline…). Al desmontar o al cambiar de marca, el efecto
// restaura los valores anteriores y retira el data-ambience: sin
// tema no queda ni una variable extra puesta.
//
// Las fichas públicas NO usan este hook: son documentos
// prerenderizados y su tema (solo el de configuración) nace ya
// pintado en el HTML (ver brandThemeStyleText y scripts/prerender.ts).
export function useBrandThemeRoot(theme: BrandTheme | null): void {
  useEffect(() => {
    if (!theme) return;
    const vars = brandThemeCssVars(theme);
    if (!vars) return;
    const root = document.documentElement;
    const previous = new Map<string, string>();
    for (const [name, value] of Object.entries(vars)) {
      previous.set(name, root.style.getPropertyValue(name));
      root.style.setProperty(name, value);
    }
    const ambience = theme.ambience;
    const previousAmbience = root.getAttribute('data-ambience');
    if (ambience) root.setAttribute('data-ambience', ambience);
    return () => {
      for (const [name] of Object.entries(vars)) {
        const before = previous.get(name);
        if (before) root.style.setProperty(name, before);
        else root.style.removeProperty(name);
      }
      if (ambience) {
        if (previousAmbience) root.setAttribute('data-ambience', previousAmbience);
        else root.removeAttribute('data-ambience');
      }
    };
  }, [theme]);
}
