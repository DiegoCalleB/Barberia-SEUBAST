import type { Dispatch, RefObject, SetStateAction } from 'react';
import {
  Camera,
  Check,
  Clock,
  Columns,
  Download,
  Heart,
  Info,
  Loader2,
  Share,
  Share2,
  Upload
} from 'lucide-react';
import { BeforeAfter } from '../BeforeAfter';
import { TryOnPhases } from './TryOnPhases';
import type { GrowthStage } from '../../services/geminiService';
import type { CompareMode, HandleTryOn, Perspective, ViewMode } from './types';

// Columna izquierda del espejo: cámara en directo, visor de la foto
// con el look aplicado, comparador antes/después, galería, duelo y
// simulador de crecimiento, con sus overlays de carga y error.
// Es presentación pura: todo el estado y los handlers llegan por
// props desde AIStylist, que sigue siendo el orquestador.
export interface MirrorViewportProps {
  image: string | null;
  isCameraOpen: boolean;
  cameraStreamActive: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  fileInputRef: RefObject<HTMLInputElement | null>;
  startCamera: (silentInit?: boolean) => Promise<void>;
  stopCamera: () => void;
  capturePhoto: () => void;
  showTryOn: boolean;
  setShowTryOn: Dispatch<SetStateAction<boolean>>;
  selectedOverlay: string | null;
  setSelectedOverlay: Dispatch<SetStateAction<string | null>>;
  generatedLooks: Record<string, string>;
  generatedLooksSide: Record<string, string>;
  generatedLooksBack: Record<string, string>;
  generatedLooks2Weeks: Record<string, string>;
  generatedLooks4Weeks: Record<string, string>;
  growthStage: GrowthStage;
  perspective: Perspective;
  setPerspective: Dispatch<SetStateAction<Perspective>>;
  viewMode: ViewMode;
  setViewMode: Dispatch<SetStateAction<ViewMode>>;
  duelPair: [string, string];
  setDuelPair: Dispatch<SetStateAction<[string, string]>>;
  showOriginal: boolean;
  compareMode: CompareMode;
  setCompareMode: Dispatch<SetStateAction<CompareMode>>;
  activeStyleKey: string;
  activeGeneratedImage: string | null;
  getStyleName: (id: string) => string;
  isAnalyzing: boolean;
  isGeneratingTryOn: boolean;
  generatingStyleId: string | null;
  generationError: string | null;
  setGenerationError: Dispatch<SetStateAction<string | null>>;
  handleTryOn: HandleTryOn;
  handleDownloadLook: () => void;
  handleShareLook: () => Promise<void>;
  handleShareComparisonCard: () => Promise<void>;
  handleSaveLook: () => Promise<void>;
  isSavingLook: boolean;
  isSharingLook: boolean;
  canShareLook: boolean;
  isGeneratingShareCard: boolean;
  savedLooks: any[];
  openDuelMode: () => void;
}

