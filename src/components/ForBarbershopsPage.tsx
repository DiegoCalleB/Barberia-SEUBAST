import React from 'react';
import {
  ArrowRight,
  CalendarCheck,
  Clock,
  Instagram,
  LayoutDashboard,
  Link2,
  QrCode,
  Sparkles,
} from 'lucide-react';
import { usePageMeta } from '../lib/usePageMeta';
import {
  FOR_BARBERSHOPS_COMPAT_HEADING,
  FOR_BARBERSHOPS_COMPAT_TEXT,
  FOR_BARBERSHOPS_CTA_PRIMARY,
  FOR_BARBERSHOPS_CTA_SECONDARY,
  FOR_BARBERSHOPS_DEMO_HREF,
  FOR_BARBERSHOPS_DESCRIPTION,
  FOR_BARBERSHOPS_FAQ,
  FOR_BARBERSHOPS_HEADLINE,
  FOR_BARBERSHOPS_INCLUDES,
  FOR_BARBERSHOPS_STEPS,
  FOR_BARBERSHOPS_SUBTITLE,
  FOR_BARBERSHOPS_TITLE,
} from '../lib/forBarbershops';
import { stylesIndexPath } from '../lib/stylePages';
import type { B2BTabId } from './B2BDemoModal';

// Landing comercial para barberías (/para-barberias): la página de
// venta del espejo IA. Ruta real de la SPA (enlazada desde el pie de
// la home y listada en el sitemap) con su versión prerenderizada en
// build (scripts/prerender.ts espeja esta misma estructura y los
// textos salen de src/lib/forBarbershops.ts, única fuente).
//
// Los CTA son los que funcionan HOY: «Verlo funcionando» lleva a la
// demo real de una barbería y «Quiero mi espejo» abre el modal B2B,
// que es donde se explica el alta concierge. No hay formulario de
// alta: las cuentas llegan con la Fase 4 (aparcada).

const PRODUCT_NAME = 'Estilista IA para barberías';
const PRODUCT_FOOTER = `${PRODUCT_NAME} · Pruébate un look con IA antes de sentarte en el sillón.`;

const INCLUDE_ICONS = [Sparkles, Link2, QrCode, Clock, LayoutDashboard, CalendarCheck];

function CtaButtons({ onOpenB2BDemo }: { onOpenB2BDemo: (tab?: B2BTabId) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <button
        onClick={() => onOpenB2BDemo('branding')}
        className="inline-flex items-center gap-2 bg-primary text-on-primary px-6 py-3.5 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:bg-primary/90 transition-colors shadow-lg"
      >
        {FOR_BARBERSHOPS_CTA_PRIMARY}
        <ArrowRight size={15} />
      </button>
      <a
        href={FOR_BARBERSHOPS_DEMO_HREF}
        className="inline-flex items-center gap-2 border border-outline-variant/40 text-on-surface px-6 py-3.5 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:border-primary hover:text-primary transition-colors"
      >
        {FOR_BARBERSHOPS_CTA_SECONDARY}
      </a>
    </div>
  );
}

