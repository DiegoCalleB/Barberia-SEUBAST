import { useEffect, useState } from 'react';
import {
  brandOverridesKey,
  readBrandOverrides,
  type BrandOverrides,
} from './brandOverrides';

// Lectura React de los ajustes de marca del barbero (ver
// brandOverrides.ts). Mismo criterio que useCatalogOverrides: lee
// localStorage UNA vez por marca (inicializador de useState), la
// referencia es estable mientras no cambien los ajustes, y solo se
// re-lee si cambia la marca o si OTRA pestaña del mismo navegador
// guarda cambios nuevos (evento 'storage'). Así el paso final de la
// reserva enseña el botón de su agenda sin pagar lecturas por render.
export function useBrandOverrides(slug: string | null): BrandOverrides {
  const [overrides, setOverrides] = useState<BrandOverrides>(() => {
    if (!slug) return {};
    try {
      return readBrandOverrides(window.localStorage, slug);
    } catch {
      return {};
    }
  });

  useEffect(() => {
    if (!slug) {
      setOverrides((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      return;
    }
    const key = brandOverridesKey(slug);
    const reload = () => {
      try {
        setOverrides(readBrandOverrides(window.localStorage, slug));
      } catch {
        // Sin almacenamiento legible se mantiene lo último leído.
      }
    };
    reload();
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) reload();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [slug]);

  return overrides;
}
