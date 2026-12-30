export type AgeGroup = 'auto' | '16-25' | '26-39' | '40-54' | '55+';
export type StyleVibe = 'auto' | 'urbano' | 'ejecutivo' | 'clasico' | 'natural';
export type MaintenanceLevel = 'bajo' | 'medio' | 'alto';

export interface BarberRecipe {
  clipperGuard: string;
  scissorWork: string;
  contours: string;
  maintenanceDays: string;
}

export interface BarberExtra {
  id: string;
  name: string;
  shortName: string;
  description: string;
  price: number;
  duration: number;
  affectsVisualPreview: boolean;
  visualPrompt?: string;
}

export interface StyleOption {
  id: string;
  name: string;
  description: string;
  aiPrompt: string;
  duration: number;
  price: number;
  image: string;
  recommendedProductId: string;
  ageGroups: Exclude<AgeGroup, 'auto'>[];
  popularity: string;
  maintenanceLevel: MaintenanceLevel;
  barberRecipe: BarberRecipe;
}

export const AGE_GROUPS: { id: AgeGroup; label: string; shortLabel: string }[] = [
  { id: 'auto', label: 'Detectar (IA)', shortLabel: 'Auto' },
  { id: '16-25', label: '16–25 años', shortLabel: '16–25' },
  { id: '26-39', label: '26–39 años', shortLabel: '26–39' },
  { id: '40-54', label: '40–54 años', shortLabel: '40–54' },
  { id: '55+', label: '55+ años', shortLabel: '55+' }
];

export const STYLE_VIBES: { id: StyleVibe; label: string }[] = [
  { id: 'auto', label: 'Libre' },
  { id: 'urbano', label: 'Urbano' },
  { id: 'ejecutivo', label: 'Ejecutivo' },
  { id: 'clasico', label: 'Clásico' },
  { id: 'natural', label: 'Natural' }
];

export const MAINTENANCE_LEVELS: { id: MaintenanceLevel; label: string; hint: string }[] = [
  { id: 'bajo', label: 'Bajo', hint: '< 2 min/día' },
  { id: 'medio', label: 'Medio', hint: '5 min/día' },
  { id: 'alto', label: 'Alto', hint: 'Peinado pro' }
];

export const BARBER_EXTRAS: BarberExtra[] = [
  {
    id: 'eyebrow-sculpt',
    name: 'Diseño y Perfilado de Cejas',
    shortName: 'Cejas (+5€)',
    description: 'Limpieza de entrecejo y perfilado masculino natural con navaja, pinza o cera.',
    price: 5,
    duration: 10,
    affectsVisualPreview: true,
    visualPrompt: 'Only remove tiny stray hairs at the center bridge between the eyebrows while keeping the natural eyebrow shape, eyes, and facial expression completely identical.'
  },
  {
    id: 'gray-camouflage-hair',
    name: 'Camuflaje de Canas (Cabello)',
    shortName: 'Canas Pelo (+14€)',
    description: 'Matización natural sin efecto raíz para rejuvenecer el cabello en 10 minutos.',
    price: 14,
    duration: 15,
    affectsVisualPreview: true,
    visualPrompt: 'Subtly blend and camouflage gray hairs in the scalp hair to restore a natural, uniform, rejuvenated darker tone without looking artificially dyed.'
  },
  {
    id: 'gray-camouflage-beard',
    name: 'Camuflaje de Canas (Barba)',
    shortName: 'Canas Barba (+12€)',
    description: 'Uniformiza el tono de la barba y aporta mayor densidad visual al instante.',
    price: 12,
    duration: 15,
    affectsVisualPreview: true,
    visualPrompt: 'Subtly blend and darken gray hairs in the beard for a uniform, denser, rejuvenated natural beard tone.'
  },
  {
    id: 'facial-wax',
    name: 'Depilación Nariz, Orejas y Pómulos',
    shortName: 'Cera Facial (+8€)',
    description: 'Depilación indolora con cera negra de alta precisión para un acabado impecable.',
    price: 8,
    duration: 10,
    affectsVisualPreview: false
  },
  {
    id: 'black-mask',
    name: 'Mascarilla Negra + Toalla Caliente',
    shortName: 'Mascarilla Negra (+12€)',
    description: 'Vapor de ozono, mascarilla purificante peel-off para puntos negros e hidratación.',
    price: 12,
    duration: 15,
    affectsVisualPreview: false
  },
  {
    id: 'spa-wash',
    name: 'Lavado Spa con Masaje Craneal',
    shortName: 'Lavado Spa (+6€)',
    description: 'Exfoliación suave del cuero cabelludo, champú premium y tónico refrescante.',
    price: 6,
    duration: 10,
    affectsVisualPreview: false
  }
];

