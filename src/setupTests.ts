import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

/** Generador con semilla (mulberry32), con los valores en [0, 1) como Math.random. */
function azarConSemilla(semilla: number): () => number {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// La interfaz saca de Math.random la semilla de cada run y de cada duelo (y con ella el botín,
// los mazos barajados y la IA). En los tests la misma secuencia en cada test: así un test juega
// siempre la misma partida, sin depender de la suerte ni del orden en que se ejecuta.
beforeEach(() => {
  vi.spyOn(Math, 'random').mockImplementation(azarConSemilla(20_261_209));
});

afterEach(() => {
  cleanup();
  vi.mocked(Math.random).mockRestore?.();
});
