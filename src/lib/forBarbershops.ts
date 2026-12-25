// Landing comercial para barberías (/para-barberias): la página de
// venta del espejo IA a los negocios. Los textos viven aquí, en un
// solo sitio, porque los consumen DOS renderizadores: la página de la
// SPA (src/components/ForBarbershopsPage.tsx) y el prerender estático
// de build (scripts/prerender.ts), igual que el catálogo alimenta a
// StylePages y a su espejo prerenderizado.
//
// Reglas de contenido (decididas con Diego):
// - SIN precio: la cifra no está decidida, así que la landing no
//   promete ninguna cantidad ni prueba comercial concreta.
// - SIN nombre de producto: la marca aún no tiene nombre; se habla
//   del «espejo IA para barberías», nunca de un nombre inventado.
// - CTAs honestos: «Verlo funcionando» lleva a la demo real de una
//   barbería y «Quiero mi espejo» abre el modal B2B que ya explica el
//   alta concierge. Nada de formularios que guarden datos: las
//   cuentas llegan con la Fase 4 (aparcada).

export const FOR_BARBERSHOPS_PATH = '/para-barberias';

export const FOR_BARBERSHOPS_TITLE = 'Para barberías · Estilista IA para barberías';
export const FOR_BARBERSHOPS_DESCRIPTION =
  'El espejo IA para barberías: tus clientes se prueban tu corte antes de sentarse en tu sillón. Sin instalar nada y sin cambiar tu sistema de reservas: funciona con tu Fresha, tu Booksy o el que ya uses.';

export const FOR_BARBERSHOPS_HEADLINE =
  'Tu espejo con IA: tus clientes se prueban tu corte antes de sentarse en tu sillón.';

export const FOR_BARBERSHOPS_SUBTITLE =
  'Sin instalar nada y sin cambiar tu sistema de reservas. Funciona con tu Fresha, tu Booksy o el que ya uses: el look se decide en tu espejo y la cita se confirma en tu agenda de siempre, con tus huecos reales.';

export interface LandingStep {
  title: string;
  text: string;
}

export const FOR_BARBERSHOPS_STEPS: LandingStep[] = [
  {
    title: 'Nos mandas tu Instagram y tu lista de precios',
    text: 'Solo eso: tu cuenta de Instagram y una foto de tu carta de servicios. No tienes que preparar ni montar nada.',
  },
  {
    title: 'Generamos tu catálogo y tu página',
    text: 'Montamos tu espejo con tus estilos y tus precios. Tú lo validas en tu panel en 10 minutos, estilo a estilo, antes de que lo vea nadie.',
  },
  {
    title: 'Recibes tu enlace y tus QR',
    text: 'Un QR para el escaparate, otro para la sala de espera y otro para el espejo. Empiezas a recibir clientes que ya saben qué corte quieren.',
  },
];

export const FOR_BARBERSHOPS_INCLUDES: string[] = [
  'Espejo IA con tu catálogo y tus precios',
  'Tu mini-web: si no tienes web, esta es tu web',
  'QR medidos por ubicación (escaparate, espera y espejo)',
  'Cola desde casa con espera estimada',
  'Tu panel: agenda del día y lo más probado en tu espejo',
  'Botón a tu sistema de reservas, el que ya uses',
];

export const FOR_BARBERSHOPS_COMPAT_HEADING =
  '¿Ya reservas con Fresha, Booksy u otro sistema?';

export const FOR_BARBERSHOPS_COMPAT_TEXT =
  'Esto no lo sustituye: le manda clientes decididos. El look se decide en tu espejo y la cita se confirma en tu agenda de siempre, con tus huecos reales.';

export interface LandingFaq {
  question: string;
  answer: string;
}

export const FOR_BARBERSHOPS_FAQ: LandingFaq[] = [
  {
    question: 'Ya tengo Fresha (o Booksy)',
    answer:
      'Perfecto: no tienes que cambiarlo. El espejo trabaja antes que tu agenda: el cliente se prueba el corte, se decide, y la cita se confirma en tu sistema de siempre, con tus huecos reales.',
  },
  {
    question: 'No tengo tiempo de montar nada',
    answer:
      'No montas nada. Nos mandas tu Instagram y tu lista de precios, generamos tu catálogo y tu página, y tú solo lo validas en tu panel: 10 minutos, una vez.',
  },
  {
    question: '¿Y si la IA hace cortes raros?',
    answer:
      'No se publica nada sin ti: el catálogo lo validas tú estilo a estilo en tu panel antes de que lo vea un solo cliente. Lo que no hagas en tu barbería, no aparece en tu espejo.',
  },
  {
    question: 'No tengo web',
    answer:
      'No la necesitas: tu enlace es tu web. Una mini-página con tu nombre, tus servicios y tus precios, lista para tu bio de Instagram, tu ficha de Google y tus QR.',
  },
  {
    question: '¿Y si me doy de baja?',
    answer:
      'Sin permanencia: si un mes no te compensa, nos lo dices y tu enlace se apaga. Sin penalización ni letra pequeña.',
  },
];

export const FOR_BARBERSHOPS_CTA_PRIMARY = 'Quiero mi espejo';
export const FOR_BARBERSHOPS_CTA_SECONDARY = 'Verlo funcionando';
export const FOR_BARBERSHOPS_DEMO_HREF = '/b/salamanca';