export function ForBarbershopsPage({
  onOpenB2BDemo,
}: {
  onOpenB2BDemo: (tab?: B2BTabId) => void;
}) {
  usePageMeta(FOR_BARBERSHOPS_TITLE, FOR_BARBERSHOPS_DESCRIPTION);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="border-b border-outline-variant/15 bg-surface px-4 sm:px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="serif-display text-xl leading-tight text-on-surface truncate">{PRODUCT_NAME}</p>
            <p className="text-[11px] font-label uppercase tracking-widest text-on-surface-variant truncate">
              Para barberías
            </p>
          </div>
          <nav className="flex items-center gap-4">
            <a
              href="/"
              className="text-[11px] font-label uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors"
            >
              Espejo IA
            </a>
            <a
              href={stylesIndexPath()}
              className="text-[11px] font-label uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors"
            >
              Estilos
            </a>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="py-14 md:py-24 bg-surface-container-lowest">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center">
            <span className="text-primary font-label uppercase tracking-[0.3em] text-[10px] md:text-xs mb-4 block">
              El espejo IA para barberías
            </span>
            <h1 className="serif-display text-3xl md:text-5xl font-bold mb-6">{FOR_BARBERSHOPS_HEADLINE}</h1>
            <p className="font-body text-on-surface-variant max-w-2xl mx-auto text-sm md:text-lg leading-relaxed font-light mb-10">
              {FOR_BARBERSHOPS_SUBTITLE}
            </p>
            <CtaButtons onOpenB2BDemo={onOpenB2BDemo} />
          </div>
        </section>

        {/* Cómo funciona */}
        <section id="como-funciona" className="py-12 md:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-12">
            <div className="text-center mb-12">
              <span className="text-primary font-label uppercase tracking-[0.3em] text-[10px] md:text-xs mb-3 block">
                Alta concierge
              </span>
              <h2 className="serif-display text-2xl md:text-4xl font-bold">Cómo funciona</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8">
              {FOR_BARBERSHOPS_STEPS.map((step, i) => (
                <div key={step.title} className="bg-surface rounded-2xl border border-outline-variant/15 p-6 md:p-8">
                  <span className="serif-display text-4xl font-bold text-primary block mb-4">{i + 1}</span>
                  <h3 className="serif-display text-xl font-bold mb-3">{step.title}</h3>
                  <p className="font-body text-sm text-on-surface-variant font-light leading-relaxed">{step.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Qué incluye */}
        <section className="py-12 md:py-20 bg-surface-container-lowest">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 md:px-12">
            <div className="text-center mb-12">
              <span className="text-primary font-label uppercase tracking-[0.3em] text-[10px] md:text-xs mb-3 block">
                Todo incluido
              </span>
              <h2 className="serif-display text-2xl md:text-4xl font-bold">Qué incluye tu espejo</h2>
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {FOR_BARBERSHOPS_INCLUDES.map((item, i) => {
                const Icon = INCLUDE_ICONS[i % INCLUDE_ICONS.length];
                return (
                  <li
                    key={item}
                    className="flex items-start gap-3 bg-surface rounded-xl border border-outline-variant/15 px-5 py-4"
                  >
                    <Icon size={18} className="text-primary shrink-0 mt-0.5" />
                    <span className="font-body text-sm md:text-base text-on-surface">{item}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* Compatibilidad con su sistema de reservas */}
        <section className="py-12 md:py-16">
          <div className="max-w-4xl mx-auto px-4 sm:px-6">
            <div className="bg-primary/10 border border-primary/30 rounded-2xl px-6 py-8 md:px-10 md:py-10 text-center">
              <CalendarCheck size={28} className="text-primary mx-auto mb-4" />
              <h2 className="serif-display text-2xl md:text-3xl font-bold mb-4">{FOR_BARBERSHOPS_COMPAT_HEADING}</h2>
              <p className="font-body text-on-surface-variant max-w-2xl mx-auto text-sm md:text-base leading-relaxed">
                {FOR_BARBERSHOPS_COMPAT_TEXT}
              </p>
            </div>
          </div>
        </section>

        {/* FAQ de objeciones */}
        <section className="py-12 md:py-20 bg-surface-container-lowest">
          <div className="max-w-3xl mx-auto px-4 sm:px-6">
            <div className="text-center mb-10">
              <span className="text-primary font-label uppercase tracking-[0.3em] text-[10px] md:text-xs mb-3 block">
                Dudas de barbero
              </span>
              <h2 className="serif-display text-2xl md:text-4xl font-bold">Lo que nos preguntan</h2>
            </div>
            <div className="space-y-3">
              {FOR_BARBERSHOPS_FAQ.map((item) => (
                <details
                  key={item.question}
                  className="group bg-surface rounded-xl border border-outline-variant/15 px-5 py-4"
                >
                  <summary className="cursor-pointer font-body font-bold text-on-surface text-sm md:text-base">
                    {item.question}
                  </summary>
                  <p className="font-body text-sm text-on-surface-variant font-light leading-relaxed mt-3">
                    {item.answer}
                  </p>
                </details>
              ))}
            </div>
            <p className="font-body text-sm text-on-surface-variant text-center mt-10 flex items-center justify-center gap-2">
              <Instagram size={15} className="text-primary" />
              Todo empieza con tu Instagram: es lo único que necesitamos para generar tu catálogo.
            </p>
          </div>
        </section>

        {/* CTA final */}
        <section className="py-14 md:py-20">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center">
            <h2 className="serif-display text-2xl md:text-4xl font-bold mb-4">Míralo con tus propios ojos</h2>
            <p className="font-body text-on-surface-variant max-w-2xl mx-auto text-sm md:text-base leading-relaxed font-light mb-8">
              Entra en el espejo de una barbería de verdad y pruébate un corte como lo haría tu cliente. Si te encaja,
              te montamos el tuyo.
            </p>
            <CtaButtons onOpenB2BDemo={onOpenB2BDemo} />
          </div>
        </section>
      </main>

      <footer className="border-t border-outline-variant/15 px-4 sm:px-6 py-4 text-center">
        <p className="text-[11px] text-on-surface-variant">{PRODUCT_FOOTER}</p>
      </footer>
    </div>
  );
}
