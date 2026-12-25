// Fachada perezosa de la nube de looks guardados (saved_looks) y
// del inicio de sesión con Google.
//
// Cada función hace import() dinámico de './firebaseSdk' —el único
// módulo que importa los SDK de Firebase— SOLO cuando el usuario
// entra en el flujo de guardados o de login. Así, el chunk de
// Firebase no viaja en la carga inicial de la portada, /b/:slug,
// /embed/:slug ni las páginas de estilos: el espejo, el catálogo y
// el try-on funcionan sin descargarlo.

import type { SavedLookPayload } from './firebaseSdk';

export type { SavedLookPayload };

async function loadSdk() {
  return import('./firebaseSdk');
}

// Inicio de sesión con Google (popup). Los errores se propagan:
// cada punto de llamada decide si los ignora (cancelación del
// popup) o los registra.
export async function signInWithGoogle(): Promise<void> {
  const sdk = await loadSdk();
  return sdk.signInWithGoogle();
}

// Lee los looks guardados de un usuario ({ id, ...datos }).
export async function fetchSavedLooks(uid: string): Promise<any[]> {
  const sdk = await loadSdk();
  return sdk.fetchSavedLooks(uid);
}

// Crea un look guardado y devuelve el id del documento. Los errores
// se reportan y relanzan desde el SDK, como hacía el componente.
export async function createSavedLook(payload: SavedLookPayload): Promise<string> {
  const sdk = await loadSdk();
  return sdk.createSavedLook(payload);
}

// Borra un look guardado.
export async function deleteSavedLook(lookId: string): Promise<void> {
  const sdk = await loadSdk();
  return sdk.deleteSavedLook(lookId);
}
