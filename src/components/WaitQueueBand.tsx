import React, { useEffect, useMemo, useState } from 'react';
import { Clock, LogOut, UserPlus, Users } from 'lucide-react';
import { useBrandStore } from '../lib/brandStore';
import { findBrandSlugForConfig } from '../lib/brands';
import { resolveBrandCatalog } from '../lib/catalog';
import { applyCatalogOverrides } from '../lib/catalogOverrides';
import { useCatalogOverrides } from '../lib/useCatalogOverrides';
import { STYLE_CATEGORY_LABELS, catalogEntries } from '../lib/stylePages';
import {
  estimateWait,
  estimateWaitForNewcomer,
  formatClock,
  joinQueue,
  leaveQueue,
  myQueueEntryStorageKey,
  readQueue,
  type KeyValueStorage,
  type WaitQueueEntry,
} from '../lib/waitQueue';

// Banda de espera en vivo y cola desde casa (Fase 9, punto 3), sobre
// la página de la barbería (la home de la marca, también en /b/:slug).
//
// Sin backend: la espera base es determinista por franja horaria y la
// cola vive en localStorage de este navegador, en la clave
// `barberia:<slug>:queue` (ver src/lib/waitQueue.ts) — la misma que
// leerá el futuro panel del barbero. La banda lo dice tal cual: es
// una estimación y la cola es la de este dispositivo.
export function WaitQueueBand() {
  const brand = useBrandStore();
  const slug = brand.brandSlug ?? findBrandSlugForConfig(brand);

  // Validación del barbero (Fase 9, punto 1b): la cola solo ofrece los
  // estilos activos de la barbería y calcula la espera con las
  // duraciones corregidas en su panel. El hook lee localStorage una
  // vez por marca; las entradas solo se recalculan si cambia el
  // catálogo de la marca o los overrides.
  const catalogOverrides = useCatalogOverrides(slug);
  const entries = useMemo(
    () => catalogEntries(applyCatalogOverrides(resolveBrandCatalog(brand), catalogOverrides)),
    [brand.catalog, catalogOverrides]
  );

  const storage: KeyValueStorage | null = useMemo(() => {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }, []);

  const [queue, setQueue] = useState<WaitQueueEntry[]>([]);
  const [myEntryId, setMyEntryId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [styleId, setStyleId] = useState('');
  const [now, setNow] = useState(() => new Date());

  // Carga inicial y refresco periódico: la espera depende de la franja
  // y la cola puede cambiar en otra pestaña del mismo navegador.
  useEffect(() => {
    if (!storage || !slug) return;
    const refresh = () => {
      const current = new Date();
      setNow(current);
      setQueue(readQueue(storage, slug, current));
      try {
        setMyEntryId(storage.getItem(myQueueEntryStorageKey(slug)));
      } catch {
        setMyEntryId(null);
      }
    };
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    return () => window.clearInterval(timer);
  }, [storage, slug]);

  useEffect(() => {
    if (!styleId && entries.length > 0) setStyleId(entries[0].id);
  }, [entries, styleId]);

  if (!slug) return null;

  const myIndex = myEntryId ? queue.findIndex((entry) => entry.id === myEntryId) : -1;
  const myEntry = myIndex >= 0 ? queue[myIndex] : null;

  const newcomer = estimateWaitForNewcomer({ slug, now, queue, entries });
  const mine = myEntry
    ? estimateWait({ slug, now, queue, entries, position: myIndex })
    : null;

  const canJoin = name.trim().length >= 2 && styleId !== '' && storage !== null;

  const handleJoin = () => {
    if (!storage || !canJoin) return;
    const entry: WaitQueueEntry = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      name: name.trim(),
      styleId,
      joinedAt: Date.now(),
    };
    const result = joinQueue(storage, slug, entry, new Date());
    if (!result.entry) return;
    try {
      storage.setItem(myQueueEntryStorageKey(slug), result.entry.id);
    } catch {
      // Sin recuerdo del id no hay estado «ya estás en la cola», pero
      // la entrada sí ha quedado en la cola.
    }
    setQueue(result.queue);
    setMyEntryId(result.entry.id);
    setNow(new Date());
  };

  const handleLeave = () => {
    if (!storage || !myEntryId) return;
    setQueue(leaveQueue(storage, slug, myEntryId, new Date()));
    try {
      storage.removeItem(myQueueEntryStorageKey(slug));
    } catch {
      // ignore storage error
    }
    setMyEntryId(null);
    setNow(new Date());
  };

  const categories = [
    { id: 'hair' as const, label: STYLE_CATEGORY_LABELS.hair },
    { id: 'beard' as const, label: STYLE_CATEGORY_LABELS.beard },
    { id: 'combined' as const, label: STYLE_CATEGORY_LABELS.combined },
  ];

  return (
    <section aria-label="Espera y cola" className="mt-[68px] md:mt-[76px] bg-surface border-b border-outline-variant/15">
      <div className="container mx-auto px-4 sm:px-6 max-w-7xl py-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
            <Clock size={18} className="text-primary" />
          </div>
          {mine && myEntry ? (
            <div className="min-w-0">
              <p className="text-sm text-on-surface">
                Ya estás en la cola de <strong>{brand.shopName}</strong>:{' '}
                <strong>posición {myIndex + 1}</strong> · Te toca ~<strong>{formatClock(mine.eta)}</strong>
                {' '}(en ~{mine.waitMinutes} min)
              </p>
              <p className="text-[11px] text-on-surface-variant mt-0.5">
                {myEntry.name} · {entries.find((entry) => entry.id === myEntry.styleId)?.name || 'Tu estilo'} ·
                Estimación de demo: la cola vive en este navegador.
              </p>
            </div>
          ) : (
            <div className="min-w-0">
              <p className="text-sm text-on-surface">
                Espera estimada ahora: <strong>~{newcomer.waitMinutes} min</strong>
                {queue.length > 0 && (
                  <span className="text-on-surface-variant">
                    {' '}· {queue.length} {queue.length === 1 ? 'persona' : 'personas'} en la cola desde casa
                  </span>
                )}
              </p>
              <p className="text-[11px] text-on-surface-variant mt-0.5">
                Si entraras ahora en {brand.shopName}, te tocaría ~{formatClock(newcomer.eta)}.
                Estimación por franja horaria, sin reserva.
              </p>
            </div>
          )}
        </div>

        {myEntry ? (
          <button
            onClick={handleLeave}
            className="self-start lg:self-center shrink-0 border border-outline-variant/30 text-on-surface px-5 py-2.5 rounded-xl font-label uppercase text-[11px] tracking-widest font-bold hover:border-primary hover:text-primary transition-all flex items-center gap-2"
          >
            <LogOut size={14} />
            Salir de la cola
          </button>
        ) : (
          <div className="flex flex-col sm:flex-row gap-2 shrink-0">
            <label className="sr-only" htmlFor="wait-queue-name">Tu nombre</label>
            <input
              id="wait-queue-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Tu nombre"
              maxLength={60}
              className="bg-surface-container border border-outline-variant/30 rounded-xl px-3 py-2.5 text-sm text-on-surface focus:border-primary outline-none sm:w-40"
            />
            <label className="sr-only" htmlFor="wait-queue-style">Qué te hacemos</label>
            <select
              id="wait-queue-style"
              value={styleId}
              onChange={(event) => setStyleId(event.target.value)}
              className="bg-surface-container border border-outline-variant/30 rounded-xl px-3 py-2.5 text-sm text-on-surface focus:border-primary outline-none sm:w-56"
            >
              {categories.map((category) => {
                const options = entries.filter((entry) => entry.category === category.id);
                if (options.length === 0) return null;
                return (
                  <optgroup key={category.id} label={category.label}>
                    {options.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.name} · {entry.duration} min
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
            <button
              onClick={handleJoin}
              disabled={!canJoin}
              className="bg-primary text-on-primary px-5 py-2.5 rounded-xl font-label uppercase text-[11px] tracking-widest font-bold disabled:opacity-30 disabled:cursor-not-allowed hover:bg-primary/90 transition-all flex items-center justify-center gap-2"
            >
              <UserPlus size={14} />
              Entrar en la cola desde casa
            </button>
          </div>
        )}

        {!myEntry && queue.length > 0 && (
          <span className="hidden xl:flex items-center gap-1.5 text-[11px] text-on-surface-variant shrink-0">
            <Users size={13} />
            Cola de hoy en este dispositivo
          </span>
        )}
      </div>
    </section>
  );
}
