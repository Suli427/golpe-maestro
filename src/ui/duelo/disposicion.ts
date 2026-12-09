// Disposición del duelo según el ancho de la pantalla: móvil, tableta o escritorio.

import { useSyncExternalStore } from 'react';

export type Disposicion = 'movil' | 'tableta' | 'escritorio';

/** Desde este ancho, la disposición de móvil más ancha y con cartas más grandes. */
export const ANCHO_TABLETA = 768;
/** Desde este ancho, tres columnas a toda la pantalla. */
export const ANCHO_ESCRITORIO = 1200;

export function disposicionPara(ancho: number): Disposicion {
  if (ancho >= ANCHO_ESCRITORIO) return 'escritorio';
  if (ancho >= ANCHO_TABLETA) return 'tableta';
  return 'movil';
}

const CONSULTAS = [`(min-width: ${ANCHO_ESCRITORIO}px)`, `(min-width: ${ANCHO_TABLETA}px)`] as const;

function actual(): Disposicion {
  // Sin matchMedia (tests con jsdom), la de móvil.
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'movil';
  if (window.matchMedia(CONSULTAS[0]).matches) return 'escritorio';
  if (window.matchMedia(CONSULTAS[1]).matches) return 'tableta';
  return 'movil';
}

function suscribir(avisar: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const listas = CONSULTAS.map((c) => window.matchMedia(c));
  for (const l of listas) l.addEventListener('change', avisar);
  return () => {
    for (const l of listas) l.removeEventListener('change', avisar);
  };
}

/** Disposición actual; cambia al cruzar 768 o 1200 px. */
export function useDisposicion(): Disposicion {
  return useSyncExternalStore(suscribir, actual, () => 'movil');
}
