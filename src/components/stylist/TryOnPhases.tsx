import { useEffect, useState } from 'react';

// Fases del estado de carga del try-on: rotan por tiempo mientras la IA
// genera (sin porcentajes falsos: es un indicador de progreso honesto).
const TRYON_PHASES = ['Analizando tu rostro…', 'Aplicando el corte…', 'Retocando…'];

export function TryOnPhases() {
  const [phaseIdx, setPhaseIdx] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(
      () => setPhaseIdx((i) => (i + 1) % TRYON_PHASES.length),
      2400
    );
    return () => window.clearInterval(timer);
  }, []);
  return (
    <p className="text-white/70 text-sm max-w-md" aria-live="polite">
      Creando tu look: {TRYON_PHASES[phaseIdx]}
    </p>
  );
}
