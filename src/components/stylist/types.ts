// Tipos compartidos del espejo (AIStylist) y sus subcomponentes:
// viven aquí para que MirrorViewport, ControlPanel y
// BarberCardModal hablen el mismo idioma que el orquestador sin
// importarse entre sí.

import type { GrowthStage, ReferenceStyleAnalysis } from '../../services/geminiService';
import type { PRODUCTS } from '../../constants';

// Producto de la carta (elemento de PRODUCTS en constants).
export type Product = (typeof PRODUCTS)[number];

export type StylistCategory = 'hair' | 'beard' | 'both';
export type Perspective = 'front' | 'side' | 'back';
export type ViewMode = 'single' | 'gallery' | 'duel';
export type CompareMode = 'slider' | 'clean';
export type PanelTab = 'catalog' | 'pro' | 'reference';
export type FadeHeight = 'estandar' | 'bajo' | 'medio' | 'alto';
export type FinishType = 'natural' | 'texturizado' | 'pulido';

// Receta técnica ya resuelta para el estilo activo (lo que calculaba
// getActiveBarberRecipe dentro de AIStylist).
export interface BarberRecipeView {
  title: string;
  clipperGuard: string;
  scissorWork: string;
  contours: string;
  maintenanceDays: string;
  recommendedProductIds: string[];
  extrasNames: string[];
}

export interface StylistEstimates {
  price: string;
  duration: number;
}

// Firma exacta del generador de try-on del orquestador.
export type HandleTryOn = (
  styleId?: string,
  overridePerspective?: Perspective,
  forceRegenerate?: boolean,
  explicitImage?: string,
  overrideGrowthStage?: GrowthStage,
  origin?: 'pregen' | 'user',
  overrideReferenceAnalysis?: ReferenceStyleAnalysis | null
) => Promise<void>;