export const SERVICES = [
  {
    id: 'corte-pelo',
    name: 'Corte de Pelo (Clásico o Tendencia)',
    description: 'Asesoramiento de visagismo, corte a tijera o degradado a máquina, lavado relajante y peinado con productos de autor.',
    price: 16.90,
    duration: 35,
    category: 'Cabello',
    featured: true,
    requiresStyle: true
  },
  {
    id: 'rapado-degradado',
    name: 'Buzz Cut / Rapado con Degradado',
    description: 'Rapado estructurado con transición limpia en laterales y perfilado geométrico a trimmer y navaja.',
    price: 12.90,
    duration: 20,
    category: 'Cabello',
    featured: false,
    requiresStyle: true
  },
  {
    id: 'perfilado-barba-maquina',
    name: 'Perfilado de Barba Express',
    description: 'Rebaje uniforme a máquina y definición nítida de pómulos y cuello.',
    price: 9.00,
    duration: 15,
    category: 'Barba',
    featured: false,
    requiresStyle: true
  },
  {
    id: 'ritual-barba-tradicional',
    name: 'Ritual de Barba Tradicional',
    description: 'Esculpido a tijera y máquina, doble toalla caliente con aceites esenciales, perfilado a navaja y bálsamo calmante.',
    price: 14.00,
    duration: 25,
    category: 'Barba',
    featured: true,
    requiresStyle: true
  },
  {
    id: 'afeitado-clasico-navaja',
    name: 'Afeitado Clásico Completo a Navaja',
    description: 'Ritual de afeitado tradicional con brocha de tejón, espuma caliente, doble pasada y toalla fría descongestionante.',
    price: 16.00,
    duration: 30,
    category: 'Barba',
    featured: false
  },
  {
    id: 'diseno-depilacion-cejas',
    name: 'Diseño y Depilación de Cejas',
    description: 'Perfilado masculino natural respetando tu expresión facial, realizado con navaja de precisión, pinza o cera.',
    price: 5.00,
    duration: 10,
    category: 'Cejas y Estética',
    featured: true
  },
  {
    id: 'depilacion-facial-cera',
    name: 'Depilación Facial (Nariz, Orejas y Pómulos)',
    description: 'Eliminación rápida e indolora del vello en fosas nasales, orejas y zona alta de pómulos con cera negra especial piel sensible.',
    price: 8.00,
    duration: 10,
    category: 'Cejas y Estética',
    featured: false
  },
  {
    id: 'mascarilla-negra-vapor',
    name: 'Mascarilla Negra Peel-Off + Toalla Caliente',
    description: 'Limpieza profunda de poros y puntos negros con vapor caliente, mascarilla purificante de carbón activo y crema hidratante.',
    price: 12.00,
    duration: 15,
    category: 'Tratamientos y Color',
    featured: true
  },
  {
    id: 'camuflaje-canas-cabello',
    name: 'Camuflaje de Canas Natural (Cabello)',
    description: 'Coloración demipermanente sin amoniaco que difumina las canas de forma sutil sin crear efecto raíz al crecer.',
    price: 14.00,
    duration: 15,
    category: 'Tratamientos y Color',
    featured: false
  },
  {
    id: 'camuflaje-canas-barba',
    name: 'Camuflaje de Canas para Barba',
    description: 'Tratamiento específico para disimular canas en la barba, igualar el tono y aportar mayor densidad visual.',
    price: 12.00,
    duration: 15,
    category: 'Tratamientos y Color',
    featured: false
  },
  {
    id: 'lavado-spa-masaje',
    name: 'Lavado Spa & Masaje Craneal',
    description: 'Exfoliación suave del cuero cabelludo, lavado aromático y masaje craneal con tónico revitalizante.',
    price: 6.00,
    duration: 10,
    category: 'Tratamientos y Color',
    featured: false
  },
  {
    id: 'corte-arreglo-barba-tradicional',
    name: 'Corte de Pelo + Ritual de Barba Tradicional',
    description: 'Nuestro servicio insignia: corte personalizado según visagismo acompañado de ritual completo de barba con toalla caliente.',
    price: 26.00,
    duration: 50,
    category: 'Cabello y Barba',
    featured: true,
    discount: 'Ahorra un 15%',
    requiresStyle: true
  },
  {
    id: 'corte-arreglo-barba-express',
    name: 'Corte de Pelo + Perfilado Express de Barba',
    description: 'Corte de pelo a medida combinado con un perfilado rápido de barba a máquina.',
    price: 22.90,
    duration: 45,
    category: 'Cabello y Barba',
    featured: false,
    discount: 'Ahorra un 11%',
    requiresStyle: true
  },
  {
    id: 'afeitado-cabeza-arreglo-barba',
    name: 'Afeitado de Cabeza a Navaja + Barba Tradicional',
    description: 'Afeitado apurado de cabeza con toalla caliente y ritual completo de barba.',
    price: 27.00,
    duration: 50,
    category: 'Cabello y Barba',
    featured: false,
    discount: 'Ahorra un 10%'
  },
  {
    id: 'ritual-seubast-vip',
    name: 'Ritual Seubast VIP Completo',
    description: 'Experiencia integral: Corte de pelo + Ritual de Barba Tradicional + Diseño de Cejas + Mascarilla Negra + Lavado Spa con masaje.',
    price: 39.00,
    duration: 75,
    category: 'Packs VIP',
    featured: true,
    discount: 'Ahorra 10€',
    requiresStyle: true
  }
];

export const SAMPLE_PORTRAITS = [
  {
    id: 'sample-classic',
    name: 'Rostro Ovalado',
    subtitle: 'Cabello medio',
    image: 'https://images.pexels.com/photos/3400560/pexels-photo-3400560.jpeg?auto=compress&cs=tinysrgb&w=900'
  },
  {
    id: 'sample-urban',
    name: 'Rostro Angular',
    subtitle: 'Cabello corto',
    image: '/cortes_pelo/corte_taper.jpg'
  },
  {
    id: 'sample-beard',
    name: 'Rostro con Barba',
    subtitle: 'Barba densa',
    image: 'https://images.pexels.com/photos/8758985/pexels-photo-8758985.jpeg?auto=compress&cs=tinysrgb&w=900'
  }
];

