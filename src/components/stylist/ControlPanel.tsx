import type { Dispatch, RefObject, SetStateAction } from 'react';
import {
  Award,
  Check,
  ChevronDown,
  FileText,
  ImagePlus,
  Loader2,
  Maximize2,
  MessageCircle,
  Plus,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Upload
} from 'lucide-react';
import {
  AGE_GROUPS,
  BARBER_EXTRAS,
  MAINTENANCE_LEVELS,
  STYLE_VIBES
} from '../../constants';
import type { AgeGroup, MaintenanceLevel, StyleVibe } from '../../constants';
import { useBrandStore, buildWhatsappDirectUrl } from '../../lib/brandStore';
import type { ResolvedCatalog } from '../../lib/catalog';
import { brandStylePath, stylePath } from '../../lib/stylePages';
import type { ReferenceStyleAnalysis, StylistAnalysis } from '../../services/geminiService';
import type {
  BarberRecipeView,
  FadeHeight,
  FinishType,
  HandleTryOn,
  PanelTab,
  Perspective,
  Product,
  StylistCategory,
  StylistEstimates
} from './types';

// Columna derecha del espejo: panel de control con sus tres
// pestañas (Catálogo, Asesoría IA y Foto de referencia), los ajustes
// y extras, y la tarjeta compacta de receta con sus acciones de
// reserva y WhatsApp. Presentación pura: el estado y los handlers
// llegan por props desde AIStylist; la marca se lee del store, como
// en el resto de componentes.
export interface ControlPanelProps {
  catalog: ResolvedCatalog;
  activePanelTab: PanelTab;
  setActivePanelTab: Dispatch<SetStateAction<PanelTab>>;
  category: StylistCategory;
  handleCategoryChange: (category: StylistCategory) => void;
  estimates: StylistEstimates;
  visibleHaircuts: ResolvedCatalog['haircuts'];
  visibleBeards: ResolvedCatalog['beards'];
  selectedHairId: string;
  setSelectedHairId: Dispatch<SetStateAction<string>>;
  selectedBeardId: string;
  setSelectedBeardId: Dispatch<SetStateAction<string>>;
  scheduleAutoTryOn: (comboKey: string) => void;
  handleTryOn: HandleTryOn;
  generatedLooks: Record<string, string>;
  selectedOverlay: string | null;
  getStyleName: (id: string) => string;
  activeStyleKey: string;
  ageGroup: AgeGroup;
  setAgeGroup: Dispatch<SetStateAction<AgeGroup>>;
  styleVibe: StyleVibe;
  setStyleVibe: Dispatch<SetStateAction<StyleVibe>>;
  maintenanceLevel: MaintenanceLevel;
  setMaintenanceLevel: Dispatch<SetStateAction<MaintenanceLevel>>;
  filterByAge: boolean;
  setFilterByAge: Dispatch<SetStateAction<boolean>>;
  analysis: StylistAnalysis | null;
  handleAnalyze: () => Promise<void>;
  isAnalyzing: boolean;
  isGeneratingTryOn: boolean;
  perspective: Perspective;
  referenceImage: string | null;
  setReferenceImage: Dispatch<SetStateAction<string | null>>;
  referenceAnalysis: ReferenceStyleAnalysis | null;
  setReferenceAnalysis: Dispatch<SetStateAction<ReferenceStyleAnalysis | null>>;
  isAnalyzingReference: boolean;
  setUseCustomReference: Dispatch<SetStateAction<boolean>>;
  referenceInputRef: RefObject<HTMLInputElement | null>;
  activeModifiersCount: number;
  showExtrasPanel: boolean;
  setShowExtrasPanel: Dispatch<SetStateAction<boolean>>;
  fadeHeight: FadeHeight;
  setFadeHeight: Dispatch<SetStateAction<FadeHeight>>;
  finishType: FinishType;
  setFinishType: Dispatch<SetStateAction<FinishType>>;
  selectedExtraIds: string[];
  toggleExtra: (extraId: string) => void;
  customInstructions: string;
  setCustomInstructions: Dispatch<SetStateAction<string>>;
  activeRecipe: BarberRecipeView;
  currentStyleForRecipe: string;
  recommendedProducts: Product[];
  onBookStyle: (id: string, extraIds?: string[]) => void;
  setShowBarberCardModal: Dispatch<SetStateAction<boolean>>;
}

