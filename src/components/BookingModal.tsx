import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ChevronLeft, Settings, ExternalLink } from 'lucide-react';
import { SERVICES, BARBER_EXTRAS } from '../constants';
import { useBrandStore } from '../lib/brandStore';
import { findBrandSlugForConfig } from '../lib/brands';
import { resolveBrandCatalog } from '../lib/catalog';
import { applyCatalogOverrides } from '../lib/catalogOverrides';
import { useCatalogOverrides } from '../lib/useCatalogOverrides';
import { bookingButtonLabel, resolveBookingUrl } from '../lib/brandOverrides';
import { useBrandOverrides } from '../lib/useBrandOverrides';
import { resolveInitialBookingStyle } from '../lib/bookingStyle';
import { buildBookingWhatsappMessage } from '../lib/bookingMessage';
import { buildMaintenanceReminder } from '../lib/maintenance';
import { BARBERS } from './booking/barbers';
import { ServiceStep } from './booking/ServiceStep';
import { StyleStep } from './booking/StyleStep';
import { BarberStep } from './booking/BarberStep';
import { DateTimeStep } from './booking/DateTimeStep';
import { DetailsStep } from './booking/DetailsStep';
import { FreshaReadyStep } from './booking/FreshaReadyStep';

// Compatibilidad: BARBERS vivía en este archivo y sigue exportándose
// desde aquí; la lista en sí está en ./booking/barbers.
export { BARBERS };

interface BookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialStyleId?: string | null;
  initialExtraIds?: string[];
  initialBarberId?: string | null;
}

type Step = 'select-service' | 'select-style' | 'select-barber' | 'date-time' | 'details' | 'fresha-ready';

const FRESHA_STORAGE_KEY = 'seubast_fresha_booking_url';
const DEFAULT_FRESHA_URL = 'https://www.fresha.com/es';

