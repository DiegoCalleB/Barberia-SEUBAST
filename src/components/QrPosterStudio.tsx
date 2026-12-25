import React, { useState, useEffect, useMemo } from 'react';
import QRCode from 'qrcode';
import {
  QrCode,
  Download,
  Copy,
  Check,
  Printer,
  Sun,
  Moon,
  Link2,
  Smartphone,
  Sparkles,
  Scissors
} from 'lucide-react';
import { useBrandStore, buildBrandedAppUrl } from '../lib/brandStore';

type PosterPlacement = 'waiting' | 'mirror' | 'window';
type PosterTheme = 'obsidian' | 'paper';

// Valor del parámetro ?origen= de la URL codificada en el QR según dónde
// cuelga el cartel, para poder medir qué ubicación trae clientes. La app
// lo captura al hidratar la marca (brandOrigen en brandStore).
const PLACEMENT_ORIGEN: Record<PosterPlacement, string> = {
  waiting: 'espera',
  mirror: 'espejo',
  window: 'escaparate'
};

const PLACEMENT_PRESETS: Record<
  PosterPlacement,
  {
    label: string;
    kicker: string;
    headline: string;
    subheadline: string;
    promoDefault: string;
  }
> = {
  waiting: {
    label: 'Sala de Espera',
    kicker: 'ESPEJO VIRTUAL IA · SIN ESPERAS',
    headline: '¿Esperando tu turno?',
    subheadline: 'Escanea y pruébate tu próximo corte o barba en tu móvil en 30 segundos.',
    promoDefault: 'Diagnóstico de visagismo gratuito · Enséñale el resultado a tu barbero'
  },
  mirror: {
    label: 'Espejo de Sillón',
    kicker: 'ASESORÍA DE VISAGISMO EN DIRECTO',
    headline: '¿Dudas con el corte?',
    subheadline: 'Mírate con el cambio de look antes de pasar la máquina o la tijera.',
    promoDefault: 'Incluye simulación a 2 y 4 semanas · Receta técnica exacta de peines'
  },
  window: {
    label: 'Escaparate / Calle',
    kicker: 'PRUEBA TU NUEVO LOOK GRATIS',
    headline: 'Descubre tu mejor corte hoy',
    subheadline: 'Escanea desde fuera y comprueba qué estilo de pelo y barba te favorece más.',
    promoDefault: 'Reserva directa al instante · Especialistas en cortes tendencia Madrid'
  }
};

