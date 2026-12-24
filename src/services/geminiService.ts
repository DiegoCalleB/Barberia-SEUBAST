export interface ProVerdict {
  headline: string;
  whyFaceShape: string;
  whyStyleAndAge: string;
  whyMaintenance: string;
}

export interface StylistRecommendation {
  styleId: string;
  tag: 'Recomendación Maestra' | 'Alternativa Clásica' | 'Opción Tendencia';
  reason: string;
}

export interface StylistAnalysis {
  faceShape: string;
  hairType: string;
  hairThickness?: string;
  stylingProduct?: string;
  beardDensity?: string;
  estimatedAgeRange?: string;
  barberTechnicalTip?: string;
  proVerdict?: ProVerdict;
  recommendedExtras?: string[];
  recommendations: StylistRecommendation[];
  advice: string;
}

export interface ClientProfileInput {
  ageGroup?: string;
  styleVibe?: string;
  maintenanceLevel?: string;
}

export async function analyzeFace(
  imageBase64: string,
  category: 'hair' | 'beard' | 'both' = 'both',
  profile: ClientProfileInput = {}
): Promise<StylistAnalysis> {
  const response = await fetch('/api/stylist/analyze', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      imageBase64,
      category,
      ageGroup: profile.ageGroup || 'auto',
      styleVibe: profile.styleVibe || 'auto',
      maintenanceLevel: profile.maintenanceLevel || 'medio',
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Error al analizar la imagen.');
  }

  return data as StylistAnalysis;
}

export type GrowthStage = 'fresh' | '2weeks' | '4weeks';

export interface ReferenceStyleAnalysis {
  styleName: string;
  category: 'hair' | 'beard' | 'both';
  summary: string;
  aiPrompt: string;
  recommendedProductId: string;
  barberRecipe: {
    clipperGuard: string;
    scissorWork: string;
    contours: string;
    maintenanceDays: string;
  };
}

export async function analyzeReferenceStyle(
  referenceImageBase64: string
): Promise<ReferenceStyleAnalysis> {
  const response = await fetch('/api/stylist/analyze-reference', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ referenceImageBase64 }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'No se pudo analizar la foto de referencia.');
  }

  return data as ReferenceStyleAnalysis;
}

export async function generateTryOn(
  imageBase64: string,
  styleName: string,
  category: 'hair' | 'beard' | 'both' = 'hair',
  customInstructions: string = '',
  styleInstruction: string = '',
  perspective: 'front' | 'side' | 'back' = 'front',
  aspectRatio: string = '3:4',
  growthStage: GrowthStage = 'fresh',
  referenceImageBase64?: string
): Promise<string> {
  const response = await fetch('/api/stylist/try-on', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      imageBase64,
      styleName,
      category,
      customInstructions,
      styleInstruction,
      perspective,
      aspectRatio,
      growthStage,
      referenceImageBase64,
    }),
  });

  const data = await response.json();
  if (!response.ok || !data.imageUrl) {
    throw new Error(
      data.error ||
        'No se pudo generar la vista previa en este intento. Inténtalo de nuevo con una foto clara.'
    );
  }

  return data.imageUrl;
}
