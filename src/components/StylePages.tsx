import React from 'react';
import { ArrowLeft, ArrowRight, Clock } from 'lucide-react';
import { findBrandPresetBySlug, type BrandTheme } from '../lib/brands';
import { brandThemeCssVars, resolveBrandTheme } from '../lib/brandTheme';
import { resolveBrandCatalog } from '../lib/catalog';
import { usePageMeta } from '../lib/usePageMeta';
import {
  CatalogStyleEntry,
  StyleCategory,
  STYLE_CATEGORY_LABELS,
  allGlobalStyles,
  brandStyleDescription,
  brandStylePath,
  brandStylesIndexPath,
  brandsOfferingStyle,
  catalogEntries,
  findStyleEntry,
  globalStyleDescription,
  mirrorUrlForStyle,
  stylePath,
  stylesIndexPath,
} from '../lib/stylePages';

// Páginas públicas de estilos: índice global (/estilos), ficha global
// (/estilos/:styleId), índice por barbería (/b/:slug/estilos) y ficha
// por barbería (/b/:slug/estilos/:styleId). Son rutas reales de la SPA
// (enlazadas entre sí y listadas en el sitemap); renderizan en cliente
// como el resto de la app. Todos los datos salen del catálogo resuelto
// de cada marca: lo que una barbería no ofrece no tiene ficha suya.

const PRODUCT_NAME = 'Estilista IA para barberías';

function formatPrice(price: number): string {
  return `€${price.toFixed(2)}`;
}

// ---------------------------------------------------------------------------
// Estructura común
// ---------------------------------------------------------------------------