export function QrPosterStudio() {
  const brand = useBrandStore();
  const [placement, setPlacement] = useState<PosterPlacement>('waiting');
  const [theme, setTheme] = useState<PosterTheme>('obsidian');
  const [customUrl, setCustomUrl] = useState<string>('');
  const [promoLine, setPromoLine] = useState<string>(PLACEMENT_PRESETS.waiting.promoDefault);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const autoBrandedUrl = useMemo(
    () =>
      buildBrandedAppUrl(
        {
          shopName: brand.shopName,
          shopSubtitle: brand.shopSubtitle,
          shopDistrict: brand.shopDistrict,
          shopAddress: brand.shopAddress,
          shopWhatsapp: brand.shopWhatsapp,
          shopLogoUrl: brand.shopLogoUrl
        },
        undefined,
        { origen: PLACEMENT_ORIGEN[placement] }
      ),
    [
      brand.shopName,
      brand.shopSubtitle,
      brand.shopDistrict,
      brand.shopAddress,
      brand.shopWhatsapp,
      brand.shopLogoUrl,
      placement
    ]
  );

  const targetUrl = customUrl.trim() || autoBrandedUrl;
  const currentPreset = PLACEMENT_PRESETS[placement];

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(targetUrl, {
      width: 640,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#0E0E0E',
        light: '#FFFFFF'
      }
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        // ignore QR error on transient invalid input
      });
    return () => {
      active = false;
    };
  }, [targetUrl]);

  const handleSelectPlacement = (next: PosterPlacement) => {
    setPlacement(next);
    setPromoLine(PLACEMENT_PRESETS[next].promoDefault);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadQrOnly = () => {
    if (!qrDataUrl) return;
    const slug = (brand.shopName || 'seubast').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `qr-${slug}-espejo-ia.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const loadImage = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });

  const wrapCanvasText = (
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    lineHeight: number
  ) => {
    const words = text.split(' ');
    let line = '';
    let currentY = y;
    for (let n = 0; n < words.length; n++) {
      const testLine = line ? `${line} ${words[n]}` : words[n];
      const metrics = ctx.measureText(testLine);
      if (metrics.width > maxWidth && n > 0) {
        ctx.fillText(line, x, currentY);
        line = words[n];
        currentY += lineHeight;
      } else {
        line = testLine;
      }
    }
    if (line) {
      ctx.fillText(line, x, currentY);
    }
    return currentY;
  };

  // Renders a crisp A4-ratio (1240 x 1754) print-ready PNG poster
  const handleDownloadPosterA4 = async () => {
    if (!qrDataUrl) return;
    setIsExporting(true);
    try {
      const W = 1240;
      const H = 1754;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const isDark = theme === 'obsidian';
      const bg = isDark ? '#0D0D0D' : '#FAF8F3';
      const panelBg = isDark ? '#161616' : '#FFFFFF';
      const fg = isDark ? '#F5F2EB' : '#141414';
      const muted = isDark ? '#A5A095' : '#57534E';
      const accent = isDark ? '#E9C176' : '#9A6F26';
      const border = isDark ? 'rgba(233, 193, 118, 0.35)' : 'rgba(20, 20, 20, 0.14)';

      // Background
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Architectural outer editorial frame
      ctx.strokeStyle = border;
      ctx.lineWidth = 3;
      ctx.strokeRect(48, 48, W - 96, H - 96);

      ctx.strokeStyle = isDark ? 'rgba(233, 193, 118, 0.14)' : 'rgba(20, 20, 20, 0.06)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(64, 64, W - 128, H - 128);

      ctx.textAlign = 'center';

      // Optional Uploaded Logo + Shop Name
      let cursorY = 160;
      if (brand.shopLogoUrl) {
        try {
          const logoImg = await loadImage(brand.shopLogoUrl);
          const logoBox = 110;
          const ratio = Math.min(logoBox / (logoImg.naturalWidth || 1), logoBox / (logoImg.naturalHeight || 1));
          const lw = Math.round(logoImg.naturalWidth * ratio);
          const lh = Math.round(logoImg.naturalHeight * ratio);
          ctx.drawImage(logoImg, (W - lw) / 2, 108, lw, lh);
          cursorY = 108 + lh + 56;
        } catch {
          // fallback cleanly if logo fails
        }
      }

      // Shop Name
      ctx.fillStyle = accent;
      ctx.font = 'bold 54px serif';
      ctx.fillText((brand.shopName || 'SEUBAST').toUpperCase(), W / 2, cursorY);

      cursorY += 42;
      ctx.fillStyle = muted;
      ctx.font = '600 22px sans-serif';
      ctx.fillText((brand.shopDistrict || 'MADRID · BARBERÍA DE AUTOR').toUpperCase(), W / 2, cursorY);

      // Divider rule
      cursorY += 40;
      ctx.fillStyle = accent;
      ctx.fillRect(W / 2 - 70, cursorY, 140, 3);

      // Kicker
      cursorY += 68;
      ctx.fillStyle = accent;
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(currentPreset.kicker, W / 2, cursorY);

      // Headline
      cursorY += 86;
      ctx.fillStyle = fg;
      ctx.font = 'bold 74px serif';
      cursorY = wrapCanvasText(ctx, currentPreset.headline, W / 2, cursorY, W - 200, 86);

      // Subheadline
      cursorY += 56;
      ctx.fillStyle = muted;
      ctx.font = '400 30px sans-serif';
      cursorY = wrapCanvasText(ctx, currentPreset.subheadline, W / 2, cursorY, W - 240, 44);

      // Central QR Showcase Card
      const qrCardSize = 540;
      const qrCardX = (W - qrCardSize) / 2;
      const qrCardY = Math.max(cursorY + 62, 640);

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(qrCardX, qrCardY, qrCardSize, qrCardSize);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 6;
      ctx.strokeRect(qrCardX, qrCardY, qrCardSize, qrCardSize);

      const qrImg = await loadImage(qrDataUrl);
      const qrPad = 28;
      ctx.drawImage(qrImg, qrCardX + qrPad, qrCardY + qrPad, qrCardSize - qrPad * 2, qrCardSize - qrPad * 2);

      // Caption under QR
      const underQrY = qrCardY + qrCardSize + 52;
      ctx.fillStyle = accent;
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('APUNTA CON LA CÁMARA DE TU MÓVIL', W / 2, underQrY);

      // 3-Step Strip
      const stepsY = underQrY + 72;
      const stripX = 110;
      const stripW = W - 220;
      const stripH = 190;

      ctx.fillStyle = panelBg;
      ctx.fillRect(stripX, stepsY, stripW, stripH);
      ctx.strokeStyle = border;
      ctx.lineWidth = 2;
      ctx.strokeRect(stripX, stepsY, stripW, stripH);

      const steps = [
        { num: '01', title: 'ESCANEA', desc: 'Sin descargar apps ni registros' },
        { num: '02', title: 'PRUÉBATE', desc: 'Cortes tendencia Madrid y barbas' },
        { num: '03', title: 'DECIDE', desc: 'Llega al sillón con tu receta exacta' }
      ];
      const colW = stripW / 3;
      steps.forEach((st, i) => {
        const cx = stripX + colW * i + colW / 2;
        if (i > 0) {
          ctx.fillStyle = border;
          ctx.fillRect(stripX + colW * i, stepsY + 28, 1.5, stripH - 56);
        }
        ctx.fillStyle = accent;
        ctx.font = 'bold 30px monospace';
        ctx.fillText(st.num, cx, stepsY + 60);

        ctx.fillStyle = fg;
        ctx.font = 'bold 24px sans-serif';
        ctx.fillText(st.title, cx, stepsY + 104);

        ctx.fillStyle = muted;
        ctx.font = '400 20px sans-serif';
        wrapCanvasText(ctx, st.desc, cx, stepsY + 138, colW - 44, 26);
      });

      // Promo / Footer Note
      const footerY = H - 155;
      if (promoLine.trim()) {
        ctx.fillStyle = fg;
        ctx.font = '600 24px sans-serif';
        ctx.fillText(promoLine.trim().slice(0, 74), W / 2, footerY);
      }

      ctx.fillStyle = muted;
      ctx.font = '500 20px monospace';
      const contactFooter = [brand.shopAddress, brand.shopWhatsapp ? `WhatsApp ${brand.shopWhatsapp}` : null]
        .filter(Boolean)
        .join('  ·  ');
      ctx.fillText(contactFooter, W / 2, H - 102);

      const dataUrl = canvas.toDataURL('image/png');
      const slug = (brand.shopName || 'seubast').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `cartel-qr-${slug}-${placement}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-surface p-4 rounded-xl border border-primary/30 space-y-1">
        <span className="text-[10px] font-label uppercase tracking-widest text-primary font-bold flex items-center gap-1.5">
          <QrCode size={13} />
          <span>Cartel QR Imprimible para Sala de Espera y Escaparate</span>
        </span>
        <p className="text-xs text-on-surface-variant leading-relaxed">
          Al escanear este QR con cualquier móvil, la app se abre automáticamente con la marca de{' '}
          <strong className="text-on-surface">{brand.shopName || 'tu barbería'}</strong> y su WhatsApp configurado para que el cliente llegue al sillón ya decidido.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        {/* Left Controls Column */}
        <div className="md:col-span-7 space-y-4">
          {/* Placement Selector */}
          <div className="space-y-2">
            <span className="text-[10px] font-label uppercase tracking-wider text-on-surface-variant font-bold block">
              Ubicación del cartel en la barbería
            </span>
            <div className="grid grid-cols-3 gap-1.5 bg-surface p-1 rounded-xl border border-outline-variant/20">
              {(Object.keys(PLACEMENT_PRESETS) as PosterPlacement[]).map((key) => (
                <button
                  key={key}
                  onClick={() => handleSelectPlacement(key)}
                  className={`py-2 px-2 rounded-lg text-[11px] font-label uppercase tracking-wider font-bold transition-all truncate ${
                    placement === key
                      ? 'bg-primary text-on-primary shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {PLACEMENT_PRESETS[key].label}
                </button>
              ))}
            </div>
          </div>

          {/* Print Theme Selector */}
          <div className="space-y-2">
            <span className="text-[10px] font-label uppercase tracking-wider text-on-surface-variant font-bold block">
              Acabado de impresión
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setTheme('obsidian')}
                className={`p-3 rounded-xl border text-left transition-all flex items-center gap-2.5 ${
                  theme === 'obsidian'
                    ? 'border-primary bg-primary/15 text-on-surface'
                    : 'border-outline-variant/20 bg-surface text-on-surface-variant hover:border-primary/40'
                }`}
              >
                <Moon size={16} className="text-primary shrink-0" />
                <div>
                  <span className="text-xs font-bold block">Obsidiana & Oro</span>
                  <span className="text-[10px] text-on-surface-variant">Cartel de lujo / metacrilato</span>
                </div>
              </button>
              <button
                onClick={() => setTheme('paper')}
                className={`p-3 rounded-xl border text-left transition-all flex items-center gap-2.5 ${
                  theme === 'paper'
                    ? 'border-primary bg-primary/15 text-on-surface'
                    : 'border-outline-variant/20 bg-surface text-on-surface-variant hover:border-primary/40'
                }`}
              >
                <Sun size={16} className="text-primary shrink-0" />
                <div>
                  <span className="text-xs font-bold block">Marfil Imprimible</span>
                  <span className="text-[10px] text-on-surface-variant">Ahorro de tinta en impresora</span>
                </div>
              </button>
            </div>
          </div>

          {/* Custom Promo Text */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-label uppercase tracking-wider text-on-surface-variant font-bold block">
              Texto de pie / reclamo opcional
            </label>
            <input
              type="text"
              value={promoLine}
              onChange={(e) => setPromoLine(e.target.value)}
              placeholder="Ej. Diagnóstico gratuito · Pide tu cita en mostrador"
              className="w-full bg-surface border border-outline-variant/25 rounded-xl px-3.5 py-2.5 text-xs text-on-surface focus:border-primary outline-none"
            />
          </div>

          {/* Destination URL Override */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[10px] font-label uppercase tracking-wider text-on-surface-variant font-bold flex items-center gap-1">
                <Link2 size={11} className="text-primary" />
                <span>Enlace codificado en el QR</span>
              </label>
              <button
                onClick={handleCopyUrl}
                className="text-[10px] font-label uppercase tracking-wider text-primary hover:underline font-bold flex items-center gap-1"
              >
                {copiedLink ? <Check size={11} /> : <Copy size={11} />}
                <span>{copiedLink ? 'Copiado' : 'Copiar enlace'}</span>
              </button>
            </div>
            <input
              type="url"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder={autoBrandedUrl}
              className="w-full bg-surface border border-outline-variant/25 rounded-xl px-3.5 py-2 text-[11px] font-mono text-on-surface-variant focus:text-on-surface focus:border-primary outline-none"
            />
            <span className="text-[10px] text-on-surface-variant block leading-snug">
              Déjalo vacío para usar el enlace automático con la marca blanca de {brand.shopName || 'SEUBAST'}: ruta canónica de la barbería con el origen de la ubicación elegida (?origen=…), para medir qué cartel trae clientes.
            </span>
          </div>

          {/* Export Actions */}
          <div className="space-y-2 pt-1">
            <button
              onClick={handleDownloadPosterA4}
              disabled={!qrDataUrl || isExporting}
              className="w-full bg-primary text-on-primary py-3.5 px-4 rounded-xl text-xs font-label uppercase tracking-wider font-bold hover:opacity-90 transition-all shadow-lg flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Printer size={15} />
              <span>{isExporting ? 'Generando Cartel A4...' : 'Descargar Cartel A4 HD (Listo para Imprimir)'}</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={handleDownloadQrOnly}
                disabled={!qrDataUrl}
                className="bg-surface hover:bg-primary/15 text-on-surface border border-outline-variant/25 py-2.5 px-3 rounded-xl text-[11px] font-label uppercase tracking-wider font-bold transition-all flex items-center justify-center gap-1.5"
              >
                <Download size={13} className="text-primary" />
                <span>Solo QR (PNG)</span>
              </button>
              <button
                onClick={handleCopyUrl}
                className="bg-surface hover:bg-primary/15 text-on-surface border border-outline-variant/25 py-2.5 px-3 rounded-xl text-[11px] font-label uppercase tracking-wider font-bold transition-all flex items-center justify-center gap-1.5"
              >
                {copiedLink ? <Check size={13} className="text-primary" /> : <Copy size={13} className="text-primary" />}
                <span>{copiedLink ? '¡Copiado!' : 'Enlace Instagram'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Live Poster Preview Column */}
        <div className="md:col-span-5 flex justify-center">
          <div
            className={`w-full max-w-[300px] aspect-[1240/1754] rounded-xl p-5 flex flex-col items-center justify-between text-center border shadow-2xl transition-colors duration-200 ${
              theme === 'obsidian'
                ? 'bg-[#0D0D0D] text-[#F5F2EB] border-[#E9C176]/45'
                : 'bg-[#FAF8F3] text-[#141414] border-[#141414]/20'
            }`}
          >
            {/* Poster Header */}
            <div className="space-y-1 w-full">
              {brand.shopLogoUrl && (
                <img
                  src={brand.shopLogoUrl}
                  alt={brand.shopName}
                  className="h-7 w-7 object-contain mx-auto mb-1"
                />
              )}
              <span
                className={`serif-display text-base font-bold tracking-[0.18em] uppercase block truncate ${
                  theme === 'obsidian' ? 'text-[#E9C176]' : 'text-[#9A6F26]'
                }`}
              >
                {brand.shopName || 'SEUBAST'}
              </span>
              <span
                className={`text-[8px] font-label uppercase tracking-[0.2em] block truncate ${
                  theme === 'obsidian' ? 'text-[#A5A095]' : 'text-[#57534E]'
                }`}
              >
                {brand.shopDistrict || 'Madrid'}
              </span>
              <div
                className={`h-[1.5px] w-10 mx-auto my-2 ${
                  theme === 'obsidian' ? 'bg-[#E9C176]' : 'bg-[#9A6F26]'
                }`}
              />
              <span
                className={`text-[7.5px] font-label uppercase tracking-[0.18em] font-bold block ${
                  theme === 'obsidian' ? 'text-[#E9C176]' : 'text-[#9A6F26]'
                }`}
              >
                {currentPreset.kicker}
              </span>
              <h4 className="serif-display text-lg font-bold leading-tight pt-0.5 [text-wrap:balance]">
                {currentPreset.headline}
              </h4>
              <p
                className={`text-[10px] leading-snug px-1 ${
                  theme === 'obsidian' ? 'text-[#A5A095]' : 'text-[#57534E]'
                }`}
              >
                {currentPreset.subheadline}
              </p>
            </div>

            {/* Live Scannable QR */}
            <div className="my-2 flex flex-col items-center">
              <div
                className={`p-2 bg-white rounded-lg border-2 shadow-md ${
                  theme === 'obsidian' ? 'border-[#E9C176]' : 'border-[#9A6F26]'
                }`}
              >
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`Código QR de ${brand.shopName}`}
                    className="w-32 h-32 block"
                  />
                ) : (
                  <div className="w-32 h-32 flex items-center justify-center text-xs text-black/40">
                    Generando QR...
                  </div>
                )}
              </div>
              <span
                className={`text-[8px] font-label uppercase tracking-[0.18em] font-bold mt-2 ${
                  theme === 'obsidian' ? 'text-[#E9C176]' : 'text-[#9A6F26]'
                }`}
              >
                Apunta con tu cámara
              </span>
            </div>

            {/* 3 Micro-Steps + Footer */}
            <div className="w-full space-y-2">
              <div
                className={`grid grid-cols-3 gap-1 py-2 px-1.5 rounded-lg border text-[8px] ${
                  theme === 'obsidian'
                    ? 'bg-[#161616] border-[#E9C176]/25'
                    : 'bg-white border-[#141414]/10'
                }`}
              >
                <div className="flex flex-col items-center gap-0.5">
                  <Smartphone size={11} className={theme === 'obsidian' ? 'text-[#E9C176]' : 'text-[#9A6F26]'} />
                  <span className="font-bold">1. Escanea</span>
                </div>
                <div className="flex flex-col items-center gap-0.5">
                  <Sparkles size={11} className={theme === 'obsidian' ? 'text-[#E9C176]' : 'text-[#9A6F26]'} />
                  <span className="font-bold">2. Pruébate</span>
                </div>
                <div className="flex flex-col items-center gap-0.5">
                  <Scissors size={11} className={theme === 'obsidian' ? 'text-[#E9C176]' : 'text-[#9A6F26]'} />
                  <span className="font-bold">3. Decide</span>
                </div>
              </div>

              {promoLine && (
                <p className="text-[8.5px] font-semibold leading-tight truncate px-1">
                  {promoLine}
                </p>
              )}
              <p
                className={`text-[7.5px] font-mono truncate ${
                  theme === 'obsidian' ? 'text-[#A5A095]' : 'text-[#57534E]'
                }`}
              >
                {brand.shopAddress || 'Madrid'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
