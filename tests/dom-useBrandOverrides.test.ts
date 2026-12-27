// @vitest-environment jsdom
// Tests del hook useBrandOverrides (src/lib/useBrandOverrides.ts) con
// React real en jsdom: lectura inicial desde localStorage, cambio de
// marca, reacción al evento 'storage' de otra pestaña y datos
// corruptos. Sin Testing Library: basta createRoot + act de React 19.
import { act, createElement, type MutableRefObject } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { brandOverridesKey, type BrandOverrides } from '../src/lib/brandOverrides';
import { useBrandOverrides } from '../src/lib/useBrandOverrides';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const FRESHA = 'https://www.fresha.com/es/a/mi-barberia';
const BOOKSY = 'https://booksy.com/es-es/otra-barberia';

function Probe({ slug, sink }: { slug: string | null; sink: MutableRefObject<BrandOverrides> }) {
  sink.current = useBrandOverrides(slug);
  return null;
}

interface Mounted {
  sink: MutableRefObject<BrandOverrides>;
  rerender: (slug: string | null) => Promise<void>;
  unmount: () => Promise<void>;
}

async function mount(slug: string | null): Promise<Mounted> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  const sink: MutableRefObject<BrandOverrides> = { current: {} };
  const render = async (next: string | null) => {
    await act(async () => {
      root.render(createElement(Probe, { slug: next, sink }));
    });
  };
  await render(slug);
  return {
    sink,
    rerender: render,
    unmount: async () => {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    },
  };
}

function fireStorageEvent(key: string): void {
  const event = new Event('storage');
  Object.defineProperty(event, 'key', { value: key });
  window.dispatchEvent(event);
}

const mountedList: Mounted[] = [];

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(async () => {
  while (mountedList.length) await mountedList.pop()!.unmount();
  window.localStorage.clear();
});

async function mountTracked(slug: string | null): Promise<Mounted> {
  const m = await mount(slug);
  mountedList.push(m);
  return m;
}

describe('useBrandOverrides', () => {
  it('sin nada guardado devuelve {} (flujo de reserva de siempre)', async () => {
    const m = await mountTracked('salamanca');
    expect(m.sink.current).toEqual({});
  });

  it('con slug null devuelve {} aunque haya claves guardadas', async () => {
    window.localStorage.setItem(brandOverridesKey('salamanca'), JSON.stringify({ bookingUrl: FRESHA }));
    const m = await mountTracked(null);
    expect(m.sink.current).toEqual({});
  });

  it('lee los ajustes guardados de la marca al montar', async () => {
    window.localStorage.setItem(brandOverridesKey('salamanca'), JSON.stringify({ bookingUrl: FRESHA }));
    const m = await mountTracked('salamanca');
    expect(m.sink.current).toEqual({ bookingUrl: FRESHA });
  });

  it('lo guardado se sanea al leer: una URL que no es http/https no llega al hook', async () => {
    window.localStorage.setItem(
      brandOverridesKey('salamanca'),
      JSON.stringify({ bookingUrl: 'javascript:alert(1)' })
    );
    const m = await mountTracked('salamanca');
    expect(m.sink.current).toEqual({});
  });

  it('JSON corrupto en localStorage → {} y sin romper', async () => {
    window.localStorage.setItem(brandOverridesKey('salamanca'), '{esto no es json');
    const m = await mountTracked('salamanca');
    expect(m.sink.current).toEqual({});
  });

  it('al cambiar de marca re-lee los ajustes de la nueva', async () => {
    window.localStorage.setItem(brandOverridesKey('salamanca'), JSON.stringify({ bookingUrl: FRESHA }));
    window.localStorage.setItem(brandOverridesKey('ruzafa'), JSON.stringify({ bookingUrl: BOOKSY }));
    const m = await mountTracked('salamanca');
    expect(m.sink.current.bookingUrl).toBe(FRESHA);
    await m.rerender('ruzafa');
    expect(m.sink.current.bookingUrl).toBe(BOOKSY);
    await m.rerender(null);
    expect(m.sink.current).toEqual({});
  });

  it('reacciona al evento storage de OTRA pestaña solo si es su clave', async () => {
    const m = await mountTracked('salamanca');
    expect(m.sink.current).toEqual({});
    // Otra pestaña guarda el enlace de la misma marca:
    window.localStorage.setItem(brandOverridesKey('salamanca'), JSON.stringify({ bookingUrl: FRESHA }));
    await act(async () => {
      fireStorageEvent(brandOverridesKey('salamanca'));
    });
    expect(m.sink.current.bookingUrl).toBe(FRESHA);
    // Un evento de otra marca no le afecta:
    window.localStorage.setItem(brandOverridesKey('ruzafa'), JSON.stringify({ bookingUrl: BOOKSY }));
    await act(async () => {
      fireStorageEvent(brandOverridesKey('ruzafa'));
    });
    expect(m.sink.current.bookingUrl).toBe(FRESHA);
  });
});
