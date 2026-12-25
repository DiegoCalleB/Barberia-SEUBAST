import type { Dispatch, SetStateAction } from 'react';
import { motion } from 'motion/react';
import { FileText } from 'lucide-react';
import { BARBER_EXTRAS } from '../../constants';
import type { BarberExtra } from '../../constants';

// Paso de datos de la reserva: resumen de la cita, extras rápidos y
// formulario del cliente. Presentación pura; el estado vive en
// BookingModal.
export interface DetailsStepProps {
  formData: { name: string; email: string; phone: string };
  setFormData: Dispatch<SetStateAction<{ name: string; email: string; phone: string }>>;
  selectedItem: any;
  selectedStyle: any;
  selectedBarber: any;
  selectedDate: Date | null;
  selectedTime: string | null;
  selectedExtraIds: string[];
  toggleExtra: (id: string) => void;
  activeExtras: BarberExtra[];
  getSelectedStyleRecipeText: (styleObj: any) => string;
}

export function DetailsStep(props: DetailsStepProps) {
  const {
    formData,
    setFormData,
    selectedItem,
    selectedStyle,
    selectedBarber,
    selectedDate,
    selectedTime,
    selectedExtraIds,
    toggleExtra,
    activeExtras,
    getSelectedStyleRecipeText
  } = props;

  return (
    <motion.div
      key="step-details"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="space-y-6"
    >
      <div className="bg-surface p-4 rounded-xl border border-outline-variant/15 flex items-start gap-4">
        <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
          <FileText size={22} className="text-primary" />
        </div>
        <div className="space-y-1 text-xs">
          <h4 className="serif-display text-base text-on-surface font-bold">
            Resumen de tu Selección para Fresha
          </h4>
          <p className="text-on-surface">
            <strong>Servicio:</strong> {selectedItem?.name}
          </p>
          {selectedStyle && (
            <>
              <p className="text-primary font-medium">
                <strong>Estilo:</strong> {selectedStyle.name} ({selectedStyle.duration} min)
              </p>
              {getSelectedStyleRecipeText(selectedStyle) && (
                <p className="text-on-surface-variant text-[11px]">
                  <strong>Ficha Técnica:</strong> {getSelectedStyleRecipeText(selectedStyle)}
                </p>
              )}
            </>
          )}
          {activeExtras.length > 0 && (
            <p className="text-on-surface">
              <strong>Extras incluidos:</strong> {activeExtras.map(e => `${e.name} (+${e.price}€)`).join(' · ')}
            </p>
          )}
          <p className="text-on-surface-variant">
            <strong>Barbero:</strong> {selectedBarber?.name} ·{' '}
            {selectedDate?.toLocaleDateString('es-ES', {
              weekday: 'long',
              day: 'numeric',
              month: 'long'
            })}{' '}
            a las {selectedTime}
          </p>
        </div>
      </div>

      {/* Quick Extra Add-ons inside Details Step */}
      <div className="space-y-2.5">
        <span className="block font-label uppercase tracking-widest text-[10px] text-primary font-bold">
          ¿Añadir algún extra de barbería a tu cita?
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {BARBER_EXTRAS.map((extra) => {
            const isChecked = selectedExtraIds.includes(extra.id);
            return (
              <button
                key={extra.id}
                type="button"
                onClick={() => toggleExtra(extra.id)}
                className={`p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                  isChecked
                    ? 'border-primary bg-primary/10 text-on-surface'
                    : 'border-outline-variant/20 bg-surface text-on-surface-variant hover:border-primary/40'
                }`}
              >
                <span className="text-xs font-medium truncate">{extra.name}</span>
                <span className="text-xs font-mono tabular-nums text-primary font-bold shrink-0">
                  +€{extra.price}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block font-label uppercase tracking-widest text-[10px] text-on-surface-variant mb-2 ml-1">
            Nombre Completo
          </label>
          <input
            type="text"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            className="w-full bg-surface border border-outline-variant/20 rounded-xl p-3.5 text-sm text-on-surface focus:border-primary outline-none transition-all font-body"
            placeholder="Ej. Alejandro Rossi"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-label uppercase tracking-widest text-[10px] text-on-surface-variant mb-2 ml-1">
              Teléfono Móvil
            </label>
            <input
              type="tel"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              className="w-full bg-surface border border-outline-variant/20 rounded-xl p-3.5 text-sm text-on-surface focus:border-primary outline-none transition-all font-body"
              placeholder="+34 600 000 000"
            />
          </div>
          <div>
            <label className="block font-label uppercase tracking-widest text-[10px] text-on-surface-variant mb-2 ml-1">
              Correo Electrónico (Opcional)
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="w-full bg-surface border border-outline-variant/20 rounded-xl p-3.5 text-sm text-on-surface focus:border-primary outline-none transition-all font-body"
              placeholder="cliente@ejemplo.com"
            />
          </div>
        </div>
      </div>
    </motion.div>
  );
}
