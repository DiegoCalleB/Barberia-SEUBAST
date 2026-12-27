// Tests unitarios del puente serverless (api/_lib/adapter.ts): método
// no permitido → 405, parseo del cuerpo y paso de la guarda (429 con
// Retry-After) antes de que el handler vea la petición.
import { describe, expect, it, vi } from 'vitest';
import {
  handleAiPost,
  handleSimplePost,
  parseJsonBody,
  type VercelRequestLike,
  type VercelResponseLike,
} from '../api/_lib/adapter';

interface FakeRes {
  res: VercelResponseLike;
  state: { status: number; body: unknown; headers: Record<string, string> };
}

function fakeRes(): FakeRes {
  const state: FakeRes['state'] = { status: 0, body: undefined, headers: {} };
  const res: VercelResponseLike = {
    status(code: number) {
      state.status = code;
      return res;
    },
    json(body: unknown) {
      state.body = body;
    },
    setHeader(name: string, value: string) {
      state.headers[name] = value;
    },
  };
  return { res, state };
}

let ipSeq = 200;
function reqFor(method: string, body?: unknown): VercelRequestLike {
  ipSeq += 1;
  return { method, body, headers: { 'x-forwarded-for': `198.51.100.${ipSeq}` } };
}

const okHandler = vi.fn(async (body: any) => ({ status: 200, body: { recibido: body } }));

describe('parseJsonBody', () => {
  it('un objeto pasa tal cual', () => {
    expect(parseJsonBody({ body: { a: 1 }, headers: {} })).toEqual({ a: 1 });
  });

  it('una cadena JSON válida se parsea', () => {
    expect(parseJsonBody({ body: '{"a":2}', headers: {} })).toEqual({ a: 2 });
  });

  it('una cadena que no es JSON, un número o nada → {} (el handler ya validará)', () => {
    expect(parseJsonBody({ body: 'no-json', headers: {} })).toEqual({});
    expect(parseJsonBody({ body: 42, headers: {} })).toEqual({});
    expect(parseJsonBody({ body: undefined, headers: {} })).toEqual({});
    expect(parseJsonBody({ body: '"solo-texto"', headers: {} })).toEqual({});
  });
});

describe('handleAiPost', () => {
  it('GET → 405 «Método no permitido.» y el handler ni se entera', async () => {
    okHandler.mockClear();
    const { res, state } = fakeRes();
    await handleAiPost(reqFor('GET', {}), res, okHandler);
    expect(state.status).toBe(405);
    expect(state.body).toEqual({ error: 'Método no permitido.' });
    expect(okHandler).not.toHaveBeenCalled();
  });

  it('POST: el handler recibe el cuerpo parseado y su resultado se envía tal cual', async () => {
    okHandler.mockClear();
    const { res, state } = fakeRes();
    await handleAiPost(reqFor('POST', '{"imageBase64":"foto"}'), res, okHandler);
    expect(okHandler).toHaveBeenCalledWith({ imageBase64: 'foto' });
    expect(state.status).toBe(200);
    expect(state.body).toEqual({ recibido: { imageBase64: 'foto' } });
  });

  it('al superar el rate limit responde 429 con cabecera Retry-After y no llama al handler', async () => {
    const handler = vi.fn(async () => ({ status: 200, body: { ok: true } }));
    const req = reqFor('POST', {});
    for (let i = 0; i < 20; i++) {
      const f = fakeRes();
      await handleAiPost(req, f.res, handler);
      expect(f.state.status).toBe(200);
    }
    const { res, state } = fakeRes();
    await handleAiPost(req, res, handler);
    expect(state.status).toBe(429);
    expect((state.body as { error: string }).error).toContain('demasiadas peticiones');
    expect(Number(state.headers['Retry-After'])).toBeGreaterThan(0);
    expect(handler).toHaveBeenCalledTimes(20);
  });
});

describe('handleSimplePost (booking-intent, sin cuota de IA)', () => {
  it('GET → 405 igual que en las rutas de IA', async () => {
    const handler = vi.fn(async () => ({ status: 200, body: { ok: true } }));
    const { res, state } = fakeRes();
    await handleSimplePost(reqFor('GET', {}), res, handler);
    expect(state.status).toBe(405);
    expect(handler).not.toHaveBeenCalled();
  });

  it('POST funciona aunque la IP ya haya agotado su cuota de IA', async () => {
    const aiHandler = vi.fn(async () => ({ status: 200, body: { ok: true } }));
    const req = reqFor('POST', {});
    for (let i = 0; i < 21; i++) {
      const f = fakeRes();
      await handleAiPost(req, f.res, aiHandler);
    }
    const simple = vi.fn(async () => ({ status: 200, body: { ok: true } }));
    const { res, state } = fakeRes();
    await handleSimplePost(req, res, simple);
    expect(state.status).toBe(200);
    expect(simple).toHaveBeenCalledTimes(1);
  });
});
