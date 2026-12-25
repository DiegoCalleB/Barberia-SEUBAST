// Matemática pura del comparador antes/después (sin DOM ni React):
// convierte la posición horizontal del puntero dentro del contenedor
// en el porcentaje de «Después» visible. Se limita al 2–98 % para que
// el asa nunca quede pegada a los bordes ni se salga del marco.

export const SLIDER_MIN_PERCENT = 2;
export const SLIDER_MAX_PERCENT = 98;
export const SLIDER_INITIAL_PERCENT = 50;

export function sliderPercentFromClientX(
  clientX: number,
  rectLeft: number,
  rectWidth: number
): number {
  if (!rectWidth || rectWidth <= 0 || !Number.isFinite(clientX)) {
    return SLIDER_INITIAL_PERCENT;
  }
  const pct = ((clientX - rectLeft) / rectWidth) * 100;
  return Math.max(SLIDER_MIN_PERCENT, Math.min(SLIDER_MAX_PERCENT, pct));
}

// Paso de teclado (flechas izquierda/derecha) sobre el porcentaje actual.
export function sliderPercentFromStep(current: number, delta: number): number {
  const next = (Number.isFinite(current) ? current : SLIDER_INITIAL_PERCENT) + delta;
  return Math.max(SLIDER_MIN_PERCENT, Math.min(SLIDER_MAX_PERCENT, next));
}
