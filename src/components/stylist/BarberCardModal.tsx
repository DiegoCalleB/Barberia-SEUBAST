import type { Dispatch, SetStateAction } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, MessageCircle, Scissors, X } from 'lucide-react';
import { useBrandStore, buildWhatsappDirectUrl } from '../../lib/brandStore';
import type { StylistAnalysis } from '../../services/geminiService';
import type { BarberRecipeView, Perspective, StylistEstimates } from './types';

// Ficha técnica a pantalla completa para enseñar al barbero en el
// sillón: foto y look, receta completa, análisis y acciones de
// reserva, WhatsApp y descarga. La marca se lee del store.
export interface BarberCardModalProps {
  showBarberCardModal: boolean;
  setShowBarberCardModal: Dispatch<SetStateAction<boolean>>;
  image: string | null;
  activeGeneratedImage: string | null;
  activeRecipe: BarberRecipeView;
  analysis: StylistAnalysis | null;
  currentStyleForRecipe: string;
  customInstructions: string;
  estimates: StylistEstimates;
  selectedExtraIds: string[];
  perspective: Perspective;
  handleDownloadLook: () => void;
  onBookStyle: (id: string, extraIds?: string[]) => void;
}

export function BarberCardModal(props: BarberCardModalProps) {
  const brand = useBrandStore();
  const {
    showBarberCardModal,
    setShowBarberCardModal,
    image,
    activeGeneratedImage,
    activeRecipe,
    analysis,
    currentStyleForRecipe,
    customInstructions,
    estimates,
    selectedExtraIds,
    perspective,
    handleDownloadLook,
    onBookStyle
  } = props;

  return (
    <AnimatePresence>
      {showBarberCardModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowBarberCardModal(false)}
            className="absolute inset-0 bg-black/90 backdrop-blur-md"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            className="relative w-full max-w-3xl bg-surface-container-high border border-primary/40 rounded-2xl shadow-2xl overflow-hidden z-10 max-h-[90vh] flex flex-col"
          >
            <div className="flex items-center justify-between p-5 border-b border-outline-variant/20 bg-surface">
              <div>
                <span className="text-[10px] font-label uppercase tracking-[0.25em] text-primary font-bold block">
                  {(brand.shopName || 'SEUBAST').toUpperCase()} · FICHA DE SILLÓN PARA EL BARBERO
                </span>
                <h3 className="serif-display text-2xl text-on-surface font-bold">
                  {activeRecipe.title}
                </h3>
              </div>
              <button
                onClick={() => setShowBarberCardModal(false)}
                aria-label="Cerrar ficha del barbero"
                className="p-2 text-on-surface-variant hover:text-primary transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {image && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="relative aspect-[4/5] rounded-xl overflow-hidden border border-outline-variant/20 bg-black">
                    <img src={image} alt="Tu foto actual, antes del cambio de look" className="w-full h-full object-cover" />
                    <span className="absolute top-3 left-3 bg-black/75 text-white px-3 py-1 rounded text-xs font-label uppercase tracking-wider">
                      Estado Inicial
                    </span>
                  </div>
                  <div className="relative aspect-[4/5] rounded-xl overflow-hidden border-2 border-primary bg-black">
                    <img
                      src={activeGeneratedImage || image}
                      alt="Look objetivo generado por IA sobre tu foto"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-3 left-3 bg-primary text-on-primary px-3 py-1 rounded text-xs font-label uppercase tracking-wider font-bold">
                      Objetivo IA ({perspective === 'front' ? 'Frente' : perspective === 'side' ? 'Perfil' : 'Nuca'})
                    </span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-surface p-5 rounded-xl border border-outline-variant/20">
                <div>
                  <span className="text-xs font-label uppercase tracking-wider text-primary font-bold block mb-1">
                    1. Máquina y Degradado
                  </span>
                  <p className="text-sm text-on-surface leading-relaxed tabular-nums">
                    {activeRecipe.clipperGuard}
                  </p>
                </div>
                <div>
                  <span className="text-xs font-label uppercase tracking-wider text-primary font-bold block mb-1">
                    2. Tijera y Zona Superior
                  </span>
                  <p className="text-sm text-on-surface leading-relaxed tabular-nums">
                    {activeRecipe.scissorWork}
                  </p>
                </div>
                <div>
                  <span className="text-xs font-label uppercase tracking-wider text-primary font-bold block mb-1">
                    3. Contornos y Navaja
                  </span>
                  <p className="text-sm text-on-surface leading-relaxed">
                    {activeRecipe.contours}
                  </p>
                </div>
                <div>
                  <span className="text-xs font-label uppercase tracking-wider text-primary font-bold block mb-1">
                    4. Notas y Visagismo
                  </span>
                  <p className="text-sm text-on-surface leading-relaxed">
                    {customInstructions || analysis?.barberTechnicalTip || 'Respetar caída natural y remolinos en coronilla.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-5 border-t border-outline-variant/20 bg-surface flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {image && (
                  <button
                    onClick={handleDownloadLook}
                    className="bg-surface-container-high hover:bg-primary/20 text-on-surface border border-outline-variant/30 px-4 py-3 rounded-xl font-label uppercase text-xs tracking-wider font-bold transition-all flex items-center gap-2"
                  >
                    <Download size={15} />
                    <span>Guardar Foto</span>
                  </button>
                )}
                <a
                  href={buildWhatsappDirectUrl(
                    brand.shopWhatsapp,
                    `Ficha de Sillón ${brand.shopName || 'SEUBAST'}:\nEstilo: ${activeRecipe.title}\nMáquina: ${activeRecipe.clipperGuard}\nTijera: ${activeRecipe.scissorWork}\nContornos: ${activeRecipe.contours}\nEstimación: ${estimates.duration} min · €${estimates.price}`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-primary/15 hover:bg-primary text-primary hover:text-on-primary border border-primary/40 px-4 py-3 rounded-xl font-label uppercase text-xs tracking-wider font-bold transition-all flex items-center gap-2"
                >
                  <MessageCircle size={15} />
                  <span>WhatsApp Barbería</span>
                </a>
              </div>
              <button
                data-custom-booking
                onClick={() => {
                  setShowBarberCardModal(false);
                  onBookStyle(currentStyleForRecipe, selectedExtraIds);
                }}
                className="bg-primary text-on-primary px-8 py-3 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:bg-primary/90 transition-all shadow-lg flex items-center gap-2 ml-auto"
              >
                <Scissors size={15} />
                <span>Reservar este Corte</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
