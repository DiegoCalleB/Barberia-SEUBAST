// Descargar y compartir la imagen de un look ya generado, todo en local:
// la imagen vive como data URL en el navegador y NUNCA se sube a ningún
// servidor. La descarga la entrega como JPEG (más ligera y compatible con
// WhatsApp/galerías que el PNG crudo de la IA) con nombre
// `look-<estilo>.jpg`; compartir usa la Web Share API con archivo cuando
// el navegador la soporta, y si no, la UI oculta el botón (nunca roto).

export function slugifyStyleName(styleName: string): string {
  const slug = (styleName || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'personalizado';
}

export function lookFileName(styleName: string): string {
  return `look-${slugifyStyleName(styleName)}.jpg`;
}

// Convierte un data URL a Blob JPEG re-encodificando en canvas. Si algo
// falla (formato raro, canvas no disponible), cae al blob original del
// data URL para que la descarga/compartición nunca se quede sin archivo.
export async function dataUrlToJpegBlob(dataUrl: string): Promise<Blob> {
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = dataUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 768;
    canvas.height = img.naturalHeight || 1024;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas no disponible');
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.92)
    );
    if (blob) return blob;
    throw new Error('toBlob vacío');
  } catch {
    const res = await fetch(dataUrl);
    return res.blob();
  }
}

export async function downloadLookImage(dataUrl: string, styleName: string): Promise<void> {
  const blob = await dataUrlToJpegBlob(dataUrl);
  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = lookFileName(styleName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    // Dar tiempo al navegador a iniciar la descarga antes de revocar.
    setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
  }
}

// ¿Se puede compartir un archivo imagen con la hoja nativa del sistema?
// Se comprueba con un File mínimo: canShare exige un archivo real.
export function lookShareSupported(): boolean {
  try {
    if (typeof navigator === 'undefined' || !navigator.share || !navigator.canShare) {
      return false;
    }
    const probe = new File(['x'], lookFileName(''), { type: 'image/jpeg' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export type ShareLookOutcome = 'shared' | 'cancelled' | 'unsupported';

export async function shareLookImage(
  dataUrl: string,
  styleName: string,
  shareTitle: string
): Promise<ShareLookOutcome> {
  if (!lookShareSupported()) return 'unsupported';
  try {
    const blob = await dataUrlToJpegBlob(dataUrl);
    const file = new File([blob], lookFileName(styleName), { type: 'image/jpeg' });
    if (!navigator.canShare({ files: [file] })) return 'unsupported';
    await navigator.share({ title: shareTitle, files: [file] });
    return 'shared';
  } catch (err: any) {
    // AbortError = el usuario cerró la hoja de compartir: no es un error.
    if (err && (err.name === 'AbortError' || err.name === 'NotAllowedError')) {
      return 'cancelled';
    }
    return 'unsupported';
  }
}