export const HAIRCUT_STYLES: StyleOption[] = [
  {
    id: 'taper-fade',
    name: 'Low Taper Fade',
    description: 'El corte #1 hoy en las barberías de Madrid: degradado limpio solo en patillas y nuca, conservando volumen natural sobre la oreja.',
    aiPrompt: 'Apply a clean modern Low Taper Fade haircut. Subtle, smooth fade concentrated only at the temples/sideburns and nape of the neck, keeping fuller natural hair above the ears and textured medium length on top.',
    duration: 40,
    price: 16.90,
    image: '/cortes_pelo/corte_taper.jpg',
    recommendedProductId: 'cera-mate',
    ageGroups: ['16-25', '26-39', '40-54'],
    popularity: '#1 Top Madrid',
    maintenanceLevel: 'medio',
    barberRecipe: {
      clipperGuard: 'Taper #0.5 a #2 solo en patillas y nuca, lateral natural #3–#4',
      scissorWork: '5–6 cm en zona superior texturizada con movimiento natural',
      contours: 'Arco limpio alrededor de la oreja y patilla difuminada',
      maintenanceDays: 'Cada 15–20 días'
    }
  },
  {
    id: 'fade',
    name: 'Low / Mid Fade Clásico',
    description: 'El degradado madrileño por excelencia: transición progresiva y ultra pulcra en laterales y nuca con textura controlada arriba.',
    aiPrompt: 'Apply a crisp modern Low-Mid Fade haircut. Smooth progressive gradient on the sides and back transitioning seamlessly into textured medium-short hair on top.',
    duration: 45,
    price: 16.90,
    image: '/cortes_pelo/corte_degradado.jpg',
    recommendedProductId: 'polvos-volumen',
    ageGroups: ['16-25', '26-39', '40-54'],
    popularity: 'Top Ventas Madrid',
    maintenanceLevel: 'medio',
    barberRecipe: {
      clipperGuard: '#0.5 a #1.5 en laterales con transición media-baja limpia',
      scissorWork: '4–5 cm en zona superior con texturizado point-cut',
      contours: 'Perfilado limpio a navaja en sienes y nuca',
      maintenanceDays: 'Cada 14–18 días'
    }
  },
  {
    id: 'crop',
    name: 'French Crop / César',
    description: 'Superventas en Madrid: flequillo corto despuntado hacia adelante con acabado mate. Ideal para disimular entradas y peinarse en 30 segundos.',
    aiPrompt: 'Apply a modern Textured French Crop (Caesar) haircut. Clean short faded sides with choppy textured top hair styled forward into a neat, short textured fringe across the upper forehead.',
    duration: 35,
    price: 16.90,
    image: '/cortes_pelo/Corte_César.jpg',
    recommendedProductId: 'polvos-volumen',
    ageGroups: ['16-25', '26-39', '40-54'],
    popularity: 'Top Ventas Madrid',
    maintenanceLevel: 'bajo',
    barberRecipe: {
      clipperGuard: '#0.5 a #1.5 con caída suave tras la sien',
      scissorWork: '3–4 cm arriba peinado hacia adelante con tijera de entresacar',
      contours: 'Flequillo corto texturizado y recto a mitad de frente',
      maintenanceDays: 'Cada 15–20 días'
    }
  },
  {
    id: 'drop-fade',
    name: 'Drop Fade + Textura',
    description: 'Degradado con caída curva detrás de la oreja y máxima textura esponjada o rizada arriba. Uno de los más pedidos por jóvenes en Madrid.',
    aiPrompt: 'Apply a modern Drop Fade with curly or spongy textured top hair. The fade curves low behind the ear following the skull shape, paired with high-texture messy/curly volume on top and a clean frontal line-up.',
    duration: 45,
    price: 17.90,
    image: '/cortes_pelo/corte_fade.jpg',
    recommendedProductId: 'polvos-volumen',
    ageGroups: ['16-25', '26-39'],
    popularity: 'Tendencia Madrid',
    maintenanceLevel: 'medio',
    barberRecipe: {
      clipperGuard: 'Drop Fade #0 a #2 cayendo en curva baja hacia el hueso occipital',
      scissorWork: '4–5 cm arriba trabajado con polvos de volumen o difusor',
      contours: 'Frente y sienes perfiladas con trimmer de precisión',
      maintenanceDays: 'Cada 14–16 días'
    }
  },
  {
    id: 'side-part',
    name: 'Ejecutivo / Raya Lateral',
    description: 'El más solicitado en Barrio de Salamanca, Chamberí y AZCA: raya lateral estructurada, laterales pulidos y presencia impecable.',
    aiPrompt: 'Apply an Executive Side Part (Comb Over) gentleman haircut. Clean tapered sides with a neat side parting and smoothly styled medium hair swept neatly to the side with polished structure.',
    duration: 40,
    price: 16.90,
    image: '/cortes_pelo/corte_comb_over.jpg',
    recommendedProductId: 'pomada-fuerte',
    ageGroups: ['26-39', '40-54', '55+'],
    popularity: 'Top Salamanca',
    maintenanceLevel: 'medio',
    barberRecipe: {
      clipperGuard: '#1.5 a #3 en laterales o tijera sobre peine estructurada',
      scissorWork: '6–7 cm arriba direccionado a un lado con volumen controlado',
      contours: 'Raya lateral natural limpia y contorno de oreja definido',
      maintenanceDays: 'Cada 21–25 días'
    }
  },
  {
    id: 'mullet',
    name: 'Modern Mullet / Shaggy',
    description: 'Estrella de la escena urbana madrileña (Malasaña y Centro): patilla despejada, flequillo desfilado con textura y caída larga en la nuca.',
    aiPrompt: 'Apply a Modern Spanish Urban Mullet haircut. Clean tapered temples around the ears while keeping messy textured fringe on top and longer layered hair flowing down the back nape.',
    duration: 45,
    price: 17.90,
    image: 'https://images.pexels.com/photos/17398833/pexels-photo-17398833.jpeg?auto=compress&cs=tinysrgb&w=900',
    recommendedProductId: 'polvos-volumen',
    ageGroups: ['16-25', '26-39'],
    popularity: 'Top Malasaña',
    maintenanceLevel: 'medio',
    barberRecipe: {
      clipperGuard: 'Taper o Burst suave #0.5 a #2 solo alrededor de la oreja',
      scissorWork: 'Desfilado con textura en coronilla, flequillo y nuca larga conectada',
      contours: 'Sienes marcadas respetando volumen y caída trasera',
      maintenanceDays: 'Cada 18–24 días'
    }
  },
  {
    id: 'burst-fade',
    name: 'Burst Fade / Mohicano Corto',
    description: 'Degradado circular alrededor de la oreja manteniendo una cresta ancha texturizada hasta la nuca. Acabado deportivo y marcado, de los más pedidos por jóvenes en Madrid.',
    aiPrompt: 'Apply a modern Burst Fade Faux-Hawk (short wide mohawk) haircut. Semi-circular skin fade curving strictly around the ear, leaving a wide textured strip of short-medium hair running from the front crown down the back of the nape.',
    duration: 45,
    price: 17.90,
    image: '/cortes_pelo/corte_mohicano.jpg',
    recommendedProductId: 'cera-mate',
    ageGroups: ['16-25', '26-39'],
    popularity: 'Tendencia Madrid',
    maintenanceLevel: 'medio',
    barberRecipe: {
      clipperGuard: 'Burst Fade semicircular #0 a #2 concentrado sobre la oreja',
      scissorWork: '3–5 cm en franja central ancha texturizada hasta la nuca baja',
      contours: 'Arco de sien marcado a navaja y nuca en punta o bloque',
      maintenanceDays: 'Cada 14–18 días'
    }
  },
  {
    id: 'classic',
    name: 'Clásico Español a Tijera',
    description: 'El corte Old Money madrileño trabajado 100% a tijera sin rapados. Respeta la caída natural y crece con elegancia durante todo el mes.',
    aiPrompt: 'Apply a timeless Spanish Old Money gentleman scissor-cut hairstyle. No shaved areas, medium-short sides neatly blended with scissors into a balanced, softly layered top with a refined natural finish.',
    duration: 40,
    price: 16.90,
    image: 'https://images.pexels.com/photos/3400560/pexels-photo-3400560.jpeg?auto=compress&cs=tinysrgb&w=900',
    recommendedProductId: 'cera-mate',
    ageGroups: ['26-39', '40-54', '55+'],
    popularity: 'Old Money Madrid',
    maintenanceLevel: 'bajo',
    barberRecipe: {
      clipperGuard: 'Sin máquina (100% tijera sobre peine en laterales y nuca)',
      scissorWork: '5–7 cm arriba conectado en capas suaves según remolino',
      contours: 'Contorno natural en nuca y patilla clásica a media oreja',
      maintenanceDays: 'Cada 25–30 días'
    }
  },
  {
    id: 'quiff',
    name: 'Tupé Texturizado / Quiff',
    description: 'Frontal elevado y desenfadado con acabado mate y laterales degradados. Muy demandado en Madrid para estilizar rostros redondos o cuadrados.',
    aiPrompt: 'Apply a modern Textured Quiff haircut. Short tapered sides with medium-length hair on top lifted upward and slightly back at the front with airy, choppy matte texture.',
    duration: 40,
    price: 16.90,
    image: '/cortes_pelo/corte_spiky.jpg',
    recommendedProductId: 'cera-mate',
    ageGroups: ['16-25', '26-39', '40-54'],
    popularity: 'Top Ventas Madrid',
    maintenanceLevel: 'medio',
    barberRecipe: {
      clipperGuard: '#1 a #2.5 en laterales con transición natural hacia parietal',
      scissorWork: '6–7 cm en frontal decreciendo hacia coronilla con vaciado de puntas',
      contours: 'Patillas afiladas y nuca degradada suave',
      maintenanceDays: 'Cada 18–21 días'
    }
  },
  {
    id: 'buzz',
    name: 'Buzz Cut + Skin Fade',
    description: 'Minimalista, masculino y de mantenimiento cero. Rapado milimétrico arriba con degradado alto en laterales que realza la mandíbula.',
    aiPrompt: 'Apply a crisp Buzz Cut with skin fade. Uniform ultra-short clipped hair (3-4mm) on top seamlessly faded to skin on the sides with a sharp, clean natural hairline.',
    duration: 20,
    price: 12.90,
    image: 'https://images.pexels.com/photos/9522832/pexels-photo-9522832.jpeg?auto=compress&cs=tinysrgb&w=900',
    recommendedProductId: 'aftershave-balm',
    ageGroups: ['16-25', '26-39', '40-54', '55+'],
    popularity: 'Práctico Madrid',
    maintenanceLevel: 'bajo',
    barberRecipe: {
      clipperGuard: '#2 en zona superior con degradado #0 a #1.5 en laterales',
      scissorWork: 'Sin tijera (repaso milimétrico a máquina en remolinos)',
      contours: 'Línea frontal limpia marcada con trimmer de precisión',
      maintenanceDays: 'Cada 10–14 días'
    }
  },
  {
    id: 'textured-fringe',
    name: 'Flequillo Largo en Capas',
    description: 'Cabello medio a tijera con flequillo largo peinado en diagonal. Muy pedido en Madrid por quienes buscan volumen juvenil sin efecto engominado.',
    aiPrompt: 'Apply a Medium-Length Textured Sweeping Fringe haircut. Softly scissor-tapered sides with fuller, layered medium-long hair on top falling forward and diagonally across the forehead with natural movement.',
    duration: 40,
    price: 16.90,
    image: '/cortes_pelo/Corte_flequillo.jpg',
    recommendedProductId: 'cera-mate',
    ageGroups: ['16-25', '26-39'],
    popularity: 'Tendencia Madrid',
    maintenanceLevel: 'medio',
    barberRecipe: {
      clipperGuard: 'Laterales a tijera o peine #3 descargado suavemente',
      scissorWork: '8–10 cm en zona frontal desfilada con caída diagonal',
      contours: 'Patilla natural desfilada y nuca suave a tijera',
      maintenanceDays: 'Cada 25–30 días'
    }
  },
  {
    id: 'pompadour',
    name: 'Pompadour / Tupé Clásico',
    description: 'Volumen clásico de barbería madrileña reinterpretado con degradado lateral limpio. Aporta presencia y estatura visual.',
    aiPrompt: 'Apply a modern Pompadour haircut. Clean medium fade on the sides with generous swept-back frontal volume styled neatly upward and back with a refined semi-matte hold.',
    duration: 45,
    price: 18.90,
    image: 'https://images.pexels.com/photos/7460149/pexels-photo-7460149.jpeg?auto=compress&cs=tinysrgb&w=900',
    recommendedProductId: 'pomada-fuerte',
    ageGroups: ['26-39', '40-54'],
    popularity: 'Clásico Madrid',
    maintenanceLevel: 'alto',
    barberRecipe: {
      clipperGuard: '#1 a #2 en laterales con compresión limpia en parietal',
      scissorWork: '8–10 cm en frontal moldeado con secador hacia atrás',
      contours: 'Nuca en degradado limpio y patilla definida',
      maintenanceDays: 'Cada 18–21 días'
    }
  },
  {
    id: 'slick-back',
    name: 'Undercut / Slick Back',
    description: 'Cabello peinado hacia atrás con laterales limpios. Muy solicitado en Madrid para eventos, bodas y looks ejecutivos con carácter.',
    aiPrompt: 'Apply a refined Undercut Slick Back hairstyle. Clean short sides with longer top hair combed smoothly straight back for a sharp, confident, polished silhouette.',
    duration: 40,
    price: 16.90,
    image: 'https://images.pexels.com/photos/29613314/pexels-photo-29613314.jpeg?auto=compress&cs=tinysrgb&w=900',
    recommendedProductId: 'pomada-fuerte',
    ageGroups: ['26-39', '40-54', '55+'],
    popularity: 'Clásico Madrid',
    maintenanceLevel: 'alto',
    barberRecipe: {
      clipperGuard: '#1 a #2.5 en laterales con desconexión controlada',
      scissorWork: '8–10 cm arriba vaciado internamente para caída plana hacia atrás',
      contours: 'Contorno de oreja despejado y nuca limpia',
      maintenanceDays: 'Cada 20–25 días'
    }
  },
  {
    id: 'flow',
    name: 'Media Melena / Flow Capas',
    description: 'Media melena masculina trabajada en capas largas hacia atrás detrás de las orejas para un movimiento natural y desenfadado.',
    aiPrompt: 'Apply a stylish Medium-Length Layered Flow haircut (bro flow). Natural medium-long hair swept effortlessly back and to the sides around the ears with soft layered texture and movement.',
    duration: 45,
    price: 17.90,
    image: '/cortes_pelo/corte_cabello_largo.jpg',
    recommendedProductId: 'cera-mate',
    ageGroups: ['16-25', '26-39', '40-54'],
    popularity: 'Tendencia Madrid',
    maintenanceLevel: 'medio',
    barberRecipe: {
      clipperGuard: 'Sin máquina (100% tijera y navaja de desfilado)',
      scissorWork: 'Capas largas de 10–14 cm descargando peso en puntas y nuca',
      contours: 'Contorno natural suave detrás de las orejas y cuello',
      maintenanceDays: 'Cada 35–45 días'
    }
  }
];

