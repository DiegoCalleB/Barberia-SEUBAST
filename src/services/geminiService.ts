import { recordTiming } from '../lib/tryonCache';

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

// --- Errores humanos -------------------------------------------------------
// La API puede fallar devolviendo algo que NO es JSON (un 404 de la
// plataforma, una página de error…): parsear eso a ciegas enseñaba al
// usuario el error técnico crudo («Unexpected token 'T', "The page c"...»)
// cuando el despliegue de Vercel no tenía funciones de API. Regla: jamás
// se muestra al usuario un mensaje técnico; si la respuesta no es JSON
// válido o es un 5xx, se lanza el mensaje amable de cada operación. Los
// errores 4xx de la API ya vienen redactados en español para el usuario
// (validación, foto demasiado grande, rate limit, seguridad del modelo)
// y esos sí se muestran tal cual.

async function readJsonSafely(response: Response): Promise<any | null> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function apiErrorMessage(data: any, status: number, fallback: string): string {
  if (status < 500 && data && typeof data.error === 'string' && data.error) {
    return data.error;
  }
  return fallback;
}

async function postJson(url: string, payload: unknown): Promise<{ response: Response; data: any }> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafely(response);
  return { response, data };
}

export async function analyzeFace(
  imageBase64: string,
  category: 'hair' | 'beard' | 'both' = 'both',
  profile: ClientProfileInput = {}
): Promise<StylistAnalysis> {
  const fallback = 'No se ha podido analizar la foto. Inténtalo de nuevo en unos segundos.';
  const startedAt = performance.now();
  let response: Response;
  let data: any;
  try {
    ({ response, data } = await postJson('/api/stylist/analyze', {
      imageBase64,
      category,
      ageGroup: profile.ageGroup || 'auto',
      styleVibe: profile.styleVibe || 'auto',
      maintenanceLevel: profile.maintenanceLevel || 'medio',
    }));
  } catch {
    throw new Error(fallback);
  }

  if (!response.ok || !data) {
    throw new Error(apiErrorMessage(data, response.status, fallback));
  }

  recordTiming('analyze', performance.now() - startedAt, 'network');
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
  const fallback = 'No se ha podido analizar la foto de referencia. Inténtalo de nuevo en unos segundos.';
  const startedAt = performance.now();
  let response: Response;
  let data: any;
  try {
    ({ response, data } = await postJson('/api/stylist/analyze-reference', {
      referenceImageBase64,
    }));
  } catch {
    throw new Error(fallback);
  }

  if (!response.ok || !data) {
    throw new Error(apiErrorMessage(data, response.status, fallback));
  }

  recordTiming('analyze-reference', performance.now() - startedAt, 'network');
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
  const fallback = 'No se ha podido generar la vista previa. Inténtalo de nuevo en unos segundos.';
  const startedAt = performance.now();
  let response: Response;
  let data: any;
  try {
    ({ response, data } = await postJson('/api/stylist/try-on', {
      imageBase64,
      styleName,
      category,
      customInstructions,
      styleInstruction,
      perspective,
      aspectRatio,
      growthStage,
      referenceImageBase64,
    }));
  } catch {
    throw new Error(fallback);
  }

  if (!response.ok || !data || !data.imageUrl) {
    throw new Error(apiErrorMessage(data, response.status, fallback));
  }

  recordTiming('try-on', performance.now() - startedAt, 'network');
  return data.imageUrl;
}
