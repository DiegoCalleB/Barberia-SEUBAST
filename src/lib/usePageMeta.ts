import { useEffect } from 'react';

// Título (y descripción) por página para las rutas que no son la
// portada. El proyecto no usa librería de SEO ni de rutas: cada página
// nueva declara su título al montar y la portada conserva el suyo del
// index.html al volver a ella (App no lo toca).
export function usePageMeta(title: string, description?: string): void {
  useEffect(() => {
    document.title = title;
    if (!description) return;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'description';
      document.head.appendChild(meta);
    }
    meta.content = description;
  }, [title, description]);
}