export const BEARD_STYLES: StyleOption[] = [
  {
    id: 'beard-short',
    name: 'Barba 3 Días «El Madrileño»',
    description: 'La barba #1 en Madrid: sombreado corto de 3 a 5 días (3–4 mm) con líneas de pómulo y cuello perfiladas a navaja para marcar mandíbula.',
    aiPrompt: 'Apply a sharp, neatly groomed 3-day Spanish designer stubble beard. Uniform short facial hair (3-4mm) with crisp razor-lined cheeks and a clean neckline that defines the jawline.',
    duration: 15,
    price: 9.00,
    image: 'https://images.pexels.com/photos/8758985/pexels-photo-8758985.jpeg?auto=compress&cs=tinysrgb&w=900',
    recommendedProductId: 'aftershave-balm',
    ageGroups: ['16-25', '26-39', '40-54', '55+'],
    popularity: '#1 Top Madrid',
    maintenanceLevel: 'bajo',
    barberRecipe: {
      clipperGuard: 'Máquina #1 (3 mm) en mejillas y #1.5 (4.5 mm) en mentón',
      scissorWork: 'Despeje limpio de labio superior con trimmer de precisión',
      contours: 'Línea de cuello 2 dedos sobre la nuez y pómulo natural a navaja',
      maintenanceDays: 'Cada 7–10 días'
    }
  },
  {
    id: 'beard-boxed',
    name: 'Barba Corta Degradada / Boxed',
    description: 'La más pedida en las barberías de Madrid junto al Taper o Fade: patillas en degradado progresivo y mandíbula esculpida con geometría limpia.',
    aiPrompt: 'Apply a clean Short Boxed Italian-style Beard with faded sideburns. Dense, neatly trimmed short beard (8-10mm) with crisp cheek lines, angular jaw contour, and seamless fade into the temples.',
    duration: 25,
    price: 14.00,
    image: '/cortes_pelo/corte_spiky.jpg',
    recommendedProductId: 'aceite-barba',
    ageGroups: ['16-25', '26-39', '40-54'],
    popularity: 'Top Ventas Madrid',
    maintenanceLevel: 'medio',
    barberRecipe: {
      clipperGuard: 'Degradado de patilla #0.5 hacia #3 (9–10 mm) en mandíbula y mentón',
      scissorWork: 'Esculpido a mano alzada con tijera sobre peine para simetría',
      contours: 'Líneas de mejilla y cuello definidas con toalla caliente y navaja',
      maintenanceDays: 'Cada 10–14 días'
    }
  },
  {
    id: 'beard-chevron',
    name: 'Beardstache (Bigote + Sombra)',
    description: 'El look de moda en Malasaña, Chamberí y Salamanca: bigote Chevron denso y protagonista combinado con barba muy corta de 2 días.',
    aiPrompt: 'Apply a stylish modern Beardstache: a full, dense, neatly trimmed Chevron Mustache paired with short 2-day stubble on the jawline and cheeks.',
    duration: 20,
    price: 10.00,
    image: 'https://images.pexels.com/photos/25742761/pexels-photo-25742761.jpeg?auto=compress&cs=tinysrgb&w=900',
    recommendedProductId: 'peine-sandalo',
    ageGroups: ['16-25', '26-39', '40-54'],
    popularity: 'Tendencia Madrid',
    maintenanceLevel: 'medio',
    barberRecipe: {
      clipperGuard: 'Bigote lleno #3–#4 contrastado con sombra #0.5–#1 en mejillas',
      scissorWork: 'Perfilado recto sobre la línea superior del labio',
      contours: 'Limpieza en pómulos y cuello a navaja para destacar el bigote',
      maintenanceDays: 'Cada 7–10 días'
    }
  },
  {
    id: 'beard-corporate',
    name: 'Barba Media / Ejecutiva',
    description: 'La barba clásica del caballero madrileño: llena, tupida (12–18 mm) y pulida a tijera. Proyecta aplomo y elegancia impecable.',
    aiPrompt: 'Apply a well-groomed Medium Corporate Spanish Beard. Full, thick, neatly sculpted beard with structured jawline volume, tidy mustache, and ultra-clean shaved cheeks and neck.',
    duration: 25,
    price: 14.00,
    image: '/cortes_barba/garibaldi.jpg',
    recommendedProductId: 'aceite-barba',
    ageGroups: ['26-39', '40-54', '55+'],
    popularity: 'Top Salamanca',
    maintenanceLevel: 'medio',
    barberRecipe: {
      clipperGuard: 'Degradado suave en patilla con base media de 12–18 mm',
      scissorWork: 'Pulido perimetral a tijera controlando volumen lateral',
      contours: 'Línea de pómulo natural limpia y cuello rasurado con toalla caliente',
      maintenanceDays: 'Cada 14–18 días'
    }
  },
  {
    id: 'beard-vandyke',
    name: 'Van Dyke Moderno / Degradado',
    description: 'Muy solicitada en Madrid para afilar el rostro: bigote y mentón más marcados con las mejillas rebajadas en sombreado suave.',
    aiPrompt: 'Apply a modern Van Dyke beard with faded cheeks. Prominent, neatly shaped mustache and chin beard (#3 length) blended with lighter, shorter tapered stubble (#1) on the cheeks to sharpen the cheekbones.',
    duration: 25,
    price: 14.00,
    image: 'https://images.pexels.com/photos/17589638/pexels-photo-17589638.jpeg?auto=compress&cs=tinysrgb&w=900',
    recommendedProductId: 'aceite-barba',
    ageGroups: ['26-39', '40-54'],
    popularity: 'Tendencia Madrid',
    maintenanceLevel: 'medio',
    barberRecipe: {
      clipperGuard: '#3 en bigote y mentón con degradado #1 en mejillas para afinar rostro',
      scissorWork: 'Definición geométrica en mentón para proyectar la barbilla',
      contours: 'Pómulos altos y línea inferior del cuello apurados a navaja',
      maintenanceDays: 'Cada 10–14 días'
    }
  },
  {
    id: 'beard-clean-shave',
    name: 'Sin Barba / Afeitado Clásico',
    description: 'Ritual tradicional madrileño de afeitado a navaja con doble toalla caliente. Rostro completamente despejado y rejuvenecido.',
    aiPrompt: 'Make the person completely clean-shaven with zero beard, zero stubble, and zero mustache. Smooth, natural healthy skin on cheeks, upper lip, chin, and jawline while keeping the exact same face and hair.',
    duration: 25,
    price: 16.00,
    image: 'https://images.pexels.com/photos/12302334/pexels-photo-12302334.jpeg?auto=compress&cs=tinysrgb&w=900',
    recommendedProductId: 'aftershave-balm',
    ageGroups: ['16-25', '26-39', '40-54', '55+'],
    popularity: 'Clásico Castizo',
    maintenanceLevel: 'bajo',
    barberRecipe: {
      clipperGuard: 'Rasurado total al cero con preparación de doble toalla caliente',
      scissorWork: 'Sin vello facial · hidratación con bálsamo calmante post-afeitado',
      contours: 'Patilla limpia integrada a media oreja',
      maintenanceDays: 'Cada 3–5 días'
    }
  },
  {
    id: 'beard-goatee',
    name: 'Perilla / Candado Ejecutivo',
    description: 'Enmarca el mentón y el bigote dejando las mejillas despejadas. Muy pedida en Madrid por hombres de 35 a 60+ años para estilizar el rostro.',
    aiPrompt: 'Apply a modern Goatee beard style. Neatly trimmed beard focused around the chin and connected cleanly to the mustache, with cheeks and side jawline completely clean-shaven.',
    duration: 20,
    price: 10.00,
    image: 'https://images.pexels.com/photos/7389375/pexels-photo-7389375.jpeg?auto=compress&cs=tinysrgb&w=900',
    recommendedProductId: 'aftershave-balm',
    ageGroups: ['26-39', '40-54', '55+'],
    popularity: 'Clásico Madrid',
    maintenanceLevel: 'medio',
    barberRecipe: {
      clipperGuard: '#2 a #3 en el candado central de bigote y mentón',
      scissorWork: 'Perfilado simétrico de unión en comisuras',
      contours: 'Mejillas y laterales completamente rasurados con toalla caliente',
      maintenanceDays: 'Cada 10–14 días'
    }
  },
  {
    id: 'beard-balbo',
    name: 'Barba Ancla / Balbo',
    description: 'Sin patillas y con bigote independiente. La favorita de los barberos en Madrid cuando hay poca densidad en las mejillas.',
    aiPrompt: 'Apply a sophisticated Balbo Anchor beard style. Clean-shaven cheeks and no sideburns, featuring a trimmed floating mustache disconnected from a sculpted anchor-shaped chin and lower jaw beard.',
    duration: 25,
    price: 14.00,
    image: 'https://images.pexels.com/photos/13604890/pexels-photo-13604890.jpeg?auto=compress&cs=tinysrgb&w=900',
    recommendedProductId: 'peine-sandalo',
    ageGroups: ['26-39', '40-54'],
    popularity: 'Solución Densidad',
    maintenanceLevel: 'alto',
    barberRecipe: {
      clipperGuard: '#2 en arco inferior de mandíbula y #3 en mosca y mentón',
      scissorWork: 'Bigote independiente peinado y desconectado 5 mm de la barba',
      contours: 'Patillas y mejillas rasuradas limpiamente a navaja',
      maintenanceDays: 'Cada 10–12 días'
    }
  },
  {
    id: 'beard-viking',
    name: 'Barba Larga / Esculpida',
    description: 'Máxima presencia y densidad, moldeada en estructura cuadrada a tijera y secador con degradado limpio en las patillas.',
    aiPrompt: 'Apply a well-sculpted Long Full Beard. Thick, long masculine beard extending below the chin, neatly shaped along the sides, combed smoothly with crisp cheek lines.',
    duration: 35,
    price: 16.00,
    image: '/cortes_barba/hipster.jpg',
    recommendedProductId: 'cepillo-barba-viking',
    ageGroups: ['26-39', '40-54'],
    popularity: 'Autor Madrid',
    maintenanceLevel: 'alto',
    barberRecipe: {
      clipperGuard: 'Transición suave en patilla (#1.5 a libre caída)',
      scissorWork: 'Estructura cuadrada a tijera manteniendo volumen compacto en mentón',
      contours: 'Limpieza alta en pómulo con aceite térmico y toalla caliente',
      maintenanceDays: 'Cada 18–24 días'
    }
  }
];

