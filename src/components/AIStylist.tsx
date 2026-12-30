import React, { useState, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Heart, RotateCcw } from 'lucide-react';
import {
  analyzeFace,
  generateTryOn,
  analyzeReferenceStyle,
  StylistAnalysis,
  ReferenceStyleAnalysis,
  GrowthStage
} from '../services/geminiService';
import {
  PRODUCTS,
  BARBER_EXTRAS,
  AgeGroup,
  StyleVibe,
  MaintenanceLevel
} from '../constants';
import { downloadLookImage, lookShareSupported, shareLookImage } from '../lib/shareLook';
import { buildTryOnKey, requestTryOn, recordTiming } from '../lib/tryonCache';
import type { TryOnKeyParams } from '../lib/tryonCache';
import { compressDataUrlForFirestore } from '../lib/imageData';
import { shareComparisonCard } from '../lib/shareCard';
import { signInWithGoogle, createSavedLook } from '../lib/savedLooks';
import { useBrandStore } from '../lib/brandStore';
import { resolveBrandCatalog } from '../lib/catalog';
import { applyCatalogOverrides } from '../lib/catalogOverrides';
import { useCatalogOverrides } from '../lib/useCatalogOverrides';
import { findBrandSlugForConfig } from '../lib/brands';
import { recordTryOn } from '../lib/tryonStats';
import { catalogEntries, resolveStyleDeepLink } from '../lib/stylePages';
import type { InstantDemoPresetId, B2BTabId } from './B2BDemoModal';
import { MirrorViewport } from './stylist/MirrorViewport';
import { ControlPanel } from './stylist/ControlPanel';
import { SavedLooksPanel } from './stylist/SavedLooksPanel';
import { BarberCardModal } from './stylist/BarberCardModal';
import { useMirrorCamera } from './stylist/useMirrorCamera';
import { useSavedLooks } from './stylist/useSavedLooks';

// AIStylist es el orquestador del espejo: concentra el estado del
// flujo (foto, selección, generaciones, receta) y los handlers, y
// delega la presentación en los subcomponentes de ./stylist/
// (MirrorViewport, ControlPanel, SavedLooksPanel, BarberCardModal),
// la cámara en useMirrorCamera y los looks guardados en
// useSavedLooks. Firebase solo se descarga cuando el flujo de
// guardados o de login lo necesita (ver src/lib/savedLooks.ts).

