import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  Link2,
  Palette,
  RotateCcw,
  Scissors,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  findBrandPresetBySlug,
  sanitizeBookingUrl,
  type BrandAmbience,
  type BrandTheme,
} from '../lib/brands';
import {
  bookingButtonLabel,
  readBrandOverrides,
  resolveBookingUrl,
  writeBrandOverrides,
  type BrandOverrides,
} from '../lib/brandOverrides';
import {
  ACCENT_PALETTE,
  AMBIENCE_META,
  BRAND_AMBIENCES,
  brandThemeCssVars,
  resolveBrandTheme,
  sanitizeAccentColor,
} from '../lib/brandTheme';
import { resolveBrandCatalog } from '../lib/catalog';
import {
  applyCatalogOverrides,
  catalogOverridesKey,
  hasCatalogOverrides,
  readCatalogOverrides,
  writeCatalogOverrides,
  type CatalogOverride,
  type CatalogOverrides,
} from '../lib/catalogOverrides';
import { buildDayAgenda, type AgendaItem } from '../lib/barberAgenda';
import { rankTryOns, readTryOnCounts, totalTryOns, tryonStatsKey, type TryOnCounts } from '../lib/tryonStats';
import { readQueue, queueStorageKey, type KeyValueStorage, type WaitQueueEntry } from '../lib/waitQueue';
import { STYLE_CATEGORY_LABELS, catalogEntries, type CatalogStyleEntry } from '../lib/stylePages';
import { usePageMeta } from '../lib/usePageMeta';

// Panel del barbero (Fase 9, punto 1): la pantalla del dueño, pensada
// para alguien sin perfil técnico — interruptores grandes, palabras
// llanas y cada sección explicada en una línea.
//
// Cuatro cosas, en este orden:
// 1. «Reservas y cola de hoy»: la agenda del día (reservas demo
//    deterministas + la cola en vivo de este navegador).
// 2. «Tus estilos»: validar el catálogo generado — apagar lo que no
//    se hace y corregir precio y duración. Se guarda en este
//    dispositivo (demo sin backend) y las vistas del cliente de este
//    mismo navegador lo consumen al momento.
// 3. «Tu enlace de reservas»: la agenda que la barbería YA usa
//    (Fresha, Booksy…) — el producto no compite con ella, la reserva
//    aterriza en ella. Se guarda como override de marca en este
//    dispositivo (lib/brandOverrides.ts) y el paso final de la
//    reserva de este mismo navegador lo ofrece como botón principal.
// 4. «Tu color y tu ambiente»: el tema visual que el barbero se
//    prueba (color de acento + uno de tres ambientes), guardado en
//    el MISMO override de marca y aplicado al momento en su espejo
//    y su reserva de este aparato. El tema oficial de sus fichas
//    públicas es el de su configuración (su alta), y la sección lo
//    dice tal cual.
// 5. «Lo más probado»: el ranking de try-ons del espejo en este
//    dispositivo; sin pruebas, se dice tal cual.
//
// Ruta /b/<slug>/panel: SPA, sin prerender y fuera del sitemap (es una
// pantalla de trabajo, no una página pública). Se carga perezosa desde
// App.tsx: no engorda el JS inicial de la home ni del espejo.

const ORIGIN_LABELS: Record<string, string> = {
  espejo: 'Reservó desde el espejo',
  espera: 'Reservó desde la sala de espera',
  web: 'Reservó desde la web',
};

function useLocalStorage(): KeyValueStorage | null {
  return useMemo(() => {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }, []);
}

