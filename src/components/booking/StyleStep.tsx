import type { Dispatch, SetStateAction } from 'react';
import { motion } from 'motion/react';
import { Clock } from 'lucide-react';
import type { ResolvedCatalog } from '../../lib/catalog';

// Paso de estilo de la reserva: elegir corte, barba o look
// combinado dentro del catálogo de la marca activa. Presentación
// pura; el estado vive en BookingModal.
export interface StyleStepProps {
  catalog: ResolvedCatalog;
  styleCategory: 'hair' | 'beard' | 'combined';
  setStyleCategory: Dispatch<SetStateAction<'hair' | 'beard' | 'combined'>>;
  selectedStyle: any;
  setSelectedStyle: Dispatch<SetStateAction<any>>;
}

export function StyleStep(props: StyleStepProps) {
  const {
    haircuts: HAIRCUT_STYLES,
    beards: BEARD_STYLES,
    combined: COMBINED_STYLES
  } = props.catalog;
  const { styleCategory, setStyleCategory, selectedStyle, setSelectedStyle } = props;

  return (
    <motion.div
      key="step-style"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="space-y-4"
    >
      <p className="font-body text-sm text-on-surface-variant mb-4">
        Selecciona el estilo que deseas realizarte. Generaremos la nota técnica para que quede registrada en tu cita de Fresha.
      </p>

      <div className="flex overflow-x-auto gap-4 border-b border-outline-variant/20 mb-4 pb-2 [scrollbar-width:none]">
        <button
          onClick={() => setStyleCategory('hair')}
          className={`pb-2 font-label uppercase tracking-widest text-xs whitespace-nowrap transition-colors ${
            styleCategory === 'hair'
              ? 'text-primary border-b-2 border-primary'
              : 'text-on-surface-variant hover:text-on-surface'
          }`}
        >
          Corte de Pelo
        </button>
        <button
          onClick={() => setStyleCategory('beard')}
          className={`pb-2 font-label uppercase tracking-widest text-xs whitespace-nowrap transition-colors ${
            styleCategory === 'beard'
              ? 'text-primary border-b-2 border-primary'
              : 'text-on-surface-variant hover:text-on-surface'
          }`}
        >
          Estilos de Barba
        </button>
        <button
          onClick={() => setStyleCategory('combined')}
          className={`pb-2 font-label uppercase tracking-widest text-xs whitespace-nowrap transition-colors ${
            styleCategory === 'combined'
              ? 'text-primary border-b-2 border-primary'
              : 'text-on-surface-variant hover:text-on-surface'
          }`}
        >
          Looks Combinados
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {(styleCategory === 'hair'
          ? HAIRCUT_STYLES
          : styleCategory === 'beard'
            ? BEARD_STYLES
            : COMBINED_STYLES
        ).map((style: any) => (
          <div
            key={style.id}
            onClick={() => setSelectedStyle(style)}
            className={`relative overflow-hidden rounded-xl border cursor-pointer transition-all duration-300 ${
              selectedStyle?.id === style.id
                ? 'border-primary shadow-[0_0_15px_rgba(233,193,118,0.2)]'
                : 'border-outline-variant/10 hover:border-primary/50'
            }`}
          >
            <div className="h-44 w-full relative overflow-hidden bg-black">
              <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-transparent to-transparent z-10" />
              <img
                src={style.image}
                alt={style.name}
                className={`w-full h-full object-cover ${
                  style.id === 'flow'
                    ? 'object-[50%_6%] scale-[2.1] origin-top'
                    : style.id === 'beard-clean-shave'
                      ? 'object-[50%_35%]'
                      : styleCategory === 'beard'
                        ? 'object-[50%_65%]'
                        : 'object-top'
                }`}
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="p-4 relative z-20 bg-background flex justify-between items-end">
              <div>
                <h4 className="serif-display text-lg text-on-surface mb-1 leading-tight pr-4">
                  {style.name}
                </h4>
                <div className="flex items-center gap-1.5 text-primary">
                  <Clock size={14} />
                  <span className="font-label uppercase tracking-widest text-[10px] font-bold tabular-nums">
                    {style.duration} Min
                  </span>
                </div>
              </div>
              {style.price && (
                <span className="font-headline text-primary text-lg tabular-nums">
                  €{style.price.toFixed(2)}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
