import React, { useState, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Camera,
  Upload,
  Sparkles,
  Info,
  CheckCircle2,
  Scissors,
  User,
  Loader2,
  Bookmark,
  Trash2,
  Heart,
  Download,
  SlidersHorizontal,
  Maximize2,
  Check,
  Columns,
  X,
  FileText,
  Award,
  Plus,
  Share,
  Share2,
  Clock,
  RotateCcw,
  ImagePlus,
  MessageCircle,
  ChevronDown
} from 'lucide-react';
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
  AGE_GROUPS,
  STYLE_VIBES,
  MAINTENANCE_LEVELS,
  BARBER_EXTRAS,
  AgeGroup,
  StyleVibe,
  MaintenanceLevel
} from '../constants';
import { BeforeAfter } from './BeforeAfter';
import { downloadLookImage, lookShareSupported, shareLookImage } from '../lib/shareLook';
import { buildTryOnKey, requestTryOn, recordTiming } from '../lib/tryonCache';
import type { TryOnKeyParams } from '../lib/tryonCache';
import { useAuth } from '../lib/useAuth';
import { useBrandStore, buildWhatsappDirectUrl } from '../lib/brandStore';
import { resolveBrandCatalog } from '../lib/catalog';
import { catalogEntries, resolveStyleDeepLink, brandStylePath, stylePath } from '../lib/stylePages';
import type { InstantDemoPresetId, B2BTabId } from './B2BDemoModal';
import { db, OperationType, handleFirestoreError, auth } from '../lib/firebase';
import { collection, addDoc, getDocs, query, where, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';

// Fases del estado de carga del try-on: rotan por tiempo mientras la IA
// genera (sin porcentajes falsos: es un indicador de progreso honesto).
const TRYON_PHASES = ['Analizando tu rostro…', 'Aplicando el corte…', 'Retocando…'];

function TryOnPhases() {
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
  // Catálogo de la marca activa (Fase 8): a partir de aquí, HAIRCUT_STYLES
  // y BEARD_STYLES en este componente son las listas YA filtradas por el
  // catálogo de la barbería (con sus estilos propios fusionados). Sin
  // catálogo definido en la marca, son la biblioteca completa de siempre.
  const { haircuts: HAIRCUT_STYLES, beards: BEARD_STYLES, combined: COMBINED_STYLES } = useMemo(
    () => resolveBrandCatalog(brand),
    [brand.catalog]
  );
  const [category, setCategory] = useState<'hair' | 'beard' | 'both'>('both');
  const [image, setImage] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<StylistAnalysis | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(true);
  const [cameraStreamActive, setCameraStreamActive] = useState(false);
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

  // Auth & Saved Looks States
  const { user } = useAuth();
  const [savedLooks, setSavedLooks] = useState<any[]>([]);
  const [isSavingLook, setIsSavingLook] = useState(false);
  const [isLoadingSaved, setIsLoadingSaved] = useState(false);
  const [showSavedTab, setShowSavedTab] = useState(false);
  const [compareLookId, setCompareLookId] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraFallbackInputRef = useRef<HTMLInputElement>(null);

  // Fetch saved looks from Firestore
  const fetchSavedLooks = async () => {
    if (!user) return;
    setIsLoadingSaved(true);
    try {
      const q = query(collection(db, 'saved_looks'), where('uid', '==', user.uid));
      const querySnapshot = await getDocs(q);
      const looks = querySnapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() }));
      setSavedLooks(looks);
    } catch {
      // ignore fetch error
    } finally {
      setIsLoadingSaved(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchSavedLooks();
    } else {
      setSavedLooks([]);
    }
  }, [user]);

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

  // Compress data URL images to JPEG so both originalImage + generatedImage always fit safely under Firestore's 1 MiB document limit
  const compressDataUrlForFirestore = (dataUrl: string, maxBytes: number = 360_000): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const tryEncode = (maxDim: number, quality: number): string => {
          const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
          const w = Math.max(1, Math.round((img.naturalWidth || 480) * scale));
          const h = Math.max(1, Math.round((img.naturalHeight || 640) * scale));
          const offscreen = document.createElement('canvas');
          offscreen.width = w;
          offscreen.height = h;
          const ctx = offscreen.getContext('2d');
          if (!ctx) return dataUrl;
          ctx.drawImage(img, 0, 0, w, h);
          return offscreen.toDataURL('image/jpeg', quality);
        };

        const steps: Array<[number, number]> = [
          [720, 0.80],
          [640, 0.72],
          [560, 0.65],
          [480, 0.58],
          [400, 0.50]
        ];

        let encoded = dataUrl;
        for (const [dim, q] of steps) {
          encoded = tryEncode(dim, q);
          if (encoded.length <= maxBytes) {
            resolve(encoded);
            return;
          }
        }
        resolve(encoded);
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  };

  const handleSaveLook = async () => {
    if (!user) {
      const provider = new GoogleAuthProvider();
      try {
        await signInWithPopup(auth, provider);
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

      const docRef = await addDoc(collection(db, 'saved_looks'), {
        ...payload,
        createdAt: serverTimestamp()
      });

      setSavedLooks(prev => [...prev, { id: docRef.id, ...payload }]);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'saved_looks');
    } finally {
      setIsSavingLook(false);
    }
  };

  const handleDeleteLook = async (lookId: string) => {
    try {
      await deleteDoc(doc(db, 'saved_looks', lookId));
      setSavedLooks(prev => prev.filter(look => look.id !== lookId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'saved_looks');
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
  const handleShareComparisonCard = async () => {
    if (!image) return;
    setIsGeneratingShareCard(true);
    try {
      const loadImg = (src: string): Promise<HTMLImageElement> =>
        new Promise((resolve, reject) => {
          const im = new Image();
          im.crossOrigin = 'anonymous';
          im.onload = () => resolve(im);
          im.onerror = reject;
          im.src = src;
        });

      const lookKeys = Object.keys(generatedLooks);
      let panels: Array<{ title: string; subtitle: string; src: string }> = [];

      if (viewMode === 'duel' && duelPair[0] && duelPair[1]) {
        const srcA = duelPair[0] === '__original__' ? image : generatedLooks[duelPair[0]];
        const srcB = duelPair[1] === '__original__' ? image : generatedLooks[duelPair[1]];
        panels = [
          {
            title: 'OPCIÓN A',
            subtitle: duelPair[0] === '__original__' ? 'Foto Original' : getStyleName(duelPair[0]),
            src: srcA || image
          },
          {
            title: 'OPCIÓN B',
            subtitle: duelPair[1] === '__original__' ? 'Foto Original' : getStyleName(duelPair[1]),
            src: srcB || image
          }
        ];
        if (duelPair[0] !== '__original__' && duelPair[1] !== '__original__') {
          panels.unshift({
            title: 'ANTES',
            subtitle: 'Mi Foto Original',
            src: image
          });
        }
      } else if (lookKeys.length >= 2) {
        const keyA = selectedOverlay && generatedLooks[selectedOverlay] ? selectedOverlay : lookKeys[0];
        const keyB = lookKeys.find(k => k !== keyA) || lookKeys[1];
        panels = [
          { title: 'ANTES', subtitle: 'Mi Foto Original', src: image },
          { title: 'OPCIÓN A', subtitle: getStyleName(keyA), src: generatedLooks[keyA] },
          { title: 'OPCIÓN B', subtitle: getStyleName(keyB), src: generatedLooks[keyB] }
        ];
      } else if (activeGeneratedImage) {
        const stageLabel =
          growthStage === '2weeks'
            ? ' (+2 Semanas)'
            : growthStage === '4weeks'
              ? ' (+4 Semanas)'
              : '';
        panels = [
          { title: 'ANTES', subtitle: 'Estado Actual', src: image },
          {
            title: 'NUEVO LOOK IA',
            subtitle: `${getStyleName(currentStyleForRecipe)}${stageLabel}`,
            src: activeGeneratedImage
          }
        ];
      } else {
        setIsGeneratingShareCard(false);
        return;
      }

      const loadedImages = await Promise.all(panels.map(p => loadImg(p.src)));
      const count = panels.length;
      const panelW = 420;
      const panelH = 560;
      const gap = 24;
      const padX = 40;
      const headerH = 120;
      const footerH = 110;
      const canvasW = padX * 2 + count * panelW + (count - 1) * gap;
      const canvasH = headerH + panelH + footerH;

      const offscreen = document.createElement('canvas');
      offscreen.width = canvasW;
      offscreen.height = canvasH;
      const ctx = offscreen.getContext('2d');
      if (!ctx) return;

      // Background
      ctx.fillStyle = '#0D0D0D';
      ctx.fillRect(0, 0, canvasW, canvasH);

      // Header Accent Line
      ctx.fillStyle = '#E9C176';
      ctx.fillRect(padX, 34, 48, 3);

      // Brand Header (Dynamic White-Label)
      const displayBrand = (brand.shopName || 'SEUBAST').toUpperCase();
      ctx.fillStyle = '#E9C176';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(`${displayBrand} · ESPEJO VIRTUAL IA`, padX, 62);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 32px serif';
      ctx.fillText(
        count >= 3 ? '¿Cuál de estos dos looks me queda mejor?' : `Mi Próximo Cambio de Look en ${displayBrand}`,
        padX,
        100
      );

      // Draw each panel
      loadedImages.forEach((im, idx) => {
        const x = padX + idx * (panelW + gap);
        const y = headerH;

        ctx.save();
        ctx.fillStyle = '#181818';
        ctx.strokeStyle = idx > 0 ? '#E9C176' : '#333333';
        ctx.lineWidth = idx > 0 ? 3 : 2;
        ctx.fillRect(x, y, panelW, panelH);

        // Cover-fit image into panelW x panelH
        const targetRatio = panelW / panelH;
        const imRatio = (im.naturalWidth || 1) / (im.naturalHeight || 1);
        let sx = 0;
        let sy = 0;
        let sw = im.naturalWidth;
        let sh = im.naturalHeight;
        if (imRatio > targetRatio) {
          sw = sh * targetRatio;
          sx = (im.naturalWidth - sw) / 2;
        } else {
          sh = sw / targetRatio;
          sy = (im.naturalHeight - sh) * 0.2;
        }
        ctx.drawImage(im, sx, sy, sw, sh, x, y, panelW, panelH);
        ctx.strokeRect(x, y, panelW, panelH);

        // Top badge
        ctx.fillStyle = idx > 0 ? '#E9C176' : 'rgba(0,0,0,0.78)';
        ctx.fillRect(x + 14, y + 14, 130, 32);
        ctx.fillStyle = idx > 0 ? '#111111' : '#FFFFFF';
        ctx.font = 'bold 14px sans-serif';
        ctx.fillText(panels[idx].title, x + 26, y + 35);

        // Bottom caption strip
        ctx.fillStyle = 'rgba(10, 10, 10, 0.85)';
        ctx.fillRect(x, y + panelH - 58, panelW, 58);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 18px sans-serif';
        const cleanTitle =
          panels[idx].subtitle.length > 34
            ? `${panels[idx].subtitle.slice(0, 32)}...`
            : panels[idx].subtitle;
        ctx.fillText(cleanTitle, x + 16, y + panelH - 22);
        ctx.restore();
      });

      // Footer
      ctx.fillStyle = '#A0A0A0';
      ctx.font = '16px sans-serif';
      ctx.fillText(
        `Ficha Técnica: ${activeRecipe.clipperGuard.slice(0, 85)}`,
        padX,
        headerH + panelH + 46
      );
      ctx.fillStyle = '#E9C176';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(
        `${displayBrand} · ${brand.shopDistrict || 'Madrid · Asesoría de Visagismo IA'}`,
        padX,
        headerH + panelH + 78
      );

      const dataUrl = offscreen.toDataURL('image/jpeg', 0.92);

      // Try Native Web Share API with file first (opens WhatsApp / Instagram directly on mobile)
      let sharedNatively = false;
      if (navigator.share && navigator.canShare) {
        try {
          const res = await fetch(dataUrl);
          const blob = await res.blob();
          const file = new File([blob], `${displayBrand.toLowerCase().replace(/\s+/g, '-')}-comparativa-looks.jpg`, { type: 'image/jpeg' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: `¿Qué look me queda mejor? · ${displayBrand}`,
              text: `He probado estos estilos en el Espejo Virtual IA de ${displayBrand}. ¿Cuál os gusta más?`,
              files: [file]
            });
            sharedNatively = true;
          }
        } catch {
          // User cancelled share or browser blocked file share -> fallback to download
        }
      }

      if (!sharedNatively) {
        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = `${displayBrand.toLowerCase().replace(/\s+/g, '-')}-comparativa-whatsapp.jpg`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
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
        beforeImg: '/cortes_pelo/Corte_Clasico.jpg',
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
        beforeImg: '/cortes_pelo/Corte_Clasico.jpg',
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

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setCameraStreamActive(false);
    setIsCameraOpen(false);
  };

  // Start camera directly; if silentInit is true (on mount), do not trigger file picker on permission block
  const startCamera = async (silentInit: boolean = false) => {
    setIsCameraOpen(true);
    setGenerationError(null);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStreamActive(false);
        if (!silentInit) {
          cameraFallbackInputRef.current?.click();
        }
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }
      });
      streamRef.current = stream;
      setCameraStreamActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      } else {
        setTimeout(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
          }
        }, 50);
      }
    } catch {
      // Never call console.error here so preview iframes that block auto-camera do not trigger runtime error banners
      setCameraStreamActive(false);
      if (!silentInit) {
        cameraFallbackInputRef.current?.click();
      }
    }
  };

  // Open camera immediately on mount as requested by the user
  useEffect(() => {
    startCamera(true);
    return () => stopCamera();
  }, []);

  // Helper to normalize any photo/video frame to an exact 3:4 portrait (max 960x1280)
  // so the mirror viewport, input photo, and AI output align pixel-for-pixel.
  const drawNormalizedPortrait3x4 = (
    source: HTMLVideoElement | HTMLImageElement,
    srcW: number,
    srcH: number,
    mirrorHorizontally: boolean
  ): string | null => {
    if (!canvasRef.current || srcW <= 0 || srcH <= 0) return null;
    const context = canvasRef.current.getContext('2d');
    if (!context) return null;

    const targetRatio = 3 / 4;
    const srcRatio = srcW / srcH;

    let sx = 0;
    let sy = 0;
    let cropW = srcW;
    let cropH = srcH;

    if (srcRatio > targetRatio) {
      // Source is wider than 3:4 -> crop horizontally centered
      cropW = srcH * targetRatio;
      sx = (srcW - cropW) / 2;
    } else if (srcRatio < targetRatio) {
      // Source is taller than 3:4 -> crop vertically with top bias so hair/headroom stays intact
      cropH = srcW / targetRatio;
      sy = (srcH - cropH) * 0.22;
    }

    const outH = Math.min(1280, Math.round(cropH));
    const outW = Math.round(outH * targetRatio);

    canvasRef.current.width = outW;
    canvasRef.current.height = outH;

    context.save();
    if (mirrorHorizontally) {
      context.translate(outW, 0);
      context.scale(-1, 1);
    }
    context.drawImage(source, sx, sy, cropW, cropH, 0, 0, outW, outH);
    context.restore();

    return canvasRef.current.toDataURL('image/jpeg', 0.92);
  };

  const capturePhotoFromVideo = (): string | null => {
    if (videoRef.current && videoRef.current.videoWidth > 0) {
      const dataUrl = drawNormalizedPortrait3x4(
        videoRef.current,
        videoRef.current.videoWidth,
        videoRef.current.videoHeight,
        true
      );
      if (dataUrl) {
        invalidatePhotoFlow();
        setImage(dataUrl);
        setShowTryOn(false);
        setSelectedOverlay(null);
        setGeneratedLooks({});
        setGeneratedLooksSide({});
        setGeneratedLooksBack({});
        setAnalysis(null);
        stopCamera();
        return dataUrl;
      }
    }
    return null;
  };

  const capturePhoto = () => {
    capturePhotoFromVideo();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      stopCamera();
      const reader = new FileReader();
      reader.onloadend = () => {
        const rawDataUrl = reader.result as string;
        const img = new Image();
        img.onload = () => {
          const normalized = drawNormalizedPortrait3x4(img, img.naturalWidth, img.naturalHeight, false);
          invalidatePhotoFlow();
          setImage(normalized || rawDataUrl);
          setShowTryOn(false);
          setSelectedOverlay(null);
          setGeneratedLooks({});
          setGeneratedLooksSide({});
          setGeneratedLooksBack({});
          setAnalysis(null);
        };
        img.onerror = () => {
          invalidatePhotoFlow();
          setImage(rawDataUrl);
          setShowTryOn(false);
          setSelectedOverlay(null);
          setGeneratedLooks({});
          setGeneratedLooksSide({});
          setGeneratedLooksBack({});
          setAnalysis(null);
        };
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(file);
    }
  };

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
      startCamera(false);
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
      startCamera(false);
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
        {/* Clean, Practical 1-Row Header */}
        <div className="flex flex-wrap items-center justify-between mb-5 gap-3">
          <div>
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
              <div className="lg:col-span-7 space-y-4">
                <div className="relative bg-surface-container-high rounded-2xl border border-outline-variant/20 overflow-hidden shadow-2xl select-none flex flex-col">
                  {isCameraOpen || !image ? (
                    <div className="flex flex-col">
                      {/* Dedicated Top Chrome Bar (Outside camera feed so framing stays 100% clear) */}
                      <div className="bg-surface border-b border-outline-variant/20 px-3 py-2.5 flex items-center justify-between gap-2">
                        <button
                          onClick={() => fileInputRef.current?.click()}
                          className="bg-surface-container-high hover:bg-primary/15 text-on-surface px-3 py-2 rounded-lg text-xs font-label uppercase tracking-wider border border-outline-variant/25 flex items-center gap-1.5 transition-all"
                        >
                          <Upload size={14} className="text-primary" />
                          <span>Subir de Galería</span>
                        </button>

                        {image && (
                          <button
                            onClick={stopCamera}
                            className="bg-surface-container-high hover:bg-primary/15 text-primary px-3.5 py-2 rounded-lg text-xs font-label uppercase tracking-wider font-bold border border-primary/30"
                          >
                            Ver mi Foto
                          </button>
                        )}
                      </div>

                      {/* Unobstructed 3:4 Camera Viewport */}
                      <div className="relative w-full aspect-[3/4] max-h-[680px] bg-black flex flex-col overflow-hidden">
                        <video
                          ref={videoRef}
                          autoPlay
                          playsInline
                          muted
                          className={`w-full h-full object-cover scale-x-[-1] ${
                            cameraStreamActive ? 'opacity-100' : 'opacity-0 absolute inset-0'
                          }`}
                        />

                        {/* Face Framing Guide Overlay */}
                        <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center">
                          <div className="w-56 h-72 md:w-64 md:h-80 border-2 border-dashed border-primary/50 rounded-full shadow-[0_0_40px_rgba(0,0,0,0.45)]" />
                        </div>

                        {!cameraStreamActive && (
                          <div className="relative z-20 flex-1 flex flex-col items-center justify-center p-6 text-center">
                            <div className="w-20 h-20 rounded-full bg-primary/15 border border-primary/40 flex items-center justify-center text-primary mb-5 shadow-xl">
                              <Camera size={36} />
                            </div>
                            <h3 className="serif-display text-2xl md:text-3xl text-white mb-2">
                              Cámara del Espejo Lista
                            </h3>
                            <p className="text-white/70 text-xs md:text-sm max-w-sm mb-6 leading-relaxed">
                              Pulsa para encender tu cámara frontal o hacerte la foto al instante y probar cualquier corte o barba sobre tu rostro.
                            </p>
                            <div className="flex flex-col sm:flex-row items-center gap-3">
                              <button
                                onClick={() => startCamera(false)}
                                className="bg-primary text-on-primary px-7 py-4 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:scale-105 transition-all flex items-center gap-2.5 shadow-xl"
                              >
                                <Camera size={16} />
                                <span>Hacerme Foto Ahora</span>
                              </button>
                              <button
                                onClick={() => fileInputRef.current?.click()}
                                className="bg-white/10 hover:bg-white/15 text-white border border-white/20 px-5 py-4 rounded-xl font-label uppercase text-xs tracking-wider font-bold transition-all flex items-center gap-2"
                              >
                                <Upload size={15} />
                                <span>Elegir Foto</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Dedicated Bottom Shutter Bar (Outside video frame) */}
                      {cameraStreamActive && (
                        <div className="bg-surface border-t border-outline-variant/20 py-3 px-4 flex items-center justify-center gap-4">
                          <button
                            onClick={capturePhoto}
                            className="bg-primary text-on-primary px-7 py-3 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:bg-primary/90 active:scale-95 transition-all shadow-lg flex items-center gap-2"
                          >
                            <Camera size={16} />
                            <span>Hacer Foto Ahora</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ) : viewMode === 'single' ? (
                    <div className="flex flex-col w-full">
                      {/* DEDICATED TOP TOOLBAR — Completely OUTSIDE the photo so hair & forehead are 100% unobstructed */}
                      <div className="bg-surface border-b border-outline-variant/20 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => startCamera(false)}
                            className="bg-primary text-on-primary hover:bg-primary/90 px-3 py-1.5 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold flex items-center gap-1.5 transition-all"
                          >
                            <Camera size={13} />
                            <span>Repetir</span>
                          </button>

                          <button
                            onClick={() => fileInputRef.current?.click()}
                            className="bg-surface-container-high hover:bg-primary/15 text-on-surface px-3 py-1.5 rounded-lg text-[11px] font-label uppercase tracking-wider border border-outline-variant/25 flex items-center gap-1.5 transition-all"
                          >
                            <Upload size={13} />
                            <span>Subir</span>
                          </button>
                        </div>

                        {showTryOn && activeGeneratedImage && !isGeneratingTryOn && (
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => setCompareMode(compareMode === 'slider' ? 'clean' : 'slider')}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold border transition-all flex items-center gap-1 ${
                                compareMode === 'slider'
                                  ? 'bg-primary text-on-primary border-primary'
                                  : 'bg-surface-container-high text-on-surface border-outline-variant/25 hover:border-primary'
                              }`}
                            >
                              <Columns size={13} />
                              <span>{compareMode === 'slider' ? 'Cortina' : 'Comparar'}</span>
                            </button>

                            <button
                              onClick={handleShareComparisonCard}
                              disabled={isGeneratingShareCard}
                              className="bg-surface-container-high hover:bg-primary hover:text-on-primary text-primary px-2.5 py-1.5 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold border border-primary/35 transition-all flex items-center gap-1"
                              title="Compartir tarjeta comparativa Antes/Después por WhatsApp"
                            >
                              {isGeneratingShareCard ? <Loader2 size={13} className="animate-spin" /> : <Share2 size={13} />}
                              <span className="hidden sm:inline">Compartir</span>
                            </button>

                            <button
                              onClick={handleSaveLook}
                              disabled={isSavingLook}
                              className="bg-surface-container-high hover:bg-primary hover:text-on-primary text-on-surface p-1.5 rounded-lg border border-outline-variant/25 transition-all disabled:opacity-50"
                              title="Guardar en Mis Looks"
                            >
                              {isSavingLook ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <Heart
                                  size={14}
                                  className={
                                    savedLooks.some(l => l.styleId === selectedOverlay && l.perspective === perspective)
                                      ? "fill-red-500 text-red-500"
                                      : ""
                                  }
                                />
                              )}
                            </button>

                            <button
                              onClick={handleDownloadLook}
                              className="bg-surface-container-high hover:bg-primary hover:text-on-primary text-on-surface p-1.5 rounded-lg border border-outline-variant/25 transition-all"
                              title="Descargar imagen"
                            >
                              <Download size={14} />
                            </button>

                            {canShareLook && (
                              <button
                                onClick={handleShareLook}
                                disabled={isSharingLook}
                                className="bg-surface-container-high hover:bg-primary hover:text-on-primary text-on-surface p-1.5 rounded-lg border border-outline-variant/25 transition-all disabled:opacity-50"
                                title="Compartir este look"
                              >
                                {isSharingLook ? <Loader2 size={14} className="animate-spin" /> : <Share size={14} />}
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* 100% UNOBSTRUCTED 3:4 PHOTO VIEWPORT */}
                      <div className="relative w-full aspect-[3/4] max-h-[680px] bg-black overflow-hidden">
                        {image && showTryOn && activeGeneratedImage && compareMode === 'slider' && !showOriginal ? (
                          <BeforeAfter beforeSrc={image} afterSrc={activeGeneratedImage} />
                        ) : (
                          <img
                            src={
                              showTryOn && activeGeneratedImage && !showOriginal
                                ? activeGeneratedImage
                                : image
                            }
                            className="w-full h-full object-cover"
                            alt="Vista del Espejo"
                          />
                        )}
                      </div>

                      {/* COMPACT BOTTOM BAR — Angles + Growth Simulator + Duel A/B */}
                      {showTryOn && selectedOverlay && !isGeneratingTryOn && (
                        <div className="bg-surface border-t border-outline-variant/20 px-3 py-2.5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="bg-surface-container-high p-1 rounded-xl border border-outline-variant/20 flex items-center gap-1">
                              {(['front', 'side', 'back'] as const).map((angle) => {
                                const label = angle === 'front' ? 'Frente' : angle === 'side' ? 'Perfil' : 'Nuca';
                                const isCached =
                                  angle === 'front'
                                    ? Boolean(generatedLooks[selectedOverlay])
                                    : angle === 'side'
                                      ? Boolean(generatedLooksSide[selectedOverlay])
                                      : Boolean(generatedLooksBack[selectedOverlay]);

                                return (
                                  <button
                                    key={angle}
                                    onClick={() => {
                                      if (angle !== perspective) {
                                        if (angle !== 'front') setCompareMode('clean');
                                        handleTryOn(selectedOverlay, angle, false, undefined, 'fresh');
                                      }
                                    }}
                                    className={`px-3 py-1 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold transition-all flex items-center gap-1 ${
                                      perspective === angle
                                        ? 'bg-primary text-on-primary shadow'
                                        : 'text-on-surface-variant hover:text-on-surface'
                                    }`}
                                  >
                                    <span>{label}</span>
                                    {isCached && (
                                      <Check size={10} className={perspective === angle ? 'text-on-primary' : 'text-primary'} />
                                    )}
                                  </button>
                                );
                              })}
                            </div>

                            {Object.keys(generatedLooks).length > 1 && (
                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={openDuelMode}
                                  className="bg-primary text-on-primary hover:bg-primary/90 px-3 py-1.5 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold transition-all flex items-center gap-1"
                                >
                                  <Columns size={12} />
                                  <span>Duelo A/B</span>
                                </button>
                                <button
                                  onClick={() => setViewMode('gallery')}
                                  className="bg-surface-container-high text-on-surface hover:text-primary px-2.5 py-1.5 rounded-lg border border-outline-variant/25 text-[11px] font-label uppercase font-bold transition-all"
                                >
                                  ({Object.keys(generatedLooks).length})
                                </button>
                              </div>
                            )}
                          </div>

                          {perspective === 'front' && (
                            <div className="pt-1.5 border-t border-outline-variant/15 flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[10px] font-label uppercase tracking-wider text-on-surface-variant flex items-center gap-1 font-bold">
                                <Clock size={12} className="text-primary" />
                                <span>Crecimiento:</span>
                              </span>
                              <div className="bg-surface-container-high p-1 rounded-xl border border-outline-variant/20 flex items-center gap-1">
                                {(
                                  [
                                    { id: 'fresh', label: 'Día 1' },
                                    { id: '2weeks', label: '+2 Sem' },
                                    { id: '4weeks', label: '+4 Sem' }
                                  ] as { id: GrowthStage; label: string }[]
                                ).map((st) => {
                                  const isStageCached =
                                    st.id === 'fresh'
                                      ? Boolean(generatedLooks[selectedOverlay])
                                      : st.id === '2weeks'
                                        ? Boolean(generatedLooks2Weeks[selectedOverlay])
                                        : Boolean(generatedLooks4Weeks[selectedOverlay]);

                                  return (
                                    <button
                                      key={st.id}
                                      onClick={() => {
                                        if (growthStage !== st.id) {
                                          handleTryOn(selectedOverlay, 'front', false, undefined, st.id);
                                        }
                                      }}
                                      className={`px-2.5 py-1 rounded-lg text-[10px] font-label uppercase tracking-wider font-bold transition-all flex items-center gap-1 tabular-nums ${
                                        growthStage === st.id
                                          ? 'bg-primary text-on-primary shadow'
                                          : 'text-on-surface-variant hover:text-on-surface'
                                      }`}
                                    >
                                      <span>{st.label}</span>
                                      {isStageCached && (
                                        <Check size={10} className={growthStage === st.id ? 'text-on-primary' : 'text-primary'} />
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : viewMode === 'duel' ? (
                    /* A vs B Side-by-Side Look Duel */
                    <div className="w-full h-full p-5 sm:p-6 overflow-y-auto bg-surface-container-low flex-1 flex flex-col">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                        <div>
                          <span className="text-[10px] font-label uppercase tracking-[0.2em] text-primary font-bold block">
                            Comparativa Directa
                          </span>
                          <h4 className="serif-display text-xl text-on-surface">Duelo de Looks (A vs B)</h4>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={handleShareComparisonCard}
                            disabled={isGeneratingShareCard}
                            className="bg-primary text-on-primary hover:bg-primary/90 px-3 py-1.5 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold transition-all flex items-center gap-1.5 shadow"
                          >
                            {isGeneratingShareCard ? <Loader2 size={13} className="animate-spin" /> : <Share2 size={13} />}
                            <span>Enviar Comparativa por WhatsApp</span>
                          </button>
                          <button
                            onClick={() => setViewMode('single')}
                            className="text-xs font-label uppercase tracking-wider text-primary hover:underline flex items-center gap-1"
                          >
                            Espejo Único
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:gap-4 flex-1">
                        {[0, 1].map((slotIdx) => {
                          const currentKey = duelPair[slotIdx];
                          const isOriginalSlot = currentKey === '__original__';
                          const imgSrc = isOriginalSlot ? image : generatedLooks[currentKey];
                          const slotLabel = slotIdx === 0 ? 'Opción A' : 'Opción B';

                          return (
                            <div
                              key={slotIdx}
                              className="bg-surface rounded-xl border border-outline-variant/25 overflow-hidden flex flex-col shadow-lg"
                            >
                              <div className="p-2.5 border-b border-outline-variant/15 bg-surface-container-high">
                                <span className="text-[10px] font-label uppercase tracking-widest text-primary font-bold block mb-1">
                                  {slotLabel}
                                </span>
                                <select
                                  value={currentKey}
                                  onChange={(e) => {
                                    const next: [string, string] = [...duelPair] as [string, string];
                                    next[slotIdx] = e.target.value;
                                    setDuelPair(next);
                                  }}
                                  className="w-full bg-surface border border-outline-variant/25 rounded-lg px-2 py-1.5 text-xs text-on-surface focus:border-primary outline-none"
                                >
                                  {image && <option value="__original__">Foto Original</option>}
                                  {Object.keys(generatedLooks).map((k) => (
                                    <option key={k} value={k}>
                                      {getStyleName(k)}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div className="relative aspect-[3/4] sm:aspect-[4/5] bg-black flex-1 overflow-hidden">
                                {imgSrc && (
                                  <img
                                    src={imgSrc}
                                    alt={isOriginalSlot ? 'Foto Original' : getStyleName(currentKey)}
                                    className="w-full h-full object-cover"
                                  />
                                )}
                              </div>

                              <div className="p-2.5 bg-surface border-t border-outline-variant/15">
                                <button
                                  onClick={() => {
                                    if (!isOriginalSlot) {
                                      setSelectedOverlay(currentKey);
                                      setPerspective('front');
                                      setShowTryOn(true);
                                    }
                                    setViewMode('single');
                                  }}
                                  className="w-full bg-primary/15 hover:bg-primary text-primary hover:text-on-primary py-2 px-3 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold transition-all"
                                >
                                  {isOriginalSlot ? 'Ver Foto Original' : 'Elegir este Look'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    /* Gallery / Mosaic View of Generated Looks */
                    <div className="w-full h-full p-6 overflow-y-auto bg-surface-container-low flex-1">
                      <div className="flex items-center justify-between mb-4">
                        <h4 className="serif-display text-xl text-on-surface">Comparativa de Looks Probados</h4>
                        <div className="flex items-center gap-3">
                          {Object.keys(generatedLooks).length > 1 && (
                            <button
                              onClick={openDuelMode}
                              className="text-xs font-label uppercase tracking-wider text-primary hover:underline font-bold"
                            >
                              Duelo A vs B
                            </button>
                          )}
                          <button
                            onClick={() => setViewMode('single')}
                            className="text-xs font-label uppercase tracking-wider text-on-surface-variant hover:text-primary"
                          >
                            Espejo Único
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        {image && (
                          <div className="relative aspect-[4/5] rounded-xl overflow-hidden border border-outline-variant/20 shadow-lg">
                            <img src={image} className="w-full h-full object-cover" alt="Original" />
                            <div className="absolute bottom-0 left-0 w-full bg-black/70 backdrop-blur-sm p-2.5 text-center">
                              <span className="text-xs text-white font-label uppercase tracking-wider">Foto Original</span>
                            </div>
                          </div>
                        )}
                        {Object.entries(generatedLooks).map(([styleKey, genImg]) => (
                          <div
                            key={styleKey}
                            onClick={() => {
                              setSelectedOverlay(styleKey);
                              setPerspective('front');
                              setViewMode('single');
                            }}
                            className={`relative aspect-[4/5] rounded-xl overflow-hidden border transition-all cursor-pointer ${
                              selectedOverlay === styleKey
                                ? 'border-primary ring-2 ring-primary/30'
                                : 'border-outline-variant/20 hover:border-primary/50'
                            }`}
                          >
                            <img src={genImg} className="w-full h-full object-cover" alt={getStyleName(styleKey)} />
                            <div className="absolute bottom-0 left-0 w-full bg-black/75 backdrop-blur-sm p-2.5 text-center">
                              <span className="text-xs text-white font-label uppercase tracking-wider font-bold">
                                {getStyleName(styleKey)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Loading Overlay */}
                  {(isAnalyzing || isGeneratingTryOn) && (
                    <div className="absolute inset-0 bg-black/75 backdrop-blur-sm overflow-hidden flex flex-col items-center justify-center text-center p-8 z-40">
                      {/* Mientras se genera un look (ni caché ni pre-generación),
                          la foto del cliente queda de fondo con un barrido de
                          brillo animado: se ve que «algo se está creando». */}
                      {isGeneratingTryOn && !isAnalyzing && image && (
                        <>
                          <img
                            src={image}
                            alt=""
                            aria-hidden="true"
                            className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
                            draggable={false}
                          />
                          <div className="tryon-shine" aria-hidden="true" />
                        </>
                      )}
                      <div className="relative z-10 flex flex-col items-center">
                        <Loader2 size={44} className="text-primary animate-spin mb-5" />
                        <h3 className="serif-display text-2xl text-white mb-2">
                          {isAnalyzing ? 'Analizando Estructura Facial...' : `Esculpiendo ${getStyleName(generatingStyleId || activeStyleKey)}...`}
                        </h3>
                        {isAnalyzing ? (
                          <p className="text-white/70 text-sm max-w-md">
                            Estudiando proporciones de mandíbula, frente y densidad capilar para recomendarte tus 3 cortes ideales.
                          </p>
                        ) : (
                          <TryOnPhases />
                        )}
                      </div>
                    </div>
                  )}

                  {/* Error Banner */}
                  {generationError && !isGeneratingTryOn && (
                    <div className="absolute inset-x-6 bottom-6 bg-red-950/95 border border-red-500/40 p-4 rounded-xl z-40 flex items-center justify-between gap-4 shadow-2xl">
                      <div className="flex items-center gap-3 text-left">
                        <Info size={18} className="text-red-300 shrink-0" />
                        <p className="text-white text-xs leading-relaxed">{generationError}</p>
                      </div>
                      <button
                        onClick={() => setGenerationError(null)}
                        className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded text-xs font-label uppercase tracking-wider shrink-0"
                      >
                        Cerrar
                      </button>
                    </div>
                  )}
                </div>
                <canvas ref={canvasRef} className="hidden" />
              </div>

              {/* RIGHT COLUMN: STREAMLINED 3-TAB PRACTICAL CONTROL PANEL */}
              <div className="lg:col-span-5 space-y-4">
                <div className="bg-surface-container-high p-4 sm:p-5 rounded-2xl border border-outline-variant/20 shadow-lg space-y-4">
                  {/* Top 3-Tab Mode Selector: Catálogo | Asesoría IA | Foto Ref. */}
                  <div className="grid grid-cols-3 gap-1 bg-surface p-1 rounded-xl border border-outline-variant/20">
                    <button
                      onClick={() => setActivePanelTab('catalog')}
                      className={`py-2 px-2 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold transition-all flex items-center justify-center gap-1.5 ${
                        activePanelTab === 'catalog'
                          ? 'bg-primary text-on-primary shadow'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      <Scissors size={13} />
                      <span>Catálogo</span>
                    </button>
                    <button
                      onClick={() => setActivePanelTab('pro')}
                      className={`py-2 px-2 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold transition-all flex items-center justify-center gap-1.5 ${
                        activePanelTab === 'pro'
                          ? 'bg-primary text-on-primary shadow'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      <Sparkles size={13} />
                      <span>Asesoría IA</span>
                    </button>
                    <button
                      onClick={() => setActivePanelTab('reference')}
                      className={`py-2 px-2 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold transition-all flex items-center justify-center gap-1.5 ${
                        activePanelTab === 'reference'
                          ? 'bg-primary text-on-primary shadow'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      <ImagePlus size={13} />
                      <span>Foto Ref.</span>
                    </button>
                  </div>

                  {/* TAB 1: CATÁLOGO DIRECTO (2-TAP WORKFLOW) */}
                  {activePanelTab === 'catalog' && (
                    <div className="space-y-3.5">
                      {/* Category Switch + Live Price/Duration */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 bg-surface p-1 rounded-lg border border-outline-variant/15">
                          {(['both', 'hair', 'beard'] as const).map((cat) => (
                            <button
                              key={cat}
                              onClick={() => handleCategoryChange(cat)}
                              className={`px-2.5 py-1 rounded-md text-[10px] font-label uppercase tracking-wider font-bold transition-all ${
                                category === cat
                                  ? 'bg-primary/20 text-primary'
                                  : 'text-on-surface-variant hover:text-on-surface'
                              }`}
                            >
                              {cat === 'both' ? 'Pelo + Barba' : cat === 'hair' ? 'Pelo' : 'Barba'}
                            </button>
                          ))}
                        </div>

                        <div className="text-xs font-mono tabular-nums text-primary font-bold whitespace-nowrap">
                          {estimates.duration} min · €{estimates.price}
                        </div>
                      </div>

                      {/* Scrollable Visual Style Grids so Primary CTA stays immediately reachable */}
                      <div className="space-y-4 max-h-[370px] overflow-y-auto pr-1">
                        {(category === 'hair' || category === 'both') && (
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-[11px] font-label uppercase tracking-wider text-on-surface-variant">
                                Pelo: <strong className="text-primary">{HAIRCUT_STYLES.find(s => s.id === selectedHairId)?.name.split('/')[0]}</strong>
                              </span>
                              {ageGroup !== 'auto' && (
                                <button
                                  onClick={() => setFilterByAge(!filterByAge)}
                                  className="text-[10px] font-label uppercase text-primary hover:underline font-bold"
                                >
                                  {filterByAge ? 'Ver todos' : `Solo ${ageGroup}`}
                                </button>
                              )}
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              {visibleHaircuts.map((style) => {
                                const isSelected = selectedHairId === style.id;
                                const isFullBodyShot = style.id === 'flow';
                                return (
                                  <div key={style.id} className="relative">
                                  <button
                                    onClick={() => {
                                      setSelectedHairId(style.id);
                                      setUseCustomReference(false);
                                      scheduleAutoTryOn(category === 'both' ? `${style.id}+${selectedBeardId}` : style.id);
                                    }}
                                    className={`group relative w-full h-full rounded-xl overflow-hidden border text-left transition-all flex flex-col bg-surface ${
                                      isSelected
                                        ? 'border-primary ring-2 ring-primary/40 shadow-md'
                                        : 'border-outline-variant/25 hover:border-primary/50 opacity-90 hover:opacity-100'
                                    }`}
                                  >
                                    <div className="aspect-[4/4.2] w-full bg-black relative overflow-hidden">
                                      <img
                                        src={style.image}
                                        alt={style.name}
                                        className={`w-full h-full object-cover ${
                                          isFullBodyShot
                                            ? 'object-[50%_6%] scale-[2.25] origin-top'
                                            : 'object-top'
                                        } group-hover:scale-105 transition-transform duration-300`}
                                        referrerPolicy="no-referrer"
                                      />
                                    </div>
                                    <div
                                      className={`px-1.5 py-1.5 w-full border-t transition-colors ${
                                        isSelected
                                          ? 'bg-primary/15 border-primary/30 text-primary'
                                          : 'bg-surface border-outline-variant/15 text-on-surface'
                                      }`}
                                    >
                                      <span className="block text-[10px] font-bold leading-tight truncate">
                                        {style.name.split('/')[0].trim()}
                                      </span>
                                    </div>
                                  </button>
                                  <a
                                    href={brand.brandSlug ? brandStylePath(brand.brandSlug, style.id) : stylePath(style.id)}
                                    className="absolute top-1.5 right-1.5 z-10 bg-black/55 text-white backdrop-blur-sm text-[9px] font-label uppercase tracking-wider font-bold px-2 py-1 rounded-full hover:bg-primary transition-colors"
                                  >
                                    Ver ficha
                                  </a>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {(category === 'beard' || category === 'both') && (
                          <div>
                            <span className="text-[11px] font-label uppercase tracking-wider text-on-surface-variant mb-2 block">
                              Barba: <strong className="text-primary">{BEARD_STYLES.find(s => s.id === selectedBeardId)?.name.split('/')[0]}</strong>
                            </span>
                            <div className="grid grid-cols-3 gap-2">
                              {visibleBeards.map((style) => {
                                const isSelected = selectedBeardId === style.id;
                                return (
                                  <div key={style.id} className="relative">
                                  <button
                                    onClick={() => {
                                      setSelectedBeardId(style.id);
                                      setUseCustomReference(false);
                                      scheduleAutoTryOn(category === 'both' ? `${selectedHairId}+${style.id}` : style.id);
                                    }}
                                    className={`group relative w-full h-full rounded-xl overflow-hidden border text-left transition-all flex flex-col bg-surface ${
                                      isSelected
                                        ? 'border-primary ring-2 ring-primary/40 shadow-md'
                                        : 'border-outline-variant/25 hover:border-primary/50 opacity-90 hover:opacity-100'
                                    }`}
                                  >
                                    <div className="aspect-square w-full bg-black relative overflow-hidden">
                                      <img
                                        src={style.image}
                                        alt={style.name}
                                        className={`w-full h-full object-cover ${
                                          style.id === 'beard-clean-shave' ? 'object-[50%_35%]' : 'object-[50%_65%]'
                                        } group-hover:scale-105 transition-transform duration-300`}
                                        referrerPolicy="no-referrer"
                                      />
                                    </div>
                                    <div
                                      className={`px-1.5 py-1.5 w-full border-t transition-colors ${
                                        isSelected
                                          ? 'bg-primary/15 border-primary/30 text-primary'
                                          : 'bg-surface border-outline-variant/15 text-on-surface'
                                      }`}
                                    >
                                      <span className="block text-[10px] font-bold leading-tight truncate">
                                        {style.name.split('/')[0].trim()}
                                      </span>
                                    </div>
                                  </button>
                                  <a
                                    href={brand.brandSlug ? brandStylePath(brand.brandSlug, style.id) : stylePath(style.id)}
                                    className="absolute top-1.5 right-1.5 z-10 bg-black/55 text-white backdrop-blur-sm text-[9px] font-label uppercase tracking-wider font-bold px-2 py-1 rounded-full hover:bg-primary transition-colors"
                                  >
                                    Ver ficha
                                  </a>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* SINGLE PROMINENT PRIMARY CTA */}
                      <button
                        onClick={() => handleTryOn(activeStyleKey, perspective, true)}
                        disabled={isGeneratingTryOn}
                        className="w-full bg-primary text-on-primary py-3.5 px-4 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:bg-primary/90 transition-all flex items-center justify-center gap-2 shadow-lg disabled:opacity-40"
                      >
                        {isGeneratingTryOn ? <Loader2 size={15} className="animate-spin" /> : <Scissors size={15} />}
                        <span>Probar en el Espejo</span>
                      </button>

                      {/* COLLAPSIBLE ACCORDION: AJUSTES Y EXTRAS (Closed by default) */}
                      <div className="border-t border-outline-variant/15 pt-2.5">
                        <button
                          onClick={() => setShowExtrasPanel(!showExtrasPanel)}
                          className="w-full flex items-center justify-between text-xs font-label uppercase tracking-wider text-on-surface-variant hover:text-primary transition-colors py-1"
                        >
                          <span className="flex items-center gap-1.5 font-bold">
                            <SlidersHorizontal size={13} className="text-primary" />
                            <span>Ajustes y Extras (Degradado, Cejas, Canas)</span>
                            {activeModifiersCount > 0 && (
                              <span className="bg-primary text-on-primary text-[10px] px-1.5 py-0.5 rounded font-mono">
                                {activeModifiersCount}
                              </span>
                            )}
                          </span>
                          <ChevronDown
                            size={15}
                            className={`transition-transform ${showExtrasPanel ? 'rotate-180 text-primary' : ''}`}
                          />
                        </button>

                        {showExtrasPanel && (
                          <div className="pt-3 space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div>
                                <span className="text-[10px] text-on-surface-variant block mb-1">Degradado</span>
                                <div className="grid grid-cols-4 gap-1 bg-surface p-1 rounded-lg border border-outline-variant/15">
                                  {(['estandar', 'bajo', 'medio', 'alto'] as const).map((h) => (
                                    <button
                                      key={h}
                                      onClick={() => setFadeHeight(h)}
                                      className={`py-1 rounded text-[10px] font-label uppercase transition-all ${
                                        fadeHeight === h
                                          ? 'bg-primary text-on-primary font-bold'
                                          : 'text-on-surface-variant hover:text-on-surface'
                                      }`}
                                    >
                                      {h === 'estandar' ? 'Base' : h}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              <div>
                                <span className="text-[10px] text-on-surface-variant block mb-1">Acabado</span>
                                <div className="grid grid-cols-3 gap-1 bg-surface p-1 rounded-lg border border-outline-variant/15">
                                  {(['natural', 'texturizado', 'pulido'] as const).map((f) => (
                                    <button
                                      key={f}
                                      onClick={() => setFinishType(f)}
                                      className={`py-1 rounded text-[10px] font-label uppercase transition-all ${
                                        finishType === f
                                          ? 'bg-primary text-on-primary font-bold'
                                          : 'text-on-surface-variant hover:text-on-surface'
                                      }`}
                                    >
                                      {f === 'texturizado' ? 'Textura' : f}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-1.5">
                              {BARBER_EXTRAS.map((extra) => {
                                const isSelected = selectedExtraIds.includes(extra.id);
                                return (
                                  <button
                                    key={extra.id}
                                    onClick={() => toggleExtra(extra.id)}
                                    className={`p-2 rounded-lg border text-left transition-all flex items-center justify-between gap-1.5 ${
                                      isSelected
                                        ? 'border-primary bg-primary/12 text-on-surface'
                                        : 'border-outline-variant/20 bg-surface text-on-surface-variant hover:border-primary/40'
                                    }`}
                                  >
                                    <span className="text-[11px] font-bold truncate">{extra.shortName}</span>
                                    <span className="text-[10px] font-mono tabular-nums text-primary font-bold shrink-0">
                                      +€{extra.price}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>

                            <input
                              type="text"
                              value={customInstructions}
                              onChange={(e) => setCustomInstructions(e.target.value)}
                              placeholder="Nota opcional (ej: raya a la izquierda, patilla en punta...)"
                              className="w-full bg-surface border border-outline-variant/20 rounded-lg px-3 py-2 text-xs text-on-surface focus:border-primary outline-none"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* TAB 2: ASESORÍA BARBERO PRO IA */}
                  {activePanelTab === 'pro' && (
                    <div className="space-y-3.5">
                      <div className="bg-surface p-3.5 rounded-xl border border-outline-variant/15 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-label uppercase tracking-wider text-primary font-bold flex items-center gap-1.5">
                            <Award size={13} />
                            <span>Tu Perfil Rápido</span>
                          </span>
                          <div className="flex items-center gap-1">
                            {(['both', 'hair', 'beard'] as const).map((cat) => (
                              <button
                                key={cat}
                                onClick={() => handleCategoryChange(cat)}
                                className={`px-2 py-0.5 rounded text-[10px] font-label uppercase font-bold ${
                                  category === cat
                                    ? 'bg-primary text-on-primary'
                                    : 'text-on-surface-variant hover:text-on-surface'
                                }`}
                              >
                                {cat === 'both' ? 'Todo' : cat === 'hair' ? 'Pelo' : 'Barba'}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <span className="text-[10px] font-label uppercase tracking-wider text-on-surface-variant block mb-1">
                            Edad
                          </span>
                          <div className="grid grid-cols-5 gap-1 bg-surface-container-high p-1 rounded-lg border border-outline-variant/15">
                            {AGE_GROUPS.map((grp) => (
                              <button
                                key={grp.id}
                                onClick={() => {
                                  setAgeGroup(grp.id);
                                  if (grp.id === 'auto') setFilterByAge(false);
                                }}
                                className={`py-1.5 rounded text-[10px] font-label uppercase transition-all tabular-nums ${
                                  ageGroup === grp.id
                                    ? 'bg-primary text-on-primary font-bold'
                                    : 'text-on-surface-variant hover:text-on-surface'
                                }`}
                              >
                                {grp.shortLabel}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <span className="text-[10px] font-label uppercase tracking-wider text-on-surface-variant block mb-1">
                              Estilo
                            </span>
                            <div className="grid grid-cols-3 gap-1 bg-surface-container-high p-1 rounded-lg border border-outline-variant/15">
                              {STYLE_VIBES.map((v) => (
                                <button
                                  key={v.id}
                                  onClick={() => setStyleVibe(v.id)}
                                  className={`py-1 rounded text-[10px] font-label transition-all ${
                                    styleVibe === v.id
                                      ? 'bg-primary text-on-primary font-bold'
                                      : 'text-on-surface-variant hover:text-on-surface'
                                  }`}
                                >
                                  {v.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div>
                            <span className="text-[10px] font-label uppercase tracking-wider text-on-surface-variant block mb-1">
                              Peinado Diario
                            </span>
                            <div className="grid grid-cols-3 gap-1 bg-surface-container-high p-1 rounded-lg border border-outline-variant/15">
                              {MAINTENANCE_LEVELS.map((m) => (
                                <button
                                  key={m.id}
                                  onClick={() => setMaintenanceLevel(m.id)}
                                  className={`py-1.5 rounded text-[10px] font-label transition-all ${
                                    maintenanceLevel === m.id
                                      ? 'bg-primary text-on-primary font-bold'
                                      : 'text-on-surface-variant hover:text-on-surface'
                                  }`}
                                  title={m.hint}
                                >
                                  {m.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={handleAnalyze}
                          disabled={isAnalyzing}
                          className="w-full bg-primary text-on-primary py-3 px-4 rounded-xl font-label uppercase text-xs tracking-wider font-bold hover:bg-primary/90 transition-all flex items-center justify-center gap-2 shadow-lg disabled:opacity-40"
                        >
                          {isAnalyzing ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                          <span>Analizar y Recomendar mi Look</span>
                        </button>
                      </div>

                      {analysis && (
                        <div className="bg-surface p-4 rounded-xl border border-primary/35 space-y-3">
                          <div>
                            <span className="text-[10px] font-label uppercase tracking-[0.2em] text-primary font-bold block">
                              Veredicto del Barbero Pro
                            </span>
                            <p className="text-[11px] text-on-surface-variant">
                              Rostro {analysis.faceShape} · {analysis.hairType}
                            </p>
                            <h4 className="serif-display text-base text-on-surface leading-snug pt-1">
                              {analysis.proVerdict?.headline || analysis.advice}
                            </h4>
                          </div>

                          {analysis.recommendations && analysis.recommendations.length > 0 && (
                            <div className="space-y-1.5">
                              {analysis.recommendations.map((rec, idx) => (
                                <button
                                  key={rec.styleId}
                                  onClick={() => handleTryOn(rec.styleId)}
                                  disabled={isGeneratingTryOn}
                                  className={`w-full text-left p-2.5 rounded-lg border transition-all flex items-start justify-between gap-2 ${
                                    selectedOverlay === rec.styleId
                                      ? 'border-primary bg-primary/10'
                                      : 'border-outline-variant/20 bg-surface-container-low hover:border-primary/45'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <span className="text-[10px] font-label uppercase tracking-wider text-primary font-bold block">
                                      0{idx + 1} · {rec.tag || 'Recomendado'}
                                    </span>
                                    <span className="text-xs font-bold text-on-surface block truncate">
                                      {getStyleName(rec.styleId)}
                                    </span>
                                    {rec.reason && (
                                      <span className="text-[11px] text-on-surface-variant leading-snug block mt-0.5">
                                        {rec.reason}
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[10px] font-label uppercase text-primary font-bold shrink-0 pt-0.5">
                                    {generatedLooks[rec.styleId] ? 'Ver' : 'Probar'}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}

                          {analysis.recommendedExtras && analysis.recommendedExtras.length > 0 && (
                            <div className="pt-2 border-t border-outline-variant/15 flex flex-wrap gap-1.5">
                              {analysis.recommendedExtras
                                .map(id => BARBER_EXTRAS.find(e => e.id === id))
                                .filter(Boolean)
                                .map((extra) => {
                                  if (!extra) return null;
                                  const isActive = selectedExtraIds.includes(extra.id);
                                  return (
                                    <button
                                      key={extra.id}
                                      onClick={() => toggleExtra(extra.id)}
                                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-all flex items-center gap-1 ${
                                        isActive
                                          ? 'border-primary bg-primary text-on-primary font-bold'
                                          : 'border-outline-variant/25 bg-surface-container-high text-on-surface hover:border-primary/50'
                                      }`}
                                    >
                                      {isActive ? <Check size={11} /> : <Plus size={11} />}
                                      <span>{extra.shortName}</span>
                                    </button>
                                  );
                                })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 3: FOTO DE REFERENCIA (INSTAGRAM / GALERÍA) */}
                  {activePanelTab === 'reference' && (
                    <div className="bg-surface p-4 rounded-xl border border-primary/30 space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-label uppercase tracking-wider text-primary font-bold flex items-center gap-1.5">
                          <ImagePlus size={14} />
                          <span>Probar Foto de Referencia</span>
                        </span>
                        <button
                          onClick={() => referenceInputRef.current?.click()}
                          disabled={isAnalyzingReference}
                          className="bg-primary text-on-primary px-3 py-1.5 rounded-lg text-[10px] font-label uppercase tracking-wider font-bold transition-all flex items-center gap-1.5 shrink-0"
                        >
                          {isAnalyzingReference ? (
                            <>
                              <Loader2 size={12} className="animate-spin" />
                              <span>Leyendo...</span>
                            </>
                          ) : (
                            <>
                              <Upload size={12} />
                              <span>{referenceImage ? 'Cambiar' : 'Subir Foto'}</span>
                            </>
                          )}
                        </button>
                      </div>

                      {!referenceImage && !isAnalyzingReference && (
                        <button
                          onClick={() => referenceInputRef.current?.click()}
                          className="w-full py-8 px-4 border-2 border-dashed border-outline-variant/30 hover:border-primary/60 rounded-xl text-center space-y-2 transition-colors"
                        >
                          <Upload size={24} className="text-primary mx-auto" />
                          <p className="text-xs text-on-surface font-semibold">
                            Sube cualquier corte de Instagram o Pinterest
                          </p>
                          <p className="text-[11px] text-on-surface-variant">
                            La IA extrae la receta de máquina y tijera y te lo prueba en el espejo.
                          </p>
                        </button>
                      )}

                      {referenceImage && (
                        <div className="flex items-start gap-3">
                          <img
                            src={referenceImage}
                            alt="Referencia"
                            className="w-16 h-20 rounded-lg object-cover border border-primary/40 shrink-0 bg-black"
                          />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            {isAnalyzingReference ? (
                              <p className="text-xs text-primary font-medium">
                                Analizando números de máquina y tijera...
                              </p>
                            ) : referenceAnalysis ? (
                              <>
                                <span className="text-xs font-bold text-on-surface block">
                                  {referenceAnalysis.styleName}
                                </span>
                                <span className="text-[11px] text-on-surface-variant block leading-snug">
                                  {referenceAnalysis.summary}
                                </span>
                                <div className="flex items-center gap-2 pt-1">
                                  <button
                                    onClick={() => handleTryOn('custom-reference', 'front', false)}
                                    disabled={isGeneratingTryOn}
                                    className="bg-primary text-on-primary px-3 py-1.5 rounded-lg text-[10px] font-label uppercase tracking-wider font-bold hover:bg-primary/90 transition-all"
                                  >
                                    Probar en Mí
                                  </button>
                                  <button
                                    onClick={() => {
                                      setReferenceImage(null);
                                      setReferenceAnalysis(null);
                                      setUseCustomReference(false);
                                    }}
                                    className="text-[10px] text-on-surface-variant hover:text-red-400 font-label uppercase"
                                  >
                                    Quitar
                                  </button>
                                </div>
                              </>
                            ) : null}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 2. COMPACT BARBER RECIPE CARD + 2 CLEAR ACTIONS */}
                <div className="bg-surface-container-low p-4 rounded-2xl border border-primary/25 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText size={15} className="text-primary shrink-0" />
                      <h4 className="serif-display text-sm sm:text-base text-on-surface font-bold truncate">
                        Receta: {activeRecipe.title}
                      </h4>
                    </div>
                    <button
                      onClick={() => setShowBarberCardModal(true)}
                      className="text-[11px] font-label uppercase tracking-wider text-primary hover:underline flex items-center gap-1 shrink-0 font-bold"
                    >
                      <Maximize2 size={12} />
                      <span>Ampliar</span>
                    </button>
                  </div>

                  <div className="space-y-1.5 text-xs bg-surface p-3 rounded-xl border border-outline-variant/15">
                    <div>
                      <span className="text-on-surface-variant font-bold">Máquina: </span>
                      <span className="text-on-surface tabular-nums">{activeRecipe.clipperGuard}</span>
                    </div>
                    <div>
                      <span className="text-on-surface-variant font-bold">Tijera: </span>
                      <span className="text-on-surface tabular-nums">{activeRecipe.scissorWork}</span>
                    </div>
                    <div>
                      <span className="text-on-surface-variant font-bold">Contornos: </span>
                      <span className="text-on-surface">{activeRecipe.contours}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      data-custom-booking
                      onClick={() => onBookStyle(currentStyleForRecipe, selectedExtraIds)}
                      className="bg-gradient-to-r from-primary to-primary-container text-on-primary py-3 px-3 rounded-xl font-label uppercase text-[11px] tracking-wider font-bold hover:opacity-95 transition-all shadow-lg flex items-center justify-center gap-1.5"
                    >
                      <Scissors size={14} />
                      <span>Reservar (€{estimates.price})</span>
                    </button>

                    <a
                      href={buildWhatsappDirectUrl(
                        brand.shopWhatsapp,
                        [
                          `Hola ${brand.shopName || 'SEUBAST'} 💈`,
                          `Te envío mi Ficha Técnica generada en el Espejo Virtual IA:`,
                          ``,
                          `✂️ Estilo: ${activeRecipe.title}`,
                          `• Máquina / Laterales: ${activeRecipe.clipperGuard}`,
                          `• Tijera / Superior: ${activeRecipe.scissorWork}`,
                          `• Contornos: ${activeRecipe.contours}`,
                          selectedExtraIds.length > 0
                            ? `• Extras elegidos: ${selectedExtraIds
                                .map((id) => BARBER_EXTRAS.find((e) => e.id === id)?.name)
                                .filter(Boolean)
                                .join(', ')}`
                            : null,
                          recommendedProducts[0]
                            ? `• Producto recomendado: ${recommendedProducts[0].name} (€${recommendedProducts[0].price})`
                            : null,
                          customInstructions ? `• Nota cliente: ${customInstructions}` : null,
                          `• Estimación: ${estimates.duration} min · €${estimates.price}`
                        ]
                          .filter(Boolean)
                          .join('\n')
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-surface hover:bg-primary/15 text-primary border border-primary/40 py-3 px-3 rounded-xl font-label uppercase text-[11px] tracking-wider font-bold transition-all flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle size={14} />
                      <span className="truncate">WhatsApp</span>
                    </a>
                  </div>
                </div>
              </div>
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
              {!user ? (
                <div className="flex flex-col items-center justify-center text-center max-w-md mx-auto py-12">
                  <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-6">
                    <Bookmark size={28} className="text-primary" />
                  </div>
                  <h3 className="serif-display text-2xl text-on-surface mb-3">Guarda tus Looks Favoritos</h3>
                  <p className="text-on-surface-variant text-sm mb-8 leading-relaxed">
                    Inicia sesión con tu cuenta de Google para guardar tus simulaciones y mostrárselas directamente a tu barbero en el sillón.
                  </p>
                  <button
                    onClick={async () => {
                      const provider = new GoogleAuthProvider();
                      try {
                        await signInWithPopup(auth, provider);
                      } catch (error) {
                        console.error('Login failed', error);
                      }
                    }}
                    className="bg-primary text-on-primary px-8 py-4 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:bg-primary/90 transition-all shadow-lg flex items-center gap-2"
                  >
                    <User size={16} />
                    Iniciar Sesión con Google
                  </button>
                </div>
              ) : isLoadingSaved ? (
                <div className="flex flex-col items-center justify-center py-24 text-center">
                  <Loader2 size={40} className="text-primary animate-spin mb-4" />
                  <p className="text-on-surface-variant text-sm font-label uppercase tracking-widest">Cargando tus looks...</p>
                </div>
              ) : savedLooks.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center max-w-md mx-auto py-12">
                  <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-6">
                    <Heart size={28} className="text-primary/40" />
                  </div>
                  <h3 className="serif-display text-2xl text-on-surface mb-3">Tu colección está vacía</h3>
                  <p className="text-on-surface-variant text-sm mb-8 leading-relaxed">
                    Aún no has guardado ningún look. Pruébate diferentes estilos en el Espejo Virtual y pulsa el icono de corazón para coleccionarlos aquí.
                  </p>
                  <button
                    onClick={() => setShowSavedTab(false)}
                    className="bg-primary text-on-primary px-8 py-4 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:bg-primary/90 transition-all shadow-lg"
                  >
                    Ir al Espejo Virtual
                  </button>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-8 pb-4 border-b border-outline-variant/10">
                    <div>
                      <h3 className="serif-display text-2xl text-on-surface">Mis Looks Guardados</h3>
                      <p className="text-on-surface-variant text-xs mt-1">
                        Tus simulaciones listas para enseñar en la barbería o reservar cita.
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-primary font-bold">
                      {savedLooks.length} {savedLooks.length === 1 ? 'Look' : 'Looks'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                    {savedLooks.map((look) => (
                      <div
                        key={look.id}
                        className="bg-surface border border-outline-variant/15 rounded-2xl overflow-hidden shadow-lg flex flex-col group relative"
                      >
                        <div className="relative aspect-[4/5] bg-black overflow-hidden">
                          <img
                            src={compareLookId === look.id ? look.originalImage : look.generatedImage}
                            alt={look.styleName}
                            className="w-full h-full object-cover transition-all duration-300"
                            referrerPolicy="no-referrer"
                          />

                          <div className="absolute top-4 left-4 bg-black/70 text-white px-3 py-1 rounded text-[10px] font-label uppercase tracking-wider border border-white/10">
                            {look.perspective === 'front' ? 'Frente' : look.perspective === 'side' ? 'Perfil' : 'Nuca'}
                          </div>

                          <button
                            onClick={() => handleDeleteLook(look.id)}
                            className="absolute top-4 right-4 w-8 h-8 rounded-lg bg-black/70 text-white hover:text-red-400 flex items-center justify-center border border-white/10 transition-all z-20"
                            title="Eliminar Look"
                          >
                            <Trash2 size={14} />
                          </button>

                          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10">
                            <button
                              onPointerDown={() => setCompareLookId(look.id)}
                              onPointerUp={() => setCompareLookId(null)}
                              onPointerLeave={() => setCompareLookId(null)}
                              className="bg-black/80 text-white text-[10px] font-label uppercase tracking-wider px-4 py-2 rounded-lg border border-white/20 hover:border-primary transition-all shadow-xl whitespace-nowrap"
                            >
                              {compareLookId === look.id ? 'Viendo Original' : 'Mantén para ver Antes'}
                            </button>
                          </div>
                        </div>

                        <div className="p-5 flex-grow flex flex-col justify-between">
                          <div>
                            <h4 className="serif-display text-lg text-on-surface mb-1">{look.styleName}</h4>
                            <p className="text-on-surface-variant text-xs mb-4">
                              {look.category === 'both' ? 'Pelo + Barba' : look.category === 'hair' ? 'Corte de Pelo' : 'Arreglo de Barba'}
                            </p>
                          </div>

                          <button
                            data-custom-booking
                            onClick={() => onBookStyle(look.styleId)}
                            className="w-full bg-primary text-on-primary py-3 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:bg-primary/90 transition-all flex items-center justify-center gap-2 shadow-md"
                          >
                            <Scissors size={14} />
                            Reservar este Estilo
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* FULL-SCREEN "ENSEÑAR AL BARBERO" TECHNICAL CARD MODAL */}
      <AnimatePresence>
        {showBarberCardModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 sm:p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowBarberCardModal(false)}
              className="absolute inset-0 bg-black/90 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="relative w-full max-w-3xl bg-surface-container-high border border-primary/40 rounded-2xl shadow-2xl overflow-hidden z-10 max-h-[90vh] flex flex-col"
            >
              <div className="flex items-center justify-between p-5 border-b border-outline-variant/20 bg-surface">
                <div>
                  <span className="text-[10px] font-label uppercase tracking-[0.25em] text-primary font-bold block">
                    {(brand.shopName || 'SEUBAST').toUpperCase()} · FICHA DE SILLÓN PARA EL BARBERO
                  </span>
                  <h3 className="serif-display text-2xl text-on-surface font-bold">
                    {activeRecipe.title}
                  </h3>
                </div>
                <button
                  onClick={() => setShowBarberCardModal(false)}
                  className="p-2 text-on-surface-variant hover:text-primary transition-colors"
                >
                  <X size={24} />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-6">
                {image && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="relative aspect-[4/5] rounded-xl overflow-hidden border border-outline-variant/20 bg-black">
                      <img src={image} alt="Antes" className="w-full h-full object-cover" />
                      <span className="absolute top-3 left-3 bg-black/75 text-white px-3 py-1 rounded text-xs font-label uppercase tracking-wider">
                        Estado Inicial
                      </span>
                    </div>
                    <div className="relative aspect-[4/5] rounded-xl overflow-hidden border-2 border-primary bg-black">
                      <img
                        src={activeGeneratedImage || image}
                        alt="Resultado Objetivo"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-3 left-3 bg-primary text-on-primary px-3 py-1 rounded text-xs font-label uppercase tracking-wider font-bold">
                        Objetivo IA ({perspective === 'front' ? 'Frente' : perspective === 'side' ? 'Perfil' : 'Nuca'})
                      </span>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-surface p-5 rounded-xl border border-outline-variant/20">
                  <div>
                    <span className="text-xs font-label uppercase tracking-wider text-primary font-bold block mb-1">
                      1. Máquina y Degradado
                    </span>
                    <p className="text-sm text-on-surface leading-relaxed tabular-nums">
                      {activeRecipe.clipperGuard}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs font-label uppercase tracking-wider text-primary font-bold block mb-1">
                      2. Tijera y Zona Superior
                    </span>
                    <p className="text-sm text-on-surface leading-relaxed tabular-nums">
                      {activeRecipe.scissorWork}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs font-label uppercase tracking-wider text-primary font-bold block mb-1">
                      3. Contornos y Navaja
                    </span>
                    <p className="text-sm text-on-surface leading-relaxed">
                      {activeRecipe.contours}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs font-label uppercase tracking-wider text-primary font-bold block mb-1">
                      4. Notas y Visagismo
                    </span>
                    <p className="text-sm text-on-surface leading-relaxed">
                      {customInstructions || analysis?.barberTechnicalTip || 'Respetar caída natural y remolinos en coronilla.'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-5 border-t border-outline-variant/20 bg-surface flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {image && (
                    <button
                      onClick={handleDownloadLook}
                      className="bg-surface-container-high hover:bg-primary/20 text-on-surface border border-outline-variant/30 px-4 py-3 rounded-xl font-label uppercase text-xs tracking-wider font-bold transition-all flex items-center gap-2"
                    >
                      <Download size={15} />
                      <span>Guardar Foto</span>
                    </button>
                  )}
                  <a
                    href={buildWhatsappDirectUrl(
                      brand.shopWhatsapp,
                      `Ficha de Sillón ${brand.shopName || 'SEUBAST'}:\nEstilo: ${activeRecipe.title}\nMáquina: ${activeRecipe.clipperGuard}\nTijera: ${activeRecipe.scissorWork}\nContornos: ${activeRecipe.contours}\nEstimación: ${estimates.duration} min · €${estimates.price}`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-primary/15 hover:bg-primary text-primary hover:text-on-primary border border-primary/40 px-4 py-3 rounded-xl font-label uppercase text-xs tracking-wider font-bold transition-all flex items-center gap-2"
                  >
                    <MessageCircle size={15} />
                    <span>WhatsApp Barbería</span>
                  </a>
                </div>
                <button
                  data-custom-booking
                  onClick={() => {
                    setShowBarberCardModal(false);
                    onBookStyle(currentStyleForRecipe, selectedExtraIds);
                  }}
                  className="bg-primary text-on-primary px-8 py-3 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:bg-primary/90 transition-all shadow-lg flex items-center gap-2 ml-auto"
                >
                  <Scissors size={15} />
                  <span>Reservar este Corte</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
}
