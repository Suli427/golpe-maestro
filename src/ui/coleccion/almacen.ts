// Colección de cartas robadas entre runs: se guarda en localStorage con número de versión.
// Una carta cuenta como robada en cuanto entra en el botín, aunque la run fracase después.

import { create } from 'zustand';
import { cartasRobables } from '../../run';
import { RUNS } from '../../story/runs';

export const CLAVE_COLECCION = 'golpe-maestro:coleccion';
export const VERSION_COLECCION = 1;

interface DatosColeccion {
  version: number;
  robadas: string[];
}

/** Todas las cartas que se pueden robar en las runs disponibles, sin repetir. */
export const CARTAS_ROBABLES: readonly string[] = [...new Set(RUNS.flatMap((r) => cartasRobables(r.definicion)))];

const robables = new Set(CARTAS_ROBABLES);

/**
 * Lee las cartas robadas. Si localStorage no está disponible o los datos no son válidos
 * (otra versión, formato roto o ids desconocidos), devuelve lo que se pueda aprovechar o nada.
 */
export function leerColeccion(): string[] {
  try {
    const texto = globalThis.localStorage?.getItem(CLAVE_COLECCION);
    if (!texto) return [];
    const datos = JSON.parse(texto) as Partial<DatosColeccion> | null;
    if (!datos || datos.version !== VERSION_COLECCION || !Array.isArray(datos.robadas)) return [];
    return [...new Set(datos.robadas.filter((id): id is string => typeof id === 'string' && robables.has(id)))];
  } catch {
    return [];
  }
}

/** Guarda las cartas robadas. Devuelve false si no se ha podido (sin localStorage, cuota llena...). */
export function escribirColeccion(robadas: readonly string[]): boolean {
  try {
    const datos: DatosColeccion = { version: VERSION_COLECCION, robadas: [...robadas] };
    globalThis.localStorage?.setItem(CLAVE_COLECCION, JSON.stringify(datos));
    return true;
  } catch {
    return false;
  }
}

export interface AlmacenColeccion {
  robadas: string[];
  /** Añade cartas a la colección (solo las robables y nuevas) y la guarda. */
  marcar(ids: readonly string[]): void;
  /** Vuelve a leer localStorage (tests). */
  recargar(): void;
}

export const useColeccion = create<AlmacenColeccion>()((set, get) => ({
  robadas: leerColeccion(),

  marcar(ids) {
    const actuales = get().robadas;
    const nuevas = ids.filter((id) => robables.has(id) && !actuales.includes(id));
    if (nuevas.length === 0) return;
    const robadas = [...new Set([...actuales, ...nuevas])];
    set({ robadas });
    escribirColeccion(robadas);
  },

  recargar() {
    set({ robadas: leerColeccion() });
  },
}));
