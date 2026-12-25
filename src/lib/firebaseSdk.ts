// ÚNICO módulo que importa los SDK de Firebase con imports
// estáticos y nombrados (firebase/app, firebase/auth y
// firebase/firestore vía ./firebase). Todo lo demás llega hasta
// aquí con import() dinámico (useAuth y savedLooks), así que:
//
// - El chunk de Firebase no entra en la carga inicial: solo se
//   descarga cuando hay que restaurar una sesión, entrar con
//   Google o tocar la nube de looks guardados.
// - Al ser imports nombrados, el tree-shaking recorta la superficie
//   del SDK igual que cuando todo era estático (un import() directo
//   del namespace 'firebase/firestore' se traería el SDK entero).
//
// Este archivo no debe importarse de forma estática desde ningún
// componente: su sola presencia en el grafo inicial devolvería
// Firebase a la portada.

import { auth, db, OperationType, handleFirestoreError } from './firebase';
import {
  onAuthStateChanged,
  signInWithPopup,
  GoogleAuthProvider
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import {
  collection,
  query,
  where,
  getDocs,
  addDoc,
  serverTimestamp,
  doc,
  deleteDoc,
  setDoc,
  onSnapshot
} from 'firebase/firestore';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: 'admin' | 'client';
  subscription?: {
    plan: 'standard' | 'premium' | 'none';
    expiresAt: string;
  };
}

export interface AuthState {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
}

// Suscripción a la sesión y al perfil, con la misma lógica que
// vivía en useAuth: al entrar un usuario se escucha su documento de
// perfil (creándolo si no existe) y cada cambio se emite como un
// estado completo { user, profile, loading }.
export function subscribeAuth(onState: (state: AuthState) => void): () => void {
  let unsubscribeProfile: (() => void) | undefined;

  const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
    if (firebaseUser) {
      const userDocRef = doc(db, 'users', firebaseUser.uid);

      // Listen for profile changes
      unsubscribeProfile?.();
      unsubscribeProfile = onSnapshot(userDocRef, (docSnap) => {
        if (docSnap.exists()) {
          onState({ user: firebaseUser, profile: docSnap.data() as UserProfile, loading: false });
        } else {
          // Create profile if it doesn't exist
          const newProfile: UserProfile = {
            uid: firebaseUser.uid,
            email: firebaseUser.email || '',
            displayName: firebaseUser.displayName || '',
            photoURL: firebaseUser.photoURL || '',
            role: 'client',
          };
          setDoc(userDocRef, newProfile).catch(e => handleFirestoreError(e, OperationType.WRITE, 'users'));
          onState({ user: firebaseUser, profile: newProfile, loading: false });
        }
      }, (error) => {
        handleFirestoreError(error, OperationType.GET, 'users');
        onState({ user: firebaseUser, profile: null, loading: false });
      });
    } else {
      unsubscribeProfile?.();
      unsubscribeProfile = undefined;
      onState({ user: null, profile: null, loading: false });
    }
  });

  return () => {
    unsubscribeAuth();
    unsubscribeProfile?.();
  };
}

// Inicio de sesión con Google (popup). Los errores se propagan: cada
// punto de llamada decide si los ignora (cancelación del popup) o
// los registra, igual que cuando se llamaba a signInWithPopup
// directamente.
export async function signInWithGoogle(): Promise<void> {
  const provider = new GoogleAuthProvider();
  await signInWithPopup(auth, provider);
}

export interface SavedLookPayload {
  uid: string;
  styleId: string;
  styleName: string;
  category: string;
  originalImage: string;
  generatedImage: string;
  perspective: string;
  createdAt: Date;
}

// Lee los looks guardados de un usuario. Devuelve los documentos con
// su id, con la misma forma que consumía el componente ({ id, ... }).
export async function fetchSavedLooks(uid: string): Promise<any[]> {
  const q = query(collection(db, 'saved_looks'), where('uid', '==', uid));
  const querySnapshot = await getDocs(q);
  return querySnapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() }));
}

// Crea un look guardado (createdAt como serverTimestamp en el
// servidor) y devuelve el id del documento. Los errores se reportan
// con handleFirestoreError, que los registra y los relanza, igual
// que hacía el catch del componente.
export async function createSavedLook(payload: SavedLookPayload): Promise<string> {
  try {
    const docRef = await addDoc(collection(db, 'saved_looks'), {
      ...payload,
      createdAt: serverTimestamp()
    });
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'saved_looks');
    throw err; // Inalcanzable: handleFirestoreError siempre lanza.
  }
}

// Borra un look guardado. Mismo reporte de errores que la versión
// que vivía en el componente.
export async function deleteSavedLook(lookId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'saved_looks', lookId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'saved_looks');
    throw err; // Inalcanzable: handleFirestoreError siempre lanza.
  }
}
