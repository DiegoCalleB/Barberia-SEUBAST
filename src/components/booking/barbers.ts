// Maestros barberos elegibles en el paso de reserva. Vivían en
// BookingModal.tsx; se mueven a su propio módulo para que el paso
// de barbero y el modal compartan la misma lista sin imports
// circulares. BookingModal re-exporta BARBERS por compatibilidad.

export const BARBERS = [
  { id: 'any', name: 'Cualquier Maestro Disponible', role: 'Asignación prioritaria', image: null },
  { id: 'don-vittorio', name: 'Don Vittorio Rossi', role: 'Maestro Fundador · Tijera Clásica', image: 'https://images.pexels.com/photos/3400560/pexels-photo-3400560.jpeg?auto=compress&cs=tinysrgb&w=900' },
  { id: 'marco-ferri', name: 'Marco Ferri', role: 'Master Barber · Fade Specialist', image: '/cortes_pelo/corte_fade.jpg' },
  { id: 'enzo-deluca', name: 'Enzo De Luca', role: 'Estilista Senior & Visagista', image: '/cortes_barba/hipster.jpg' },
  { id: 'gaston', name: 'Gastón', role: 'Barbero Tradicional', image: 'https://images.pexels.com/photos/7460149/pexels-photo-7460149.jpeg?auto=compress&cs=tinysrgb&w=900' },
  { id: 'diego', name: 'Diego', role: 'Especialista Urbano & Barba', image: 'https://images.pexels.com/photos/8758985/pexels-photo-8758985.jpeg?auto=compress&cs=tinysrgb&w=900' }
];
