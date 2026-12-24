import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Cliente de Supabase para el navegador.
//
// Se configura con las variables de entorno del cliente:
//   VITE_SUPABASE_URL       URL del proyecto Supabase (https://<ref>.supabase.co)
//   VITE_SUPABASE_ANON_KEY  Clave "anon" pública del proyecto
//
// Si faltan, la app NO falla: `supabase` queda a null y `supabaseEnabled`
// a false. En ese modo la demo sigue funcionando igual, solo que sin login
// y sin guardar looks (los datos viven en Supabase, ver supabase/migrations/).
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseEnabled: boolean = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = supabaseEnabled
  ? createClient(supabaseUrl as string, supabaseAnonKey as string)
  : null;