export function MirrorViewport(props: MirrorViewportProps) {
  const {
    image,
    isCameraOpen,
    cameraStreamActive,
    videoRef,
    canvasRef,
    fileInputRef,
    startCamera,
    stopCamera,
    capturePhoto,
    showTryOn,
    setShowTryOn,
    selectedOverlay,
    setSelectedOverlay,
    generatedLooks,
    generatedLooksSide,
    generatedLooksBack,
    generatedLooks2Weeks,
    generatedLooks4Weeks,
    growthStage,
    perspective,
    setPerspective,
    viewMode,
    setViewMode,
    duelPair,
    setDuelPair,
    showOriginal,
    compareMode,
    setCompareMode,
    activeStyleKey,
    activeGeneratedImage,
    getStyleName,
    isAnalyzing,
    isGeneratingTryOn,
    generatingStyleId,
    generationError,
    setGenerationError,
    handleTryOn,
    handleDownloadLook,
    handleShareLook,
    handleShareComparisonCard,
    handleSaveLook,
    isSavingLook,
    isSharingLook,
    canShareLook,
    isGeneratingShareCard,
    savedLooks,
    openDuelMode
  } = props;

  return (
    <div className="lg:col-span-7 space-y-4">
      <div className="relative bg-surface-container-high rounded-2xl border border-outline-variant/20 overflow-hidden shadow-2xl select-none flex flex-col">
        {isCameraOpen || !image ? (
          <div className="flex flex-col">
            {/* Dedicated Top Chrome Bar (Outside camera feed so framing stays 100% clear) */}
            <div className="bg-surface border-b border-outline-variant/20 px-3 py-2.5 flex items-center justify-between gap-2">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="bg-surface-container-high hover:bg-primary/15 text-on-surface px-3 py-2 rounded-lg text-xs font-label uppercase tracking-wider border border-outline-variant/25 flex items-center gap-1.5 transition-all"
              >
                <Upload size={14} className="text-primary" />
                <span>Subir de Galería</span>
              </button>

              {image && (
                <button
                  onClick={stopCamera}
                  className="bg-surface-container-high hover:bg-primary/15 text-primary px-3.5 py-2 rounded-lg text-xs font-label uppercase tracking-wider font-bold border border-primary/30"
                >
                  Ver mi Foto
                </button>
              )}
            </div>

            {/* Unobstructed 3:4 Camera Viewport */}
            <div className="relative w-full aspect-[3/4] max-h-[680px] bg-black flex flex-col overflow-hidden">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover scale-x-[-1] ${
                  cameraStreamActive ? 'opacity-100' : 'opacity-0 absolute inset-0'
                }`}
              />

              {/* Face Framing Guide Overlay */}
              <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center">
                <div className="w-56 h-72 md:w-64 md:h-80 border-2 border-dashed border-primary/50 rounded-full shadow-[0_0_40px_rgba(0,0,0,0.45)]" />
              </div>

              {!cameraStreamActive && (
                <div className="relative z-20 flex-1 flex flex-col items-center justify-center p-6 text-center">
                  <div className="w-20 h-20 rounded-full bg-primary/15 border border-primary/40 flex items-center justify-center text-primary mb-5 shadow-xl">
                    <Camera size={36} />
                  </div>
                  <h3 className="serif-display text-2xl md:text-3xl text-white mb-2">
                    Cámara del Espejo Lista
                  </h3>
                  <p className="text-white/70 text-xs md:text-sm max-w-sm mb-6 leading-relaxed">
                    Pulsa para encender tu cámara frontal o hacerte la foto al instante y probar cualquier corte o barba sobre tu rostro.
                  </p>
                  <div className="flex flex-col sm:flex-row items-center gap-3">
                    <button
                      onClick={() => startCamera(false)}
                      className="bg-primary text-on-primary px-7 py-4 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:scale-105 transition-all flex items-center gap-2.5 shadow-xl"
                    >
                      <Camera size={16} />
                      <span>Hacerme Foto Ahora</span>
                    </button>
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="bg-white/10 hover:bg-white/15 text-white border border-white/20 px-5 py-4 rounded-xl font-label uppercase text-xs tracking-wider font-bold transition-all flex items-center gap-2"
                    >
                      <Upload size={15} />
                      <span>Elegir Foto</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Dedicated Bottom Shutter Bar (Outside video frame) */}
            {cameraStreamActive && (
              <div className="bg-surface border-t border-outline-variant/20 py-3 px-4 flex items-center justify-center gap-4">
                <button
                  onClick={capturePhoto}
                  className="bg-primary text-on-primary px-7 py-3 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:bg-primary/90 active:scale-95 transition-all shadow-lg flex items-center gap-2"
                >
                  <Camera size={16} />
                  <span>Hacer Foto Ahora</span>
                </button>
              </div>
            )}
          </div>
        ) : viewMode === 'single' ? (
          <div className="flex flex-col w-full">
            {/* DEDICATED TOP TOOLBAR — Completely OUTSIDE the photo so hair & forehead are 100% unobstructed */}
            <div className="bg-surface border-b border-outline-variant/20 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => startCamera(false)}
                  className="bg-primary text-on-primary hover:bg-primary/90 px-3 py-1.5 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold flex items-center gap-1.5 transition-all"
                >
                  <Camera size={13} />
                  <span>Repetir</span>
                </button>

                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="bg-surface-container-high hover:bg-primary/15 text-on-surface px-3 py-1.5 rounded-lg text-[11px] font-label uppercase tracking-wider border border-outline-variant/25 flex items-center gap-1.5 transition-all"
                >
                  <Upload size={13} />
                  <span>Subir</span>
                </button>
              </div>

              {showTryOn && activeGeneratedImage && !isGeneratingTryOn && (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setCompareMode(compareMode === 'slider' ? 'clean' : 'slider')}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold border transition-all flex items-center gap-1 ${
                      compareMode === 'slider'
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-container-high text-on-surface border-outline-variant/25 hover:border-primary'
                    }`}
                  >
                    <Columns size={13} />
                    <span>{compareMode === 'slider' ? 'Cortina' : 'Comparar'}</span>
                  </button>

                  <button
                    onClick={handleShareComparisonCard}
                    disabled={isGeneratingShareCard}
                    className="bg-surface-container-high hover:bg-primary hover:text-on-primary text-primary px-2.5 py-1.5 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold border border-primary/35 transition-all flex items-center gap-1"
                    title="Compartir tarjeta comparativa Antes/Después por WhatsApp"
                  >
                    {isGeneratingShareCard ? <Loader2 size={13} className="animate-spin" /> : <Share2 size={13} />}
                    <span className="hidden sm:inline">Compartir</span>
                  </button>

                  <button
                    onClick={handleSaveLook}
                    disabled={isSavingLook}
                    className="bg-surface-container-high hover:bg-primary hover:text-on-primary text-on-surface p-1.5 rounded-lg border border-outline-variant/25 transition-all disabled:opacity-50"
                    title="Guardar en Mis Looks"
                  >
                    {isSavingLook ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Heart
                        size={14}
                        className={
                          savedLooks.some(l => l.styleId === selectedOverlay && l.perspective === perspective)
                            ? "fill-red-500 text-red-500"
                            : ""
                        }
                      />
                    )}
                  </button>

                  <button
                    onClick={handleDownloadLook}
                    className="bg-surface-container-high hover:bg-primary hover:text-on-primary text-on-surface p-1.5 rounded-lg border border-outline-variant/25 transition-all"
                    title="Descargar imagen"
                  >
                    <Download size={14} />
                  </button>

                  {canShareLook && (
                    <button
                      onClick={handleShareLook}
                      disabled={isSharingLook}
                      className="bg-surface-container-high hover:bg-primary hover:text-on-primary text-on-surface p-1.5 rounded-lg border border-outline-variant/25 transition-all disabled:opacity-50"
                      title="Compartir este look"
                    >
                      {isSharingLook ? <Loader2 size={14} className="animate-spin" /> : <Share size={14} />}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* 100% UNOBSTRUCTED 3:4 PHOTO VIEWPORT */}
            <div className="relative w-full aspect-[3/4] max-h-[680px] bg-black overflow-hidden">
              {image && showTryOn && activeGeneratedImage && compareMode === 'slider' && !showOriginal ? (
                <BeforeAfter beforeSrc={image} afterSrc={activeGeneratedImage} />
              ) : (
                <img
                  src={
                    showTryOn && activeGeneratedImage && !showOriginal
                      ? activeGeneratedImage
                      : image
                  }
                  className="w-full h-full object-cover"
                  alt="Vista del Espejo"
                />
              )}
            </div>

            {/* COMPACT BOTTOM BAR — Angles + Growth Simulator + Duel A/B */}
            {showTryOn && selectedOverlay && !isGeneratingTryOn && (
              <div className="bg-surface border-t border-outline-variant/20 px-3 py-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="bg-surface-container-high p-1 rounded-xl border border-outline-variant/20 flex items-center gap-1">
                    {(['front', 'side', 'back'] as const).map((angle) => {
                      const label = angle === 'front' ? 'Frente' : angle === 'side' ? 'Perfil' : 'Nuca';
                      const isCached =
                        angle === 'front'
                          ? Boolean(generatedLooks[selectedOverlay])
                          : angle === 'side'
                            ? Boolean(generatedLooksSide[selectedOverlay])
                            : Boolean(generatedLooksBack[selectedOverlay]);

                      return (
                        <button
                          key={angle}
                          onClick={() => {
                            if (angle !== perspective) {
                              if (angle !== 'front') setCompareMode('clean');
                              handleTryOn(selectedOverlay, angle, false, undefined, 'fresh');
                            }
                          }}
                          className={`px-3 py-1 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold transition-all flex items-center gap-1 ${
                            perspective === angle
                              ? 'bg-primary text-on-primary shadow'
                              : 'text-on-surface-variant hover:text-on-surface'
                          }`}
                        >
                          <span>{label}</span>
                          {isCached && (
                            <Check size={10} className={perspective === angle ? 'text-on-primary' : 'text-primary'} />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {Object.keys(generatedLooks).length > 1 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={openDuelMode}
                        className="bg-primary text-on-primary hover:bg-primary/90 px-3 py-1.5 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold transition-all flex items-center gap-1"
                      >
                        <Columns size={12} />
                        <span>Duelo A/B</span>
                      </button>
                      <button
                        onClick={() => setViewMode('gallery')}
                        className="bg-surface-container-high text-on-surface hover:text-primary px-2.5 py-1.5 rounded-lg border border-outline-variant/25 text-[11px] font-label uppercase font-bold transition-all"
                      >
                        ({Object.keys(generatedLooks).length})
                      </button>
                    </div>
                  )}
                </div>

                {perspective === 'front' && (
                  <div className="pt-1.5 border-t border-outline-variant/15 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-label uppercase tracking-wider text-on-surface-variant flex items-center gap-1 font-bold">
                      <Clock size={12} className="text-primary" />
                      <span>Crecimiento:</span>
                    </span>
                    <div className="bg-surface-container-high p-1 rounded-xl border border-outline-variant/20 flex items-center gap-1">
                      {(
                        [
                          { id: 'fresh', label: 'Día 1' },
                          { id: '2weeks', label: '+2 Sem' },
                          { id: '4weeks', label: '+4 Sem' }
                        ] as { id: GrowthStage; label: string }[]
                      ).map((st) => {
                        const isStageCached =
                          st.id === 'fresh'
                            ? Boolean(generatedLooks[selectedOverlay])
                            : st.id === '2weeks'
                              ? Boolean(generatedLooks2Weeks[selectedOverlay])
                              : Boolean(generatedLooks4Weeks[selectedOverlay]);

                        return (
                          <button
                            key={st.id}
                            onClick={() => {
                              if (growthStage !== st.id) {
                                handleTryOn(selectedOverlay, 'front', false, undefined, st.id);
                              }
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-label uppercase tracking-wider font-bold transition-all flex items-center gap-1 tabular-nums ${
                              growthStage === st.id
                                ? 'bg-primary text-on-primary shadow'
                                : 'text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            <span>{st.label}</span>
                            {isStageCached && (
                              <Check size={10} className={growthStage === st.id ? 'text-on-primary' : 'text-primary'} />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : viewMode === 'duel' ? (
          /* A vs B Side-by-Side Look Duel */
          <div className="w-full h-full p-5 sm:p-6 overflow-y-auto bg-surface-container-low flex-1 flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <span className="text-[10px] font-label uppercase tracking-[0.2em] text-primary font-bold block">
                  Comparativa Directa
                </span>
                <h4 className="serif-display text-xl text-on-surface">Duelo de Looks (A vs B)</h4>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleShareComparisonCard}
                  disabled={isGeneratingShareCard}
                  className="bg-primary text-on-primary hover:bg-primary/90 px-3 py-1.5 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold transition-all flex items-center gap-1.5 shadow"
                >
                  {isGeneratingShareCard ? <Loader2 size={13} className="animate-spin" /> : <Share2 size={13} />}
                  <span>Enviar Comparativa por WhatsApp</span>
                </button>
                <button
                  onClick={() => setViewMode('single')}
                  className="text-xs font-label uppercase tracking-wider text-primary hover:underline flex items-center gap-1"
                >
                  Espejo Único
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-4 flex-1">
              {[0, 1].map((slotIdx) => {
                const currentKey = duelPair[slotIdx];
                const isOriginalSlot = currentKey === '__original__';
                const imgSrc = isOriginalSlot ? image : generatedLooks[currentKey];
                const slotLabel = slotIdx === 0 ? 'Opción A' : 'Opción B';

                return (
                  <div
                    key={slotIdx}
                    className="bg-surface rounded-xl border border-outline-variant/25 overflow-hidden flex flex-col shadow-lg"
                  >
                    <div className="p-2.5 border-b border-outline-variant/15 bg-surface-container-high">
                      <span className="text-[10px] font-label uppercase tracking-widest text-primary font-bold block mb-1">
                        {slotLabel}
                      </span>
                      <select
                        value={currentKey}
                        onChange={(e) => {
                          const next: [string, string] = [...duelPair] as [string, string];
                          next[slotIdx] = e.target.value;
                          setDuelPair(next);
                        }}
                        className="w-full bg-surface border border-outline-variant/25 rounded-lg px-2 py-1.5 text-xs text-on-surface focus:border-primary outline-none"
                      >
                        {image && <option value="__original__">Foto Original</option>}
                        {Object.keys(generatedLooks).map((k) => (
                          <option key={k} value={k}>
                            {getStyleName(k)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="relative aspect-[3/4] sm:aspect-[4/5] bg-black flex-1 overflow-hidden">
                      {imgSrc && (
                        <img
                          src={imgSrc}
                          alt={isOriginalSlot ? 'Foto Original' : getStyleName(currentKey)}
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>

                    <div className="p-2.5 bg-surface border-t border-outline-variant/15">
                      <button
                        onClick={() => {
                          if (!isOriginalSlot) {
                            setSelectedOverlay(currentKey);
                            setPerspective('front');
                            setShowTryOn(true);
                          }
                          setViewMode('single');
                        }}
                        className="w-full bg-primary/15 hover:bg-primary text-primary hover:text-on-primary py-2 px-3 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold transition-all"
                      >
                        {isOriginalSlot ? 'Ver Foto Original' : 'Elegir este Look'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Gallery / Mosaic View of Generated Looks */
          <div className="w-full h-full p-6 overflow-y-auto bg-surface-container-low flex-1">
            <div className="flex items-center justify-between mb-4">
              <h4 className="serif-display text-xl text-on-surface">Comparativa de Looks Probados</h4>
              <div className="flex items-center gap-3">
                {Object.keys(generatedLooks).length > 1 && (
                  <button
                    onClick={openDuelMode}
                    className="text-xs font-label uppercase tracking-wider text-primary hover:underline font-bold"
                  >
                    Duelo A vs B
                  </button>
                )}
                <button
                  onClick={() => setViewMode('single')}
                  className="text-xs font-label uppercase tracking-wider text-on-surface-variant hover:text-primary"
                >
                  Espejo Único
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {image && (
                <div className="relative aspect-[4/5] rounded-xl overflow-hidden border border-outline-variant/20 shadow-lg">
                  <img src={image} className="w-full h-full object-cover" alt="Original" />
                  <div className="absolute bottom-0 left-0 w-full bg-black/70 backdrop-blur-sm p-2.5 text-center">
                    <span className="text-xs text-white font-label uppercase tracking-wider">Foto Original</span>
                  </div>
                </div>
              )}
              {Object.entries(generatedLooks).map(([styleKey, genImg]) => (
                <div
                  key={styleKey}
                  onClick={() => {
                    setSelectedOverlay(styleKey);
                    setPerspective('front');
                    setViewMode('single');
                  }}
                  className={`relative aspect-[4/5] rounded-xl overflow-hidden border transition-all cursor-pointer ${
                    selectedOverlay === styleKey
                      ? 'border-primary ring-2 ring-primary/30'
                      : 'border-outline-variant/20 hover:border-primary/50'
                  }`}
                >
                  <img src={genImg} className="w-full h-full object-cover" alt={getStyleName(styleKey)} />
                  <div className="absolute bottom-0 left-0 w-full bg-black/75 backdrop-blur-sm p-2.5 text-center">
                    <span className="text-xs text-white font-label uppercase tracking-wider font-bold">
                      {getStyleName(styleKey)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Loading Overlay */}
        {(isAnalyzing || isGeneratingTryOn) && (
          <div className="absolute inset-0 bg-black/75 backdrop-blur-sm overflow-hidden flex flex-col items-center justify-center text-center p-8 z-40">
            {/* Mientras se genera un look (ni caché ni pre-generación),
                la foto del cliente queda de fondo con un barrido de
                brillo animado: se ve que «algo se está creando». */}
            {isGeneratingTryOn && !isAnalyzing && image && (
              <>
                <img
                  src={image}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
                  draggable={false}
                />
                <div className="tryon-shine" aria-hidden="true" />
              </>
            )}
            <div className="relative z-10 flex flex-col items-center">
              <Loader2 size={44} className="text-primary animate-spin mb-5" />
              <h3 className="serif-display text-2xl text-white mb-2">
                {isAnalyzing ? 'Analizando Estructura Facial...' : `Esculpiendo ${getStyleName(generatingStyleId || activeStyleKey)}...`}
              </h3>
              {isAnalyzing ? (
                <p className="text-white/70 text-sm max-w-md">
                  Estudiando proporciones de mandíbula, frente y densidad capilar para recomendarte tus 3 cortes ideales.
                </p>
              ) : (
                <TryOnPhases />
              )}
            </div>
          </div>
        )}

        {/* Error Banner */}
        {generationError && !isGeneratingTryOn && (
          <div className="absolute inset-x-6 bottom-6 bg-red-950/95 border border-red-500/40 p-4 rounded-xl z-40 flex items-center justify-between gap-4 shadow-2xl">
            <div className="flex items-center gap-3 text-left">
              <Info size={18} className="text-red-300 shrink-0" />
              <p className="text-white text-xs leading-relaxed">{generationError}</p>
            </div>
            <button
              onClick={() => setGenerationError(null)}
              className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded text-xs font-label uppercase tracking-wider shrink-0"
            >
              Cerrar
            </button>
          </div>
        )}
      </div>
      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}
