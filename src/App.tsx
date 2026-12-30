import React from 'react';
import { ChevronDown } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { AIStylist } from './components/AIStylist';
import { WaitQueueBand } from './components/WaitQueueBand';
import { Footer } from './components/Footer';
import { ErrorBoundary } from './components/ErrorBoundary';
import type { InstantDemoPresetId, B2BTabId } from './components/B2BDemoModal';
import { hydrateBrandFromUrl, useBrandStore } from './lib/brandStore';
import { useBrandOverrides } from './lib/useBrandOverrides';
import { resolveBrandTheme } from './lib/brandTheme';
import { useBrandThemeRoot } from './lib/useBrandTheme';

// Code-splitting: lo que no se ve en el primer pintado no viaja en el
// chunk inicial. La carta de precios (plegada por defecto), los modales
// (cerrados al entrar) y la vista embed (otra ruta) se cargan bajo
// demanda; el estilista de la portada sigue en el chunk principal.
const Menu = React.lazy(() =>
  import('./components/Menu').then((m) => ({ default: m.Menu }))
);
const BookingModal = React.lazy(() =>
  import('./components/BookingModal').then((m) => ({ default: m.BookingModal }))
);
const B2BDemoModal = React.lazy(() =>
  import('./components/B2BDemoModal').then((m) => ({ default: m.B2BDemoModal }))
);
const EmbedStylist = React.lazy(() =>
  import('./components/EmbedStylist').then((m) => ({ default: m.EmbedStylist }))
);
// Páginas públicas de estilos (índices y fichas, global y por marca):
// otro chunk, solo se descarga al visitar esas rutas.
const StylesIndexPage = React.lazy(() =>
  import('./components/StylePages').then((m) => ({ default: m.StylesIndexPage }))
);
const StyleDetailPage = React.lazy(() =>
  import('./components/StylePages').then((m) => ({ default: m.StyleDetailPage }))
);
const BrandStylesIndexPage = React.lazy(() =>
  import('./components/StylePages').then((m) => ({ default: m.BrandStylesIndexPage }))
);
const BrandStyleDetailPage = React.lazy(() =>
  import('./components/StylePages').then((m) => ({ default: m.BrandStyleDetailPage }))
);
// Panel del barbero (Fase 9, punto 1): chunk propio y perezoso, como
// las páginas de estilos — abrir la home o el espejo NO descarga el
// panel; solo se descarga al visitar /b/<slug>/panel.
const BarberPanel = React.lazy(() =>
  import('./components/BarberPanel').then((m) => ({ default: m.BarberPanel }))
);
// Landing comercial para barberías (/para-barberias): chunk propio,
// solo se descarga al visitar esa ruta.
const ForBarbershopsPage = React.lazy(() =>
  import('./components/ForBarbershopsPage').then((m) => ({ default: m.ForBarbershopsPage }))
);

// Respaldo discreto mientras llega el chunk de la vista embed: fondo de
// la app y un spinner, sin textos.
function ChunkLoading() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="w-10 h-10 rounded-full border-2 border-outline-variant/40 border-t-primary animate-spin" />
    </div>
  );
}

