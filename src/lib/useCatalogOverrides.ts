import { useEffect, useState } from 'react';
import {
  catalogOverridesKey,
  readCatalogOverrides,
  type CatalogOverrides,
} from './catalogOverrides';

// Lectura React de los overrides del barbero (ver catalogOverrides.ts).
//
// Requisito de velocidad de Diego para la Fase 9: el espejo no puede
// pagar la validación del barbero en cada render. Este hook lee
// localStorage UNA vez por marca (al montar, con el inicializador de
// useState) y devuelve siempre la misma referencia mientras no cambien
// los overrides; solo se re-lee si cambia la marca o si OTRA pestaña
// del mismo navegador guarda cambios nuevos (evento 'storage'). Nada
// de recalcular el catálogo por render: los consumidores memoizan la
// aplicación de overrides sobre esta referencia estable.
export function useCatalogOverrides(slug: string | null): CatalogOverrides {
  const [overrides, setOverrides] = useState<CatalogOverrides>(() => {
    if (!slug) return {};
    try {
      return readCatalogOverrides(window.localStorage, slug);
    } catch {
      return {};
    }
  });

  useEffect(() => {
    if (!slug) {
      setOverrides((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      return;
    }
    const key = catalogOverridesKey(slug);
    const reload = () => {
      try {
        setOverrides(readCatalogOverrides(window.localStorage, slug));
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