export function BarberPanel({ slug }: { slug: string }) {
  const preset = findBrandPresetBySlug(slug);
  usePageMeta(
    preset
      ? `Panel del barbero · ${preset.config.shopName}`
      : 'Panel del barbero · Barbería no encontrada',
    preset
      ? `Agenda de hoy, validación del catálogo y estilos más probados de ${preset.config.shopName}.`
      : undefined
  );

  if (!preset) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-4">
          <h1 className="serif-display text-3xl text-on-surface">No conocemos esta barbería</h1>
          <p className="font-body text-sm text-on-surface-variant">
            La dirección no corresponde a ninguna barbería del registro, así que no hay panel que enseñar.
          </p>
          <a href="/" className="inline-block text-primary font-bold hover:underline">
            Ir a la página principal
          </a>
        </div>
      </div>
    );
  }

  return (
    <BarberPanelForBrand
      slug={preset.slug}
      shopName={preset.config.shopName}
      brand={preset.config}
      bookingUrl={preset.config.bookingUrl}
      configTheme={preset.config.theme}
    />
  );
}

function BarberPanelForBrand({
  slug,
  shopName,
  brand,
  bookingUrl,
  configTheme,
}: {
  slug: string;
  shopName: string;
  brand: Parameters<typeof resolveBrandCatalog>[0];
  bookingUrl?: string;
  configTheme?: BrandTheme;
}) {
  const storage = useLocalStorage();

  // El catálogo generado (sin tocar) y el validado (con los cambios
  // del barbero). La lista de validación enseña TODOS los estilos,
  // también los apagados; la agenda trabaja con los activos.
  const baseCatalog = useMemo(() => resolveBrandCatalog(brand), [brand]);
  const baseEntries = useMemo(() => catalogEntries(baseCatalog), [baseCatalog]);

  const [overrides, setOverrides] = useState<CatalogOverrides>(() =>
    storage ? readCatalogOverrides(storage, slug) : {}
  );
  // Enlace de reservas propio (Fresha, Booksy…): el override del
  // panel gana a la configuración de la marca, como en el catálogo.
  const [brandOverrides, setBrandOverrides] = useState<BrandOverrides>(() =>
    storage ? readBrandOverrides(storage, slug) : {}
  );
  const effectiveBookingUrl = resolveBookingUrl({ bookingUrl }, brandOverrides);
  const [bookingUrlInput, setBookingUrlInput] = useState<string>(() => effectiveBookingUrl ?? '');
  const [bookingSaved, setBookingSaved] = useState(false);
  // Tema visual (color + ambiente): el borrador arranca de lo que el
  // barbero ya se probó en este aparato (override) o, si no, del tema
  // de su configuración. La paleta fija el acento; el campo hex es un
  // color propio que, si trae texto, manda sobre la paleta al guardar.
  const [themeAmbience, setThemeAmbience] = useState<BrandAmbience | ''>(
    () => brandOverrides.theme?.ambience ?? configTheme?.ambience ?? ''
  );
  const [themeAccent, setThemeAccent] = useState<string>(
    () => brandOverrides.theme?.accent ?? configTheme?.accent ?? ''
  );
  const [themeHexInput, setThemeHexInput] = useState('');
  const [themeError, setThemeError] = useState<string | null>(null);
  const [themeSaved, setThemeSaved] = useState(false);
  // El tema que se está probando en el borrador, resuelto contra la
  // configuración: es el que pintan las muestras y la vista previa.
  const draftAccent = themeHexInput.trim()
    ? sanitizeAccentColor(themeHexInput) ?? undefined
    : themeAccent || undefined;
  const draftTheme = resolveBrandTheme(
    { theme: configTheme },
    {
      ambience: themeAmbience || undefined,
      accent: draftAccent,
    }
  );
  const [queue, setQueue] = useState<WaitQueueEntry[]>([]);
  const [tryOnCounts, setTryOnCounts] = useState<TryOnCounts>({});
  const [now, setNow] = useState(() => new Date());

  // La cola y el contador pueden cambiar en otra pestaña del mismo
  // navegador (un cliente entrando en la cola): se refrescan solos.
  useEffect(() => {
    if (!storage) return;
    const refresh = () => {
      const current = new Date();
      setNow(current);
      setQueue(readQueue(storage, slug, current));
      setTryOnCounts(readTryOnCounts(storage, slug));
    };
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    const onStorage = (event: StorageEvent) => {
      if (event.key === queueStorageKey(slug) || event.key === tryonStatsKey(slug)) refresh();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('storage', onStorage);
    };
  }, [storage, slug]);

  const validatedEntries = useMemo(
    () => catalogEntries(applyCatalogOverrides(baseCatalog, overrides)),
    [baseCatalog, overrides]
  );

  const agenda = useMemo(
    () => buildDayAgenda({ slug, now, queue, entries: validatedEntries }),
    [slug, now, queue, validatedEntries]
  );

  const ranking = useMemo(() => rankTryOns(tryOnCounts), [tryOnCounts]);
  const rankingTotal = totalTryOns(tryOnCounts);

  const persistOverrides = (next: CatalogOverrides) => {
    if (!storage) return;
    writeCatalogOverrides(storage, slug, next);
    // Se re-lee lo guardado: el estado del panel es exactamente lo que
    // hay en el dispositivo (saneado incluido).
    setOverrides(readCatalogOverrides(storage, slug));
  };

  const setOverrideField = (styleId: string, field: Partial<CatalogOverride>) => {
    const next: CatalogOverrides = { ...overrides };
    const merged: CatalogOverride = { ...(next[styleId] || {}), ...field };
    // Si el campo vuelve a su valor generado, deja de ser un cambio.
    const base = baseEntries.find((entry) => entry.id === styleId);
    if (base) {
      if (merged.price !== undefined && merged.price === base.price) delete merged.price;
      if (merged.duration !== undefined && merged.duration === base.duration) delete merged.duration;
      if (merged.active === true) delete merged.active;
    }
    if (Object.keys(merged).length === 0) delete next[styleId];
    else next[styleId] = merged;
    persistOverrides(next);
  };

  const handleResetCatalog = () => {
    if (!storage) return;
    writeCatalogOverrides(storage, slug, {});
    setOverrides({});
  };

  const handleSaveBookingUrl = () => {
    if (!storage) return;
    // Perdón de formato en la propia pantalla: si pega el enlace sin
    // el «https://» delante, se lo ponemos nosotros; el saneado serio
    // (solo http/https, longitud) lo hace sanitizeBookingUrl.
    const trimmed = bookingUrlInput.trim();
    const candidate =
      trimmed && !/^https?:\/\//i.test(trimmed) ? `https://${trimmed}` : trimmed;
    const clean = sanitizeBookingUrl(candidate);
    // El enlace y el tema comparten la misma clave de overrides:
    // guardar uno conserva el otro tal y como está en el aparato.
    const next: BrandOverrides = { ...brandOverrides };
    if (clean) next.bookingUrl = clean;
    else delete next.bookingUrl;
    writeBrandOverrides(storage, slug, next);
    // Se re-lee lo guardado, como en el catálogo: el estado del panel
    // es exactamente lo que hay en el dispositivo.
    const saved = readBrandOverrides(storage, slug);
    setBrandOverrides(saved);
    setBookingUrlInput(saved.bookingUrl ?? bookingUrl ?? '');
    setBookingSaved(true);
    window.setTimeout(() => setBookingSaved(false), 1800);
  };

  const handleResetBookingUrl = () => {
    if (!storage) return;
    const next: BrandOverrides = { ...brandOverrides };
    delete next.bookingUrl;
    writeBrandOverrides(storage, slug, next);
    setBrandOverrides(readBrandOverrides(storage, slug));
    setBookingUrlInput(bookingUrl ?? '');
  };

  const handleSaveTheme = () => {
    if (!storage) return;
    // Un hex propio a medias no se guarda: se avisa y no se toca
    // nada. Sin hex, manda la paleta; sin ninguno de los dos, el
    // ambiente respira con su acento por defecto.
    let accent: string | undefined;
    if (themeHexInput.trim()) {
      const own = sanitizeAccentColor(themeHexInput);
      if (!own) {
        setThemeError('Ese color no vale: escríbelo como #RRGGBB (p. ej. #C9A227) o elige uno de la paleta.');
        return;
      }
      accent = own;
    } else if (themeAccent) {
      accent = sanitizeAccentColor(themeAccent) ?? undefined;
    }
    setThemeError(null);
    const theme: BrandTheme = {
      ambience: themeAmbience || undefined,
      accent,
    };
    if (theme.ambience === undefined) delete theme.ambience;
    if (theme.accent === undefined) delete theme.accent;
    const next: BrandOverrides = { ...brandOverrides };
    if (theme.ambience !== undefined || theme.accent !== undefined) next.theme = theme;
    else delete next.theme;
    writeBrandOverrides(storage, slug, next);
    const saved = readBrandOverrides(storage, slug);
    setBrandOverrides(saved);
    setThemeSaved(true);
    window.setTimeout(() => setThemeSaved(false), 1800);
  };

  const handleResetTheme = () => {
    if (!storage) return;
    const next: BrandOverrides = { ...brandOverrides };
    delete next.theme;
    writeBrandOverrides(storage, slug, next);
    setBrandOverrides(readBrandOverrides(storage, slug));
    setThemeAmbience(configTheme?.ambience ?? '');
    setThemeAccent(configTheme?.accent ?? '');
    setThemeHexInput('');
    setThemeError(null);
  };

  const rankingName = (styleId: string): string => {
    const direct = baseEntries.find((entry) => entry.id === styleId);
    if (direct) return direct.name;
    if (styleId === 'custom-reference') return 'La foto de referencia del cliente';
    if (styleId.includes('+')) {
      const [hairId, beardId] = styleId.split('+');
      const hair = baseEntries.find((entry) => entry.id === hairId);
      const beard = baseEntries.find((entry) => entry.id === beardId);
      if (hair && beard) return `${hair.name} & ${beard.name}`;
    }
    return styleId;
  };

  const categories: Array<{ id: CatalogStyleEntry['category']; label: string }> = [
    { id: 'hair', label: STYLE_CATEGORY_LABELS.hair },
    { id: 'beard', label: STYLE_CATEGORY_LABELS.beard },
    { id: 'combined', label: STYLE_CATEGORY_LABELS.combined },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 sm:px-6 max-w-5xl py-8 space-y-10">
        {/* Cabecera */}
        <header className="space-y-3">
          <a
            href={`/b/${slug}`}
            className="inline-flex items-center gap-1.5 text-xs font-label uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors"
          >
            <ArrowLeft size={14} />
            Ver mi página
          </a>
          <h1 className="serif-display text-3xl sm:text-4xl text-on-surface">
            Panel del barbero · {shopName}
          </h1>
          <p className="font-body text-sm text-on-surface-variant max-w-2xl">
            Tu día y tu catálogo, sin complicaciones. Esto es una demostración: lo que cambies aquí
            se guarda solo en este aparato, sin cuentas ni contraseñas.
          </p>
        </header>

        {/* 1 · Agenda del día */}
        <section aria-label="Reservas y cola de hoy" className="space-y-4">
          <div>
            <h2 className="font-headline text-xl text-on-surface flex items-center gap-2">
              <CalendarDays size={20} className="text-primary" />
              Reservas y cola de hoy
            </h2>
            <p className="text-sm text-on-surface-variant mt-1">
              Lo que tienes hoy, en orden de hora. Las reservas son de demostración; la cola es la
              de verdad de este aparato.
            </p>
          </div>
          <div className="bg-surface border border-outline-variant/15 rounded-2xl divide-y divide-outline-variant/10 overflow-hidden">
            {agenda.map((item, index) => (
              <React.Fragment key={`${item.kind}-${item.styleId}-${item.minutes}-${index}`}>
                <AgendaRow item={item} />
              </React.Fragment>
            ))}
          </div>
        </section>

        {/* 2 · Validar el catálogo */}
        <section aria-label="Tus estilos" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-headline text-xl text-on-surface flex items-center gap-2">
                <Scissors size={20} className="text-primary" />
                Tus estilos
              </h2>
              <p className="text-sm text-on-surface-variant mt-1 max-w-2xl">
                Este catálogo se generó solo para tu barbería. Apaga lo que no hagas y corrige el
                precio o el tiempo si no cuadran: el cambio se ve al momento en tu página, en este
                aparato.
              </p>
            </div>
            {hasCatalogOverrides(overrides) && (
              <button
                onClick={handleResetCatalog}
                className="shrink-0 border border-outline-variant/30 text-on-surface px-5 py-3 rounded-xl font-label uppercase text-[11px] tracking-widest font-bold hover:border-primary hover:text-primary transition-all flex items-center gap-2"
              >
                <RotateCcw size={14} />
                Restablecer catálogo
              </button>
            )}
          </div>

          {categories.map((category) => {
            const styles = baseEntries.filter((entry) => entry.category === category.id);
            if (styles.length === 0) return null;
            return (
              <div key={category.id} className="space-y-2">
                <h3 className="text-xs font-label uppercase tracking-widest text-on-surface-variant pt-2">
                  {category.label}
                </h3>
                <div className="bg-surface border border-outline-variant/15 rounded-2xl divide-y divide-outline-variant/10 overflow-hidden">
                  {styles.map((entry) => (
                    <StyleValidationRow
                      entry={entry}
                      override={overrides[entry.id]}
                      onToggle={() =>
                        setOverrideField(entry.id, {
                          active: overrides[entry.id]?.active === false ? true : false,
                        })
                      }
                      onPrice={(value) => setOverrideField(entry.id, { price: value })}
                      onDuration={(value) => setOverrideField(entry.id, { duration: value })}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </section>

        {/* 3 · Tu enlace de reservas */}
        <section aria-label="Tu enlace de reservas" className="space-y-4">
          <div>
            <h2 className="font-headline text-xl text-on-surface flex items-center gap-2">
              <Link2 size={20} className="text-primary" />
              Tu enlace de reservas
            </h2>
            <p className="text-sm text-on-surface-variant mt-1 max-w-2xl">
              Si ya reservas con Fresha, Booksy o cualquier otro sistema, no cambias nada: pega
              aquí tu enlace y, cuando un cliente termine de probarse un look, el botón principal
              de su reserva le llevará a TU agenda, con la nota técnica del look lista para pegar
              en la cita. Sin enlace, tus clientes reservan por WhatsApp, como siempre.
            </p>
          </div>
          <div className="bg-surface border border-outline-variant/15 rounded-2xl p-5 space-y-3">
            <label
              htmlFor="booking-url"
              className="block text-[11px] font-label uppercase tracking-wider text-primary font-bold"
            >
              Tu enlace de reservas (Fresha, Booksy o el que uses)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="booking-url"
                type="url"
                value={bookingUrlInput}
                onChange={(event) => setBookingUrlInput(event.target.value)}
                placeholder="https://www.fresha.com/… o https://booksy.com/…"
                className="flex-1 bg-surface-container border border-outline-variant/30 rounded-xl px-3.5 py-3 text-sm text-on-surface focus:border-primary outline-none"
              />
              <button
                onClick={handleSaveBookingUrl}
                className="shrink-0 bg-primary text-on-primary px-5 py-3 rounded-xl font-label uppercase text-[11px] tracking-widest font-bold hover:bg-primary/90 transition-all"
              >
                {bookingSaved ? '¡Guardado!' : 'Guardar enlace'}
              </button>
            </div>
            {effectiveBookingUrl ? (
              <p className="text-sm text-on-surface-variant">
                Ahora mismo, el botón de reserva de tus clientes dice{' '}
                <strong className="text-on-surface">«{bookingButtonLabel(effectiveBookingUrl)}»</strong>{' '}
                y abre tu agenda.
              </p>
            ) : (
              <p className="text-sm text-on-surface-variant">
                Todavía no hay enlace guardado en este aparato: la reserva termina en WhatsApp.
              </p>
            )}
            {brandOverrides.bookingUrl !== undefined && (
              <button
                onClick={handleResetBookingUrl}
                className="border border-outline-variant/30 text-on-surface px-5 py-3 rounded-xl font-label uppercase text-[11px] tracking-widest font-bold hover:border-primary hover:text-primary transition-all flex items-center gap-2"
              >
                <RotateCcw size={14} />
                Restablecer enlace
              </button>
            )}
          </div>
        </section>

        {/* 4 · Tu color y tu ambiente */}
        <section aria-label="Tu color y tu ambiente" className="space-y-4">
          <div>
            <h2 className="font-headline text-xl text-on-surface flex items-center gap-2">
              <Palette size={20} className="text-primary" />
              Tu color y tu ambiente
            </h2>
            <p className="text-sm text-on-surface-variant mt-1 max-w-2xl">
              Tu espejo lleva tu marca: elige tu color y cómo suenan tus titulares. Se aplica al
              momento en tu página y en tu reserva, en este aparato, para que lo veas con tus
              propios ojos antes de dejarlo puesto.
            </p>
          </div>
          <div className="bg-surface border border-outline-variant/15 rounded-2xl p-5 space-y-6">
            <div className="space-y-2">
              <p className="text-[11px] font-label uppercase tracking-wider text-primary font-bold">
                Ambiente
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {BRAND_AMBIENCES.map((ambience) => {
                  const meta = AMBIENCE_META[ambience];
                  const sampleTheme = resolveBrandTheme(
                    { theme: configTheme },
                    { ambience, accent: draftAccent }
                  );
                  const sampleVars = brandThemeCssVars(sampleTheme);
                  const selected = themeAmbience === ambience;
                  return (
                    <button
                      key={ambience}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setThemeAmbience(ambience)}
                      className={`text-left rounded-xl border px-4 py-4 transition-all ${
                        selected
                          ? 'border-primary ring-1 ring-primary'
                          : 'border-outline-variant/30 hover:border-primary/60'
                      }`}
                    >
                      <span
                        data-ambience={ambience}
                        style={sampleVars ? (sampleVars as React.CSSProperties) : undefined}
                        className="block"
                      >
                        <span className="serif-display text-2xl text-primary block leading-none">
                          Aa
                        </span>
                        <span className="serif-display text-base text-on-surface block mt-2">
                          {meta.label}
                        </span>
                      </span>
                      <span className="block text-xs text-on-surface-variant mt-2 leading-relaxed">
                        {meta.description}
                      </span>
                      {selected && (
                        <span className="block text-[11px] font-label uppercase tracking-wider text-primary font-bold mt-2">
                          Elegido
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-label uppercase tracking-wider text-primary font-bold">
                Tu color
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {ACCENT_PALETTE.map((swatch) => {
                  const selected =
                    !themeHexInput.trim() && themeAccent.toUpperCase() === swatch.hex;
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      aria-pressed={selected}
                      aria-label={`${swatch.label} (${swatch.hex})`}
                      title={`${swatch.label} · ${swatch.hex}`}
                      onClick={() => {
                        setThemeAccent(swatch.hex);
                        setThemeHexInput('');
                        setThemeError(null);
                      }}
                      className={`w-10 h-10 rounded-full border transition-all ${
                        selected
                          ? 'ring-2 ring-primary ring-offset-2 ring-offset-surface border-transparent'
                          : 'border-outline-variant/40 hover:scale-105'
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    />
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setThemeAccent('');
                    setThemeHexInput('');
                    setThemeError(null);
                  }}
                  className="text-xs font-label uppercase tracking-wider text-on-surface-variant hover:text-primary transition-colors px-2 py-2"
                >
                  Sin color propio
                </button>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                <label
                  htmlFor="theme-hex"
                  className="text-xs text-on-surface-variant shrink-0"
                >
                  ¿Tu color exacto? Escríbelo:
                </label>
                <input
                  id="theme-hex"
                  type="text"
                  value={themeHexInput}
                  onChange={(event) => setThemeHexInput(event.target.value)}
                  placeholder="#RRGGBB (p. ej. #C9A227)"
                  className="w-56 bg-surface-container border border-outline-variant/30 rounded-xl px-3.5 py-2.5 text-sm text-on-surface focus:border-primary outline-none"
                />
              </div>
              {themeError && <p className="text-sm text-red-300">{themeError}</p>}
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-label uppercase tracking-wider text-primary font-bold">
                Así se ve
              </p>
              <div
                data-ambience={draftTheme?.ambience}
                style={
                  draftTheme
                    ? ((brandThemeCssVars(draftTheme) ?? undefined) as React.CSSProperties | undefined)
                    : undefined
                }
                className="rounded-xl border border-outline-variant/20 bg-background px-5 py-5 flex flex-wrap items-center justify-between gap-4"
              >
                <span className="serif-display text-2xl text-on-surface">{shopName}</span>
                <span className="bg-primary text-on-primary px-5 py-3 rounded-xl font-label uppercase text-[11px] tracking-widest font-bold">
                  Reservar
                </span>
              </div>
              <p className="text-xs text-on-surface-variant">
                {draftTheme
                  ? 'Esto es lo que respira tu espejo con el tema que estás probando.'
                  : 'Sin tema elegido: tu espejo se ve con el diseño de siempre.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleSaveTheme}
                className="bg-primary text-on-primary px-5 py-3 rounded-xl font-label uppercase text-[11px] tracking-widest font-bold hover:bg-primary/90 transition-all"
              >
                {themeSaved ? '¡Guardado!' : 'Guardar tema'}
              </button>
              {brandOverrides.theme !== undefined && (
                <button
                  onClick={handleResetTheme}
                  className="border border-outline-variant/30 text-on-surface px-5 py-3 rounded-xl font-label uppercase text-[11px] tracking-widest font-bold hover:border-primary hover:text-primary transition-all flex items-center gap-2"
                >
                  <RotateCcw size={14} />
                  Restablecer tema
                </button>
              )}
            </div>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Este tema se aplica en este aparato. El tema oficial de tus fichas públicas — las
              que encuentra Google — es el que dejamos puesto en tu alta; si quieres cambiarlo,
              nos lo pides y lo ajustamos nosotros.
            </p>
          </div>
        </section>

        {/* 5 · Lo más probado */}
        <section aria-label="Lo que más se prueba la gente" className="space-y-4">
          <div>
            <h2 className="font-headline text-xl text-on-surface flex items-center gap-2">
              <TrendingUp size={20} className="text-primary" />
              Lo que más se prueba la gente
            </h2>
            <p className="text-sm text-on-surface-variant mt-1">
              Los estilos que más se miran en tu espejo, contados en este aparato.
            </p>
          </div>
          {rankingTotal === 0 ? (
            <div className="bg-surface border border-outline-variant/15 rounded-2xl p-6">
              <p className="font-body text-sm text-on-surface-variant">
                Todavía no se ha probado ningún estilo en este aparato. Cuando un cliente se pruebe
                un look en tu espejo, aparecerá aquí.
              </p>
            </div>
          ) : (
            <div className="bg-surface border border-outline-variant/15 rounded-2xl divide-y divide-outline-variant/10 overflow-hidden">
              {ranking.map((row, index) => (
                <div key={row.styleId} className="flex items-center gap-4 px-5 py-4">
                  <span className="serif-display text-2xl text-primary w-8 text-center">
                    {index + 1}
                  </span>
                  <span className="flex-1 min-w-0 font-body text-sm text-on-surface font-bold truncate">
                    {rankingName(row.styleId)}
                  </span>
                  <span className="text-sm text-on-surface-variant tabular-nums">
                    {row.count} {row.count === 1 ? 'vez' : 'veces'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <footer className="pt-2 pb-6">
          <p className="text-[11px] text-on-surface-variant flex items-center gap-1.5">
            <Users size={13} />
            Panel de demostración de {shopName}: sin conexión, todo vive en este aparato.
          </p>
        </footer>
      </div>
    </div>
  );
}

function AgendaRow({ item }: { item: AgendaItem }) {
  const isQueue = item.kind === 'cola';
  return (
    <div className="flex flex-col gap-1.5 px-5 py-4 sm:flex-row sm:items-center sm:gap-4">
      <div className="flex items-center gap-4 min-w-0">
        <span className="serif-display text-xl text-on-surface tabular-nums w-16 shrink-0">
          {item.timeLabel}
        </span>
        <div className="flex-1 min-w-0">
          <p className="font-body text-sm text-on-surface font-bold truncate">{item.name}</p>
          <p className="text-xs text-on-surface-variant truncate">{item.styleName}</p>
        </div>
      </div>
      {isQueue ? (
        <span className="self-start sm:self-auto shrink-0 bg-primary text-on-primary px-3 py-1.5 rounded-full text-[11px] font-label uppercase tracking-wider font-bold">
          En la cola ahora
        </span>
      ) : (
        <span className="self-start sm:self-auto shrink-0 bg-surface-container-high text-on-surface-variant px-3 py-1.5 rounded-full text-[11px] font-label uppercase tracking-wider font-bold">
          Reserva · {ORIGIN_LABELS[item.origin || 'web']}
        </span>
      )}
    </div>
  );
}

function StyleValidationRow({
  entry,
  override,
  onToggle,
  onPrice,
  onDuration,
}: {
  entry: CatalogStyleEntry;
  override?: CatalogOverride;
  onToggle: () => void;
  onPrice: (value: number | undefined) => void;
  onDuration: (value: number | undefined) => void;
}) {
  const active = override?.active !== false;
  const price = override?.price !== undefined ? override.price : entry.price;
  const duration = override?.duration !== undefined ? override.duration : entry.duration;
  const changed =
    override !== undefined &&
    (override.active === false || override.price !== undefined || override.duration !== undefined);

  const commitNumber = (
    raw: string,
    base: number,
    apply: (value: number | undefined) => void
  ) => {
    const parsed = Number(raw.replace(',', '.'));
    if (!Number.isFinite(parsed) || raw.trim() === '') {
      apply(undefined);
      return;
    }
    apply(parsed === base ? undefined : parsed);
  };

  return (
    <div
      className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-5 ${
        active ? '' : 'opacity-60'
      }`}
    >
      <div className="flex-1 min-w-0">
        <p className="font-body text-sm text-on-surface font-bold truncate">
          {entry.name}
          {changed && <span className="text-primary"> ·</span>}
        </p>
        <p className="text-xs text-on-surface-variant">
          Precio del catálogo: {entry.price} € · {entry.duration} min
        </p>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <label className="sr-only" htmlFor={`price-${entry.id}`}>Precio en euros de {entry.name}</label>
        <input
          id={`price-${entry.id}`}
          key={`price-${entry.id}-${price}`}
          type="number"
          inputMode="decimal"
          min={0}
          step="0.5"
          defaultValue={price}
          onBlur={(event) => commitNumber(event.target.value, entry.price, onPrice)}
          className="w-24 bg-surface-container border border-outline-variant/30 rounded-xl px-3 py-3 text-base text-on-surface focus:border-primary outline-none"
        />
        <span className="text-sm text-on-surface-variant">€</span>
        <label className="sr-only" htmlFor={`duration-${entry.id}`}>Duración en minutos de {entry.name}</label>
        <input
          id={`duration-${entry.id}`}
          key={`duration-${entry.id}-${duration}`}
          type="number"
          inputMode="numeric"
          min={5}
          step={5}
          defaultValue={duration}
          onBlur={(event) => commitNumber(event.target.value, entry.duration, onDuration)}
          className="w-24 bg-surface-container border border-outline-variant/30 rounded-xl px-3 py-3 text-base text-on-surface focus:border-primary outline-none"
        />
        <span className="text-sm text-on-surface-variant">min</span>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={active}
        aria-label={`${entry.name}: ${active ? 'activo' : 'no lo ofrezco'}`}
        onClick={onToggle}
        className={`shrink-0 min-w-[168px] px-5 py-3.5 rounded-xl font-label uppercase text-xs tracking-widest font-bold transition-all ${
          active
            ? 'bg-primary text-on-primary shadow-lg'
            : 'bg-surface-container text-on-surface-variant border border-outline-variant/40'
        }`}
      >
        {active ? 'Activo' : 'No lo ofrezco'}
      </button>
    </div>
  );
}
