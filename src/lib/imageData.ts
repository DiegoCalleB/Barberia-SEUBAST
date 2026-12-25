// Utilidades de imagen en data URL, sin dependencias de React ni
// de Firebase: viven aquí para poder reutilizarlas desde la capa
// de guardados sin arrastrar el componente del espejo.

// Compress data URL images to JPEG so both originalImage + generatedImage always fit safely under Firestore's 1 MiB document limit
export function compressDataUrlForFirestore(dataUrl: string, maxBytes: number = 360_000): Promise<string> {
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
}
