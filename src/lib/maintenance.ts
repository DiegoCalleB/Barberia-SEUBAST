// Recordatorio de mantenimiento (Fase 9, punto 5): al confirmar la
// reserva, si el estilo elegido trae su cadencia de mantenimiento en
// los datos, la confirmación añade «Te tocaría volver sobre el
// <fecha>», calculado desde el día elegido para la cita.
//
// El dato ya existe: es el `maintenanceDays` de la receta del barbero
// (src/constants.ts), el mismo texto que enseñan las fichas («Cada
// 15–20 días»). Aquí se interpreta: de una horquilla se toma el día
// mayor — el «no más tarde de» — y si el estilo no trae receta o el
// texto no trae ningún número, no hay recordatorio: la confirmación no
// muestra nada antes que inventarse una fecha.
//
// Funciones puras, verificables en scripts/verify-fase9-barbero.ts.

interface StyleWithRecipe {
  barberRecipe?: { maintenanceDays?: string | null } | null;
}

export function parseMaintenanceDays(text: string | null | undefined): number | null {
  if (!text) return null;
  const numbers = (text.match(/\d+/g) || []).map((chunk) => Number(chunk));
  const valid = numbers.filter((value) => Number.isFinite(value) && value > 0);
  if (valid.length === 0) return null;
  return Math.max(...valid);
}

export function maintenanceReturnDate(bookingDate: Date, days: number): Date {
  const result = new Date(bookingDate);
  result.setDate(result.getDate() + days);
  return result;
}

export function formatLongDateEs(date: Date): string {
  return date.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
}

// La línea completa para la confirmación, o null si no procede.
export function buildMaintenanceReminder(
  style: StyleWithRecipe | null | undefined,
  bookingDate: Date | null | undefined
): string | null {
  if (!style || !bookingDate) return null;
  const days = parseMaintenanceDays(style.barberRecipe?.maintenanceDays);
  if (!days) return null;
  return `Te tocaría volver sobre el ${formatLongDateEs(maintenanceReturnDate(bookingDate, days))}`;
}
