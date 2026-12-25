import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';

// Cámara y captura del espejo: estado del stream, refs de
// vídeo/canvas y las funciones de abrir/cerrar cámara, capturar la
// foto y subirla desde un fichero, normalizando siempre a retrato
// 3:4 (máx. 960x1280) para que foto, espejo y salida de la IA
// encajen píxel a píxel.
//
// Cuando hay una foto válida (capturada o subida), se entrega con
// onPhotoAccepted: el componente principal decide qué estado del
// flujo se reinicia con ella. Antes todo esto vivía dentro de
// AIStylist; el comportamiento no cambia.
export function useMirrorCamera(
  onPhotoAccepted: (dataUrl: string) => void,
  onCameraStart?: () => void
) {
  const [isCameraOpen, setIsCameraOpen] = useState(true);
  const [cameraStreamActive, setCameraStreamActive] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cameraFallbackInputRef = useRef<HTMLInputElement>(null);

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
  onCameraStart?.();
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
      onPhotoAccepted(dataUrl);
      stopCamera();
      return dataUrl;
    }
  }
  return null;
};

const capturePhoto = () => {
  capturePhotoFromVideo();
};

const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
  const file = e.target.files?.[0];
  if (file) {
    stopCamera();
    const reader = new FileReader();
    reader.onloadend = () => {
      const rawDataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const normalized = drawNormalizedPortrait3x4(img, img.naturalWidth, img.naturalHeight, false);
        onPhotoAccepted(normalized || rawDataUrl);
      };
      img.onerror = () => {
        onPhotoAccepted(rawDataUrl);
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  }
};


  return {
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
  };
}
