import { motion } from 'motion/react';
import { CalendarClock, Check, Copy, ExternalLink, Loader2, MessageCircle } from 'lucide-react';
import { buildWhatsappDirectUrl } from '../../lib/brandStore';

// Paso final de la reserva: pase para Fresha con el resumen y el
// código de referencia, listo para copiar o enviar por WhatsApp.
// Presentación pura; el estado vive en BookingModal.
export interface FreshaReadyStepProps {
  isPreparingFresha: boolean;
  freshaPayload: {
    freshaUrl: string;
    bookingSummary: string;
    referenceCode: string;
  } | null;
  freshaUrl: string;
  copiedNote: boolean;
  handleCopySummary: () => Promise<void>;
  shopName: string;
  shopWhatsapp: string;
  // Fase 9, punto 2: el mensaje de WhatsApp ya construido por
  // BookingModal (ficha + estilo, precio, duración y enlace a la
  // ficha del estilo). El número sigue siendo el de la marca.
  whatsappMessage: string;
  // Fase 9, punto 5: «Te tocaría volver sobre el…» o null si el
  // estilo no trae cadencia de mantenimiento en sus datos.
  maintenanceReminder: string | null;
  // Enlace de reservas PROPIO de la barbería (su Fresha, su Booksy o
  // el sistema que ya use), resuelto por BookingModal desde la marca
  // efectiva. Si viene, es la acción principal del paso: la reserva
  // aterriza en la agenda de la barbería y WhatsApp queda como
  // opción secundaria. Si es null, el paso se queda exactamente como
  // siempre y del botón nuevo no hay ni rastro.
  bookingLink?: { url: string; label: string } | null;
}

export function FreshaReadyStep(props: FreshaReadyStepProps) {
  const {
    isPreparingFresha,
    freshaPayload,
    freshaUrl,
    copiedNote,
    handleCopySummary,
    shopName,
    shopWhatsapp,
    whatsappMessage,
    maintenanceReminder,
    bookingLink
  } = props;

  return (
    <motion.div
      key="step-fresha-ready"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      className="py-6 space-y-6"
    >
      {isPreparingFresha ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <Loader2 size={44} className="text-primary animate-spin mb-4" />
          <h3 className="serif-display text-2xl text-on-surface mb-2">
            {bookingLink ? 'Preparando tu ficha de reserva...' : 'Preparando tu Ficha para Fresha...'}
          </h3>
          <p className="font-body text-sm text-on-surface-variant max-w-sm">
            Generando el resumen técnico de tu estilo para que puedas adjuntarlo en tu cita oficial.
          </p>
        </div>
      ) : (
        <>
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-full bg-primary/15 text-primary flex items-center justify-center mx-auto mb-3">
              <Check size={28} />
            </div>
            <span className="text-[11px] font-mono uppercase tracking-widest text-primary font-bold">
              Referencia {freshaPayload?.referenceCode}
            </span>
            <h3 className="serif-display text-3xl text-on-surface">
              {bookingLink ? 'Todo listo para reservar tu cita' : 'Todo listo para confirmar en Fresha'}
            </h3>
            <p className="font-body text-sm text-on-surface-variant max-w-md mx-auto">
              {bookingLink ? (
                <>
                  Hemos preparado la nota con tu estilo y receta técnica. Pulsa el botón para ir a la agenda de la barbería y pégala en el campo <strong>"Notas de la cita"</strong> al completar tu reserva.
                </>
              ) : (
                <>
                  Hemos preparado la nota con tu estilo y receta técnica. Pégala en el campo <strong>"Notas de la cita"</strong> al finalizar en Fresha.
                </>
              )}
            </p>
          </div>

          {/* Copyable Technical Summary Box for Fresha Notes */}
          <div className="bg-surface p-4 rounded-xl border border-primary/30 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-label uppercase tracking-wider text-primary font-bold">
                {bookingLink ? 'Nota Técnica para pegar en tu cita:' : 'Nota Técnica para pegar en Fresha:'}
              </span>
              <button
                onClick={handleCopySummary}
                className="text-xs font-label uppercase tracking-wider bg-primary/15 hover:bg-primary hover:text-on-primary text-primary px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5"
              >
                {copiedNote ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedNote ? '¡Copiada al portapapeles!' : 'Copiar Nota'}</span>
              </button>
            </div>
            <p className="text-xs text-on-surface font-mono bg-surface-container p-3 rounded-lg border border-outline-variant/15 leading-relaxed select-all">
              {freshaPayload?.bookingSummary}
            </p>
          </div>

          {/* Recordatorio de mantenimiento (Fase 9, punto 5): solo si
              el estilo trae su cadencia en la receta. */}
          {maintenanceReminder && (
            <p className="flex items-center justify-center gap-2 text-center font-body text-sm text-on-surface">
              <CalendarClock size={16} className="text-primary shrink-0" />
              <span>{maintenanceReminder}</span>
            </p>
          )}

          {/* Acciones: con enlace propio de la barbería, la acción
              principal es SU agenda (Fresha, Booksy…) y WhatsApp queda
              como secundaria; sin enlace, la pareja de siempre. */}
          {bookingLink ? (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <a
                href={bookingLink.url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto flex-1 bg-primary text-on-primary py-4 px-6 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:bg-primary/90 transition-all shadow-xl flex items-center justify-center gap-2 text-center"
              >
                <span>{bookingLink.label}</span>
                <ExternalLink size={16} />
              </a>
              <a
                href={buildWhatsappDirectUrl(shopWhatsapp, whatsappMessage)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto flex-1 bg-surface-container-high hover:bg-primary/15 text-primary border border-primary/50 py-4 px-6 rounded-xl font-label uppercase text-xs tracking-wider font-bold transition-all shadow-lg flex items-center justify-center gap-2 text-center"
              >
                <MessageCircle size={16} />
                <span>Enviar Ficha al WhatsApp de {shopName || 'la Barbería'}</span>
              </a>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <a
                href={buildWhatsappDirectUrl(shopWhatsapp, whatsappMessage)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto flex-1 bg-surface-container-high hover:bg-primary/15 text-primary border border-primary/50 py-4 px-6 rounded-xl font-label uppercase text-xs tracking-wider font-bold transition-all shadow-lg flex items-center justify-center gap-2 text-center"
              >
                <MessageCircle size={16} />
                <span>Enviar Ficha al WhatsApp de {shopName || 'la Barbería'}</span>
              </a>
              <a
                href={freshaPayload?.freshaUrl || freshaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto flex-1 bg-primary text-on-primary py-4 px-6 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:bg-primary/90 transition-all shadow-xl flex items-center justify-center gap-2 text-center"
              >
                <span>Confirmar en Fresha</span>
                <ExternalLink size={16} />
              </a>
            </div>
          )}
        </>
      )}
    </motion.div>
  );
}
