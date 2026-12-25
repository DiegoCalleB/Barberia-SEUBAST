import type { Dispatch, SetStateAction } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Calendar, Clock } from 'lucide-react';

// Paso de fecha y hora de la reserva: días disponibles (sin
// domingos) y franjas generados en BookingModal. Presentación pura.
export interface DateTimeStepProps {
  availableDays: Date[];
  selectedDate: Date | null;
  setSelectedDate: Dispatch<SetStateAction<Date | null>>;
  timeSlots: string[];
  selectedTime: string | null;
  setSelectedTime: Dispatch<SetStateAction<string | null>>;
}

export function DateTimeStep(props: DateTimeStepProps) {
  const { availableDays, selectedDate, setSelectedDate, timeSlots, selectedTime, setSelectedTime } =
    props;

  return (
    <motion.div
      key="step-datetime"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="space-y-8"
    >
      <div>
        <h3 className="font-label uppercase tracking-widest text-xs text-primary mb-4 flex items-center gap-2">
          <Calendar size={16} /> Día Preferido
        </h3>
        <div className="flex overflow-x-auto gap-3 pb-4 [scrollbar-width:none] snap-x">
          {availableDays.map((date, i) => (
            <button
              key={i}
              onClick={() => {
                setSelectedDate(date);
                setSelectedTime(null);
              }}
              className={`flex-shrink-0 snap-start flex flex-col items-center justify-center min-w-[80px] h-[90px] rounded-xl border transition-all duration-300 ${
                selectedDate?.getTime() === date.getTime()
                  ? 'border-primary bg-primary text-on-primary shadow-lg'
                  : 'border-outline-variant/20 text-on-surface-variant hover:border-primary/50 bg-surface'
              }`}
            >
              <span className="text-[10px] uppercase tracking-widest mb-1">
                {date.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '')}
              </span>
              <span className="text-2xl font-light leading-none mb-1 tabular-nums">
                {date.getDate()}
              </span>
              <span className="text-[10px] uppercase tracking-widest">
                {date.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')}
              </span>
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence>
        {selectedDate && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className="overflow-hidden"
          >
            <h3 className="font-label uppercase tracking-widest text-xs text-primary mb-4 flex items-center gap-2">
              <Clock size={16} /> Franja Horaria Preferida
            </h3>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
              {timeSlots.map((time) => (
                <button
                  key={time}
                  onClick={() => setSelectedTime(time)}
                  className={`py-3 rounded-lg border font-mono tabular-nums text-sm transition-all duration-300 ${
                    selectedTime === time
                      ? 'border-primary bg-primary text-on-primary shadow-md'
                      : 'border-outline-variant/20 text-on-surface hover:border-primary/50 bg-surface'
                  }`}
                >
                  {time}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
