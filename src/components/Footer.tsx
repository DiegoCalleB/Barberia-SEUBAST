import React from 'react';
import { useBrandStore } from '../lib/brandStore';
import type { B2BTabId } from './B2BDemoModal';

export function Footer({ onOpenB2BDemo }: { onOpenB2BDemo?: (tab?: B2BTabId) => void }) {
  const { shopName, shopAddress, shopWhatsapp } = useBrandStore();

  return (
    <footer className="bg-[#161515] border-t border-outline-variant/15 w-full py-6 px-4 sm:px-6 md:px-10">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-on-surface-variant">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1">
          <span className="font-headline uppercase tracking-[0.2em] text-primary font-bold">
            {shopName || 'SEUBAST'}
          </span>
          <span className="opacity-30">·</span>
          <span>{shopAddress || 'C. de Suecia, 73 · Madrid'}</span>
          {shopWhatsapp && (
            <>
              <span className="opacity-30">·</span>
              <span className="font-mono tabular-nums">{shopWhatsapp}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-4">
          <a
            href="/para-barberias"
            className="font-label uppercase tracking-wider text-on-surface-variant hover:text-primary transition-colors"
          >
            ¿Tienes una barbería?
          </a>
          {onOpenB2BDemo && (
            <>
              <button
                onClick={() => onOpenB2BDemo('branding')}
                className="font-label uppercase tracking-wider text-on-surface-variant hover:text-primary transition-colors"
              >
                Personalizar / ROI
              </button>
              <button
                onClick={() => onOpenB2BDemo('qr')}
                className="font-label uppercase tracking-wider text-primary-text hover:underline font-bold"
              >
                Cartel QR
              </button>
            </>
          )}
        </div>
      </div>
    </footer>
  );
}