export function ControlPanel(props: ControlPanelProps) {
  const brand = useBrandStore();
  const {
    haircuts: HAIRCUT_STYLES,
    beards: BEARD_STYLES,
    combined: COMBINED_STYLES
  } = props.catalog;
  const {
    activePanelTab,
    setActivePanelTab,
    category,
    handleCategoryChange,
    estimates,
    visibleHaircuts,
    visibleBeards,
    selectedHairId,
    setSelectedHairId,
    selectedBeardId,
    setSelectedBeardId,
    scheduleAutoTryOn,
    handleTryOn,
    generatedLooks,
    selectedOverlay,
    getStyleName,
    activeStyleKey,
    ageGroup,
    setAgeGroup,
    styleVibe,
    setStyleVibe,
    maintenanceLevel,
    setMaintenanceLevel,
    filterByAge,
    setFilterByAge,
    analysis,
    handleAnalyze,
    isAnalyzing,
    isGeneratingTryOn,
    perspective,
    referenceImage,
    setReferenceImage,
    referenceAnalysis,
    setReferenceAnalysis,
    isAnalyzingReference,
    setUseCustomReference,
    referenceInputRef,
    activeModifiersCount,
    showExtrasPanel,
    setShowExtrasPanel,
    fadeHeight,
    setFadeHeight,
    finishType,
    setFinishType,
    selectedExtraIds,
    toggleExtra,
    customInstructions,
    setCustomInstructions,
    activeRecipe,
    currentStyleForRecipe,
    recommendedProducts,
    onBookStyle,
    setShowBarberCardModal
  } = props;

  return (
    <div className="lg:col-span-5 space-y-4">
      <div className="bg-surface-container-high p-4 sm:p-5 rounded-2xl border border-outline-variant/20 shadow-lg space-y-4">
        {/* Top 3-Tab Mode Selector: Catálogo | Asesoría IA | Foto Ref.
            En móvil las etiquetas van más compactas (10px, sin
            tracking extra, px-1.5): a ~400px «Asesoría IA» entraba
            con cero
            holgura y se truncaba («ASESORÍ…») en cuanto el navegador
            inflaba un poco el texto. El truncate del span queda solo
            como red final, no como mecanismo visible. */}
        <div className="grid grid-cols-3 gap-1 bg-surface p-1 rounded-xl border border-outline-variant/20">
          <button
            onClick={() => setActivePanelTab('catalog')}
            className={`py-2 px-1.5 sm:px-2 rounded-lg text-[10px] sm:text-[11px] font-label uppercase tracking-normal sm:tracking-wider font-bold transition-all flex items-center justify-center gap-1 sm:gap-1.5 min-w-0 ${
              activePanelTab === 'catalog'
                ? 'bg-primary text-on-primary shadow'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Scissors size={13} />
            <span className="truncate">Catálogo</span>
          </button>
          <button
            onClick={() => setActivePanelTab('pro')}
            className={`py-2 px-1.5 sm:px-2 rounded-lg text-[10px] sm:text-[11px] font-label uppercase tracking-normal sm:tracking-wider font-bold transition-all flex items-center justify-center gap-1 sm:gap-1.5 min-w-0 ${
              activePanelTab === 'pro'
                ? 'bg-primary text-on-primary shadow'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Sparkles size={13} />
            <span className="truncate">Asesoría IA</span>
          </button>
          <button
            onClick={() => setActivePanelTab('reference')}
            className={`py-2 px-1.5 sm:px-2 rounded-lg text-[10px] sm:text-[11px] font-label uppercase tracking-normal sm:tracking-wider font-bold transition-all flex items-center justify-center gap-1 sm:gap-1.5 min-w-0 ${
              activePanelTab === 'reference'
                ? 'bg-primary text-on-primary shadow'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <ImagePlus size={13} />
            <span className="truncate">Foto Ref.</span>
          </button>
        </div>

        {/* TAB 1: CATÁLOGO DIRECTO (2-TAP WORKFLOW) */}
        {activePanelTab === 'catalog' && (
          <div className="space-y-3.5">
            {/* Category Switch + Live Price/Duration */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-surface p-1 rounded-lg border border-outline-variant/15">
                {(['both', 'hair', 'beard'] as const).map((cat) => (
                  <button
                    key={cat}
                    onClick={() => handleCategoryChange(cat)}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-label uppercase tracking-wider font-bold transition-all whitespace-nowrap ${
                      category === cat
                        ? 'bg-primary/20 text-primary'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {cat === 'both' ? 'Pelo + Barba' : cat === 'hair' ? 'Pelo' : 'Barba'}
                  </button>
                ))}
              </div>

              <div className="text-xs font-mono tabular-nums text-primary font-bold whitespace-nowrap">
                {estimates.duration} min · €{estimates.price}
              </div>
            </div>

            {/* Scrollable Visual Style Grids so Primary CTA stays immediately reachable */}
            <div className="space-y-4 max-h-[370px] overflow-y-auto pr-1">
              {(category === 'hair' || category === 'both') && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-label uppercase tracking-wider text-on-surface-variant">
                      Pelo: <strong className="text-primary">{HAIRCUT_STYLES.find(s => s.id === selectedHairId)?.name.split('/')[0]}</strong>
                    </span>
                    {ageGroup !== 'auto' && (
                      <button
                        onClick={() => setFilterByAge(!filterByAge)}
                        className="text-[10px] font-label uppercase text-primary hover:underline font-bold"
                      >
                        {filterByAge ? 'Ver todos' : `Solo ${ageGroup}`}
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {visibleHaircuts.map((style) => {
                      const isSelected = selectedHairId === style.id;
                      const isFullBodyShot = style.id === 'flow';
                      return (
                        <div key={style.id} className="relative">
                        <button
                          onClick={() => {
                            setSelectedHairId(style.id);
                            setUseCustomReference(false);
                            scheduleAutoTryOn(category === 'both' ? `${style.id}+${selectedBeardId}` : style.id);
                          }}
                          className={`group relative w-full h-full rounded-xl overflow-hidden border text-left transition-all flex flex-col bg-surface ${
                            isSelected
                              ? 'border-primary ring-2 ring-primary/40 shadow-md'
                              : 'border-outline-variant/25 hover:border-primary/50 opacity-90 hover:opacity-100'
                          }`}
                        >
                          <div className="aspect-[4/4.2] w-full bg-black relative overflow-hidden">
                            <img
                              src={style.image}
                              alt={style.name}
                              className={`w-full h-full object-cover ${
                                isFullBodyShot
                                  ? 'object-[50%_6%] scale-[2.25] origin-top'
                                  : 'object-top'
                              } group-hover:scale-105 transition-transform duration-300`}
                              referrerPolicy="no-referrer"
                            />
                          </div>
                          <div
                            className={`px-1.5 py-1.5 w-full border-t transition-colors ${
                              isSelected
                                ? 'bg-primary/15 border-primary/30 text-primary'
                                : 'bg-surface border-outline-variant/15 text-on-surface'
                            }`}
                          >
                            <span className="block text-[10px] font-bold leading-tight line-clamp-2">
                              {style.name.split('/')[0].trim()}
                            </span>
                          </div>
                        </button>
                        <a
                          href={brand.brandSlug ? brandStylePath(brand.brandSlug, style.id) : stylePath(style.id)}
                          className="absolute top-1.5 right-1.5 z-10 bg-black/55 text-white backdrop-blur-sm text-[9px] font-label uppercase tracking-wider font-bold px-2 py-1 rounded-full hover:bg-primary transition-colors"
                        >
                          Ver ficha
                        </a>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {(category === 'beard' || category === 'both') && (
                <div>
                  <span className="text-[11px] font-label uppercase tracking-wider text-on-surface-variant mb-2 block">
                    Barba: <strong className="text-primary">{BEARD_STYLES.find(s => s.id === selectedBeardId)?.name.split('/')[0]}</strong>
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {visibleBeards.map((style) => {
                      const isSelected = selectedBeardId === style.id;
                      return (
                        <div key={style.id} className="relative">
                        <button
                          onClick={() => {
                            setSelectedBeardId(style.id);
                            setUseCustomReference(false);
                            scheduleAutoTryOn(category === 'both' ? `${selectedHairId}+${style.id}` : style.id);
                          }}
                          className={`group relative w-full h-full rounded-xl overflow-hidden border text-left transition-all flex flex-col bg-surface ${
                            isSelected
                              ? 'border-primary ring-2 ring-primary/40 shadow-md'
                              : 'border-outline-variant/25 hover:border-primary/50 opacity-90 hover:opacity-100'
                          }`}
                        >
                          <div className="aspect-square w-full bg-black relative overflow-hidden">
                            <img
                              src={style.image}
                              alt={style.name}
                              className={`w-full h-full object-cover ${
                                style.id === 'beard-clean-shave' ? 'object-[50%_35%]' : 'object-[50%_65%]'
                              } group-hover:scale-105 transition-transform duration-300`}
                              referrerPolicy="no-referrer"
                            />
                          </div>
                          <div
                            className={`px-1.5 py-1.5 w-full border-t transition-colors ${
                              isSelected
                                ? 'bg-primary/15 border-primary/30 text-primary'
                                : 'bg-surface border-outline-variant/15 text-on-surface'
                            }`}
                          >
                            <span className="block text-[10px] font-bold leading-tight line-clamp-2">
                              {style.name.split('/')[0].trim()}
                            </span>
                          </div>
                        </button>
                        <a
                          href={brand.brandSlug ? brandStylePath(brand.brandSlug, style.id) : stylePath(style.id)}
                          className="absolute top-1.5 right-1.5 z-10 bg-black/55 text-white backdrop-blur-sm text-[9px] font-label uppercase tracking-wider font-bold px-2 py-1 rounded-full hover:bg-primary transition-colors"
                        >
                          Ver ficha
                        </a>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* SINGLE PROMINENT PRIMARY CTA */}
            <button
              onClick={() => handleTryOn(activeStyleKey, perspective, true)}
              disabled={isGeneratingTryOn}
              className="w-full bg-primary text-on-primary py-3.5 px-4 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:bg-primary/90 transition-all flex items-center justify-center gap-2 shadow-lg disabled:opacity-40"
            >
              {isGeneratingTryOn ? <Loader2 size={15} className="animate-spin" /> : <Scissors size={15} />}
              <span>Probar en el Espejo</span>
            </button>

            {/* COLLAPSIBLE ACCORDION: AJUSTES Y EXTRAS (Closed by default) */}
            <div className="border-t border-outline-variant/15 pt-2.5">
              <button
                onClick={() => setShowExtrasPanel(!showExtrasPanel)}
                className="w-full flex items-center justify-between text-xs font-label uppercase tracking-wider text-on-surface-variant hover:text-primary transition-colors py-1"
              >
                <span className="flex items-center gap-1.5 font-bold">
                  <SlidersHorizontal size={13} className="text-primary" />
                  <span>Ajustes y Extras (Degradado, Cejas, Canas)</span>
                  {activeModifiersCount > 0 && (
                    <span className="bg-primary text-on-primary text-[10px] px-1.5 py-0.5 rounded font-mono">
                      {activeModifiersCount}
                    </span>
                  )}
                </span>
                <ChevronDown
                  size={15}
                  className={`transition-transform ${showExtrasPanel ? 'rotate-180 text-primary' : ''}`}
                />
              </button>

              {showExtrasPanel && (
                <div className="pt-3 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <span className="text-[10px] text-on-surface-variant block mb-1">Degradado</span>
                      <div className="grid grid-cols-4 gap-1 bg-surface p-1 rounded-lg border border-outline-variant/15">
                        {(['estandar', 'bajo', 'medio', 'alto'] as const).map((h) => (
                          <button
                            key={h}
                            onClick={() => setFadeHeight(h)}
                            className={`py-1 rounded text-[10px] font-label uppercase transition-all ${
                              fadeHeight === h
                                ? 'bg-primary text-on-primary font-bold'
                                : 'text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            {h === 'estandar' ? 'Base' : h}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="text-[10px] text-on-surface-variant block mb-1">Acabado</span>
                      <div className="grid grid-cols-3 gap-1 bg-surface p-1 rounded-lg border border-outline-variant/15">
                        {(['natural', 'texturizado', 'pulido'] as const).map((f) => (
                          <button
                            key={f}
                            onClick={() => setFinishType(f)}
                            className={`py-1 rounded text-[10px] font-label uppercase transition-all ${
                              finishType === f
                                ? 'bg-primary text-on-primary font-bold'
                                : 'text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            {f === 'texturizado' ? 'Textura' : f}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {BARBER_EXTRAS.map((extra) => {
                      const isSelected = selectedExtraIds.includes(extra.id);
                      return (
                        <button
                          key={extra.id}
                          onClick={() => toggleExtra(extra.id)}
                          className={`p-2 rounded-lg border text-left transition-all flex items-center justify-between gap-1.5 ${
                            isSelected
                              ? 'border-primary bg-primary/12 text-on-surface'
                              : 'border-outline-variant/20 bg-surface text-on-surface-variant hover:border-primary/40'
                          }`}
                        >
                          <span className="text-[11px] font-bold truncate">{extra.shortName}</span>
                          <span className="text-[10px] font-mono tabular-nums text-primary font-bold shrink-0">
                            +€{extra.price}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <input
                    type="text"
                    value={customInstructions}
                    onChange={(e) => setCustomInstructions(e.target.value)}
                    placeholder="Nota opcional (ej: raya a la izquierda, patilla en punta...)"
                    className="w-full bg-surface border border-outline-variant/20 rounded-lg px-3 py-2 text-xs text-on-surface focus:border-primary outline-none"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: ASESORÍA BARBERO PRO IA */}
        {activePanelTab === 'pro' && (
          <div className="space-y-3.5">
            <div className="bg-surface p-3.5 rounded-xl border border-outline-variant/15 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-label uppercase tracking-wider text-primary font-bold flex items-center gap-1.5">
                  <Award size={13} />
                  <span>Tu Perfil Rápido</span>
                </span>
                <div className="flex items-center gap-1">
                  {(['both', 'hair', 'beard'] as const).map((cat) => (
                    <button
                      key={cat}
                      onClick={() => handleCategoryChange(cat)}
                      className={`px-2 py-0.5 rounded text-[10px] font-label uppercase font-bold ${
                        category === cat
                          ? 'bg-primary text-on-primary'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {cat === 'both' ? 'Todo' : cat === 'hair' ? 'Pelo' : 'Barba'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[10px] font-label uppercase tracking-wider text-on-surface-variant block mb-1">
                  Edad
                </span>
                <div className="grid grid-cols-5 gap-1 bg-surface-container-high p-1 rounded-lg border border-outline-variant/15">
                  {AGE_GROUPS.map((grp) => (
                    <button
                      key={grp.id}
                      onClick={() => {
                        setAgeGroup(grp.id);
                        if (grp.id === 'auto') setFilterByAge(false);
                      }}
                      className={`py-1.5 rounded text-[10px] font-label uppercase transition-all tabular-nums ${
                        ageGroup === grp.id
                          ? 'bg-primary text-on-primary font-bold'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {grp.shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <span className="text-[10px] font-label uppercase tracking-wider text-on-surface-variant block mb-1">
                    Estilo
                  </span>
                  <div className="grid grid-cols-3 gap-1 bg-surface-container-high p-1 rounded-lg border border-outline-variant/15">
                    {STYLE_VIBES.map((v) => (
                      <button
                        key={v.id}
                        onClick={() => setStyleVibe(v.id)}
                        className={`py-1 rounded text-[10px] font-label transition-all ${
                          styleVibe === v.id
                            ? 'bg-primary text-on-primary font-bold'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-[10px] font-label uppercase tracking-wider text-on-surface-variant block mb-1">
                    Peinado Diario
                  </span>
                  <div className="grid grid-cols-3 gap-1 bg-surface-container-high p-1 rounded-lg border border-outline-variant/15">
                    {MAINTENANCE_LEVELS.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => setMaintenanceLevel(m.id)}
                        className={`py-1.5 rounded text-[10px] font-label transition-all ${
                          maintenanceLevel === m.id
                            ? 'bg-primary text-on-primary font-bold'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                        title={m.hint}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                onClick={handleAnalyze}
                disabled={isAnalyzing}
                className="w-full bg-primary text-on-primary py-3 px-4 rounded-xl font-label uppercase text-xs tracking-wider font-bold hover:bg-primary/90 transition-all flex items-center justify-center gap-2 shadow-lg disabled:opacity-40"
              >
                {isAnalyzing ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                <span>Analizar y Recomendar mi Look</span>
              </button>
            </div>

            {analysis && (
              <div className="bg-surface p-4 rounded-xl border border-primary/35 space-y-3">
                <div>
                  <span className="text-[10px] font-label uppercase tracking-[0.2em] text-primary font-bold block">
                    Veredicto del Barbero Pro
                  </span>
                  <p className="text-[11px] text-on-surface-variant">
                    Rostro {analysis.faceShape} · {analysis.hairType}
                  </p>
                  <h4 className="serif-display text-base text-on-surface leading-snug pt-1">
                    {analysis.proVerdict?.headline || analysis.advice}
                  </h4>
                </div>

                {analysis.recommendations && analysis.recommendations.length > 0 && (
                  <div className="space-y-1.5">
                    {analysis.recommendations.map((rec, idx) => (
                      <button
                        key={rec.styleId}
                        onClick={() => handleTryOn(rec.styleId)}
                        disabled={isGeneratingTryOn}
                        className={`w-full text-left p-2.5 rounded-lg border transition-all flex items-start justify-between gap-2 ${
                          selectedOverlay === rec.styleId
                            ? 'border-primary bg-primary/10'
                            : 'border-outline-variant/20 bg-surface-container-low hover:border-primary/45'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="text-[10px] font-label uppercase tracking-wider text-primary font-bold block">
                            0{idx + 1} · {rec.tag || 'Recomendado'}
                          </span>
                          <span className="text-xs font-bold text-on-surface block truncate">
                            {getStyleName(rec.styleId)}
                          </span>
                          {rec.reason && (
                            <span className="text-[11px] text-on-surface-variant leading-snug block mt-0.5">
                              {rec.reason}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] font-label uppercase text-primary font-bold shrink-0 pt-0.5">
                          {generatedLooks[rec.styleId] ? 'Ver' : 'Probar'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {analysis.recommendedExtras && analysis.recommendedExtras.length > 0 && (
                  <div className="pt-2 border-t border-outline-variant/15 flex flex-wrap gap-1.5">
                    {analysis.recommendedExtras
                      .map(id => BARBER_EXTRAS.find(e => e.id === id))
                      .filter(Boolean)
                      .map((extra) => {
                        if (!extra) return null;
                        const isActive = selectedExtraIds.includes(extra.id);
                        return (
                          <button
                            key={extra.id}
                            onClick={() => toggleExtra(extra.id)}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-all flex items-center gap-1 ${
                              isActive
                                ? 'border-primary bg-primary text-on-primary font-bold'
                                : 'border-outline-variant/25 bg-surface-container-high text-on-surface hover:border-primary/50'
                            }`}
                          >
                            {isActive ? <Check size={11} /> : <Plus size={11} />}
                            <span>{extra.shortName}</span>
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: FOTO DE REFERENCIA (INSTAGRAM / GALERÍA) */}
        {activePanelTab === 'reference' && (
          <div className="bg-surface p-4 rounded-xl border border-primary/30 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-label uppercase tracking-wider text-primary font-bold flex items-center gap-1.5">
                <ImagePlus size={14} />
                <span>Probar Foto de Referencia</span>
              </span>
              <button
                onClick={() => referenceInputRef.current?.click()}
                disabled={isAnalyzingReference}
                className="bg-primary text-on-primary px-3 py-1.5 rounded-lg text-[10px] font-label uppercase tracking-wider font-bold transition-all flex items-center gap-1.5 shrink-0"
              >
                {isAnalyzingReference ? (
                  <>
                    <Loader2 size={12} className="animate-spin" />
                    <span>Leyendo...</span>
                  </>
                ) : (
                  <>
                    <Upload size={12} />
                    <span>{referenceImage ? 'Cambiar' : 'Subir Foto'}</span>
                  </>
                )}
              </button>
            </div>

            {!referenceImage && !isAnalyzingReference && (
              <button
                onClick={() => referenceInputRef.current?.click()}
                className="w-full py-8 px-4 border-2 border-dashed border-outline-variant/30 hover:border-primary/60 rounded-xl text-center space-y-2 transition-colors"
              >
                <Upload size={24} className="text-primary mx-auto" />
                <p className="text-xs text-on-surface font-semibold">
                  Sube cualquier corte de Instagram o Pinterest
                </p>
                <p className="text-[11px] text-on-surface-variant">
                  La IA extrae la receta de máquina y tijera y te lo prueba en el espejo.
                </p>
              </button>
            )}

            {referenceImage && (
              <div className="flex items-start gap-3">
                <img
                  src={referenceImage}
                  alt="Referencia"
                  className="w-16 h-20 rounded-lg object-cover border border-primary/40 shrink-0 bg-black"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  {isAnalyzingReference ? (
                    <p className="text-xs text-primary font-medium">
                      Analizando números de máquina y tijera...
                    </p>
                  ) : referenceAnalysis ? (
                    <>
                      <span className="text-xs font-bold text-on-surface block">
                        {referenceAnalysis.styleName}
                      </span>
                      <span className="text-[11px] text-on-surface-variant block leading-snug">
                        {referenceAnalysis.summary}
                      </span>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          onClick={() => handleTryOn('custom-reference', 'front', false)}
                          disabled={isGeneratingTryOn}
                          className="bg-primary text-on-primary px-3 py-1.5 rounded-lg text-[10px] font-label uppercase tracking-wider font-bold hover:bg-primary/90 transition-all"
                        >
                          Probar en Mí
                        </button>
                        <button
                          onClick={() => {
                            setReferenceImage(null);
                            setReferenceAnalysis(null);
                            setUseCustomReference(false);
                          }}
                          className="text-[10px] text-on-surface-variant hover:text-red-400 font-label uppercase"
                        >
                          Quitar
                        </button>
                      </div>
                    </>
                  ) : null}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. COMPACT BARBER RECIPE CARD + 2 CLEAR ACTIONS */}
      <div className="bg-surface-container-low p-4 rounded-2xl border border-primary/25 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileText size={15} className="text-primary shrink-0" />
            <h4 className="serif-display text-sm sm:text-base text-on-surface font-bold truncate">
              Receta: {activeRecipe.title}
            </h4>
          </div>
          <button
            onClick={() => setShowBarberCardModal(true)}
            className="text-[11px] font-label uppercase tracking-wider text-primary hover:underline flex items-center gap-1 shrink-0 font-bold"
          >
            <Maximize2 size={12} />
            <span>Ampliar</span>
          </button>
        </div>

        <div className="space-y-1.5 text-xs bg-surface p-3 rounded-xl border border-outline-variant/15">
          <div>
            <span className="text-on-surface-variant font-bold">Máquina: </span>
            <span className="text-on-surface tabular-nums">{activeRecipe.clipperGuard}</span>
          </div>
          <div>
            <span className="text-on-surface-variant font-bold">Tijera: </span>
            <span className="text-on-surface tabular-nums">{activeRecipe.scissorWork}</span>
          </div>
          <div>
            <span className="text-on-surface-variant font-bold">Contornos: </span>
            <span className="text-on-surface">{activeRecipe.contours}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            data-custom-booking
            onClick={() => onBookStyle(currentStyleForRecipe, selectedExtraIds)}
            className="bg-gradient-to-r from-primary to-primary-container text-on-primary py-3 px-3 rounded-xl font-label uppercase text-[11px] tracking-wider font-bold hover:opacity-95 transition-all shadow-lg flex items-center justify-center gap-1.5"
          >
            <Scissors size={14} />
            <span>Reservar (€{estimates.price})</span>
          </button>

          <a
            href={buildWhatsappDirectUrl(
              brand.shopWhatsapp,
              [
                `Hola ${brand.shopName || 'SEUBAST'} 💈`,
                `Te envío mi Ficha Técnica generada en el Espejo Virtual IA:`,
                ``,
                `✂️ Estilo: ${activeRecipe.title}`,
                `• Máquina / Laterales: ${activeRecipe.clipperGuard}`,
                `• Tijera / Superior: ${activeRecipe.scissorWork}`,
                `• Contornos: ${activeRecipe.contours}`,
                selectedExtraIds.length > 0
                  ? `• Extras elegidos: ${selectedExtraIds
                      .map((id) => BARBER_EXTRAS.find((e) => e.id === id)?.name)
                      .filter(Boolean)
                      .join(', ')}`
                  : null,
                recommendedProducts[0]
                  ? `• Producto recomendado: ${recommendedProducts[0].name} (€${recommendedProducts[0].price})`
                  : null,
                customInstructions ? `• Nota cliente: ${customInstructions}` : null,
                `• Estimación: ${estimates.duration} min · €${estimates.price}`
              ]
                .filter(Boolean)
                .join('\n')
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-surface hover:bg-primary/15 text-primary border border-primary/40 py-3 px-3 rounded-xl font-label uppercase text-[11px] tracking-wider font-bold transition-all flex items-center justify-center gap-1.5"
          >
            <MessageCircle size={14} />
            <span className="truncate">WhatsApp</span>
          </a>
        </div>
      </div>
    </div>
  );
}
