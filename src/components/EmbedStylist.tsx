import React from 'react';
import { AIStylist } from './AIStylist';
import { BookingModal } from './BookingModal';
import { useBrandStore } from '../lib/brandStore';

// Vista integrable (Fase 8): SOLO el estilista IA con la marca del slug,
// sin la portada comercial. Es lo que se carga dentro del iframe que el
// snippet public/embed.js abre en la web de la barbería (/embed/<slug>),
// y también sirve como página suelta para quien quiera enlazarla.
//
// La marca ya viene hidratada desde la URL por App (hydrateBrandFromUrl
// resuelve /embed/:slug igual que /b/:slug, con el mismo saneado).
export function EmbedStylist() {
  const brand = useBrandStore();
  const [isBookingModalOpen, setIsBookingModalOpen] = React.useState(false);
  const [preSelectedStyleId, setPreSelectedStyleId] = React.useState<string | null>(null);
  const [preSelectedExtraIds, setPreSelectedExtraIds] = React.useState<string[]>([]);

  const handleAIStyleBooking = (styleId: string, extraIds: string[] = []) => {
    setPreSelectedStyleId(styleId);
    setPreSelectedExtraIds(extraIds);
    setIsBookingModalOpen(true);
  };

  // Mismo interceptor que en la portada: cualquier botón «Reservar» que no
  // abra su propio flujo abre el modal de reserva de esta barbería.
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

  return (
    <div className="min-h-screen bg-background flex flex-col" onClick={handleOpenBooking}>
      <header className="border-b border-outline-variant/15 bg-surface px-4 sm:px-6 py-3 flex items-center gap-3">
        {brand.shopLogoUrl ? (
          <img src={brand.shopLogoUrl} alt={brand.shopName} className="h-9 w-9 object-contain" />
        ) : null}
        <div className="min-w-0">
          <p className="serif-display text-lg leading-tight text-on-surface truncate">{brand.shopName}</p>
          <p className="text-[11px] font-label uppercase tracking-widest text-on-surface-variant truncate">
            {brand.shopSubtitle}
          </p>
        </div>
      </header>

      <main className="flex-1">
        <AIStylist onBookStyle={handleAIStyleBooking} />
      </main>

      <footer className="border-t border-outline-variant/15 px-4 sm:px-6 py-3 text-center">
        <p className="text-[11px] text-on-surface-variant">
          {brand.shopName} · {brand.shopAddress}
        </p>
      </footer>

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
    </div>
  );
}
