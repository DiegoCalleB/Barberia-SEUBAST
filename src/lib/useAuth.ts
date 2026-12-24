import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';

// Usuario autenticado, con la forma que ya consumía la UI con Firebase Auth
// (`uid`, `email`, `displayName`, `photoURL`) para no romper consumidores.
export interface AuthUser {
  /** Id del usuario en Supabase Auth (auth.users.id). */
  id: string;
  /** Alias de `id`, compatibilidad con el antiguo `user.uid` de Firebase. */
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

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

interface ProfileRow {
  id: string;
  email: string | null;
  display_name: string | null;
  photo_url: string | null;
  role: string | null;
  subscription: UserProfile['subscription'] | null;
}

function toAuthUser(user: User): AuthUser {
  const meta = user.user_metadata ?? {};
  return {
    id: user.id,
    uid: user.id,
    email: user.email ?? null,
    displayName: meta.full_name ?? meta.name ?? null,
    photoURL: meta.avatar_url ?? meta.picture ?? null,
  };
}

function toProfile(row: ProfileRow): UserProfile {
  return {
    uid: row.id,
    email: row.email ?? '',
    displayName: row.display_name ?? '',
    photoURL: row.photo_url ?? '',
    role: row.role === 'admin' ? 'admin' : 'client',
    subscription: row.subscription ?? undefined,
  };
}

// Carga el perfil de `profiles`; si aún no existe, lo crea con un upsert
// a partir de los datos de la sesión (la RLS solo deja tocar la fila propia).
async function loadOrCreateProfile(user: User): Promise<UserProfile | null> {
  if (!supabase) return null;
  const authUser = toAuthUser(user);

  const { data: existing, error: selectError } = await supabase
    .from('profiles')
    .select('id, email, display_name, photo_url, role, subscription')
    .eq('id', user.id)
    .maybeSingle();

  if (!selectError && existing) {
    return toProfile(existing as ProfileRow);
  }

  const newProfile: UserProfile = {
    uid: user.id,
    email: authUser.email ?? '',
    displayName: authUser.displayName ?? '',
    photoURL: authUser.photoURL ?? '',
    role: 'client',
  };

  const { error: upsertError } = await supabase.from('profiles').upsert(
    {
      id: user.id,
      email: newProfile.email,
      display_name: newProfile.displayName,
      photo_url: newProfile.photoURL,
      role: newProfile.role,
    },
    { onConflict: 'id' },
  );

  if (upsertError) {
    console.error('Supabase: no se pudo crear el perfil', upsertError);
    return newProfile;
  }
  return newProfile;
}

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Sin proyecto Supabase configurado: sin sesión, la demo sigue sin login.
    if (!supabase) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    const applySessionUser = async (sessionUser: User | null) => {
      if (!sessionUser) {
        if (!cancelled) {
          setUser(null);
          setProfile(null);
          setLoading(false);
        }
        return;
      }
      if (!cancelled) setUser(toAuthUser(sessionUser));
      const loadedProfile = await loadOrCreateProfile(sessionUser);
      if (!cancelled) {
        setProfile(loadedProfile);
        setLoading(false);
      }
    };

    supabase.auth
      .getSession()
      .then(({ data }) => applySessionUser(data.session?.user ?? null))
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      void applySessionUser(session?.user ?? null);
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  return { user, profile, loading };
}

// Inicia sesión con Google (redirección OAuth de Supabase). Sustituye al
// antiguo signInWithPopup de Firebase Auth.
export async function signInWithGoogle(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin },
  });
  if (error) throw error;
}

// Cierra la sesión de Supabase Auth. Equivalente al signOut de Firebase.
export async function signOut(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
