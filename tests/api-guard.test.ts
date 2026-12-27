// Tests unitarios de la guarda de las rutas de IA (api/_lib/guard.ts):
// rate limit por IP con ventana de 10 minutos y control de origen.
// El estado vive en un Map del módulo: cada test usa IPs distintas
// para no contaminarse, y el tiempo se controla con timers falsos
// (Date.now es la única fuente de tiempo de la guarda).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkAiGuard, getClientIp } from '../api/_lib/guard';

let ipSeq = 0;
function freshIp(): string {
  ipSeq += 1;
  return `203.0.113.${ipSeq}`;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-27T10:00:00Z'));
  delete process.env.ALLOWED_ORIGINS;
});

afterEach(() => {
  vi.useRealTimers();
  delete process.env.ALLOWED_ORIGINS;
});

describe('getClientIp', () => {
  it('toma la primera IP de x-forwarded-for, recortada', () => {
    expect(getClientIp({ 'x-forwarded-for': ' 198.51.100.7 , 10.0.0.1' })).toBe('198.51.100.7');
  });

  it('acepta la cabecera como array y usa su primer valor', () => {
    expect(getClientIp({ 'x-forwarded-for': ['198.51.100.8', '10.0.0.2'] })).toBe('198.51.100.8');
  });

  it('sin x-forwarded-for cae a la dirección remota', () => {
    expect(getClientIp({}, '192.0.2.55')).toBe('192.0.2.55');
  });

  it('sin ninguna fuente devuelve «desconocida»', () => {
    expect(getClientIp({})).toBe('desconocida');
  });
});

describe('checkAiGuard · rate limit por IP (20 cada 10 min por defecto)', () => {
  it('deja pasar 20 peticiones y bloquea la 21ª con 429 y mensaje humano', () => {
    const ip = freshIp();
    for (let i = 0; i < 20; i++) {
      expect(checkAiGuard({}, ip).blocked).toBe(false);
    }
    const blocked = checkAiGuard({}, ip);
    expect(blocked.blocked).toBe(true);
    if (blocked.blocked) {
      expect(blocked.status).toBe(429);
      expect(blocked.error).toContain('demasiadas peticiones');
      expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(1);
      expect(blocked.retryAfterSec).toBeLessThanOrEqual(600);
    }
  });

  it('el Retry-After baja según avanza el tiempo dentro de la ventana', () => {
    const ip = freshIp();
    for (let i = 0; i < 20; i++) checkAiGuard({}, ip);
    const first = checkAiGuard({}, ip);
    vi.setSystemTime(new Date('2026-12-27T10:01:00Z'));
    const later = checkAiGuard({}, ip);
    expect(first.blocked && later.blocked).toBe(true);
    if (first.blocked && later.blocked) {
      expect(first.retryAfterSec).toBe(600);
      expect(later.retryAfterSec).toBe(540);
    }
  });

  it('cada IP tiene su propio contador: bloquear una no afecta a otra', () => {
    const ipA = freshIp();
    const ipB = freshIp();
    for (let i = 0; i < 20; i++) checkAiGuard({}, ipA);
    expect(checkAiGuard({}, ipA).blocked).toBe(true);
    for (let i = 0; i < 20; i++) {
      expect(checkAiGuard({}, ipB).blocked).toBe(false);
    }
    expect(checkAiGuard({}, ipB).blocked).toBe(true);
  });

  it('la ventana se reinicia al pasar los 10 minutos: vuelve a haber 20', () => {
    const ip = freshIp();
    for (let i = 0; i < 20; i++) checkAiGuard({}, ip);
    expect(checkAiGuard({}, ip).blocked).toBe(true);
    vi.setSystemTime(new Date('2026-12-27T10:10:01Z'));
    for (let i = 0; i < 20; i++) {
      expect(checkAiGuard({}, ip).blocked).toBe(false);
    }
    expect(checkAiGuard({}, ip).blocked).toBe(true);
  });

  it('dentro de la ventana el contador no se reinicia a mitad', () => {
    const ip = freshIp();
    for (let i = 0; i < 15; i++) checkAiGuard({}, ip);
    vi.setSystemTime(new Date('2026-12-27T10:09:59Z'));
    for (let i = 0; i < 5; i++) {
      expect(checkAiGuard({}, ip).blocked).toBe(false);
    }
    expect(checkAiGuard({}, ip).blocked).toBe(true);
  });

  it('la IP se lee de x-forwarded-for cuando la petición lo trae', () => {
    const headers = { 'x-forwarded-for': '198.51.100.99' };
    for (let i = 0; i < 20; i++) checkAiGuard(headers, '10.9.9.9');
    // Bloqueada por la IP reenviada, no por la remota:
    expect(checkAiGuard(headers, '10.9.9.9').blocked).toBe(true);
    expect(checkAiGuard({}, '10.9.9.9').blocked).toBe(false);
  });

  it('el máximo es configurable con AI_RATE_LIMIT_MAX (leído al cargar el módulo)', async () => {
    process.env.AI_RATE_LIMIT_MAX = '3';
    vi.resetModules();
    try {
      const fresh = await import('../api/_lib/guard');
      const ip = '203.0.113.250';
      expect(fresh.checkAiGuard({}, ip).blocked).toBe(false);
      expect(fresh.checkAiGuard({}, ip).blocked).toBe(false);
      expect(fresh.checkAiGuard({}, ip).blocked).toBe(false);
      expect(fresh.checkAiGuard({}, ip).blocked).toBe(true);
    } finally {
      delete process.env.AI_RATE_LIMIT_MAX;
      vi.resetModules();
    }
  });
});

