// Stub en memoria de la interfaz KeyValueStorage (la misma forma que
// localStorage) para testear los módulos de overrides y de cola sin
// navegador.
import type { KeyValueStorage } from '../src/lib/waitQueue';

export class MemoryStorage implements KeyValueStorage {
  private map = new Map<string, string>();

  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  has(key: string): boolean {
    return this.map.has(key);
  }
}