export const COMBINED_STYLES = [
  {
    id: 'look-urban-taper',
    name: 'Look «El Madrileño» / Low Taper & Barba 3 Días',
    description: 'El combo #1 más pedido hoy en Madrid: Low Taper Fade limpio con barba de 3 días perfilada a navaja.',
    duration: 50,
    price: 22.90,
    image: '/cortes_pelo/corte_taper.jpg',
    hairId: 'taper-fade',
    beardId: 'beard-short'
  },
  {
    id: 'look-executive',
    name: 'Look Salamanca / Ejecutivo Raya Lateral & Boxed',
    description: 'Raya lateral pulida combinada con barba corta degradada de alta precisión.',
    duration: 55,
    price: 26.00,
    image: '/cortes_pelo/corte_comb_over.jpg',
    hairId: 'side-part',
    beardId: 'beard-boxed'
  },
  {
    id: 'look-malasana-crop',
    name: 'Look Chamberí-Malasaña / French Crop & Beardstache',
    description: 'French Crop texturizado con bigote Chevron protagonista y sombreado de 2 días.',
    duration: 50,
    price: 24.90,
    image: '/cortes_pelo/Corte_César.jpg',
    hairId: 'crop',
    beardId: 'beard-chevron'
  },
  {
    id: 'look-classic-clean',
    name: 'Look Old Money Madrid / Tijera Clásica & Afeitado',
    description: 'Corte clásico español 100% a tijera y afeitado completo tradicional a toalla caliente.',
    duration: 60,
    price: 27.00,
    image: 'https://images.pexels.com/photos/3400560/pexels-photo-3400560.jpeg?auto=compress&cs=tinysrgb&w=900',
    hairId: 'classic',
    beardId: 'beard-clean-shave'
  }
];

