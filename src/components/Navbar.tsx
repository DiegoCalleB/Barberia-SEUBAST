import React, { useState, useEffect } from 'react';
import { QrCode, Scissors } from 'lucide-react';
import { useBrandStore } from '../lib/brandStore';
import { cn } from '../lib/utils';
import type { B2BTabId } from './B2BDemoModal';

export function Navbar({ onOpenB2BDemo }: { onOpenB2BDemo?: (tab?: B2BTabId) => void }) {
  const [isScrolled, setIsScrolled] = useState(false);
  const { shopName, shopLogoUrl } = useBrandStore();

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 24);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <nav
      className={cn(
        'fixed top-0 w-full z-50 transition-all duration-300 px-3 sm:px-6 md:px-10 py-3.5 border-b',
        isScrolled
          ? 'bg-background/90 backdrop-blur-xl border-outline-variant/20'
          : 'bg-background/70 backdrop-blur-md border-outline-variant/10'
      )}
    >
      <div className="max-w-7xl mx-auto flex justify-between items-center gap-1.5 sm:gap-4">
        {/* La marca cede espacio en móvil (min-w-0 + truncate): antes el
            bloque era shrink-0 con el nombre capado a 170px y la fila
            entera desbordaba a 360-390px, cortando «Reservar». Ahora el
            nombre se reduce primero (tamaño y tracking en móvil) y solo
            recurre a la elipsis si no queda otra; los botones no ceden
            nunca (shrink-0/flex-none) y van siempre enteros.
            Segunda pasada (demo incrustada en el portfolio, ~400px de
            ancho útil): a 400px el nombre más largo y los botones
            entraban con CERO holgura, y cualquier inflación de texto
            del navegador móvil volvía a truncar («SALAMANCA C…»,
            «RESERVA»). Por eso en móvil la fila respira menos
            (px-3, gap-1.5, botones con menos padding) y el nombre
            baja a text-sm con tracking 0.07em: medido en Chromium
            real a 360/400/443px, todos los nombres de marca entran
            enteros a 400px con holgura y «Reservar» nunca se corta. */}
        <a href="#ai-stylist" className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          {shopLogoUrl && (
            <img
              src={shopLogoUrl}
              alt={shopName}
              className="h-7 w-7 object-contain rounded-sm shrink-0"
            />
          )}
          <span className="text-sm sm:text-xl font-headline tracking-[0.07em] sm:tracking-[0.2em] text-on-background uppercase truncate min-w-0 sm:max-w-[260px]">
            {shopName || 'SEUBAST'}
          </span>
        </a>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {onOpenB2BDemo && (
            <button
              onClick={() => onOpenB2BDemo('qr')}
              className="bg-surface-container-high hover:bg-primary/15 text-primary border border-primary/35 px-2.5 py-1.5 sm:px-4 sm:py-2 rounded-lg font-label uppercase text-[10px] sm:text-xs tracking-wider font-bold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="Cartel QR, Marca Blanca, ROI y Demo Instantánea"
            >
              <QrCode size={14} />
              <span className="sm:hidden">QR</span>
              <span className="hidden sm:inline">Mi Barbería · QR</span>
            </button>
          )}

          <button className="bg-gradient-to-r from-primary to-primary-container text-on-primary px-3 py-1.5 sm:px-5 sm:py-2 rounded-lg font-label uppercase text-[10px] sm:text-xs tracking-wider font-bold hover:opacity-90 transition-all active:scale-95 flex items-center gap-1.5 whitespace-nowrap shrink-0 flex-none">
            <Scissors size={13} />
            <span>Reservar</span>
          </button>
        </div>
      </div>
    </nav>
  );
}
