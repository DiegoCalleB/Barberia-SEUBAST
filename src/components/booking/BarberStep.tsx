import type { Dispatch, SetStateAction } from 'react';
import { motion } from 'motion/react';
import { User } from 'lucide-react';
import { BARBERS } from './barbers';

// Paso de barbero de la reserva. Presentación pura; el estado vive
// en BookingModal.
export interface BarberStepProps {
  selectedBarber: any;
  setSelectedBarber: Dispatch<SetStateAction<any>>;
}

export function BarberStep(props: BarberStepProps) {
  const { selectedBarber, setSelectedBarber } = props;

  return (
    <motion.div
      key="step-barber"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="space-y-6"
    >
      <p className="font-body text-sm text-on-surface-variant mb-2">
        Selecciona el Maestro Barbero con el que deseas agendar en Fresha.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {BARBERS.map((barber) => (
          <div
            key={barber.id}
            onClick={() => setSelectedBarber(barber)}
            className={`p-4 rounded-xl border cursor-pointer flex items-center gap-4 text-left transition-all duration-300 ${
              selectedBarber?.id === barber.id
                ? 'border-primary bg-primary/10 shadow-[0_0_15px_rgba(233,193,118,0.1)]'
                : 'border-outline-variant/15 hover:border-primary/40 bg-surface'
            }`}
          >
            <div
              className={`w-14 h-14 rounded-full overflow-hidden border-2 shrink-0 ${
                selectedBarber?.id === barber.id ? 'border-primary' : 'border-transparent'
              }`}
            >
              {barber.image ? (
                <img
                  src={barber.image}
                  alt={barber.name}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-full h-full bg-surface-container-highest flex items-center justify-center">
                  <User size={24} className="text-primary" />
                </div>
              )}
            </div>
            <div className="min-w-0">
              <h4 className="font-headline font-bold text-on-surface text-base truncate">
                {barber.name}
              </h4>
              <p className="text-xs text-on-surface-variant truncate">{barber.role}</p>
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