export default function App() {
  const [isBookingModalOpen, setIsBookingModalOpen] = React.useState(false);
  const [isB2BModalOpen, setIsB2BModalOpen] = React.useState(false);
  const [b2bInitialTab, setB2bInitialTab] = React.useState<B2BTabId>('branding');
  const [showPriceMenu, setShowPriceMenu] = React.useState(false);
  const brandSlug = useBrandStore((s) => s.brandSlug);
  const brandTheme = useBrandStore((s) => s.theme);
  // Tema visual de la marca activa: el de su configuración más el
  // que el barbero se probó en su panel (override de este aparato).
  // Solo hay tema en la superficie de la portada de marca (la home
  // y /b/<slug>): las fichas tienen el suyo propio pintado en su
  // HTML, y el panel, el embed y la landing no se tiñen desde aquí.
  // La home global y la marca por defecto quedan con el diseño de
  // siempre, sin una sola variable extra. El efecto lo aplica a la
  // raíz del documento para que también lo respiren los modales,
  // que se montan fuera del <div> principal.
  const currentPath = typeof window !== 'undefined' ? window.location.pathname : '/';
  const isBrandHomeSurface = currentPath === '/' || /^\/b\/[^/]+\/?$/.test(currentPath);
  const brandOverrides = useBrandOverrides(brandSlug);
  const activeBrandTheme = React.useMemo(
    () =>
      isBrandHomeSurface && brandSlug
        ? resolveBrandTheme({ theme: brandTheme }, brandOverrides.theme)
        : null,
    [isBrandHomeSurface, brandSlug, brandTheme, brandOverrides]
  );
  useBrandThemeRoot(activeBrandTheme);
  const [instantDemoRequest, setInstantDemoRequest] = React.useState<{ id: InstantDemoPresetId; nonce: number } | null>(null);
  const [preSelectedStyleId, setPreSelectedStyleId] = React.useState<string | null>(null);
  const [preSelectedExtraIds, setPreSelectedExtraIds] = React.useState<string[]>([]);

  React.useEffect(() => {
    hydrateBrandFromUrl();
  }, []);

  const openB2BModal = (tab: B2BTabId = 'branding') => {
    setB2bInitialTab(tab);
    setIsB2BModalOpen(true);
  };

  // Global click handler to open the native booking modal
  const handleOpenBooking = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    const button = target.closest('button');
    if (button && !button.hasAttribute('data-custom-booking')) {
      const text = button.innerText.toLowerCase();
      if (text.includes('reservar')) {
        setPreSelectedStyleId(null);
        setPreSelectedExtraIds([]);
        setIsBookingModalOpen(true);
      }
    }
  };

  const handleAIStyleBooking = (styleId: string, extraIds: string[] = []) => {
    setPreSelectedStyleId(styleId);
    setPreSelectedExtraIds(extraIds);
    setIsBookingModalOpen(true);
  };

  const handleTriggerInstantDemo = (presetId: InstantDemoPresetId) => {
    setInstantDemoRequest({ id: presetId, nonce: Date.now() });
    const stylistSection = document.getElementById('ai-stylist');
    if (stylistSection) {
      stylistSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Demo instantánea pedida desde otra ruta (la landing comercial
  // abre el mismo modal B2B, pero el espejo vive en la home): el
  // preset viaja en sessionStorage y se consume una sola vez al
  // montar la portada.
  React.useEffect(() => {
    let preset: string | null = null;
    try {
      preset = window.sessionStorage.getItem('b2bInstantDemoPreset');
      if (preset) window.sessionStorage.removeItem('b2bInstantDemoPreset');
    } catch {
      preset = null;
    }
    if (preset === 'madrileno-taper' || preset === 'salamanca-ejecutivo' || preset === 'malasana-crop') {
      const timer = window.setTimeout(() => handleTriggerInstantDemo(preset as InstantDemoPresetId), 400);
      return () => window.clearTimeout(timer);
    }
  }, []);

  // Vista integrable (Fase 8): /embed/<slug> renderiza solo el estilista
  // con la marca de ese slug, para ir dentro del iframe en la web de la
  // barbería. La hidratación de marca de arriba ya resolvió el slug.
  const isEmbedView =
    typeof window !== 'undefined' && /^\/embed\/[^/]+\/?$/.test(window.location.pathname);
  if (isEmbedView) {
    return (
      <ErrorBoundary>
        <React.Suspense fallback={<ChunkLoading />}>
          <EmbedStylist />
        </React.Suspense>
      </ErrorBoundary>
    );
  }

  // Páginas públicas de estilos: rutas reales enlazadas y con sitemap.
  // /estilos y /estilos/:styleId (global), /b/:slug/estilos y
  // /b/:slug/estilos/:styleId (por barbería). Se resuelven aquí, antes
  // de la portada, y no dependen del store de marca: cada página lee su
  // preset del registro.
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  // Panel del barbero: ruta SPA de trabajo (sin prerender y fuera del
  // sitemap, que solo lista páginas públicas de estilos).
  const brandPanelMatch = pathname.match(/^\/b\/([^/]+)\/panel\/?$/);
  if (brandPanelMatch) {
    return (
      <ErrorBoundary>
        <React.Suspense fallback={<ChunkLoading />}>
          <BarberPanel slug={decodeURIComponent(brandPanelMatch[1])} />
        </React.Suspense>
      </ErrorBoundary>
    );
  }
  // Landing comercial para barberías: ruta pública propia (en el
  // sitemap y prerenderizada en build). Lleva su propio branch porque
  // su CTA «Quiero mi espejo» abre el modal B2B, que aquí se monta
  // junto a la página; los presets de demo instantánea del modal
  // viven en el espejo de la home, así que viajan por sessionStorage
  // y se consumen al llegar (efecto de arriba).
  const isForBarbershops = pathname === '/para-barberias' || pathname === '/para-barberias/';
  if (isForBarbershops) {
    return (
      <ErrorBoundary>
        <React.Suspense fallback={<ChunkLoading />}>
          <ForBarbershopsPage onOpenB2BDemo={openB2BModal} />
        </React.Suspense>
        <React.Suspense fallback={null}>
          <B2BDemoModal
            isOpen={isB2BModalOpen}
            initialTab={b2bInitialTab}
            onClose={() => setIsB2BModalOpen(false)}
            onTriggerInstantDemo={(presetId) => {
              try {
                window.sessionStorage.setItem('b2bInstantDemoPreset', presetId);
              } catch {
                /* sin sessionStorage, la demo simplemente no se precarga */
              }
              window.location.href = '/';
            }}
          />
        </React.Suspense>
      </ErrorBoundary>
    );
  }
  const brandStyleDetailMatch = pathname.match(/^\/b\/([^/]+)\/estilos\/([^/]+)\/?$/);
  const brandStylesIndexMatch = pathname.match(/^\/b\/([^/]+)\/estilos\/?$/);
  const styleDetailMatch = pathname.match(/^\/estilos\/([^/]+)\/?$/);
  const isStylesIndex = pathname === '/estilos' || pathname === '/estilos/';
  if (brandStyleDetailMatch || brandStylesIndexMatch || styleDetailMatch || isStylesIndex) {
    return (
      <ErrorBoundary>
        <React.Suspense fallback={<ChunkLoading />}>
          {brandStyleDetailMatch ? (
            <BrandStyleDetailPage
              slug={decodeURIComponent(brandStyleDetailMatch[1])}
              styleId={decodeURIComponent(brandStyleDetailMatch[2])}
            />
          ) : brandStylesIndexMatch ? (
            <BrandStylesIndexPage slug={decodeURIComponent(brandStylesIndexMatch[1])} />
          ) : styleDetailMatch ? (
            <StyleDetailPage styleId={decodeURIComponent(styleDetailMatch[1])} />
          ) : (
            <StylesIndexPage />
          )}
        </React.Suspense>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background flex flex-col" onClick={handleOpenBooking}>
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[60] focus:bg-primary focus:text-on-primary focus:px-4 focus:py-2 focus:rounded-lg font-label text-xs uppercase tracking-wider font-bold"
        >
          Saltar al contenido
        </a>
        <Navbar onOpenB2BDemo={openB2BModal} />

        {/* Espera en vivo y cola desde casa (Fase 9): banda de la
            barbería activa, en la home y en /b/:slug. La vista embed
            y las fichas de estilos no la llevan (son otras rutas). */}
        <WaitQueueBand />

        <main id="contenido" className="flex-1">
          <AIStylist
            onBookStyle={handleAIStyleBooking}
            onOpenB2BDemo={openB2BModal}
            instantDemoRequest={instantDemoRequest}
          />

          {/* Optional collapsible Services & Prices drawer (closed by default for zero clutter) */}
          <div className="bg-surface border-t border-outline-variant/15 py-4 px-4 sm:px-6">
            <div className="max-w-7xl mx-auto flex flex-col items-center justify-center gap-1">
              <a
                href={brandSlug ? `/b/${brandSlug}/estilos` : '/estilos'}
                className="text-xs font-label uppercase tracking-widest text-primary hover:underline transition-colors py-2 px-4"
              >
                Ver todos los estilos
              </a>
              <button
                onClick={() => setShowPriceMenu(!showPriceMenu)}
                aria-expanded={showPriceMenu}
                aria-controls="carta-servicios"
                className="text-xs font-label uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors flex items-center gap-2 py-2 px-4 rounded-lg"
              >
                <span>{showPriceMenu ? 'Ocultar Carta de Servicios y Precios' : 'Ver Carta de Servicios y Precios'}</span>
                <ChevronDown
                  size={15}
                  className={`transition-transform duration-300 ${showPriceMenu ? 'rotate-180 text-primary' : ''}`}
                />
              </button>
            </div>
          </div>

          {showPriceMenu && (
            <div id="carta-servicios">
              <React.Suspense fallback={null}>
                <Menu />
              </React.Suspense>
            </div>
          )}
        </main>

        <Footer onOpenB2BDemo={openB2BModal} />
      </div>

      <React.Suspense fallback={null}>
        <BookingModal
          isOpen={isBookingModalOpen}
          onClose={() => {
            setIsBookingModalOpen(false);
            setPreSelectedStyleId(null);
            setPreSelectedExtraIds([]);
          }}
          initialStyleId={preSelectedStyleId}
          initialExtraIds={preSelectedExtraIds}
          initialBarberId={null}
        />
      </React.Suspense>

      <React.Suspense fallback={null}>
        <B2BDemoModal
          isOpen={isB2BModalOpen}
          initialTab={b2bInitialTab}
          onClose={() => setIsB2BModalOpen(false)}
          onTriggerInstantDemo={handleTriggerInstantDemo}
        />
      </React.Suspense>
    </ErrorBoundary>
  );
}