describe('checkAiGuard · control de origen (ALLOWED_ORIGINS)', () => {
  const ALLOWED = 'https://barberia-seubast.vercel.app';

  beforeEach(() => {
    process.env.ALLOWED_ORIGINS = ALLOWED;
  });

  it('un origen de la lista pasa y uno ajeno recibe 403 con mensaje humano', () => {
    const ok = checkAiGuard({ origin: ALLOWED }, freshIp());
    expect(ok.blocked).toBe(false);
    const bad = checkAiGuard({ origin: 'https://evil.example' }, freshIp());
    expect(bad.blocked).toBe(true);
    if (bad.blocked) {
      expect(bad.status).toBe(403);
      expect(bad.error).toContain('no tiene permiso');
    }
  });

  it('usa el referer cuando no hay cabecera origin', () => {
    expect(checkAiGuard({ referer: `${ALLOWED}/b/salamanca` }, freshIp()).blocked).toBe(false);
    expect(checkAiGuard({ referer: 'https://evil.example/pagina' }, freshIp()).blocked).toBe(true);
  });

  it('sin cabecera de origen no bloquea (curl, healthchecks): manda el rate limit', () => {
    expect(checkAiGuard({}, freshIp()).blocked).toBe(false);
  });

  it('un origen mal formado se bloquea, no se cuela', () => {
    expect(checkAiGuard({ origin: 'no-es-una-url' }, freshIp()).blocked).toBe(true);
  });

  it('el bloqueo por origen NO consume cuota del rate limit', () => {
    const ip = freshIp();
    expect(checkAiGuard({ origin: 'https://evil.example' }, ip).blocked).toBe(true);
    // La misma IP sigue teniendo sus 20 peticiones intactas:
    for (let i = 0; i < 20; i++) {
      expect(checkAiGuard({ origin: ALLOWED }, ip).blocked).toBe(false);
    }
  });

  it('sin ALLOWED_ORIGINS configurado no se bloquea ningún origen', () => {
    delete process.env.ALLOWED_ORIGINS;
    expect(checkAiGuard({ origin: 'https://cualquiera.example' }, freshIp()).blocked).toBe(false);
  });
});
