import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Building2,
  TrendingUp,
  Zap,
  Upload,
  RotateCcw,
  Check,
  MessageCircle,
  Store,
  Trash2,
  QrCode,
  Code2,
  Copy,
  Globe,
  CalendarCheck
} from 'lucide-react';
import { useBrandStore, MADRID_BRAND_PRESETS, BrandConfig, buildBrandedAppUrl } from '../lib/brandStore';
import { findBrandSlugForConfig } from '../lib/brands';
import { QrPosterStudio } from './QrPosterStudio';

export type InstantDemoPresetId = 'madrileno-taper' | 'salamanca-ejecutivo' | 'malasana-crop';
export type B2BTabId = 'branding' | 'qr' | 'web' | 'roi' | 'demo';

interface B2BDemoModalProps {
  isOpen: boolean;
  initialTab?: B2BTabId;
  onClose: () => void;
  onTriggerInstantDemo: (presetId: InstantDemoPresetId) => void;
}

export function B2BDemoModal({ isOpen, initialTab = 'branding', onClose, onTriggerInstantDemo }: B2BDemoModalProps) {
  const [activeTab, setActiveTab] = useState<B2BTabId>(initialTab);
  const brand = useBrandStore();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  // Interactive ROI Calculator State (Realistic Madrid Barbershop Benchmarks)
  const [chairsCount, setChairsCount] = useState(3);
  const [weeklyClients, setWeeklyClients] = useState(110);
  const [extraConversionPct, setExtraConversionPct] = useState(28); // % adding cejas/canas/barba
  const [productConversionPct, setProductConversionPct] = useState(14); // % buying wax/powder/oil
  const [avgExtraTicket, setAvgExtraTicket] = useState(10); // € average extra (cejas 5€, barba 14€, canas 14€)
  const [avgProductTicket, setAvgProductTicket] = useState(28); // € average retail product

  const monthlyClients = Math.round(weeklyClients * 4.33);
  const monthlyExtrasCount = Math.round(monthlyClients * (extraConversionPct / 100));
  const monthlyProductsCount = Math.round(monthlyClients * (productConversionPct / 100));

  const monthlyExtrasRevenue = monthlyExtrasCount * avgExtraTicket;
  const monthlyProductsRevenue = monthlyProductsCount * avgProductTicket;
  const totalMonthlyUplift = monthlyExtrasRevenue + monthlyProductsRevenue;
  const totalAnnualUplift = totalMonthlyUplift * 12;
  const ticketUpliftPerClient = monthlyClients > 0 ? totalMonthlyUplift / monthlyClients : 0;
  // ~4 min saved per indecisive consultation on 35% of clients
  const hoursSavedPerMonth = Math.round((monthlyClients * 0.35 * 4) / 60);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 220;
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          brand.updateBrand({ shopLogoUrl: canvas.toDataURL('image/png') });
        }
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Componente integrable (Fase 8): snippet y mini-web de la marca activa.
  const embedSlug = brand.brandSlug ?? findBrandSlugForConfig(brand) ?? 'seubast';
  const embedOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const embedSnippet = `<script src="${embedOrigin}/embed.js" data-shop="${embedSlug}" data-name="${brand.shopName.replace(/"/g, '')}"></script>`;
  const miniWebUrl = buildBrandedAppUrl(brand);
  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(embedSnippet);
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 1800);
    } catch {
      // Sin portapapeles disponible: el textarea queda seleccionable a mano.
    }
  };

  const handlePresetClick = (preset: BrandConfig, slug?: string) => {
    brand.applyPreset(preset, slug ?? null);
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 1800);
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-3xl bg-surface-container-high border border-primary/35 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        >
          {/* Header */}
          <div className="px-5 py-4 sm:px-6 sm:py-5 border-b border-outline-variant/15 flex items-center justify-between gap-4 bg-surface">
            <div>
              <span className="text-[10px] font-label uppercase tracking-[0.25em] text-primary font-bold block mb-1">
                Centro de Presentación Comercial · Madrid
              </span>
              <h3 className="serif-display text-2xl sm:text-3xl text-on-surface leading-tight">
                Demo para Barbería <span className="italic text-primary">& ROI</span>
              </h3>
            </div>
            <button
              onClick={onClose}
              className="p-2.5 rounded-xl bg-surface-container-high hover:bg-primary hover:text-on-primary text-on-surface-variant border border-outline-variant/20 transition-colors"
              aria-label="Cerrar panel comercial"
            >
              <X size={18} />
            </button>
          </div>

          {/* Navigation Tabs */}
          <div className="px-5 pt-4 sm:px-6 bg-surface/60 border-b border-outline-variant/15">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 bg-surface p-1 rounded-xl border border-outline-variant/20 mb-4">
              <button
                onClick={() => setActiveTab('branding')}
                className={`py-2.5 px-2.5 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold transition-all flex items-center justify-center gap-1.5 ${
                  activeTab === 'branding'
                    ? 'bg-primary text-on-primary shadow-md'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <Store size={14} />
                <span className="truncate">Marca Blanca</span>
              </button>
              <button
                onClick={() => setActiveTab('qr')}
                className={`py-2.5 px-2.5 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold transition-all flex items-center justify-center gap-1.5 ${
                  activeTab === 'qr'
                    ? 'bg-primary text-on-primary shadow-md'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <QrCode size={14} />
                <span className="truncate">Cartel QR</span>
              </button>
              <button
                onClick={() => setActiveTab('web')}
                className={`py-2.5 px-2.5 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold transition-all flex items-center justify-center gap-1.5 ${
                  activeTab === 'web'
                    ? 'bg-primary text-on-primary shadow-md'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <Code2 size={14} />
                <span className="truncate">Ponlo en tu web</span>
              </button>
              <button
                onClick={() => setActiveTab('roi')}
                className={`py-2.5 px-2.5 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold transition-all flex items-center justify-center gap-1.5 ${
                  activeTab === 'roi'
                    ? 'bg-primary text-on-primary shadow-md'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <TrendingUp size={14} />
                <span className="truncate">Impacto €€ ROI</span>
              </button>
              <button
                onClick={() => setActiveTab('demo')}
                className={`py-2.5 px-2.5 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold transition-all flex items-center justify-center gap-1.5 ${
                  activeTab === 'demo'
                    ? 'bg-primary text-on-primary shadow-md'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <Zap size={14} />
                <span className="truncate">Demo Anti-Fallos</span>
              </button>
            </div>
          </div>

          {/* Body Content */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
            {/* TAB: CARTEL QR IMPRIMIBLE */}
            {activeTab === 'qr' && <QrPosterStudio />}
            {/* TAB: COMPONENTE INTEGRABLE / MINI-WEB */}
            {activeTab === 'web' && (
              <div className="space-y-5">
                <div className="bg-surface p-4 rounded-xl border border-primary/25 space-y-1">
                  <h4 className="text-sm font-bold text-on-surface flex items-center gap-2">
                    <Code2 size={15} className="text-primary" />
                    <span>El estilista IA, dentro de la web de {brand.shopName}</span>
                  </h4>
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    Si la barbería ya tiene web, pega esta única línea y le aparece un botón
                    «Pruébate un look con IA» que abre el espejo con su marca, su catálogo y su
                    WhatsApp de reserva. No hay que instalar nada más ni tocar su web.
                  </p>
                </div>

                <div className="space-y-2">
                  <span className="text-[10px] font-label uppercase tracking-widest text-on-surface-variant font-bold block">
                    Código para pegar (una sola línea)
                  </span>
                  <textarea
                    readOnly
                    value={embedSnippet}
                    rows={3}
                    onFocus={(e) => e.target.select()}
                    className="w-full bg-surface border border-outline-variant/25 rounded-xl px-3.5 py-2.5 text-xs font-mono text-on-surface focus:border-primary outline-none break-all"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleCopySnippet}
                      className="bg-primary text-on-primary px-4 py-2 rounded-xl text-xs font-label uppercase tracking-wider font-bold hover:opacity-90 transition-all flex items-center gap-1.5"
                    >
                      {copiedSnippet ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copiedSnippet ? 'Copiado' : 'Copiar código'}</span>
                    </button>
                    <span className="text-[11px] text-on-surface-variant">
                      El botón abre <span className="font-mono">/embed/{embedSlug}</span> en un modal, sin sacar al cliente de su web.
                    </span>
                  </div>
                </div>

                <div className="bg-surface p-4 rounded-xl border border-outline-variant/20 space-y-1.5">
                  <h4 className="text-sm font-bold text-on-surface flex items-center gap-2">
                    <Globe size={15} className="text-primary" />
                    <span>¿Y si no tiene web?</span>
                  </h4>
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    Su enlace de marca ya es su mini-web (su nombre, su catálogo y su reserva):
                  </p>
                  <p className="text-xs font-mono text-primary break-all">{miniWebUrl}</p>
                  <p className="text-[11px] text-on-surface-variant leading-relaxed">
                    Vale para su ficha de Google, su Instagram y el QR del escaparate.
                  </p>
                </div>

                <div className="bg-surface p-4 rounded-xl border border-outline-variant/20 space-y-1.5">
                  <h4 className="text-sm font-bold text-on-surface flex items-center gap-2">
                    <CalendarCheck size={15} className="text-primary" />
                    <span>¿Ya reservas con Fresha, Booksy u otro sistema?</span>
                  </h4>
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    No hay que cambiarlo: funciona con el sistema de reservas que la barbería ya
                    tenga. El barbero pega su enlace de reservas en su panel y el botón final de
                    cada reserva lleva al cliente a SU agenda, con la nota técnica del look lista
                    para pegar en la cita. Es un enlace a su agenda — sin instalaciones, sin
                    migraciones y sin tocar su forma de trabajar.
                  </p>
                </div>
              </div>
            )}
            {/* TAB 1: WHITE-LABEL LIVE BRANDING */}
            {activeTab === 'branding' && (
              <div className="space-y-5">
                <div className="bg-surface p-4 rounded-xl border border-primary/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-on-surface">
                      Personaliza la app con la barbería que visitas hoy
                    </h4>
                    <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
                      Al instante cambia el nombre en la cabecera, el Modo Sillón, los pósters de WhatsApp y el teléfono que recibe las fichas técnicas.
                    </p>
                  </div>
                  {savedFeedback && (
                    <span className="text-xs text-primary font-bold flex items-center gap-1 shrink-0">
                      <Check size={14} /> Aplicado en vivo
                    </span>
                  )}
                </div>

                {/* Quick Madrid Presets */}
                <div className="space-y-2">
                  <span className="text-[10px] font-label uppercase tracking-widest text-on-surface-variant font-bold block">
                    Plantillas rápidas de ejemplo en Madrid
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {MADRID_BRAND_PRESETS.map((preset) => {
                      const isCurrent = brand.shopName === preset.config.shopName;
                      return (
                        <button
                          key={preset.label}
                          onClick={() => handlePresetClick(preset.config, preset.slug)}
                          className={`p-2.5 rounded-xl border text-left transition-all ${
                            isCurrent
                              ? 'border-primary bg-primary/15 text-primary'
                              : 'border-outline-variant/20 bg-surface hover:border-primary/40 text-on-surface'
                          }`}
                        >
                          <span className="text-[11px] font-bold block truncate">{preset.config.shopName}</span>
                          <span className="text-[10px] text-on-surface-variant block truncate mt-0.5">
                            {preset.config.shopDistrict.split('·')[0].trim()}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Form Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-label uppercase tracking-wider text-on-surface-variant font-bold block">
                      Nombre de la Barbería
                    </label>
                    <input
                      type="text"
                      value={brand.shopName}
                      onChange={(e) => brand.updateBrand({ shopName: e.target.value })}
                      placeholder="Ej. BARBERÍA MALASAÑA"
                      className="w-full bg-surface border border-outline-variant/25 rounded-xl px-3.5 py-2.5 text-sm text-on-surface font-semibold focus:border-primary outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-label uppercase tracking-wider text-on-surface-variant font-bold block">
                      Barrio / Zona en Madrid
                    </label>
                    <input
                      type="text"
                      value={brand.shopDistrict}
                      onChange={(e) => brand.updateBrand({ shopDistrict: e.target.value })}
                      placeholder="Ej. Chamberí · Madrid"
                      className="w-full bg-surface border border-outline-variant/25 rounded-xl px-3.5 py-2.5 text-sm text-on-surface focus:border-primary outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-label uppercase tracking-wider text-primary font-bold flex items-center gap-1.5">
                      <MessageCircle size={12} />
                      <span>WhatsApp del Local (Recibe las Fichas)</span>
                    </label>
                    <input
                      type="tel"
                      value={brand.shopWhatsapp}
                      onChange={(e) => brand.updateBrand({ shopWhatsapp: e.target.value })}
                      placeholder="+34 600 000 000"
                      className="w-full bg-surface border border-primary/35 rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums text-on-surface focus:border-primary outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-label uppercase tracking-wider text-on-surface-variant font-bold block">
                      Dirección del Local (Pie de página)
                    </label>
                    <input
                      type="text"
                      value={brand.shopAddress}
                      onChange={(e) => brand.updateBrand({ shopAddress: e.target.value })}
                      placeholder="C. de Velázquez, 32 · Madrid"
                      className="w-full bg-surface border border-outline-variant/25 rounded-xl px-3.5 py-2.5 text-sm text-on-surface focus:border-primary outline-none"
                    />
                  </div>
                </div>

                {/* Logo Upload Row */}
                <div className="bg-surface p-4 rounded-xl border border-outline-variant/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-xl bg-surface-container-high border border-primary/30 flex items-center justify-center overflow-hidden shrink-0">
                      {brand.shopLogoUrl ? (
                        <img src={brand.shopLogoUrl} alt={`Logo de ${brand.shopName}`} className="w-full h-full object-contain p-1" />
                      ) : (
                        <Building2 size={20} className="text-primary" />
                      )}
                    </div>
                    <div>
                      <span className="text-xs font-bold text-on-surface block">
                        Logo de la Barbería (Opcional)
                      </span>
                      <span className="text-[11px] text-on-surface-variant">
                        Sube su logo en PNG/JPG desde la galería para mostrarlo en la barra superior.
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                    <button
                      onClick={() => logoInputRef.current?.click()}
                      className="bg-primary/15 hover:bg-primary text-primary hover:text-on-primary border border-primary/40 px-3.5 py-2 rounded-xl text-xs font-label uppercase tracking-wider font-bold transition-all flex items-center gap-1.5"
                    >
                      <Upload size={13} />
                      <span>Subir Logo</span>
                    </button>
                    {brand.shopLogoUrl && (
                      <button
                        onClick={() => brand.updateBrand({ shopLogoUrl: null })}
                        className="p-2 rounded-xl bg-surface-container-high text-on-surface-variant hover:text-red-400 border border-outline-variant/20"
                        title="Quitar logo"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    onClick={() => brand.resetBrand()}
                    className="text-xs text-on-surface-variant hover:text-primary flex items-center gap-1.5 font-medium"
                  >
                    <RotateCcw size={13} />
                    <span>Restaurar SEUBAST original</span>
                  </button>
                  <button
                    onClick={onClose}
                    className="bg-primary text-on-primary px-6 py-2.5 rounded-xl text-xs font-label uppercase tracking-wider font-bold hover:opacity-90 transition-all"
                  >
                    Ver Web Personalizada
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2: INTERACTIVE ECONOMIC IMPACT / ROI CALCULATOR */}
            {activeTab === 'roi' && (
              <div className="space-y-5">
                <div className="bg-surface p-4 rounded-xl border border-primary/30 space-y-1">
                  <span className="text-[10px] font-label uppercase tracking-widest text-primary font-bold block">
                    Simulador de Facturación Extra · {brand.shopName}
                  </span>
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    Ajusta el volumen semanal de tu barbería para estimar el ingreso adicional al activar la recomendación visual de extras (cejas, barba, canas) y productos en el sillón.
                  </p>
                </div>

                {/* Top Financial Headline KPIs */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-surface p-4 rounded-xl border border-primary/40">
                    <span className="text-[10px] font-label uppercase tracking-wider text-on-surface-variant block">
                      Ingreso Extra / Mes
                    </span>
                    <span className="text-3xl font-mono tabular-nums font-bold text-primary block mt-1">
                      +€{totalMonthlyUplift.toLocaleString('es-ES')}
                    </span>
                    <span className="text-[11px] text-on-surface-variant block mt-1 tabular-nums">
                      +€{ticketUpliftPerClient.toFixed(2)} más por cliente
                    </span>
                  </div>

                  <div className="bg-surface p-4 rounded-xl border border-outline-variant/20">
                    <span className="text-[10px] font-label uppercase tracking-wider text-on-surface-variant block">
                      Impacto Anual Estimado
                    </span>
                    <span className="text-3xl font-mono tabular-nums font-bold text-on-surface block mt-1">
                      +€{totalAnnualUplift.toLocaleString('es-ES')}
                    </span>
                    <span className="text-[11px] text-on-surface-variant block mt-1 tabular-nums">
                      Base: {monthlyClients} servicios/mes ({chairsCount} sillones)
                    </span>
                  </div>

                  <div className="bg-surface p-4 rounded-xl border border-outline-variant/20">
                    <span className="text-[10px] font-label uppercase tracking-wider text-on-surface-variant block">
                      Tiempo Ahorrado en Sillón
                    </span>
                    <span className="text-3xl font-mono tabular-nums font-bold text-on-surface block mt-1">
                      {hoursSavedPerMonth} h/mes
                    </span>
                    <span className="text-[11px] text-on-surface-variant block mt-1">
                      Menos indecisión y cero malentendidos
                    </span>
                  </div>
                </div>

                {/* Sliders */}
                <div className="bg-surface p-4 rounded-xl border border-outline-variant/20 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-on-surface-variant font-medium">Sillones en la barbería</span>
                        <span className="font-mono tabular-nums font-bold text-primary">{chairsCount} sillones</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={10}
                        value={chairsCount}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setChairsCount(val);
                          setWeeklyClients(val * 36);
                        }}
                        className="w-full accent-[#e9c176] cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-on-surface-variant font-medium">Clientes totales por semana</span>
                        <span className="font-mono tabular-nums font-bold text-primary">{weeklyClients} / sem</span>
                      </div>
                      <input
                        type="range"
                        min={25}
                        max={350}
                        step={5}
                        value={weeklyClients}
                        onChange={(e) => setWeeklyClients(Number(e.target.value))}
                        className="w-full accent-[#e9c176] cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-on-surface-variant font-medium">Conversión a Extra (Cejas / Barba / Canas)</span>
                        <span className="font-mono tabular-nums font-bold text-primary">{extraConversionPct}% (+€{avgExtraTicket})</span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={55}
                        step={2}
                        value={extraConversionPct}
                        onChange={(e) => setExtraConversionPct(Number(e.target.value))}
                        className="w-full accent-[#e9c176] cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-on-surface-variant font-medium">Venta de Producto Recomendado</span>
                        <span className="font-mono tabular-nums font-bold text-primary">{productConversionPct}% (€{avgProductTicket})</span>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={35}
                        step={1}
                        value={productConversionPct}
                        onChange={(e) => setProductConversionPct(Number(e.target.value))}
                        className="w-full accent-[#e9c176] cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Quick Extra/Product Ticket Tuning */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-outline-variant/15 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-on-surface-variant">Ticket medio extra:</span>
                      {[8, 10, 14].map((val) => (
                        <button
                          key={val}
                          onClick={() => setAvgExtraTicket(val)}
                          className={`px-2.5 py-1 rounded-lg font-mono tabular-nums font-bold border transition-all ${
                            avgExtraTicket === val
                              ? 'bg-primary text-on-primary border-primary'
                              : 'bg-surface-container-high text-on-surface-variant border-outline-variant/20'
                          }`}
                        >
                          €{val}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-on-surface-variant">Ticket medio producto:</span>
                      {[22, 28, 35].map((val) => (
                        <button
                          key={val}
                          onClick={() => setAvgProductTicket(val)}
                          className={`px-2.5 py-1 rounded-lg font-mono tabular-nums font-bold border transition-all ${
                            avgProductTicket === val
                              ? 'bg-primary text-on-primary border-primary'
                              : 'bg-surface-container-high text-on-surface-variant border-outline-variant/20'
                          }`}
                        >
                          €{val}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Revenue Breakdown Table */}
                <div className="bg-surface p-4 rounded-xl border border-outline-variant/20 space-y-2.5 text-xs">
                  <span className="text-[10px] font-label uppercase tracking-widest text-primary font-bold block">
                    Desglose mensual del retorno para el dueño
                  </span>
                  <div className="flex items-center justify-between py-1.5 border-b border-outline-variant/10">
                    <span className="text-on-surface-variant">
                      Servicios extra en espejo ({monthlyExtrasCount} clientes × €{avgExtraTicket})
                    </span>
                    <span className="font-mono tabular-nums font-bold text-on-surface">
                      +€{monthlyExtrasRevenue.toLocaleString('es-ES')}/mes
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-outline-variant/10">
                    <span className="text-on-surface-variant">
                      Venta de cera / polvos / aceite ({monthlyProductsCount} uds × €{avgProductTicket})
                    </span>
                    <span className="font-mono tabular-nums font-bold text-on-surface">
                      +€{monthlyProductsRevenue.toLocaleString('es-ES')}/mes
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <span className="text-on-surface-variant">
                      Publicidad orgánica (pósters «Antes / Después» compartidos en WhatsApp con el logo de {brand.shopName})
                    </span>
                    <span className="font-mono tabular-nums font-bold text-primary">
                      Coste €0
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: ZERO-FAIL INSTANT DEMO CASES */}
            {activeTab === 'demo' && (
              <div className="space-y-5">
                <div className="bg-surface p-4 rounded-xl border border-primary/30 space-y-1.5">
                  <span className="text-[10px] font-label uppercase tracking-widest text-primary font-bold flex items-center gap-1.5">
                    <Zap size={13} />
                    <span>Modo Demo Instantánea «A Prueba de Cobertura»</span>
                  </span>
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    Si el local tiene mala señal móvil o quieres enseñar el resultado en 1 segundo antes de hacerle la foto en directo al dueño, carga cualquiera de estos 3 casos reales de Madrid. Precarga al instante la cortina Antes/Después, el Veredicto Pro, la Ficha Técnica y el botón de WhatsApp.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    {
                      id: 'madrileno-taper' as InstantDemoPresetId,
                      title: 'Caso 1 · El Madrileño',
                      subtitle: 'Low Taper Fade + Barba 3 Días',
                      badge: '#1 Top Madrid · 26–39 años',
                      image: '/cortes_pelo/corte_taper.jpg',
                      benefit: 'Muestra el corte más pedido en Madrid + upsell de diseño de cejas.'
                    },
                    {
                      id: 'salamanca-ejecutivo' as InstantDemoPresetId,
                      title: 'Caso 2 · Salamanca Pro',
                      subtitle: 'Ejecutivo Raya Lateral + Boxed',
                      badge: 'Perfil Ejecutivo · 40–54 años',
                      image: '/cortes_pelo/corte_comb_over.jpg',
                      benefit: 'Muestra camuflaje de canas + ritual de barba con toalla caliente.'
                    },
                    {
                      id: 'malasana-crop' as InstantDemoPresetId,
                      title: 'Caso 3 · Malasaña Trend',
                      subtitle: 'French Crop + Beardstache',
                      badge: 'Tendencia Urbana · 16–25 años',
                      image: '/cortes_pelo/Corte_César.jpg',
                      benefit: 'Ideal para enseñar disimulo de entradas y venta de polvos de volumen.'
                    }
                  ].map((demo) => (
                    <div
                      key={demo.id}
                      className="bg-surface rounded-xl border border-outline-variant/20 overflow-hidden flex flex-col justify-between hover:border-primary/50 transition-all"
                    >
                      <div>
                        <div className="aspect-[4/3] w-full bg-black overflow-hidden">
                          <img
                            src={demo.image}
                            alt={demo.title}
                            className="w-full h-full object-cover object-top"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                        <div className="p-3.5 space-y-1">
                          <span className="text-[10px] font-mono text-primary font-bold block">
                            {demo.badge}
                          </span>
                          <h4 className="text-sm font-bold text-on-surface">{demo.title}</h4>
                          <p className="text-xs text-on-surface-variant font-medium">{demo.subtitle}</p>
                          <p className="text-[11px] text-on-surface-variant/80 pt-1 leading-snug">
                            {demo.benefit}
                          </p>
                        </div>
                      </div>
                      <div className="p-3.5 pt-0">
                        <button
                          onClick={() => {
                            onTriggerInstantDemo(demo.id);
                            onClose();
                          }}
                          className="w-full bg-primary text-on-primary py-2.5 px-3 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold hover:opacity-90 transition-all flex items-center justify-center gap-1.5"
                        >
                          <Zap size={13} />
                          <span>Cargar en Espejo</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Compact 4-Step Live Pitch Cheat Sheet */}
                <div className="bg-surface p-4 rounded-xl border border-outline-variant/20 space-y-2">
                  <span className="text-[10px] font-label uppercase tracking-widest text-on-surface-variant font-bold block">
                    Guion exprés de 3 minutos para tu reunión de mañana
                  </span>
                  <ol className="text-xs text-on-surface-variant space-y-1.5 list-decimal list-inside leading-relaxed">
                    <li>
                      <strong className="text-on-surface">Personaliza su marca</strong> en la pestaña <em>Marca Blanca</em> con el nombre real de su barbería y su WhatsApp.
                    </li>
                    <li>
                      <strong className="text-on-surface">Prueba en el espejo</strong> con un caso instantáneo o haciéndole una foto real en vivo (o subiendo una foto de su Instagram).
                    </li>
                    <li>
                      <strong className="text-on-surface">Envía la Ficha Técnica</strong> a su propio WhatsApp con 1 clic para que vea cómo llega al barbero.
                    </li>
                    <li>
                      <strong className="text-on-surface">Cierra con números</strong> en la pestaña <em>Impacto €€ ROI</em> ajustando sus sillones reales.
                    </li>
                  </ol>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
