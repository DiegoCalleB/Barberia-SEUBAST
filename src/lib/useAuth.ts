import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import type { UserProfile } from './firebaseSdk';

export type { UserProfile };

// Sesión de usuario con Firebase cargado de forma perezosa: el SDK
// (auth + firestore) se descarga con import() dinámico de
// './firebaseSdk' al montar el hook y la sesión se resuelve de forma
// asíncrona, sin bloquear el primer pintado. Mientras tanto,
// `loading` sigue en true, como antes. La API pública del hook no
// cambia: { user, profile, loading }.
export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    void import('./firebaseSdk').then(({ subscribeAuth }) => {
      if (cancelled) return;
      unsubscribe = subscribeAuth((state) => {
        setUser(state.user);
        setProfile(state.profile);
        setLoading(state.loading);
      });
    });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, []);

  return { user, profile, loading };
}