export function AIStylist({
  onBookStyle,
  onOpenB2BDemo,
  instantDemoRequest
}: {
  onBookStyle: (id: string, extraIds?: string[]) => void;
  onOpenB2BDemo?: (tab?: B2BTabId) => void;
  instantDemoRequest?: { id: InstantDemoPresetId; nonce: number } | null;
}) {
  const brand = useBrandStore();
  // Validación del barbero (Fase 9, punto 1b): los overrides viven en
  // localStorage y el hook los lee UNA vez por marca (referencia
  // estable); el catálogo solo se recalcula cuando cambia el catálogo
  // de la marca o esos overrides, nunca por render.
  const brandSlug = brand.brandSlug ?? findBrandSlugForConfig(brand);
  const catalogOverrides = useCatalogOverrides(brandSlug);
  // Catálogo de la marca activa (Fase 8): a partir de aquí, HAIRCUT_STYLES
  // y BEARD_STYLES en este componente son las listas YA filtradas por el
  // catálogo de la barbería (con sus estilos propios fusionados) y con la
  // validación del barbero aplicada (un estilo apagado no se ofrece y el
  // precio/duración corregidos son los que se ven). Sin catálogo definido
  // en la marca, son la biblioteca completa de siempre.
  const { haircuts: HAIRCUT_STYLES, beards: BEARD_STYLES, combined: COMBINED_STYLES } = useMemo(
    () => applyCatalogOverrides(resolveBrandCatalog(brand), catalogOverrides),
    [brand.catalog, catalogOverrides]
  );
  const [category, setCategory] = useState<'hair' | 'beard' | 'both'>('both');
  const [image, setImage] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<StylistAnalysis | null>(null);
  const [showTryOn, setShowTryOn] = useState(false);
  const [selectedOverlay, setSelectedOverlay] = useState<string | null>(null);
  const [generatedLooks, setGeneratedLooks] = useState<Record<string, string>>({});
  const [generatedLooksSide, setGeneratedLooksSide] = useState<Record<string, string>>({});
  const [generatedLooksBack, setGeneratedLooksBack] = useState<Record<string, string>>({});
  const [generatedLooks2Weeks, setGeneratedLooks2Weeks] = useState<Record<string, string>>({});
  const [generatedLooks4Weeks, setGeneratedLooks4Weeks] = useState<Record<string, string>>({});
  const [growthStage, setGrowthStage] = useState<GrowthStage>('fresh');
  const [isGeneratingTryOn, setIsGeneratingTryOn] = useState(false);
  const [generatingStyleId, setGeneratingStyleId] = useState<string | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [perspective, setPerspective] = useState<'front' | 'side' | 'back'>('front');
  const [viewMode, setViewMode] = useState<'single' | 'gallery' | 'duel'>('single');
  const [duelPair, setDuelPair] = useState<[string, string]>(['', '']);
  const [generationError, setGenerationError] = useState<string | null>(null);

  // Comparador antes/después: modo 'slider' (cortina del componente
  // BeforeAfter) o 'clean' (solo la imagen generada, sin cortina).
  const [compareMode, setCompareMode] = useState<'slider' | 'clean'>('slider');

  // Pasada de velocidad del try-on (ver src/lib/tryonCache.ts):
  // - photoEpochRef: se incrementa cada vez que cambia la foto o se
  //   reinicia el flujo. Una generación que termina con una época distinta
  //   a la de su arranque NO toca el estado: su resultado queda en la
  //   caché (con su clave, atada a la foto vieja) pero no se muestra.
  // - tryOnSeqRef: secuencia de generaciones; solo la última lanzada
  //   puede mover el espejo (overlay, spinner, errores). Las demás
  //   guardan su resultado en su diccionario y en la caché, sin estorbar.
  // - lookSlotKeysRef: clave de try-on con la que se generó cada hueco
  //   (diccionario|styleId). Si el cliente cambia los modificadores
  //   (degradado, acabado, extras, instrucciones), la clave cambia y el
  //   hueco se regenera en vez de enseñar la imagen del ajuste anterior.
  // - autoTryOnTimerRef: arranque diferido (600 ms) al seleccionar un
  //   estilo del catálogo, para no quemar una llamada por cada toque
  //   intermedio pelo→barba.
  const photoEpochRef = useRef<number>(0);
  const tryOnSeqRef = useRef<number>(0);
  // «Lo más probado» (Fase 9, punto 1c): claves de generación ya
  // contadas en esta sesión. La deduplicación de la PR #7 hace que
  // varias llamadas a handleTryOn puedan esperar a la MISMA promesa;
  // sin este guardado, una sola generación sumaría varias veces en el
  // contador del barbero. Una generación (su clave) cuenta una vez.
  const countedTryOnKeysRef = useRef<Set<string>>(new Set());
  const lookSlotKeysRef = useRef<Record<string, string>>({});
  const autoTryOnTimerRef = useRef<number | null>(null);

  const invalidatePhotoFlow = () => {
    photoEpochRef.current += 1;
    lookSlotKeysRef.current = {};
    if (autoTryOnTimerRef.current !== null) {
      window.clearTimeout(autoTryOnTimerRef.current);
      autoTryOnTimerRef.current = null;
    }
  };

  // Foto aceptada (capturada desde la cámara o subida): es el mismo
  // reinicio de flujo que hacían la captura y la subida cuando el
  // código de cámara vivía en este archivo.
  const handlePhotoAccepted = (dataUrl: string) => {
    invalidatePhotoFlow();
    setImage(dataUrl);
    setShowTryOn(false);
    setSelectedOverlay(null);
    setGeneratedLooks({});
    setGeneratedLooksSide({});
    setGeneratedLooksBack({});
    setAnalysis(null);
  };

  // Cámara del espejo: stream, captura y subida de foto normalizada.
  const {
    isCameraOpen,
    cameraStreamActive,
    videoRef,
    canvasRef,
    cameraFallbackInputRef,
    startCamera,
    stopCamera,
    capturePhoto,
    capturePhotoFromVideo,
    handleFileUpload
  } = useMirrorCamera(handlePhotoAccepted, () => setGenerationError(null));

  // Client Profile for Pro Recommendation & Catalog Filtering
  const [ageGroup, setAgeGroup] = useState<AgeGroup>('auto');
  const [styleVibe, setStyleVibe] = useState<StyleVibe>('auto');
  const [maintenanceLevel, setMaintenanceLevel] = useState<MaintenanceLevel>('medio');
  const [filterByAge, setFilterByAge] = useState<boolean>(false);

  // Custom Reference Photo ("Trae tu foto de referencia")
  const [referenceImage, setReferenceImage] = useState<string | null>(null);
  const [referenceAnalysis, setReferenceAnalysis] = useState<ReferenceStyleAnalysis | null>(null);
  const [isAnalyzingReference, setIsAnalyzingReference] = useState<boolean>(false);
  const [useCustomReference, setUseCustomReference] = useState<boolean>(false);
  const referenceInputRef = useRef<HTMLInputElement>(null);

  // Clean Right-Panel Mode Tabs & Collapsible Advanced Options
  const [activePanelTab, setActivePanelTab] = useState<'catalog' | 'pro' | 'reference'>('catalog');
  const [showExtrasPanel, setShowExtrasPanel] = useState<boolean>(false);
  const [isGeneratingShareCard, setIsGeneratingShareCard] = useState<boolean>(false);

  // Compartir el look suelto con la Web Share API: el botón solo existe
  // si el navegador puede compartir archivos (si no, ni se pinta).
  const [canShareLook, setCanShareLook] = useState<boolean>(false);
  const [isSharingLook, setIsSharingLook] = useState<boolean>(false);
  useEffect(() => {
    setCanShareLook(lookShareSupported());
  }, []);

  // Custom selection, Quick Barber Modifiers & Extras state
  const [selectedHairId, setSelectedHairId] = useState<string>(HAIRCUT_STYLES[0].id);
  const [selectedBeardId, setSelectedBeardId] = useState<string>(BEARD_STYLES[0].id);
  const [fadeHeight, setFadeHeight] = useState<'estandar' | 'bajo' | 'medio' | 'alto'>('estandar');
  const [finishType, setFinishType] = useState<'natural' | 'texturizado' | 'pulido'>('natural');
  const [selectedExtraIds, setSelectedExtraIds] = useState<string[]>([]);
  const [customInstructions, setCustomInstructions] = useState<string>('');

  // Barber Full-Screen Card Modal
  const [showBarberCardModal, setShowBarberCardModal] = useState(false);

  const activeModifiersCount =
    selectedExtraIds.length +
    (fadeHeight !== 'estandar' ? 1 : 0) +
    (finishType !== 'natural' ? 1 : 0) +
    (customInstructions.trim() ? 1 : 0);

  const toggleExtra = (extraId: string) => {
    setSelectedExtraIds(prev =>
      prev.includes(extraId) ? prev.filter(id => id !== extraId) : [...prev, extraId]
    );
  };

  const activeExtras = BARBER_EXTRAS.filter(extra => selectedExtraIds.includes(extra.id));

  const visibleHaircuts =
    filterByAge && ageGroup !== 'auto'
      ? HAIRCUT_STYLES.filter(style => style.ageGroups.includes(ageGroup))
      : HAIRCUT_STYLES;

  const visibleBeards =
    filterByAge && ageGroup !== 'auto'
      ? BEARD_STYLES.filter(style => style.ageGroups.includes(ageGroup))
      : BEARD_STYLES;

  // Si la marca activa cambia (p. ej. al abrir /b/<slug> o un preset) y el
  // estilo seleccionado ya no está en su catálogo, se selecciona el primero
  // disponible de ese catálogo en vez de quedarse con uno que no se ofrece.
  useEffect(() => {
    if (HAIRCUT_STYLES.length > 0 && !HAIRCUT_STYLES.some(s => s.id === selectedHairId)) {
      setSelectedHairId(HAIRCUT_STYLES[0].id);
    }
    if (BEARD_STYLES.length > 0 && !BEARD_STYLES.some(s => s.id === selectedBeardId)) {
      setSelectedBeardId(BEARD_STYLES[0].id);
    }
  }, [HAIRCUT_STYLES, BEARD_STYLES, selectedHairId, selectedBeardId]);

  // Deep link ?estilo=<id> (llega desde las fichas públicas de estilos):
  // si el estilo está en el catálogo de esta marca, queda preseleccionado
  // al montar; un combinado preselecciona su pelo y su barba. Si el
  // estilo no está en este catálogo o no viene el parámetro, el flujo es
  // el de siempre. Se reintenta cuando cambia el catálogo porque la
  // hidratación de la marca desde la URL puede llegar un instante
  // después del primer render; una vez aplicado, no se repite.
  const deepLinkAppliedRef = useRef(false);
  useEffect(() => {
    if (deepLinkAppliedRef.current) return;
    const styleId = new URLSearchParams(window.location.search).get('estilo');
    if (!styleId) {
      deepLinkAppliedRef.current = true;
      return;
    }
    const selection = resolveStyleDeepLink(
      catalogEntries({ haircuts: HAIRCUT_STYLES, beards: BEARD_STYLES, combined: COMBINED_STYLES }),
      styleId
    );
    if (!selection) return;
    if (selection.hairId) setSelectedHairId(selection.hairId);
    if (selection.beardId) setSelectedBeardId(selection.beardId);
    setCategory(selection.category);
    deepLinkAppliedRef.current = true;
  }, [HAIRCUT_STYLES, BEARD_STYLES, COMBINED_STYLES]);

  // Auth & Saved Looks States (sesión y nube con Firebase perezoso)
  const {
    user,
    savedLooks,
    setSavedLooks,
    isSavingLook,
    setIsSavingLook,
    isLoadingSaved,
    showSavedTab,
    setShowSavedTab,
    compareLookId,
    setCompareLookId,
    handleDeleteLook
  } = useSavedLooks();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeStyleKey =
    useCustomReference && referenceAnalysis
      ? 'custom-reference'
      : category === 'both'
        ? `${selectedHairId}+${selectedBeardId}`
        : category === 'hair'
          ? selectedHairId
          : selectedBeardId;

  const getStyleName = (id: string) => {
    if (id === 'custom-reference') {
      return referenceAnalysis?.styleName || 'Estilo de Foto de Referencia';
    }
    const hairStyle = HAIRCUT_STYLES.find(s => s.id === id);
    if (hairStyle) return hairStyle.name;
    const beardStyle = BEARD_STYLES.find(s => s.id === id);
    if (beardStyle) return beardStyle.name;
    if (id.includes('+')) {
      const [hairId, beardId] = id.split('+');
      const hair = HAIRCUT_STYLES.find(s => s.id === hairId);
      const beard = BEARD_STYLES.find(s => s.id === beardId);
      return `${hair?.name || 'Cabello'} & ${beard?.name || 'Barba'}`;
    }
    return "Estilo Personalizado";
  };

  const getActiveBarberRecipe = (styleKey: string) => {
    const fadeLabel =
      fadeHeight === 'bajo' ? ' (Degradado Bajo / Low Fade)' :
      fadeHeight === 'medio' ? ' (Degradado Medio / Mid Fade)' :
      fadeHeight === 'alto' ? ' (Degradado Alto / High Fade)' : '';

    const finishLabel =
      finishType === 'texturizado' ? ' · Acabado Mate Texturizado' :
      finishType === 'pulido' ? ' · Acabado Pulido con Brillo Sutil' : '';

    const extrasNames = activeExtras.map(e => e.name);
    const extrasSuffix = extrasNames.length > 0 ? ` · Extras: ${extrasNames.join(', ')}` : '';

    if (styleKey === 'custom-reference' && referenceAnalysis) {
      return {
        title: `${referenceAnalysis.styleName} (Foto de Referencia)`,
        clipperGuard: `${referenceAnalysis.barberRecipe.clipperGuard}${fadeLabel}`,
        scissorWork: `${referenceAnalysis.barberRecipe.scissorWork}${finishLabel}`,
        contours: `${referenceAnalysis.barberRecipe.contours}${extrasSuffix}`,
        maintenanceDays: referenceAnalysis.barberRecipe.maintenanceDays,
        recommendedProductIds: [referenceAnalysis.recommendedProductId || 'cera-mate'],
        extrasNames
      };
    }

    let hairObj = HAIRCUT_STYLES.find(s => s.id === selectedHairId);
    let beardObj = BEARD_STYLES.find(s => s.id === selectedBeardId);

    if (styleKey.includes('+')) {
      const [hId, bId] = styleKey.split('+');
      hairObj = HAIRCUT_STYLES.find(s => s.id === hId) || hairObj;
      beardObj = BEARD_STYLES.find(s => s.id === bId) || beardObj;
    } else if (category === 'hair') {
      hairObj = HAIRCUT_STYLES.find(s => s.id === styleKey) || hairObj;
    } else if (category === 'beard') {
      beardObj = BEARD_STYLES.find(s => s.id === styleKey) || beardObj;
    }

    if (category === 'both' && hairObj && beardObj) {
      return {
        title: `${hairObj.name} + ${beardObj.name}`,
        clipperGuard: `Pelo: ${hairObj.barberRecipe.clipperGuard}${fadeLabel} | Barba: ${beardObj.barberRecipe.clipperGuard}`,
        scissorWork: `${hairObj.barberRecipe.scissorWork}${finishLabel}`,
        contours: `${hairObj.barberRecipe.contours} · ${beardObj.barberRecipe.contours}${extrasSuffix}`,
        maintenanceDays: hairObj.barberRecipe.maintenanceDays,
        recommendedProductIds: [hairObj.recommendedProductId, beardObj.recommendedProductId],
        extrasNames
      };
    }

    if (category === 'beard' && beardObj) {
      return {
        title: beardObj.name,
        clipperGuard: `${beardObj.barberRecipe.clipperGuard}${fadeLabel}`,
        scissorWork: `${beardObj.barberRecipe.scissorWork}${finishLabel}`,
        contours: `${beardObj.barberRecipe.contours}${extrasSuffix}`,
        maintenanceDays: beardObj.barberRecipe.maintenanceDays,
        recommendedProductIds: [beardObj.recommendedProductId],
        extrasNames
      };
    }

    const targetHair = hairObj || HAIRCUT_STYLES[0];
    return {
      title: targetHair.name,
      clipperGuard: `${targetHair.barberRecipe.clipperGuard}${fadeLabel}`,
      scissorWork: `${targetHair.barberRecipe.scissorWork}${finishLabel}`,
      contours: `${targetHair.barberRecipe.contours}${extrasSuffix}`,
      maintenanceDays: targetHair.barberRecipe.maintenanceDays,
      recommendedProductIds: [targetHair.recommendedProductId],
      extrasNames
    };
  };

  const currentStyleForRecipe = selectedOverlay || activeStyleKey;
  const activeRecipe = getActiveBarberRecipe(currentStyleForRecipe);

  const recommendedProducts = PRODUCTS.filter(p =>
    activeRecipe.recommendedProductIds.includes(p.id)
  );

  const buildModifierInstructions = () => {
    const parts: string[] = [];
    if (fadeHeight === 'bajo') parts.push('Apply a subtle Low Fade (degradado bajo cerca de la oreja).');
    if (fadeHeight === 'medio') parts.push('Apply a balanced Mid Fade (degradado a media altura).');
    if (fadeHeight === 'alto') parts.push('Apply a clean High Tapered Fade on the sides.');
    if (finishType === 'texturizado') parts.push('Give the hair a matte, choppy, highly textured finish with natural movement.');
    if (finishType === 'pulido') parts.push('Give the hair and beard a neat, classic, cleanly combed and polished finish.');
    activeExtras.forEach(extra => {
      if (extra.affectsVisualPreview && extra.visualPrompt) {
        parts.push(extra.visualPrompt);
      }
    });
    if (customInstructions.trim()) parts.push(customInstructions.trim());
    return parts.join(' ');
  };

  const getCurrentGeneratedImage = () => {
    if (!selectedOverlay) return null;
    if (perspective === 'side') return generatedLooksSide[selectedOverlay] || null;
    if (perspective === 'back') return generatedLooksBack[selectedOverlay] || null;
    if (growthStage === '2weeks') return generatedLooks2Weeks[selectedOverlay] || null;
    if (growthStage === '4weeks') return generatedLooks4Weeks[selectedOverlay] || null;
    return generatedLooks[selectedOverlay] || null;
  };

  const activeGeneratedImage = getCurrentGeneratedImage();

  const handleDownloadLook = () => {
    const imgToDownload = activeGeneratedImage || image;
    if (!imgToDownload) return;
    // Descarga local como JPEG con nombre look-<estilo>.jpg (lib/shareLook).
    // Si la conversión fallara, respaldo con el enlace directo de siempre.
    void downloadLookImage(imgToDownload, getStyleName(currentStyleForRecipe)).catch(() => {
      const link = document.createElement('a');
      link.href = imgToDownload;
      link.download = `look-${currentStyleForRecipe || 'personalizado'}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    });
  };

  // Compartir SOLO la imagen del look (la tarjeta comparativa tiene su
  // propio botón). Todo local: la imagen no sale a ningún servidor,
  // la entrega la hoja de compartir del sistema operativo.
  const handleShareLook = async () => {
    if (!activeGeneratedImage || isSharingLook) return;
    setIsSharingLook(true);
    try {
      await shareLookImage(
        activeGeneratedImage,
        getStyleName(currentStyleForRecipe),
        `Mi nuevo look · ${brand.shopName || 'SEUBAST'}`
      );
    } finally {
      setIsSharingLook(false);
    }
  };


  const handleSaveLook = async () => {
    if (!user) {
      try {
        await signInWithGoogle();
      } catch {
        // ignore popup cancel
      }
      return;
    }
    if (!selectedOverlay || !image || !activeGeneratedImage) return;

    const alreadySaved = savedLooks.find(l => l.styleId === selectedOverlay && l.perspective === perspective);
    if (alreadySaved) {
      await handleDeleteLook(alreadySaved.id);
      return;
    }

    setIsSavingLook(true);
    setGenerationError(null);
    try {
      const [compressedOriginal, compressedGenerated] = await Promise.all([
        compressDataUrlForFirestore(image, 360_000),
        compressDataUrlForFirestore(activeGeneratedImage, 380_000)
      ]);

      const payload = {
        uid: user.uid,
        styleId: selectedOverlay,
        styleName: getStyleName(selectedOverlay),
        category: category,
        originalImage: compressedOriginal,
        generatedImage: compressedGenerated,
        perspective: perspective,
        createdAt: new Date()
      };

      const docId = await createSavedLook(payload);

      setSavedLooks(prev => [...prev, { id: docId, ...payload }]);
    } finally {
      setIsSavingLook(false);
    }
  };

  // Login desde la pestaña de guardados: registra el fallo, como
  // hacía el botón cuando el inicio de sesión vivía en línea.
  const handleSavedPanelSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (error) {
      console.error('Login failed', error);
    }
  };
  const getEstimates = () => {
    let totalPrice = 0;
    let totalDuration = 0;

    if (category === 'hair' || category === 'both') {
      const hair = HAIRCUT_STYLES.find(s => s.id === selectedHairId);
      if (hair) {
        totalPrice += hair.price || 0;
        totalDuration += hair.duration || 0;
      }
    }

    if (category === 'beard' || category === 'both') {
      const beard = BEARD_STYLES.find(s => s.id === selectedBeardId);
      if (beard) {
        totalPrice += beard.price || 0;
        totalDuration += beard.duration || 0;
      }
    }

    if (category === 'both') {
      totalPrice = totalPrice * 0.85;
      totalDuration = Math.max(totalDuration - 10, 30);
    }

    activeExtras.forEach(extra => {
      totalPrice += extra.price;
      totalDuration += extra.duration;
    });

    const formattedPrice = totalPrice.toFixed(2).replace(/\.00$/, '');
    return { price: formattedPrice, duration: totalDuration };
  };

  const estimates = getEstimates();

  const openDuelMode = () => {
    const keys = Object.keys(generatedLooks);
    if (keys.length < 2) return;
    const first = selectedOverlay && generatedLooks[selectedOverlay] ? selectedOverlay : keys[0];
    const second = keys.find(k => k !== first) || keys[1];
    setDuelPair([first, second]);
    setViewMode('duel');
  };

  // 1-Tap "Nuevo Cliente" Reset for Barbershop Tablet / Chair Station Mode
  const handleNewClientReset = () => {
    invalidatePhotoFlow();
    setImage(null);
    setShowTryOn(false);
    setSelectedOverlay(null);
    setGeneratedLooks({});
    setGeneratedLooksSide({});
    setGeneratedLooksBack({});
    setGeneratedLooks2Weeks({});
    setGeneratedLooks4Weeks({});
    setGrowthStage('fresh');
    setPerspective('front');
    setViewMode('single');
    setAnalysis(null);
    setReferenceImage(null);
    setReferenceAnalysis(null);
    setUseCustomReference(false);
    setSelectedExtraIds([]);
    setCustomInstructions('');
    setFadeHeight('estandar');
    setFinishType('natural');
    setActivePanelTab('catalog');
    setShowExtrasPanel(false);
    setGenerationError(null);
    startCamera(false);
  };

  // Reference Photo Upload ("Trae tu propia foto de referencia")
  const handleReferencePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = async () => {
      const rawRefDataUrl = reader.result as string;
      // La foto de referencia se recomprime antes de guardarla y enviarla:
      // el fichero original de un móvil puede pesar 3-8 MB (5-10 MB en
      // base64) y las funciones de Vercel rechazan cuerpos de ~4,5 MB.
      // El helper baja resolución/calidad por pasos hasta dejar el data
      // URL en 2,4 MB como máximo (en la práctica ~0,3 MB: 720px a 0,80).
      // Esta misma copia comprimida es la que luego viaja como
      // referenceImageBase64 en el try-on.
      const refDataUrl = await compressDataUrlForFirestore(rawRefDataUrl, 2_400_000);
      setReferenceImage(refDataUrl);
      setIsAnalyzingReference(true);
      setGenerationError(null);
      try {
        const extracted = await analyzeReferenceStyle(refDataUrl);
        setReferenceAnalysis(extracted);
        setUseCustomReference(true);
        if (extracted.category === 'hair' || extracted.category === 'beard' || extracted.category === 'both') {
          setCategory(extracted.category);
        }
        try {
          localStorage.setItem(
            'seubast_custom_reference_style',
            JSON.stringify({
              id: 'custom-reference',
              name: extracted.styleName,
              price: extracted.category === 'both' ? 26 : extracted.category === 'beard' ? 14 : 16.9,
              duration: extracted.category === 'both' ? 50 : extracted.category === 'beard' ? 25 : 40,
              barberRecipe: extracted.barberRecipe
            })
          );
        } catch {
          // ignore storage errors
        }

        // Pre-generación del look de referencia, en segundo plano.
        // Ojo: el try-on NO puede lanzarse en paralelo con
        // analyze-reference, porque su instrucción de estilo ES el
        // aiPrompt que devuelve ese análisis (dependencia real, no
        // evitable). Lo que sí se gana: la generación arranca en este
        // mismo instante, sin esperar a que el cliente pulse
        // «Probar en Mí»; cuando lo pulse, el resultado ya estará en la
        // caché/diccionario o se sumará a esta misma promesa. Si no hay
        // foto del cliente todavía, no hay nada que pre-generar. Fallo
        // silencioso: el botón reintenta como llamada normal.
        if (image) {
          const clientPhoto = image;
          const epochAtStart = photoEpochRef.current;
          const warmParams: TryOnKeyParams = {
            image: clientPhoto,
            styleId: 'custom-reference',
            styleName: extracted.styleName,
            category: extracted.category,
            styleInstruction: extracted.aiPrompt,
            customInstructions: buildModifierInstructions(),
            perspective: 'front',
            aspectRatio: '3:4',
            growthStage: 'fresh',
            referenceImage: refDataUrl
          };
          void requestTryOn(
            warmParams,
            () =>
              generateTryOn(
                clientPhoto,
                extracted.styleName,
                extracted.category,
                warmParams.customInstructions || '',
                extracted.aiPrompt,
                'front',
                '3:4',
                'fresh',
                refDataUrl
              ),
            { origin: 'pregen' }
          )
            .then(result => {
              if (photoEpochRef.current !== epochAtStart) return;
              setGeneratedLooks(prev => ({ ...prev, 'custom-reference': result }));
              lookSlotKeysRef.current['front|custom-reference'] = buildTryOnKey(warmParams);
            })
            .catch(() => {
              // Silencioso a propósito: es una pre-generación.
            });
        }
      } catch (err: any) {
        setGenerationError(err?.message || 'No se pudo analizar la foto de referencia.');
      } finally {
        setIsAnalyzingReference(false);
      }
    };
    reader.readAsDataURL(file);
  };


  // Generate & Share Branded Comparison Card for WhatsApp / Social ("¿Cuál me queda mejor?")
  // La composición de la tarjeta vive en src/lib/shareCard.ts; aquí
  // solo se vuelca el estado actual y se gobierna el indicador.
  const handleShareComparisonCard = async () => {
    if (!image) return;
    setIsGeneratingShareCard(true);
    try {
      await shareComparisonCard({
        image,
        generatedLooks,
        viewMode,
        duelPair,
        selectedOverlay,
        activeGeneratedImage,
        growthStage,
        currentStyleForRecipe,
        getStyleName,
        recipeClipperGuard: activeRecipe.clipperGuard,
        brandName: brand.shopName || 'SEUBAST',
        brandDistrict: brand.shopDistrict || 'Madrid · Asesoría de Visagismo IA'
      });
    } finally {
      setIsGeneratingShareCard(false);
    }
  };

  // Zero-fail Instant Madrid Demo Loader (for live barbershop pitches even without Wi-Fi)
  const handleLoadInstantDemo = (presetId: InstantDemoPresetId) => {
    stopCamera();
    setShowSavedTab(false);
    setUseCustomReference(false);
    setReferenceImage(null);
    setReferenceAnalysis(null);
    setGenerationError(null);
    setPerspective('front');
    setGrowthStage('fresh');
    setCategory('both');
    setViewMode('single');

    const presets: Record<
      InstantDemoPresetId,
      {
        beforeImg: string;
        afterImg: string;
        hairId: string;
        beardId: string;
        age: AgeGroup;
        vibe: StyleVibe;
        extras: string[];
        analysis: StylistAnalysis;
      }
    > = {
      'madrileno-taper': {
        beforeImg: 'https://images.pexels.com/photos/3400560/pexels-photo-3400560.jpeg?auto=compress&cs=tinysrgb&w=900',
        afterImg: '/cortes_pelo/corte_taper.jpg',
        hairId: 'taper-fade',
        beardId: 'beard-short',
        age: '26-39',
        vibe: 'urbano',
        extras: ['eyebrow-sculpt'],
        analysis: {
          faceShape: 'Ovalado-Angular',
          hairType: 'Medio con volumen natural',
          hairThickness: 'Densidad media-alta',
          stylingProduct: 'Cera de Fijación Mate (The Pure)',
          beardDensity: 'Uniforme',
          estimatedAgeRange: '26–39 años',
          barberTechnicalTip: 'Mantener el taper bajo solo en patilla y nuca (#0.5 a #2) para conservar peso lateral y armonizar la mandíbula.',
          proVerdict: {
            headline: 'Low Taper Fade + Barba 3 Días «El Madrileño»: precisión moderna sin perder naturalidad.',
            whyFaceShape: 'El degradado limpio en sienes estiliza los laterales mientras la barba corta a navaja proyecta la mandíbula.',
            whyStyleAndAge: 'Es el corte #1 en Madrid para 26–39 años: impecable en oficina y actual en ocio.',
            whyMaintenance: 'Se peina en 2 minutos con cera mate y mantiene forma limpia durante 3 semanas.'
          },
          recommendedExtras: ['eyebrow-sculpt', 'spa-wash'],
          recommendations: [
            {
              styleId: 'taper-fade+beard-short',
              tag: 'Recomendación Maestra',
              reason: 'Combo #1 en Madrid: estiliza laterales y define mandíbula sin mantenimiento exigente.'
            },
            {
              styleId: 'side-part+beard-boxed',
              tag: 'Alternativa Clásica',
              reason: 'Raya lateral pulida con barba más estructurada para presencia ejecutiva.'
            },
            {
              styleId: 'crop+beard-chevron',
              tag: 'Opción Tendencia',
              reason: 'Textura frontal mate con bigote protagonista muy pedido en Chamberí y Malasaña.'
            }
          ],
          advice: 'El Low Taper Fade combinado con barba de 3 días perfilada maximiza tus facciones con mínimo esfuerzo diario.'
        }
      },
      'salamanca-ejecutivo': {
        beforeImg: 'https://images.pexels.com/photos/3400560/pexels-photo-3400560.jpeg?auto=compress&cs=tinysrgb&w=900',
        afterImg: '/cortes_pelo/corte_comb_over.jpg',
        hairId: 'side-part',
        beardId: 'beard-boxed',
        age: '40-54',
        vibe: 'ejecutivo',
        extras: ['gray-camouflage-hair', 'eyebrow-sculpt'],
        analysis: {
          faceShape: 'Cuadrado',
          hairType: 'Liso-Ondulado estructurado',
          hairThickness: 'Media',
          stylingProduct: 'Pomada Clásica Fijación Fuerte (Doctor Barber)',
          beardDensity: 'Alta y uniforme',
          estimatedAgeRange: '40–54 años',
          barberTechnicalTip: 'No subir el degradado por encima del parietal; trabajar transición a tijera sobre peine para evitar efecto caja.',
          proVerdict: {
            headline: 'Ejecutivo Raya Lateral + Barba Boxed: elegancia de Barrio de Salamanca que rejuvenece.',
            whyFaceShape: 'La raya lateral suaviza el ángulo superior y la barba degradada afila el tercio inferior.',
            whyStyleAndAge: 'Refuerza aplomo profesional en la franja 40–54 años con un acabado pulcro y atemporal.',
            whyMaintenance: 'Fácil de controlar con pomada de bajo brillo; retoque ideal cada 3 semanas.'
          },
          recommendedExtras: ['gray-camouflage-hair', 'eyebrow-sculpt'],
          recommendations: [
            {
              styleId: 'side-part+beard-boxed',
              tag: 'Recomendación Maestra',
              reason: 'Máxima presencia ejecutiva y equilibrio perfecto de pómulos y mandíbula.'
            },
            {
              styleId: 'classic+beard-corporate',
              tag: 'Alternativa Clásica',
              reason: '100% a tijera estilo Old Money Madrid con barba media pulida.'
            },
            {
              styleId: 'slick-back+beard-short',
              tag: 'Opción Tendencia',
              reason: 'Peinado hacia atrás con carácter ideal para eventos y tardes en Madrid.'
            }
          ],
          advice: 'Combinar raya lateral limpia con matización sutil de canas aporta un efecto rejuvenecedor inmediato y natural.'
        }
      },
      'malasana-crop': {
        beforeImg: '/cortes_pelo/Corte_flequillo.jpg',
        afterImg: '/cortes_pelo/Corte_César.jpg',
        hairId: 'crop',
        beardId: 'beard-chevron',
        age: '16-25',
        vibe: 'urbano',
        extras: ['eyebrow-sculpt'],
        analysis: {
          faceShape: 'Diamante-Alargado',
          hairType: 'Ondulado con textura',
          hairThickness: 'Alta',
          stylingProduct: 'Polvos Voluminizadores (Beardburys)',
          beardDensity: 'Media en mejillas, fuerte en bigote',
          estimatedAgeRange: '16–25 años',
          barberTechnicalTip: 'Texturizar el flequillo con point-cut irregular y caer el degradado detrás de la oreja para marcar contraste.',
          proVerdict: {
            headline: 'French Crop Texturizado + Beardstache: tendencia Malasaña con 30 segundos de peinado.',
            whyFaceShape: 'El flequillo corto acorta ligeramente la frente y equilibra proporciones de rostro alargado.',
            whyStyleAndAge: 'Máxima tendencia urbana en Madrid para jóvenes, con bigote protagonista y sombra ligera.',
            whyMaintenance: 'Cero secador: aplicar polvos de volumen en seco y moldear con los dedos.'
          },
          recommendedExtras: ['eyebrow-sculpt', 'black-mask'],
          recommendations: [
            {
              styleId: 'crop+beard-chevron',
              tag: 'Recomendación Maestra',
              reason: 'Disimula entradas, aporta textura mate actual y resalta el carácter del bigote.'
            },
            {
              styleId: 'drop-fade+beard-short',
              tag: 'Alternativa Clásica',
              reason: 'Degradado curvo muy limpio con sombreado corto fácil de mantener.'
            },
            {
              styleId: 'mullet+beard-short',
              tag: 'Opción Tendencia',
              reason: 'Look estrella en Malasaña con textura frontal y caída larga trasera.'
            }
          ],
          advice: 'El French Crop con polvos voluminizadores te da textura de barbería todo el día sin sensación grasa.'
        }
      }
    };

    const chosen = presets[presetId];
    const comboKey = `${chosen.hairId}+${chosen.beardId}`;
    invalidatePhotoFlow();
    setImage(chosen.beforeImg);
    setSelectedHairId(chosen.hairId);
    setSelectedBeardId(chosen.beardId);
    setAgeGroup(chosen.age);
    setStyleVibe(chosen.vibe);
    setSelectedExtraIds(chosen.extras);
    setAnalysis(chosen.analysis);
    setGeneratedLooks({ [comboKey]: chosen.afterImg });
    setGeneratedLooksSide({});
    setGeneratedLooksBack({});
    setGeneratedLooks2Weeks({});
    setGeneratedLooks4Weeks({});
    setSelectedOverlay(comboKey);
    setShowTryOn(true);
    setCompareMode('slider');
    setActivePanelTab('pro');
  };

  useEffect(() => {
    if (instantDemoRequest) {
      handleLoadInstantDemo(instantDemoRequest.id);
    }
  }, [instantDemoRequest]);

  const handleCategoryChange = (newCat: 'hair' | 'beard' | 'both') => {
    setCategory(newCat);
    const nextOverlay = newCat === 'both'
      ? `${selectedHairId}+${selectedBeardId}`
      : newCat === 'hair'
        ? selectedHairId
        : selectedBeardId;

    if (generatedLooks[nextOverlay]) {
      setSelectedOverlay(nextOverlay);
      setShowTryOn(true);
    } else {
      setShowTryOn(false);
    }
  };

  const handleAnalyze = async () => {
    let sourceImage = image;
    if ((!sourceImage || isCameraOpen) && cameraStreamActive) {
      sourceImage = capturePhotoFromVideo();
    }
    if (!sourceImage) {
      // Sin foto no hay análisis posible: se abre la cámara Y se dice
      // en voz alta qué falta. Antes esto volvía en silencio y, si la
      // cámara no podía abrirse (iframe sin permiso, sin dispositivo),
      // el botón parecía muerto: no pasaba nada visible.
      startCamera(false);
      setGenerationError('Para recomendarte un look primero necesito tu foto: hazte una con la cámara o elige una de tu galería.');
      return;
    }

    setIsAnalyzing(true);
    setGenerationError(null);
    try {
      const result = await analyzeFace(sourceImage, category, {
        ageGroup,
        styleVibe,
        maintenanceLevel
      });
      setAnalysis(result);

      if (result.recommendations && result.recommendations.length > 0) {
        const topRec = result.recommendations[0];
        if (category === 'both' && topRec.styleId.includes('+')) {
          const [hairId, beardId] = topRec.styleId.split('+');
          if (HAIRCUT_STYLES.some(s => s.id === hairId)) setSelectedHairId(hairId);
          if (BEARD_STYLES.some(s => s.id === beardId)) setSelectedBeardId(beardId);
        } else if (category === 'hair') {
          if (HAIRCUT_STYLES.some(s => s.id === topRec.styleId)) setSelectedHairId(topRec.styleId);
        } else if (category === 'beard') {
          if (BEARD_STYLES.some(s => s.id === topRec.styleId)) setSelectedBeardId(topRec.styleId);
        }

        // Pre-generación del look recomendado nº 1 (solo ese: cada
        // generación es una llamada de pago a Gemini). Arranca mientras
        // el cliente lee el veredicto; si luego pide ese look, se suma
        // a esta misma promesa vía requestTryOn (sin duplicar llamada)
        // y si la pre-generación falla, no se le enseña ningún error.
        handleTryOn(topRec.styleId, undefined, false, sourceImage, undefined, 'pregen');
      }
    } catch {
      setGenerationError("No se pudo completar el diagnóstico facial. Hazte una foto frontal con buena iluminación.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleTryOn = async (
    styleId?: string,
    overridePerspective?: 'front' | 'side' | 'back',
    forceRegenerate: boolean = false,
    explicitImage?: string,
    overrideGrowthStage?: GrowthStage,
    origin: 'pregen' | 'user' = 'user',
    overrideReferenceAnalysis?: ReferenceStyleAnalysis | null
  ) => {
    let sourceImage = explicitImage || image;
    if ((!sourceImage || isCameraOpen) && cameraStreamActive) {
      sourceImage = capturePhotoFromVideo();
    }
    if (!sourceImage) {
      // Igual que en el análisis: cámara abierta Y aviso visible de
      // que falta la foto; el silencio anterior parecía un botón roto.
      startCamera(false);
      setGenerationError('Para verte con un look primero necesito tu foto: hazte una con la cámara o elige una de tu galería.');
      return;
    }
    // Época de la foto DESPUÉS de resolverla (capturar desde la cámara la
    // renueva). Si la época cambia mientras se genera, el resultado no se
    // muestra: queda en la caché, atado a su foto, y nada más.
    const epochAtStart = photoEpochRef.current;

    const finalStyleId = styleId || activeStyleKey;
    const targetPerspective = overridePerspective || perspective;
    const targetGrowthStage = overrideGrowthStage || growthStage;
    const refAnalysis = overrideReferenceAnalysis !== undefined ? overrideReferenceAnalysis : referenceAnalysis;

    if (styleId && styleId !== 'custom-reference') {
      setUseCustomReference(false);
      if (styleId.includes('+')) {
        const [hId, bId] = styleId.split('+');
        if (HAIRCUT_STYLES.some(s => s.id === hId)) setSelectedHairId(hId);
        if (BEARD_STYLES.some(s => s.id === bId)) setSelectedBeardId(bId);
      } else if (HAIRCUT_STYLES.some(s => s.id === styleId)) {
        setSelectedHairId(styleId);
      } else if (BEARD_STYLES.some(s => s.id === styleId)) {
        setSelectedBeardId(styleId);
      }
    } else if (styleId === 'custom-reference') {
      setUseCustomReference(true);
    }

    let targetLooksDict = generatedLooks;
    let dictName: 'front' | 'side' | 'back' | '2weeks' | '4weeks' = 'front';
    if (targetPerspective === 'side') {
      targetLooksDict = generatedLooksSide;
      dictName = 'side';
    } else if (targetPerspective === 'back') {
      targetLooksDict = generatedLooksBack;
      dictName = 'back';
    } else if (targetGrowthStage === '2weeks') {
      targetLooksDict = generatedLooks2Weeks;
      dictName = '2weeks';
    } else if (targetGrowthStage === '4weeks') {
      targetLooksDict = generatedLooks4Weeks;
      dictName = '4weeks';
    }

    let styleName = "";
    let styleInstruction = "";
    if (finalStyleId === 'custom-reference' && refAnalysis) {
      styleName = refAnalysis.styleName;
      styleInstruction = refAnalysis.aiPrompt;
    } else if (finalStyleId.includes('+')) {
      const [hairId, beardId] = finalStyleId.split('+');
      const hairStyle = HAIRCUT_STYLES.find(s => s.id === hairId);
      const beardStyle = BEARD_STYLES.find(s => s.id === beardId);
      styleName = `${hairStyle?.name || hairId} & ${beardStyle?.name || beardId}`;
      styleInstruction = `${hairStyle?.aiPrompt || ''} \n ${beardStyle?.aiPrompt || ''}`.trim();
    } else {
      const hairStyle = HAIRCUT_STYLES.find(s => s.id === finalStyleId);
      const beardStyle = BEARD_STYLES.find(s => s.id === finalStyleId);
      const style = hairStyle || beardStyle;
      if (!style) return;
      styleName = style.name;
      styleInstruction = style.aiPrompt || '';
    }

    const targetCat: 'hair' | 'beard' | 'both' =
      finalStyleId === 'custom-reference' && refAnalysis
        ? refAnalysis.category
        : finalStyleId.includes('+')
          ? 'both'
          : HAIRCUT_STYLES.some(s => s.id === finalStyleId)
            ? 'hair'
            : 'beard';
    const fullCustomInstructions = buildModifierInstructions();
    const referenceForTryOn =
      finalStyleId === 'custom-reference' && referenceImage ? referenceImage : undefined;

    // Clave exacta de esta generación: si los modificadores cambian, la
    // clave cambia y el hueco del diccionario ya no vale (aunque tenga
    // una imagen de un ajuste anterior).
    const keyParams: TryOnKeyParams = {
      image: sourceImage,
      styleId: finalStyleId,
      styleName,
      category: targetCat,
      styleInstruction,
      customInstructions: fullCustomInstructions,
      perspective: targetPerspective,
      aspectRatio: '3:4',
      growthStage: targetGrowthStage,
      referenceImage: referenceForTryOn
    };
    const tryOnKey = buildTryOnKey(keyParams);
    const slotId = `${dictName}|${finalStyleId}`;

    if (!forceRegenerate && targetLooksDict[finalStyleId]) {
      const recordedKey = lookSlotKeysRef.current[slotId];
      // Sin clave registrada (p. ej. el look de un preset de demo) se
      // enseña tal cual; con clave distinta, hay que regenerar.
      if (!recordedKey || recordedKey === tryOnKey) {
        recordTiming('try-on', 0, 'cache');
        setSelectedOverlay(finalStyleId);
        setViewMode('single');
        setShowTryOn(true);
        if (overridePerspective) setPerspective(overridePerspective);
        if (overrideGrowthStage) setGrowthStage(overrideGrowthStage);
        return;
      }
    }

    const seq = ++tryOnSeqRef.current;
    setGeneratingStyleId(finalStyleId);
    setIsGeneratingTryOn(true);
    setGenerationError(null);
    setShowTryOn(true);
    if (overridePerspective) setPerspective(overridePerspective);
    if (overrideGrowthStage) setGrowthStage(overrideGrowthStage);

    try {
      // requestTryOn deduplica por clave: si este look ya se está
      // generando (p. ej. la pre-generación del recomendado nº 1), nos
      // sumamos a esa misma promesa; si ya se generó antes en este
      // navegador, sale de la caché persistente sin llamar a Gemini.
      const result = await requestTryOn(
        keyParams,
        () =>
          generateTryOn(
            sourceImage as string,
            styleName,
            targetCat,
            fullCustomInstructions,
            styleInstruction,
            targetPerspective,
            '3:4',
            targetGrowthStage,
            referenceForTryOn
          ),
        { force: forceRegenerate, origin }
      );

      // La foto cambió o se reinició el flujo mientras se generaba:
      // el resultado queda en la caché, pero no se muestra.
      if (photoEpochRef.current !== epochAtStart) return;

      // Punto exacto de éxito del try-on: la generación terminó y su
      // resultado se va a guardar y enseñar. Aquí suma «lo más
      // probado» del panel del barbero — una vez por generación (la
      // clave ya contada no vuelve a sumar, aunque la promesa fuera
      // compartida por la deduplicación) y solo con slug de marca: sin
      // barbería identificada no hay contador al que sumar.
      if (brandSlug && !countedTryOnKeysRef.current.has(tryOnKey)) {
        countedTryOnKeysRef.current.add(tryOnKey);
        try {
          recordTryOn(window.localStorage, brandSlug, finalStyleId);
        } catch {
          // Sin almacenamiento, el espejo sigue; el contador es un extra.
        }
      }

      if (targetPerspective === 'side') {
        setGeneratedLooksSide(prev => ({ ...prev, [finalStyleId]: result }));
      } else if (targetPerspective === 'back') {
        setGeneratedLooksBack(prev => ({ ...prev, [finalStyleId]: result }));
      } else if (targetGrowthStage === '2weeks') {
        setGeneratedLooks2Weeks(prev => ({ ...prev, [finalStyleId]: result }));
      } else if (targetGrowthStage === '4weeks') {
        setGeneratedLooks4Weeks(prev => ({ ...prev, [finalStyleId]: result }));
      } else {
        setGeneratedLooks(prev => ({ ...prev, [finalStyleId]: result }));
      }
      lookSlotKeysRef.current[slotId] = tryOnKey;

      // Solo la generación más reciente mueve el espejo; una anterior
      // que termine tarde guarda su resultado sin robar la pantalla.
      if (seq === tryOnSeqRef.current) {
        setSelectedOverlay(finalStyleId);
        setViewMode('single');
      }
    } catch (err: any) {
      // Un fallo de pre-generación es silencioso: si el cliente pide el
      // look expresamente, se reintenta como llamada normal y entonces
      // sí se le enseña el error humano de siempre.
      if (origin === 'user' && seq === tryOnSeqRef.current && photoEpochRef.current === epochAtStart) {
        setGenerationError(err.message || "Error al generar la simulación. Inténtalo de nuevo con una foto clara.");
      }
    } finally {
      if (seq === tryOnSeqRef.current) {
        setIsGeneratingTryOn(false);
        setGeneratingStyleId(null);
      }
    }
  };

  // Arranque inmediato al seleccionar estilo en el catálogo: la
  // generación empieza al elegir (con 600 ms de margen para no quemar
  // una llamada por cada toque intermedio al ajustar pelo y barba por
  // separado), sin esperar al botón «Probar en el Espejo». Sin foto
  // todavía, seleccionar solo marca el estilo, como siempre.
  const scheduleAutoTryOn = (comboKey: string) => {
    if (!image) return;
    const epochAtSchedule = photoEpochRef.current;
    if (autoTryOnTimerRef.current !== null) {
      window.clearTimeout(autoTryOnTimerRef.current);
    }
    autoTryOnTimerRef.current = window.setTimeout(() => {
      autoTryOnTimerRef.current = null;
      if (photoEpochRef.current !== epochAtSchedule) return;
      void handleTryOn(comboKey);
    }, 600);
  };

  return (
    <section id="ai-stylist" className="pt-20 pb-10 md:pt-24 md:pb-12 bg-surface relative overflow-hidden">
      <div className="container mx-auto px-4 sm:px-6 relative z-10 max-w-7xl">
        {/* Clean, Practical 1-Row Header. En móvil va en columna
            (título y subtítulo a ancho completo, botones debajo): en
            fila, el bloque de texto competía con los botones y en la
            demo incrustada (~400px) el subtítulo se cortaba a mitad de
            palabra («…Elige cort…») sin scroll que lo revelara. En
            columna el subtítulo siempre tiene la fila entera y se
            parte en dos líneas completas. Desde sm vuelve la fila. */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between mb-5 gap-3">
          <div className="min-w-0">
            <h1 className="serif-display text-2xl sm:text-3xl md:text-4xl text-on-surface leading-tight">
              Espejo Virtual <span className="italic text-primary">IA</span>
            </h1>
            <p className="text-xs text-on-surface-variant mt-0.5">
              {brand.shopName || 'SEUBAST'} · {brand.shopDistrict || 'Madrid'} — Elige corte, míralo en ti y enséñalo al barbero.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleNewClientReset}
              className="bg-surface-container-high hover:bg-primary hover:text-on-primary text-primary border border-primary/35 px-3.5 py-2 rounded-xl text-xs font-label uppercase tracking-wider font-bold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="Limpiar foto actual y abrir cámara para un nuevo cliente"
            >
              <RotateCcw size={13} />
              <span>Nuevo Cliente</span>
            </button>

            {showSavedTab ? (
              <button
                onClick={() => setShowSavedTab(false)}
                className="bg-primary text-on-primary px-4 py-2 rounded-xl text-xs font-label uppercase tracking-wider font-bold transition-all whitespace-nowrap shrink-0"
              >
                Volver al Espejo
              </button>
            ) : (
              <button
                onClick={() => setShowSavedTab(true)}
                className="bg-surface-container-high hover:bg-primary/15 text-on-surface border border-outline-variant/20 px-3.5 py-2 rounded-xl text-xs font-label uppercase tracking-wider font-bold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Heart size={13} className={savedLooks.length > 0 ? "fill-red-500 text-red-500" : "text-primary"} />
                <span>Guardados ({savedLooks.length})</span>
              </button>
            )}
          </div>
        </div>

        {/* Hidden File, Camera & Reference Photo Inputs */}
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileUpload}
          className="hidden"
          accept="image/*"
        />
        <input
          type="file"
          ref={cameraFallbackInputRef}
          onChange={handleFileUpload}
          className="hidden"
          accept="image/*"
          capture="user"
        />
        <input
          type="file"
          ref={referenceInputRef}
          onChange={handleReferencePhotoUpload}
          className="hidden"
          accept="image/*"
        />


        <AnimatePresence mode="wait">
          {!showSavedTab ? (
            <motion.div
              key="mirror-grid"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
            >
              {/* LEFT COLUMN: DIRECT CAMERA & VIRTUAL MIRROR */}
              <MirrorViewport
                image={image}
                isCameraOpen={isCameraOpen}
                cameraStreamActive={cameraStreamActive}
                videoRef={videoRef}
                canvasRef={canvasRef}
                fileInputRef={fileInputRef}
                startCamera={startCamera}
                stopCamera={stopCamera}
                capturePhoto={capturePhoto}
                showTryOn={showTryOn}
                setShowTryOn={setShowTryOn}
                selectedOverlay={selectedOverlay}
                setSelectedOverlay={setSelectedOverlay}
                generatedLooks={generatedLooks}
                generatedLooksSide={generatedLooksSide}
                generatedLooksBack={generatedLooksBack}
                generatedLooks2Weeks={generatedLooks2Weeks}
                generatedLooks4Weeks={generatedLooks4Weeks}
                growthStage={growthStage}
                perspective={perspective}
                setPerspective={setPerspective}
                viewMode={viewMode}
                setViewMode={setViewMode}
                duelPair={duelPair}
                setDuelPair={setDuelPair}
                showOriginal={showOriginal}
                compareMode={compareMode}
                setCompareMode={setCompareMode}
                activeStyleKey={activeStyleKey}
                activeGeneratedImage={activeGeneratedImage}
                getStyleName={getStyleName}
                isAnalyzing={isAnalyzing}
                isGeneratingTryOn={isGeneratingTryOn}
                generatingStyleId={generatingStyleId}
                generationError={generationError}
                setGenerationError={setGenerationError}
                handleTryOn={handleTryOn}
                handleDownloadLook={handleDownloadLook}
                handleShareLook={handleShareLook}
                handleShareComparisonCard={handleShareComparisonCard}
                handleSaveLook={handleSaveLook}
                isSavingLook={isSavingLook}
                isSharingLook={isSharingLook}
                canShareLook={canShareLook}
                isGeneratingShareCard={isGeneratingShareCard}
                savedLooks={savedLooks}
                openDuelMode={openDuelMode}
              />

              {/* RIGHT COLUMN: STREAMLINED 3-TAB PRACTICAL CONTROL PANEL */}
              <ControlPanel
                catalog={{ haircuts: HAIRCUT_STYLES, beards: BEARD_STYLES, combined: COMBINED_STYLES }}
                activePanelTab={activePanelTab}
                setActivePanelTab={setActivePanelTab}
                category={category}
                handleCategoryChange={handleCategoryChange}
                estimates={estimates}
                visibleHaircuts={visibleHaircuts}
                visibleBeards={visibleBeards}
                selectedHairId={selectedHairId}
                setSelectedHairId={setSelectedHairId}
                selectedBeardId={selectedBeardId}
                setSelectedBeardId={setSelectedBeardId}
                scheduleAutoTryOn={scheduleAutoTryOn}
                handleTryOn={handleTryOn}
                generatedLooks={generatedLooks}
                selectedOverlay={selectedOverlay}
                getStyleName={getStyleName}
                activeStyleKey={activeStyleKey}
                ageGroup={ageGroup}
                setAgeGroup={setAgeGroup}
                styleVibe={styleVibe}
                setStyleVibe={setStyleVibe}
                maintenanceLevel={maintenanceLevel}
                setMaintenanceLevel={setMaintenanceLevel}
                filterByAge={filterByAge}
                setFilterByAge={setFilterByAge}
                analysis={analysis}
                handleAnalyze={handleAnalyze}
                isAnalyzing={isAnalyzing}
                isGeneratingTryOn={isGeneratingTryOn}
                perspective={perspective}
                referenceImage={referenceImage}
                setReferenceImage={setReferenceImage}
                referenceAnalysis={referenceAnalysis}
                setReferenceAnalysis={setReferenceAnalysis}
                isAnalyzingReference={isAnalyzingReference}
                setUseCustomReference={setUseCustomReference}
                referenceInputRef={referenceInputRef}
                activeModifiersCount={activeModifiersCount}
                showExtrasPanel={showExtrasPanel}
                setShowExtrasPanel={setShowExtrasPanel}
                fadeHeight={fadeHeight}
                setFadeHeight={setFadeHeight}
                finishType={finishType}
                setFinishType={setFinishType}
                selectedExtraIds={selectedExtraIds}
                toggleExtra={toggleExtra}
                customInstructions={customInstructions}
                setCustomInstructions={setCustomInstructions}
                activeRecipe={activeRecipe}
                currentStyleForRecipe={currentStyleForRecipe}
                recommendedProducts={recommendedProducts}
                onBookStyle={onBookStyle}
                setShowBarberCardModal={setShowBarberCardModal}
              />
            </motion.div>
          ) : (
            /* SAVED LOOKS TAB */
            <motion.div
              key="saved-looks-grid"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-surface-container-high p-8 md:p-12 rounded-2xl border border-outline-variant/20 shadow-2xl"
            >
              <SavedLooksPanel
                user={user}
                savedLooks={savedLooks}
                isLoadingSaved={isLoadingSaved}
                compareLookId={compareLookId}
                setCompareLookId={setCompareLookId}
                setShowSavedTab={setShowSavedTab}
                handleDeleteLook={handleDeleteLook}
                onBookStyle={onBookStyle}
                onSignIn={handleSavedPanelSignIn}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* FULL-SCREEN "ENSEÑAR AL BARBERO" TECHNICAL CARD MODAL */}
      <BarberCardModal
        showBarberCardModal={showBarberCardModal}
        setShowBarberCardModal={setShowBarberCardModal}
        image={image}
        activeGeneratedImage={activeGeneratedImage}
        activeRecipe={activeRecipe}
        analysis={analysis}
        currentStyleForRecipe={currentStyleForRecipe}
        customInstructions={customInstructions}
        estimates={estimates}
        selectedExtraIds={selectedExtraIds}
        perspective={perspective}
        handleDownloadLook={handleDownloadLook}
        onBookStyle={onBookStyle}
      />
    </section>
  );
}