function PageShell({
  headerTitle,
  headerSubtitle,
  nav,
  children,
  footerText,
  theme,
}: {
  headerTitle: string;
  headerSubtitle: string;
  nav: { href: string; label: string }[];
  children: React.ReactNode;
  footerText: string;
  // Tema de la barbería dueña de la página (solo las de marca lo
  // pasan, y solo el de CONFIGURACIÓN: las fichas públicas no aplican
  // los overrides del panel, como tampoco aplican los del catálogo).
  // Sin tema, la cáscara sale sin variables ni atributos extra, igual
  // que siempre — y el prerender pinta exactamente lo mismo.
  theme?: BrandTheme | null;
}) {
  const themeVars = brandThemeCssVars(theme);
  return (
    <div
      className="min-h-screen bg-background flex flex-col"
      data-ambience={theme?.ambience}
      style={themeVars ? (themeVars as React.CSSProperties) : undefined}
    >
      <header className="border-b border-outline-variant/15 bg-surface px-4 sm:px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="serif-display text-xl leading-tight text-on-surface truncate">{headerTitle}</p>
            <p className="text-[11px] font-label uppercase tracking-widest text-on-surface-variant truncate">
              {headerSubtitle}
            </p>
          </div>
          <nav className="flex items-center gap-4">
            {nav.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-[11px] font-label uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-outline-variant/15 px-4 sm:px-6 py-4 text-center">
        <p className="text-[11px] text-on-surface-variant">{footerText}</p>
        <p className="mt-1.5">
          <a
            href="/para-barberias"
            className="text-[11px] font-label uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors"
          >
            ¿Tienes una barbería?
          </a>
        </p>
      </footer>
    </div>
  );
}

function FriendlyNotice({
  headerTitle,
  headerSubtitle,
  nav,
  footerText,
  title,
  message,
  linkHref,
  linkLabel,
  theme,
}: {
  headerTitle: string;
  headerSubtitle: string;
  nav: { href: string; label: string }[];
  footerText: string;
  title: string;
  message: string;
  linkHref: string;
  linkLabel: string;
  theme?: BrandTheme | null;
}) {
  return (
    <PageShell headerTitle={headerTitle} headerSubtitle={headerSubtitle} nav={nav} footerText={footerText} theme={theme}>
      <section className="max-w-2xl mx-auto px-4 sm:px-6 py-20 text-center">
        <h1 className="serif-display text-3xl md:text-4xl font-bold mb-4">{title}</h1>
        <p className="font-body text-on-surface-variant leading-relaxed mb-8">{message}</p>
        <a
          href={linkHref}
          className="inline-flex items-center gap-2 bg-primary text-on-primary px-5 py-3 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:bg-primary/90 transition-colors"
        >
          <ArrowLeft size={14} />
          {linkLabel}
        </a>
      </section>
    </PageShell>
  );
}

// ---------------------------------------------------------------------------
// Índice (global o de una barbería): tarjetas agrupadas por categoría
// ---------------------------------------------------------------------------

function StyleCard({ entry, href }: { entry: CatalogStyleEntry; href: string }) {
  return (
    <a href={href} className="group block">
      <div className="relative overflow-hidden rounded-lg aspect-[4/5] mb-4">
        <div className="absolute inset-0 bg-black/20 group-hover:bg-black/0 transition-colors duration-500 z-10" />
        <img
          src={entry.image}
          alt={`${entry.name} — ${STYLE_CATEGORY_LABELS[entry.category]}`}
          loading="lazy"
          className="w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-700"
          referrerPolicy="no-referrer"
        />
        <div className="absolute bottom-4 left-4 z-20 bg-background/90 backdrop-blur-sm px-3 py-1.5 rounded-full flex items-center gap-1.5">
          <Clock size={12} className="text-primary" />
          <span className="font-label uppercase tracking-widest text-[9px] font-bold">
            {entry.duration} min · {formatPrice(entry.price)}
          </span>
        </div>
      </div>
      <h3 className="serif-display text-xl md:text-2xl mb-2 group-hover:text-primary transition-colors">
        {entry.name}
      </h3>
      <p className="font-body text-xs md:text-sm text-on-surface-variant font-light leading-relaxed">
        {entry.description}
      </p>
    </a>
  );
}

function StylesIndexView({
  heading,
  intro,
  entries,
  styleHref,
}: {
  heading: string;
  intro: string;
  entries: CatalogStyleEntry[];
  styleHref: (styleId: string) => string;
}) {
  const categories: StyleCategory[] = ['hair', 'beard', 'combined'];
  return (
    <section className="py-12 md:py-20 bg-surface-container-lowest">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-12">
        <div className="text-center mb-12 md:mb-16">
          <span className="text-primary-text font-label uppercase tracking-[0.3em] text-[10px] md:text-xs mb-3 block">
            Catálogo de estilos
          </span>
          <h1 className="serif-display text-3xl md:text-5xl font-bold mb-4">{heading}</h1>
          <p className="font-body text-on-surface-variant max-w-2xl mx-auto text-sm md:text-base leading-relaxed font-light">
            {intro}
          </p>
        </div>

        {categories.map((category) => {
          const group = entries.filter((entry) => entry.category === category);
          if (group.length === 0) return null;
          return (
            <div key={category} className="mb-14 last:mb-0">
              <h2 className="serif-display text-2xl md:text-3xl font-bold mb-6">
                {STYLE_CATEGORY_LABELS[category]}
                <span className="text-on-surface-variant text-base md:text-lg font-body font-light">
                  {' '}
                  · {group.length}
                </span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
                {group.map((entry) => (
                  <React.Fragment key={entry.id}>
                    <StyleCard entry={entry} href={styleHref(entry.id)} />
                  </React.Fragment>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Ficha (global o de una barbería)
// ---------------------------------------------------------------------------

function StyleDetailView({
  entry,
  entries,
  styleHref,
  ctaHref,
  priceLabel,
  children,
}: {
  entry: CatalogStyleEntry;
  entries: CatalogStyleEntry[];
  styleHref: (styleId: string) => string;
  ctaHref: string;
  priceLabel: string;
  children?: React.ReactNode;
}) {
  const hairPart = entry.hairId ? findStyleEntry(entries, entry.hairId) : undefined;
  const beardPart = entry.beardId ? findStyleEntry(entries, entry.beardId) : undefined;

  return (
    <section className="py-10 md:py-16 bg-surface-container-lowest">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 md:px-12">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12 items-start">
          <div className="relative overflow-hidden rounded-lg aspect-[4/5] bg-black">
            <img
              src={entry.image}
              alt={`${entry.name} — ${STYLE_CATEGORY_LABELS[entry.category]}`}
              fetchPriority="high"
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
            <div className="absolute bottom-4 left-4 bg-background/90 backdrop-blur-sm px-3 py-1.5 rounded-full flex items-center gap-1.5">
              <Clock size={12} className="text-primary" />
              <span className="font-label uppercase tracking-widest text-[9px] font-bold">
                {entry.duration} min
              </span>
            </div>
          </div>

          <div>
            <span className="text-primary-text font-label uppercase tracking-[0.3em] text-[10px] md:text-xs mb-3 block">
              {STYLE_CATEGORY_LABELS[entry.category]}
            </span>
            <h1 className="serif-display text-3xl md:text-5xl font-bold mb-4">{entry.name}</h1>
            <p className="font-body text-on-surface-variant leading-relaxed font-light mb-6">
              {entry.description}
            </p>

            <p className="font-body text-sm text-on-surface-variant mb-8">
              {priceLabel}:{' '}
              <strong className="text-on-surface text-base">{formatPrice(entry.price)}</strong>
              {' · '}
              {entry.duration} min
            </p>

            <a
              href={ctaHref}
              className="inline-flex items-center gap-2 bg-primary text-on-primary px-6 py-3.5 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:bg-primary/90 transition-colors shadow-lg mb-10"
            >
              Pruébatelo en ti
              <ArrowRight size={15} />
            </a>

            {entry.recipe && (
              <div className="border-t border-outline-variant/15 pt-6 mb-10">
                <h2 className="serif-display text-xl md:text-2xl font-bold mb-4">Receta técnica</h2>
                <dl className="space-y-3 font-body text-sm">
                  <div>
                    <dt className="font-label uppercase tracking-widest text-[10px] text-on-surface-variant">Máquina</dt>
                    <dd className="text-on-surface">{entry.recipe.clipperGuard}</dd>
                  </div>
                  <div>
                    <dt className="font-label uppercase tracking-widest text-[10px] text-on-surface-variant">Tijera</dt>
                    <dd className="text-on-surface">{entry.recipe.scissorWork}</dd>
                  </div>
                  <div>
                    <dt className="font-label uppercase tracking-widest text-[10px] text-on-surface-variant">Contornos</dt>
                    <dd className="text-on-surface">{entry.recipe.contours}</dd>
                  </div>
                  <div>
                    <dt className="font-label uppercase tracking-widest text-[10px] text-on-surface-variant">Mantenimiento</dt>
                    <dd className="text-on-surface">{entry.recipe.maintenanceDays}</dd>
                  </div>
                </dl>
              </div>
            )}

            {(hairPart || beardPart) && (
              <div className="border-t border-outline-variant/15 pt-6 mb-10">
                <h2 className="serif-display text-xl md:text-2xl font-bold mb-4">Este look combina</h2>
                <ul className="space-y-2 font-body text-sm">
                  {hairPart && (
                    <li>
                      Pelo:{' '}
                      <a href={styleHref(hairPart.id)} className="text-primary hover:underline font-bold">
                        {hairPart.name}
                      </a>
                    </li>
                  )}
                  {beardPart && (
                    <li>
                      Barba:{' '}
                      <a href={styleHref(beardPart.id)} className="text-primary hover:underline font-bold">
                        {beardPart.name}
                      </a>
                    </li>
                  )}
                </ul>
              </div>
            )}

            {children}
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Páginas globales
// ---------------------------------------------------------------------------

const GLOBAL_NAV = [
  { href: '/', label: 'Espejo IA' },
  { href: stylesIndexPath(), label: 'Estilos' },
];

export function StylesIndexPage() {
  const entries = allGlobalStyles();
  usePageMeta(
    `Estilos · ${PRODUCT_NAME}`,
    'Catálogo completo de cortes de pelo, arreglos de barba y looks combinados que puedes probarte con IA antes de ir a la barbería.'
  );
  return (
    <PageShell
      headerTitle={PRODUCT_NAME}
      headerSubtitle="Catálogo de estilos"
      nav={GLOBAL_NAV}
      footerText={`${PRODUCT_NAME} · Pruébate un look con IA antes de sentarte en el sillón.`}
    >
      <StylesIndexView
        heading="Todos los estilos"
        intro="El catálogo completo de la biblioteca: cortes de pelo, arreglos de barba y looks combinados. Abre la ficha de un estilo para ver su receta técnica y probártelo en el espejo con IA."
        entries={entries}
        styleHref={stylePath}
      />
    </PageShell>
  );
}

export function StyleDetailPage({ styleId }: { styleId: string }) {
  const entries = allGlobalStyles();
  const entry = findStyleEntry(entries, styleId);
  usePageMeta(
    entry ? `${entry.name} · ${PRODUCT_NAME}` : `Estilo no encontrado · ${PRODUCT_NAME}`,
    entry ? globalStyleDescription(entry) : undefined
  );

  if (!entry) {
    return (
      <FriendlyNotice
        headerTitle={PRODUCT_NAME}
        headerSubtitle="Catálogo de estilos"
        nav={GLOBAL_NAV}
        footerText={`${PRODUCT_NAME} · Pruébate un look con IA antes de sentarte en el sillón.`}
        title="Este estilo ya no está en el catálogo"
        message="El estilo que buscas no aparece en la biblioteca actual. Échale un ojo al catálogo completo: seguro que hay uno que te encaja."
        linkHref={stylesIndexPath()}
        linkLabel="Ver todos los estilos"
      />
    );
  }

  const offering = brandsOfferingStyle(entry.id);

  return (
    <PageShell
      headerTitle={PRODUCT_NAME}
      headerSubtitle="Ficha de estilo"
      nav={GLOBAL_NAV}
      footerText={`${PRODUCT_NAME} · Pruébate un look con IA antes de sentarte en el sillón.`}
    >
      <StyleDetailView
        entry={entry}
        entries={entries}
        styleHref={stylePath}
        ctaHref={mirrorUrlForStyle(entry.id)}
        priceLabel="Precio orientativo"
      >
        {offering.length > 0 && (
          <div className="border-t border-outline-variant/15 pt-6">
            <h2 className="serif-display text-xl md:text-2xl font-bold mb-4">Barberías que lo ofrecen</h2>
            <ul className="space-y-2 font-body text-sm">
              {offering.map((preset) => (
                <li key={preset.slug}>
                  <a
                    href={brandStylePath(preset.slug, entry.id)}
                    className="text-primary hover:underline font-bold"
                  >
                    {preset.config.shopName}
                  </a>
                  <span className="text-on-surface-variant"> · {preset.config.shopDistrict}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </StyleDetailView>
    </PageShell>
  );
}

// ---------------------------------------------------------------------------
// Páginas por barbería
// ---------------------------------------------------------------------------

export function BrandStylesIndexPage({ slug }: { slug: string }) {
  const preset = findBrandPresetBySlug(slug);
  usePageMeta(
    preset
      ? `Estilos de ${preset.config.shopName} · ${PRODUCT_NAME}`
      : `Barbería no encontrada · ${PRODUCT_NAME}`,
    preset ? `Los estilos que ofrece ${preset.config.shopName} (${preset.config.shopDistrict}), con su precio y su duración.` : undefined
  );

  if (!preset) {
    return (
      <FriendlyNotice
        headerTitle={PRODUCT_NAME}
        headerSubtitle="Catálogo de estilos"
        nav={GLOBAL_NAV}
        footerText={`${PRODUCT_NAME} · Pruébate un look con IA antes de sentarte en el sillón.`}
        title="No conocemos esta barbería"
        message="La dirección no corresponde a ninguna barbería del registro. Puedes ver el catálogo completo de estilos en el índice general."
        linkHref={stylesIndexPath()}
        linkLabel="Ver todos los estilos"
      />
    );
  }

  const brand = preset.config;
  const entries = catalogEntries(resolveBrandCatalog(brand));
  const nav = [
    { href: `/b/${preset.slug}`, label: 'Espejo IA' },
    { href: brandStylesIndexPath(preset.slug), label: 'Estilos' },
  ];

  return (
    <PageShell
      headerTitle={brand.shopName}
      headerSubtitle={brand.shopSubtitle}
      nav={nav}
      footerText={`${brand.shopName} · ${brand.shopAddress}`}
      theme={resolveBrandTheme(brand)}
    >
      <StylesIndexView
        heading={`Estilos de ${brand.shopName}`}
        intro={`Solo los estilos que ofrece esta barbería, con el precio y la duración de su catálogo. Abre una ficha para ver la receta técnica y probártelo en su espejo con IA.`}
        entries={entries}
        styleHref={(styleId) => brandStylePath(preset.slug, styleId)}
      />
    </PageShell>
  );
}

export function BrandStyleDetailPage({ slug, styleId }: { slug: string; styleId: string }) {
  const preset = findBrandPresetBySlug(slug);
  const entries = preset ? catalogEntries(resolveBrandCatalog(preset.config)) : [];
  const entry = preset ? findStyleEntry(entries, styleId) : undefined;
  usePageMeta(
    preset && entry
      ? `${entry.name} en ${preset.config.shopName} · ${PRODUCT_NAME}`
      : `Estilo no disponible · ${PRODUCT_NAME}`,
    preset && entry ? brandStyleDescription(entry, preset.config) : undefined
  );

  if (!preset) {
    return (
      <FriendlyNotice
        headerTitle={PRODUCT_NAME}
        headerSubtitle="Catálogo de estilos"
        nav={GLOBAL_NAV}
        footerText={`${PRODUCT_NAME} · Pruébate un look con IA antes de sentarte en el sillón.`}
        title="No conocemos esta barbería"
        message="La dirección no corresponde a ninguna barbería del registro. Puedes ver el catálogo completo de estilos en el índice general."
        linkHref={stylesIndexPath()}
        linkLabel="Ver todos los estilos"
      />
    );
  }

  const brand = preset.config;
  const nav = [
    { href: `/b/${preset.slug}`, label: 'Espejo IA' },
    { href: brandStylesIndexPath(preset.slug), label: 'Estilos' },
  ];
  const footerText = `${brand.shopName} · ${brand.shopAddress}`;

  if (!entry) {
    return (
      <FriendlyNotice
        headerTitle={brand.shopName}
        headerSubtitle={brand.shopSubtitle}
        nav={nav}
        footerText={footerText}
        theme={resolveBrandTheme(brand)}
        title="Esta barbería no ofrece este estilo"
        message={`${brand.shopName} no trabaja este estilo, así que no tiene ficha en su catálogo. En su índice de estilos están todos los que sí ofrece.`}
        linkHref={brandStylesIndexPath(preset.slug)}
        linkLabel="Ver los estilos de esta barbería"
      />
    );
  }

  return (
    <PageShell
      headerTitle={brand.shopName}
      headerSubtitle={brand.shopSubtitle}
      nav={nav}
      footerText={footerText}
      theme={resolveBrandTheme(brand)}
    >
      <StyleDetailView
        entry={entry}
        entries={entries}
        styleHref={(id) => brandStylePath(preset.slug, id)}
        ctaHref={mirrorUrlForStyle(entry.id, preset.slug)}
        priceLabel={`Precio en ${brand.shopName}`}
      >
        <div className="border-t border-outline-variant/15 pt-6">
          <a
            href={brandStylesIndexPath(preset.slug)}
            className="inline-flex items-center gap-2 text-primary font-label uppercase tracking-widest text-[11px] font-bold hover:underline"
          >
            <ArrowLeft size={13} />
            Todos los estilos de {brand.shopName}
          </a>
        </div>
      </StyleDetailView>
    </PageShell>
  );
}
