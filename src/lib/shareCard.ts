// Tarjeta comparativa de looks para compartir (WhatsApp / redes):
// compone en un canvas la foto original y los looks generados con la
// marca de la barbería y la ficha técnica, e intenta compartirla con
// la Web Share API; si no puede, la descarga. Todo ocurre en el
// cliente: ninguna imagen sale a un servidor.
//
// Vivía como handler dentro de AIStylist; se extrae aquí como función
// pura de parámetros para partir el monolito sin cambiar el resultado.

import type { GrowthStage } from '../services/geminiService';

export interface ShareCardParams {
  image: string;
  generatedLooks: Record<string, string>;
  viewMode: 'single' | 'gallery' | 'duel';
  duelPair: [string, string];
  selectedOverlay: string | null;
  activeGeneratedImage: string | null;
  growthStage: GrowthStage;
  currentStyleForRecipe: string;
  getStyleName: (id: string) => string;
  recipeClipperGuard: string;
  brandName: string;
  brandDistrict: string;
}

// Generate & Share Branded Comparison Card for WhatsApp / Social ("¿Cuál me queda mejor?")
export async function shareComparisonCard(params: ShareCardParams): Promise<void> {
  const {
    image,
    generatedLooks,
    viewMode,
    duelPair,
    selectedOverlay,
    activeGeneratedImage,
    growthStage,
    currentStyleForRecipe,
    getStyleName,
    recipeClipperGuard,
    brandName,
    brandDistrict
  } = params;

  if (!image) return;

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
  const displayBrand = brandName.toUpperCase();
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
    `Ficha Técnica: ${recipeClipperGuard.slice(0, 85)}`,
    padX,
    headerH + panelH + 46
  );
  ctx.fillStyle = '#E9C176';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(
    `${displayBrand} · ${brandDistrict}`,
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
}