export function BookingModal({ isOpen, onClose, initialStyleId, initialExtraIds = [], initialBarberId }: BookingModalProps) {
  const brand = useBrandStore();
  const { shopName, shopWhatsapp, catalog } = brand;
  const brandSlug = brand.brandSlug ?? findBrandSlugForConfig(brand);
  // Validación del barbero (Fase 9, punto 1b): el hook lee los
  // overrides de localStorage una vez por marca y el catálogo se
  // memoiza sobre ellos — un estilo apagado no se puede reservar y el
  // precio/duración que se reserva es el corregido por la barbería.
  const catalogOverrides = useCatalogOverrides(brandSlug);
  // Enlace de reservas PROPIO de la barbería (Fresha, Booksy…): la
  // configuración de la marca más el override que el barbero puso en
  // su panel. Si existe, el paso final lo ofrece como acción
  // principal — la reserva aterriza en SU agenda, no en un sistema
  // nuestro —; si no existe, el flujo queda exactamente como siempre.
  const brandOverrides = useBrandOverrides(brandSlug);
  const brandBookingUrl = useMemo(
    () => resolveBookingUrl(brand, brandOverrides),
    [brand, brandOverrides]
  );
  const bookingLink = brandBookingUrl
    ? { url: brandBookingUrl, label: bookingButtonLabel(brandBookingUrl) }
    : null;
  // Catálogo de la marca activa (Fase 8): en este componente, HAIRCUT_STYLES,
  // BEARD_STYLES y COMBINED_STYLES son las listas ya filtradas por el
  // catálogo de la barbería (con sus estilos propios). Sin catálogo en la
  // marca, son la biblioteca completa de siempre. Así, un estilo que la
  // barbería no ofrece no se puede reservar desde su enlace.
  const { haircuts: HAIRCUT_STYLES, beards: BEARD_STYLES, combined: COMBINED_STYLES } = useMemo(
    () => applyCatalogOverrides(resolveBrandCatalog({ catalog }), catalogOverrides),
    [catalog, catalogOverrides]
  );
  const [step, setStep] = useState<Step>('select-service');
  const [tab, setTab] = useState<'services' | 'subscriptions'>('services');
  const [styleCategory, setStyleCategory] = useState<'hair' | 'beard' | 'combined'>('hair');
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [selectedStyle, setSelectedStyle] = useState<any>(null);
  const [selectedExtraIds, setSelectedExtraIds] = useState<string[]>([]);
  const [selectedBarber, setSelectedBarber] = useState<any>(null);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [formData, setFormData] = useState({ name: '', email: '', phone: '' });

  const toggleExtra = (id: string) => {
    setSelectedExtraIds(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]));
  };

  const activeExtras = useMemo(
    () => BARBER_EXTRAS.filter(extra => selectedExtraIds.includes(extra.id)),
    [selectedExtraIds]
  );

  const totalEstimatedPrice = useMemo(() => {
    const basePrice = Number(selectedStyle?.price ?? selectedItem?.price ?? 0);
    const extrasPrice = activeExtras.reduce((sum, extra) => sum + extra.price, 0);
    return basePrice + extrasPrice;
  }, [selectedStyle, selectedItem, activeExtras]);

  // Fresha Connection State
  const [freshaUrl, setFreshaUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(FRESHA_STORAGE_KEY) || DEFAULT_FRESHA_URL;
    } catch {
      return DEFAULT_FRESHA_URL;
    }
  });
  const [showUrlConfig, setShowUrlConfig] = useState(false);
  const [tempUrlInput, setTempUrlInput] = useState(freshaUrl);
  const [isPreparingFresha, setIsPreparingFresha] = useState(false);
  const [freshaPayload, setFreshaPayload] = useState<{
    freshaUrl: string;
    bookingSummary: string;
    referenceCode: string;
  } | null>(null);
  const [copiedNote, setCopiedNote] = useState(false);

  const handleSaveFreshaUrl = () => {
    const cleaned = tempUrlInput.trim() || DEFAULT_FRESHA_URL;
    const validUrl = cleaned.startsWith('http://') || cleaned.startsWith('https://')
      ? cleaned
      : `https://${cleaned}`;
    setFreshaUrl(validUrl);
    setTempUrlInput(validUrl);
    try {
      localStorage.setItem(FRESHA_STORAGE_KEY, validUrl);
    } catch {
      // ignore storage error
    }
    setShowUrlConfig(false);
  };

  // Build technical recipe text for the selected style
  const getSelectedStyleRecipeText = (styleObj: any) => {
    if (!styleObj) return '';
    if (styleObj.barberRecipe) {
      return `Máquina: ${styleObj.barberRecipe.clipperGuard} · Tijera: ${styleObj.barberRecipe.scissorWork} · Contornos: ${styleObj.barberRecipe.contours}`;
    }
    if (styleObj.id && styleObj.id.includes('+')) {
      const [hId, bId] = styleObj.id.split('+');
      const h = HAIRCUT_STYLES.find(s => s.id === hId);
      const b = BEARD_STYLES.find(s => s.id === bId);
      if (h && b) {
        return `Pelo (${h.name}): ${h.barberRecipe.clipperGuard}, ${h.barberRecipe.scissorWork} | Barba (${b.name}): ${b.barberRecipe.clipperGuard}`;
      }
    }
    return '';
  };

  // Reset state when opened
  useEffect(() => {
    if (isOpen) {
      setFreshaPayload(null);
      setCopiedNote(false);

      // Pre-select barber if passed
      if (initialBarberId) {
        const foundBarber = BARBERS.find(b => b.id === initialBarberId);
        setSelectedBarber(foundBarber || null);
      } else {
        setSelectedBarber(null);
      }

      if (initialStyleId) {
        // La resolución del estilo inicial vive en lib/bookingStyle.ts
        // (función pura verificable en scripts/verify-fase9.ts): busca
        // en el catálogo RESUELTO de la marca activa de arriba — con
        // sus estilos propios —, compone los «pelo+barba» y mapea
        // servicio y categoría. Aquí solo queda leer la referencia
        // personalizada de localStorage, que es cosa del navegador.
        let customReferenceStyle: any = null;
        if (initialStyleId === 'custom-reference') {
          try {
            const raw = localStorage.getItem('seubast_custom_reference_style');
            if (raw) customReferenceStyle = JSON.parse(raw);
          } catch {
            // ignore parse error
          }
        }

        const resolution = resolveInitialBookingStyle(
          { haircuts: HAIRCUT_STYLES, beards: BEARD_STYLES, combined: COMBINED_STYLES },
          initialStyleId,
          customReferenceStyle
        );
        const service = SERVICES.find(s => s.id === resolution.serviceId);

        setStyleCategory(resolution.category);
        setSelectedItem(service || null);
        setSelectedStyle(resolution.style);
        setStep(initialBarberId ? 'date-time' : 'select-barber');
      } else {
        setStep('select-service');
        setSelectedItem(null);
        setSelectedStyle(null);
      }

      setSelectedExtraIds(initialExtraIds || []);
      setSelectedDate(null);
      setSelectedTime(null);
      setFormData({ name: '', email: '', phone: '' });
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, initialStyleId, initialExtraIds, initialBarberId]);

  const availableDays = useMemo(() => {
    const days = [];
    const d = new Date();
    for (let i = 0; i < 14; i++) {
      if (d.getDay() !== 0) {
        days.push(new Date(d));
      }
      d.setDate(d.getDate() + 1);
    }
    return days;
  }, []);

  const timeSlots = useMemo(() => {
    if (!selectedDate) return [];
    const slots = [];
    for (let h = 10; h < 20; h++) {
      slots.push(`${h}:00`);
      slots.push(`${h}:30`);
    }
    return slots;
  }, [selectedDate]);

  const stepsFlow = useMemo(() => {
    return [
      'select-service',
      selectedItem?.requiresStyle ? 'select-style' : null,
      'select-barber',
      'date-time',
      'details'
    ].filter(Boolean) as Step[];
  }, [selectedItem]);

  const canProceed = () => {
    if (step === 'select-service') return selectedItem !== null;
    if (step === 'select-style') return selectedStyle !== null;
    if (step === 'select-barber') return selectedBarber !== null;
    if (step === 'date-time') return selectedDate !== null && selectedTime !== null;
    if (step === 'details') {
      return formData.name.trim().length > 1 && formData.phone.trim().length > 5;
    }
    return true;
  };

  const prepareFreshaConnection = async () => {
    setIsPreparingFresha(true);
    setStep('fresha-ready');

    const dateFormatted = selectedDate
      ? selectedDate.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
      : '';
    const styleRecipe = getSelectedStyleRecipeText(selectedStyle);
    const estimatedPrice = Number(totalEstimatedPrice.toFixed(2));
    const selectedExtrasNames = activeExtras.map(e => `${e.name} (+${e.price}€)`);

    try {
      const response = await fetch('/api/fresha/booking-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName: formData.name,
          clientEmail: formData.email,
          clientPhone: formData.phone,
          serviceName: selectedItem?.name,
          styleName: selectedStyle?.name,
          styleRecipe,
          selectedExtras: selectedExtrasNames,
          barberName: selectedBarber?.name,
          dateFormatted,
          timeSlot: selectedTime,
          estimatedPrice,
          customFreshaUrl: freshaUrl
        })
      });

      // Parseo seguro: si la API no responde con JSON válido (p. ej. un
      // 404 de la plataforma), se va al catch y se usa el resumen local
      // de respaldo, en vez de enseñar un error técnico al usuario.
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) {
        throw new Error('booking-intent no disponible');
      }
      const summaryText =
        data.bookingSummary ||
        `Estilo: ${selectedStyle?.name || selectedItem?.name}${selectedExtrasNames.length ? ` | Extras: ${selectedExtrasNames.join(', ')}` : ''} | Barbero: ${selectedBarber?.name} | ${styleRecipe}`;

      setFreshaPayload({
        freshaUrl: data.freshaUrl || freshaUrl,
        bookingSummary: summaryText,
        referenceCode: data.referenceCode || 'SB-FRESHA'
      });

      try {
        await navigator.clipboard.writeText(summaryText);
        setCopiedNote(true);
      } catch {
        // Clipboard may require explicit click in some contexts
      }
    } catch (err) {
      console.error('Error preparing Fresha connection:', err);
      const fallbackSummary = `Reserva SEUBAST: ${selectedItem?.name || ''}${
        selectedStyle ? ` · Estilo: ${selectedStyle.name}` : ''
      }${selectedBarber ? ` · Barbero: ${selectedBarber.name}` : ''}`;
      setFreshaPayload({
        freshaUrl,
        bookingSummary: fallbackSummary,
        referenceCode: 'SB-DIRECT'
      });
    } finally {
      setIsPreparingFresha(false);
    }
  };

  const handleNext = () => {
    if (!canProceed()) return;
    const currentIndex = stepsFlow.indexOf(step);
    if (currentIndex < stepsFlow.length - 1) {
      setStep(stepsFlow[currentIndex + 1]);
    } else {
      prepareFreshaConnection();
    }
  };

  const handleBack = () => {
    if (step === 'fresha-ready') {
      setStep('details');
      return;
    }
    const currentIndex = stepsFlow.indexOf(step);
    if (currentIndex > 0) {
      setStep(stepsFlow[currentIndex - 1]);
    }
  };

  const handleCopySummary = async () => {
    if (!freshaPayload?.bookingSummary) return;
    try {
      await navigator.clipboard.writeText(freshaPayload.bookingSummary);
      setCopiedNote(true);
      setTimeout(() => setCopiedNote(false), 3000);
    } catch {
      // ignore
    }
  };

  // Fase 9, punto 2: el mensaje de WhatsApp lleva la ficha técnica de
  // siempre MÁS el estilo elegido con su precio, su duración y el
  // enlace a su ficha — el precio y la duración salen del catálogo ya
  // validado por la barbería (los overrides mandan). El número y el
  // flujo no cambian. Función pura en lib/bookingMessage.ts.
  const whatsappMessage = freshaPayload
    ? buildBookingWhatsappMessage({
        shopName,
        summary: freshaPayload.bookingSummary,
        styleName: selectedStyle?.name,
        stylePrice: selectedStyle?.price,
        styleDuration: selectedStyle?.duration,
        styleId: selectedStyle?.id,
        brandSlug,
        origin: typeof window !== 'undefined' ? window.location.origin : '',
      })
    : '';

  // Fase 9, punto 5: «Te tocaría volver sobre el…» si el estilo trae
  // su cadencia de mantenimiento en la receta; si no, null y la
  // confirmación no enseña nada.
  const maintenanceReminder = buildMaintenanceReminder(selectedStyle, selectedDate);

  const getProgressDots = () => {
    const currentIndex = stepsFlow.indexOf(step);
    const totalSteps = stepsFlow.length;

    return (
      <div className="flex gap-1 mt-2">
        {Array.from({ length: totalSteps }).map((_, i) => (
          <div
            key={i}
            className={`h-1 w-8 rounded-full ${i <= currentIndex ? 'bg-primary' : 'bg-outline-variant/20'}`}
          />
        ))}
      </div>
    );
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/80 backdrop-blur-sm"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="relative w-full max-w-2xl bg-surface-container-high border border-outline-variant/20 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-outline-variant/10 bg-surface/50">
            <div className="flex items-center gap-4">
              {step !== 'select-service' && (
                <button
                  onClick={handleBack}
                  className="text-on-surface-variant hover:text-primary transition-colors"
                >
                  <ChevronLeft size={24} />
                </button>
              )}
              <div>
                <h2 className="serif-display text-2xl text-on-surface">
                  {step === 'select-service' && 'Selecciona tu Experiencia'}
                  {step === 'select-style' && 'Elige tu Estilo'}
                  {step === 'select-barber' && 'Elige a tu Barbero'}
                  {step === 'date-time' && 'Fecha y Hora Preferida'}
                  {step === 'details' && 'Tus Datos para la Reserva'}
                  {step === 'fresha-ready' && (bookingLink ? 'Pase de Reserva' : 'Pase de Reserva para Fresha')}
                </h2>
                {step !== 'fresha-ready' && getProgressDots()}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowUrlConfig(!showUrlConfig)}
                className="text-on-surface-variant hover:text-primary transition-colors p-2 rounded-lg hover:bg-surface-container"
                title="Configurar enlace de tu barbería en Fresha"
              >
                <Settings size={18} />
              </button>
              <button
                onClick={onClose}
                aria-label="Cerrar reserva"
                className="text-on-surface-variant hover:text-primary transition-colors p-2"
              >
                <X size={24} />
              </button>
            </div>
          </div>

          {/* Configurable Fresha Store Link Bar */}
          <AnimatePresence>
            {showUrlConfig && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="bg-surface border-b border-primary/30 px-6 py-4 overflow-hidden"
              >
                <label className="block text-[11px] font-label uppercase tracking-wider text-primary font-bold mb-1.5">
                  URL Oficial de tu Barbería en Fresha:
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={tempUrlInput}
                    onChange={(e) => setTempUrlInput(e.target.value)}
                    placeholder="https://www.fresha.com/es/a/tu-barberia..."
                    className="flex-1 bg-surface-container border border-outline-variant/30 rounded-lg px-3 py-2 text-xs text-on-surface focus:border-primary outline-none"
                  />
                  <button
                    onClick={handleSaveFreshaUrl}
                    className="bg-primary text-on-primary px-4 py-2 rounded-lg font-label uppercase text-xs tracking-wider font-bold hover:bg-primary/90 transition-all shrink-0"
                  >
                    Guardar Enlace
                  </button>
                </div>
                <p className="text-[11px] text-on-surface-variant mt-1.5">
                  Pega aquí el enlace directo de tu perfil de Fresha para que todos los botones de reserva lleven directamente a tu agenda.
                </p>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Content */}
          <div className="p-6 pb-12 overflow-y-auto flex-grow [scrollbar-width:thin]">
            <AnimatePresence mode="wait">
              {step === 'select-service' && (
                <ServiceStep
                  tab={tab}
                  setTab={setTab}
                  selectedItem={selectedItem}
                  setSelectedItem={setSelectedItem}
                  setSelectedStyle={setSelectedStyle}
                  freshaUrl={freshaUrl}
                />
              )}

              {step === 'select-style' && (
                <StyleStep
                  catalog={{ haircuts: HAIRCUT_STYLES, beards: BEARD_STYLES, combined: COMBINED_STYLES }}
                  styleCategory={styleCategory}
                  setStyleCategory={setStyleCategory}
                  selectedStyle={selectedStyle}
                  setSelectedStyle={setSelectedStyle}
                />
              )}

              {step === 'select-barber' && (
                <BarberStep selectedBarber={selectedBarber} setSelectedBarber={setSelectedBarber} />
              )}

              {step === 'date-time' && (
                <DateTimeStep
                  availableDays={availableDays}
                  selectedDate={selectedDate}
                  setSelectedDate={setSelectedDate}
                  timeSlots={timeSlots}
                  selectedTime={selectedTime}
                  setSelectedTime={setSelectedTime}
                />
              )}

              {step === 'details' && (
                <DetailsStep
                  formData={formData}
                  setFormData={setFormData}
                  selectedItem={selectedItem}
                  selectedStyle={selectedStyle}
                  selectedBarber={selectedBarber}
                  selectedDate={selectedDate}
                  selectedTime={selectedTime}
                  selectedExtraIds={selectedExtraIds}
                  toggleExtra={toggleExtra}
                  activeExtras={activeExtras}
                  getSelectedStyleRecipeText={getSelectedStyleRecipeText}
                />
              )}

              {step === 'fresha-ready' && (
                <FreshaReadyStep
                  isPreparingFresha={isPreparingFresha}
                  freshaPayload={freshaPayload}
                  freshaUrl={freshaUrl}
                  copiedNote={copiedNote}
                  handleCopySummary={handleCopySummary}
                  shopName={shopName}
                  shopWhatsapp={shopWhatsapp}
                  whatsappMessage={whatsappMessage}
                  maintenanceReminder={maintenanceReminder}
                  bookingLink={bookingLink}
                />
              )}
            </AnimatePresence>
          </div>

          {/* Footer Actions */}
          {step !== 'fresha-ready' && (
            <div className="p-6 border-t border-outline-variant/10 bg-surface/50 flex justify-between items-center">
              <div>
                {(selectedItem || selectedStyle) && (
                  <>
                    <p className="text-[10px] font-label text-on-surface-variant uppercase tracking-widest mb-1">
                      Total Estimado
                    </p>
                    <p className="text-2xl font-headline text-primary tabular-nums">
                      €{totalEstimatedPrice % 1 === 0 ? totalEstimatedPrice : totalEstimatedPrice.toFixed(2)}
                    </p>
                  </>
                )}
              </div>
              <button
                onClick={handleNext}
                disabled={!canProceed()}
                className="bg-primary text-on-primary px-8 py-3.5 rounded-xl font-label uppercase text-xs tracking-widest font-bold disabled:opacity-30 disabled:cursor-not-allowed hover:bg-primary/90 transition-all shadow-lg flex items-center gap-2"
              >
                <span>{step === 'details' ? (bookingLink ? 'Preparar mi reserva' : 'Conectar con Fresha') : 'Continuar'}</span>
                {step === 'details' && <ExternalLink size={14} />}
              </button>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

