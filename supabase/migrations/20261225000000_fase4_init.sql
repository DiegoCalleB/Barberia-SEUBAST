-- Fase 4: migración de Firebase (Auth + Firestore) a Supabase.
--
-- Sustituye:
--   - Firebase Auth            -> Supabase Auth (proveedor Google)
--   - Colección `users`        -> Tabla `public.profiles`
--   - Colección `saved_looks`  -> Tabla `public.saved_looks`
--
-- Los campos de saved_looks reflejan exactamente el payload que guardaba
-- el addDoc de AIStylist.tsx en Firestore:
--   uid -> user_id, styleId -> style_id, styleName -> style_name,
--   originalImage -> original_image, generatedImage -> generated_image,
--   category y perspective se quedan igual, createdAt (serverTimestamp)
--   -> created_at con default now().
-- Las imágenes se guardan de momento como data URL en columnas text
-- (original_image / generated_image), igual que en Firestore; el paso a
-- Supabase Storage queda para un paso posterior.

-- ---------------------------------------------------------------------------
-- profiles: un registro por usuario de auth.users
-- (antes: documento `users/{uid}` en Firestore)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  photo_url text,
  role text not null default 'client' check (role in ('admin', 'client')),
  subscription jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- saved_looks: looks guardados por el cliente en el espejo virtual
-- (antes: colección `saved_looks` en Firestore, documentos con uid)
-- ---------------------------------------------------------------------------
create table if not exists public.saved_looks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  style_id text not null,
  style_name text,
  category text,
  original_image text,
  generated_image text,
  perspective text,
  created_at timestamptz not null default now()
);

create index if not exists saved_looks_user_id_idx
  on public.saved_looks (user_id);

-- ---------------------------------------------------------------------------
-- updated_at automático en profiles
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Seguridad a nivel de fila (RLS): cada usuario solo ve y toca lo suyo.
-- El cliente hace upsert de su propio perfil al iniciar sesión
-- (useAuth.ts), por eso profiles necesita políticas de insert y update.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.saved_looks enable row level security;

drop policy if exists "profiles: cada usuario ve su perfil" on public.profiles;
create policy "profiles: cada usuario ve su perfil"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "profiles: cada usuario crea su perfil" on public.profiles;
create policy "profiles: cada usuario crea su perfil"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "profiles: cada usuario actualiza su perfil" on public.profiles;
create policy "profiles: cada usuario actualiza su perfil"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "saved_looks: cada usuario ve sus looks" on public.saved_looks;
create policy "saved_looks: cada usuario ve sus looks"
  on public.saved_looks for select
  using (auth.uid() = user_id);

drop policy if exists "saved_looks: cada usuario crea sus looks" on public.saved_looks;
create policy "saved_looks: cada usuario crea sus looks"
  on public.saved_looks for insert
  with check (auth.uid() = user_id);

drop policy if exists "saved_looks: cada usuario actualiza sus looks" on public.saved_looks;
create policy "saved_looks: cada usuario actualiza sus looks"
  on public.saved_looks for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "saved_looks: cada usuario borra sus looks" on public.saved_looks;
create policy "saved_looks: cada usuario borra sus looks"
  on public.saved_looks for delete
  using (auth.uid() = user_id);
