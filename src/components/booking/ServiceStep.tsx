import type { Dispatch, SetStateAction } from 'react';
import { motion } from 'motion/react';
import { Crown, ExternalLink, Scissors } from 'lucide-react';
import { SERVICES, SUBSCRIPTIONS } from '../../constants';

// Paso 1 de la reserva: elegir experiencia (servicios o
// suscripciones). Presentación pura; el estado vive en BookingModal.
export interface ServiceStepProps {
  tab: 'services' | 'subscriptions';
  setTab: Dispatch<SetStateAction<'services' | 'subscriptions'>>;
  selectedItem: any;
  setSelectedItem: Dispatch<SetStateAction<any>>;
  setSelectedStyle: Dispatch<SetStateAction<any>>;
  freshaUrl: string;
}

export function ServiceStep(props: ServiceStepProps) {
  const { tab, setTab, selectedItem, setSelectedItem, setSelectedStyle, freshaUrl } = props;

  return (
    <motion.div
      key="step1"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="space-y-6"
    >
      {/* Direct Quick-Link to Fresha for users who want to jump straight in */}
      <div className="bg-primary/10 border border-primary/25 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <span className="text-xs font-bold text-primary block">
            Conectado con Agenda Fresha
          </span>
          <span className="text-xs text-on-surface-variant">
            Configura tu corte abajo para llevar tu Ficha Técnica o abre directamente Fresha.
          </span>
        </div>
        <a
          href={freshaUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-surface hover:bg-primary hover:text-on-primary text-primary border border-primary/40 px-4 py-2 rounded-lg font-label uppercase text-[11px] tracking-wider font-bold transition-all flex items-center gap-1.5 shrink-0"
        >
          <span>Abrir Fresha Directo</span>
          <ExternalLink size={13} />
        </a>
      </div>

      <div className="flex gap-6 border-b border-outline-variant/20">
        <button
          onClick={() => setTab('services')}
          className={`pb-3 font-label uppercase tracking-widest text-xs flex items-center gap-2 transition-colors ${
            tab === 'services'
              ? 'text-primary border-b-2 border-primary'
              : 'text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <Scissors size={16} /> Servicios
        </button>
        <button
          onClick={() => setTab('subscriptions')}
          className={`pb-3 font-label uppercase tracking-widest text-xs flex items-center gap-2 transition-colors ${
            tab === 'subscriptions'
              ? 'text-primary border-b-2 border-primary'
              : 'text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <Crown size={16} /> Membresías
        </button>
      </div>

      <div className="space-y-3">
        {(tab === 'services' ? SERVICES : SUBSCRIPTIONS).map((item) => (
          <div
            key={item.id}
            onClick={() => {
              setSelectedItem(item);
              if (!('requiresStyle' in item && item.requiresStyle)) setSelectedStyle(null);
            }}
            className={`p-4 rounded-xl border cursor-pointer transition-all duration-300 flex justify-between items-center ${
              selectedItem?.id === item.id
                ? 'border-primary bg-primary/5 shadow-[0_0_15px_rgba(233,193,118,0.1)]'
                : 'border-outline-variant/10 hover:border-primary/30 bg-surface'
            }`}
          >
            <div>
              <h4 className="serif-display text-lg text-on-surface mb-1">{item.name}</h4>
              <p className="font-body text-xs text-on-surface-variant line-clamp-1 max-w-sm">
                {'description' in item ? item.description : item.target}
              </p>
              {'duration' in item && !item.requiresStyle && (
                <span className="inline-block mt-2 text-[10px] font-label uppercase tracking-widest text-outline tabular-nums">
                  {item.duration} Min
                </span>
              )}
              {'requiresStyle' in item && item.requiresStyle && (
                <span className="inline-block mt-2 text-[10px] font-label uppercase tracking-widest text-primary">
                  Incluye elección de estilo y ficha técnica
                </span>
              )}
            </div>
            <div className="text-right pl-4 shrink-0">
              <span className="font-headline text-primary text-xl tabular-nums">
                €{item.price.toFixed(2)}
              </span>
              {'period' in item && (
                <span className="block text-[9px] font-label uppercase tracking-widest text-on-surface-variant">
                  / {item.period}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
