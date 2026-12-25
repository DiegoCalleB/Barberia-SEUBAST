import React from 'react';
import { ChevronDown } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { Menu } from './components/Menu';
import { AIStylist } from './components/AIStylist';
import { Footer } from './components/Footer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BookingModal } from './components/BookingModal';
import { EmbedStylist } from './components/EmbedStylist';
import { B2BDemoModal, InstantDemoPresetId, B2BTabId } from './components/B2BDemoModal';
import { hydrateBrandFromUrl } from './lib/brandStore';

export default function App() {
  const [isBookingModalOpen, setIsBookingModalOpen] = React.useState(false);
  const [isB2BModalOpen, setIsB2BModalOpen] = React.useState(false);
  const [b2bInitialTab, setB2bInitialTab] = React.useState<B2BTabId>('branding');
  const [showPriceMenu, setShowPriceMenu] = React.useState(false);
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

  // Vista integrable (Fase 8): /embed/<slug> renderiza solo el estilista
  // con la marca de ese slug, para ir dentro del iframe en la web de la
  // barbería. La hidratación de marca de arriba ya resolvió el slug.
  const isEmbedView =
    typeof window !== 'undefined' && /^\/embed\/[^/]+\/?$/.test(window.location.pathname);
  if (isEmbedView) {
    return (
      <ErrorBoundary>
        <EmbedStylist />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background flex flex-col" onClick={handleOpenBooking}>
        <Navbar onOpenB2BDemo={openB2BModal} />

        <main className="flex-1">
          <AIStylist
            onBookStyle={handleAIStyleBooking}
            onOpenB2BDemo={openB2BModal}
            instantDemoRequest={instantDemoRequest}
          />

          {/* Optional collapsible Services & Prices drawer (closed by default for zero clutter) */}
          <div className="bg-surface border-t border-outline-variant/15 py-4 px-4 sm:px-6">
            <div className="max-w-7xl mx-auto flex justify-center">
              <button
                onClick={() => setShowPriceMenu(!showPriceMenu)}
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

          {showPriceMenu && <Menu />}
        </main>

        <Footer onOpenB2BDemo={openB2BModal} />
      </div>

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

      <B2BDemoModal
        isOpen={isB2BModalOpen}
        initialTab={b2bInitialTab}
        onClose={() => setIsB2BModalOpen(false)}
        onTriggerInstantDemo={handleTriggerInstantDemo}
      />
    </ErrorBoundary>
  );
}