export const PRODUCTS = [
  {
    id: 'aceite-barba',
    name: 'Aceite para Barba Cítrico (Men Matter)',
    description: 'Aceite para barba con infusión cítrica. 30ml de cuidado premium para mantener el vello facial hidratado y con un aroma fresco.',
    price: 42,
    image: 'https://images.pexels.com/photos/3809176/pexels-photo-3809176.jpeg?auto=compress&cs=tinysrgb&w=900',
    category: 'Barba'
  },
  {
    id: 'cepillo-barba-viking',
    name: 'Cepillo para Barba de Jabalí (Striking Viking)',
    description: 'Cepillo de madera 100% natural con cerdas de jabalí negro. Ideal para distribuir aceites y desenredar la barba.',
    price: 25,
    image: '/boutique/striking-viking-brush.jpg',
    category: 'Accesorios'
  },
  {
    id: 'cera-mate',
    name: 'Cera de Fijación Mate (The Pure)',
    description: 'Cera de acabado mate puro. Proporciona una fijación excelente sin dejar brillos indeseados en el cabello.',
    price: 38,
    image: '/boutique/pure-matte-wax.jpg',
    category: 'Pelo'
  },
  {
    id: 'polvos-volumen',
    name: 'Polvos Voluminizadores (Beardburys)',
    description: 'Polvos de volumen para el cabello con aplicador preciso. Aporta textura y cuerpo al instante con aspecto natural y mate.',
    price: 28,
    image: '/boutique/beardburys-hover.jpg',
    category: 'Pelo'
  },
  {
    id: 'aftershave-balm',
    name: 'Bálsamo Aftershave Calmante (Tahe)',
    description: 'Bálsamo aftershave calmante e hidratante con Bisabolol, Alantoína y Ginseng Indio. Protege la piel irritada.',
    price: 35,
    image: '/boutique/tahe-aftershave.jpg',
    category: 'Barba'
  },
  {
    id: 'shampoo-barba',
    name: 'Champú para Barba Refrescante (Proraso)',
    description: 'Champú para barba refrescante formulado para limpiezas profundas respetando el vello facial.',
    price: 32,
    image: '/boutique/proraso-wash.jpg',
    category: 'Barba'
  },
  {
    id: 'pomada-fuerte',
    name: 'Pomada Clásica Fijación Fuerte (Doctor Barber)',
    description: 'Pomada clásica original de bajo brillo. Fijación de alta calidad estilo barbershop desde 1948.',
    price: 40,
    image: '/boutique/doctor-barber-pomade.jpg',
    category: 'Pelo'
  },
  {
    id: 'peine-sandalo',
    name: 'Peine Pequeño de Sándalo (ZilberHaar)',
    description: 'Cuidado artesanal: peine especializado para desenredar y dar forma a barbas y bigotes con la máxima delicadeza.',
    price: 25,
    image: '/boutique/peine_de_sandalo.jpg',
    category: 'Accesorios'
  }
];

export const SUBSCRIPTIONS = [
  {
    id: 'essential-look',
    name: 'Essential Look',
    price: 24.90,
    period: 'mes',
    features: [
      '1 Corte de pelo al mes (incluye lavado)',
      'Diseño y perfilado de cejas (cortesía)',
      '10% de descuento en productos de fijación y barba'
    ],
    target: 'El cliente estándar que se corta el pelo una vez al mes.',
    highlight: false
  },
  {
    id: 'executive-grooming',
    name: 'Executive Grooming',
    price: 39.90,
    period: 'mes',
    features: [
      'Cortes de pelo ilimitados (Máx. 1/semana)',
      '1 Ritual de barba tradicional al mes',
      'Lavado spa con masaje craneal en cada visita',
      '15% de descuento en todos los productos'
    ],
    target: 'El hombre que cuida su imagen semanalmente y lleva barba.',
    highlight: true
  },
  {
    id: 'total-prestige',
    name: 'Total Prestige',
    price: 54.90,
    period: 'mes',
    features: [
      'Corte de pelo y lavado spa ilimitados',
      'Ritual de barba ilimitado',
      '1 Camuflaje de canas o Mascarilla Negra al mes',
      'Diseño de cejas y cera facial en cada visita',
      '20% de descuento en productos'
    ],
    target: 'El perfil VIP que quiere olvidarse de la cartera y estar siempre impecable.',
    highlight: false
  }
];
