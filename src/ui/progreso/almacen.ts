// Progreso entre runs para la interfaz (Zustand): reputación, mejoras, colección, trofeos y
// runs completadas, en una sola clave de localStorage con número de versión. Las lecturas y
// escrituras están protegidas: sin localStorage o con datos rotos se sigue con lo que haya.

import { create } from 'zustand';
import {
  PROGRESO_VACIO,
  aplicarFinDeRun,
  comprarMejora,
  marcarRobadas,
  sanearProgreso,
  type IdMejora,
  type Progreso,
  type Reputacion,
} from '../../progreso';
import { cartasEstrella, cartasRobables, type DefinicionRun, type EstadoRun } from '../../run';
import { RUNS } from '../../story/runs';
import { borrarRunGuardada } from '../run/guardado';

export const CLAVE_PROGRESO = 'golpe-maestro:progreso';
export const VERSION_PROGRESO = 1;
/** Clave de la colección de la fase 5c: se migra al progreso y se borra. */
export const CLAVE_COLECCION_ANTIGUA = 'golpe-maestro:coleccion';

/** Todas las cartas que se pueden robar en las runs disponibles, sin repetir. */
export const CARTAS_ROBABLES: readonly string[] = [...new Set(RUNS.flatMap((r) => cartasRobables(r.definicion)))];

const ROBABLES = new Set(CARTAS_ROBABLES);
const ESTRELLAS = new Set(RUNS.flatMap((r) => cartasEstrella(r.definicion)));
const IDS_RUNS = new Set(RUNS.map((r) => r.definicion.id));

function almacen(): Storage | undefined {
  return globalThis.localStorage;
}

/** Colección guardada con el formato de la fase 5c ({ version: 1, robadas }), o []. */
function leerColeccionAntigua(): string[] {
  try {
    const texto = almacen()?.getItem(CLAVE_COLECCION_ANTIGUA);
    if (!texto) return [];
    const datos = JSON.parse(texto) as { version?: unknown; robadas?: unknown } | null;
    if (datos?.version !== 1 || !Array.isArray(datos.robadas)) return [];
    return datos.robadas.filter((id): id is string => typeof id === 'string' && ROBABLES.has(id));
  } catch {
    return [];
  }
}

/**
 * Lee el progreso. Con datos de otra versión o con un formato roto empieza de cero; lo que
 * se pueda aprovechar (ids conocidos, números válidos) se conserva. Si queda una colección
 * de la fase 5c, se suma y se borra su clave.
 */
export function leerProgreso(): Progreso {
  let progreso = PROGRESO_VACIO;
  try {
    const texto = almacen()?.getItem(CLAVE_PROGRESO);
    if (texto) {
      const datos = JSON.parse(texto) as { version?: unknown } | null;
      if (datos?.version === VERSION_PROGRESO) progreso = sanearProgreso(datos, ROBABLES, ESTRELLAS, IDS_RUNS);
    }
  } catch {
    progreso = PROGRESO_VACIO;
  }
  const antigua = leerColeccionAntigua();
  if (antigua.length > 0) {
    progreso = marcarRobadas(progreso, antigua);
    if (escribirProgreso(progreso)) {
      try {
        almacen()?.removeItem(CLAVE_COLECCION_ANTIGUA);
      } catch {
        // Si no se puede borrar, se volverá a sumar (sin repetir) la próxima vez.
      }
    }
  }
  return progreso;
}

/** Guarda el progreso. Devuelve false si no se ha podido (sin localStorage, cuota llena...). */
export function escribirProgreso(progreso: Progreso): boolean {
  try {
    const s = almacen();
    if (!s) return false;
    s.setItem(CLAVE_PROGRESO, JSON.stringify({ version: VERSION_PROGRESO, ...progreso }));
    return true;
  } catch {
    return false;
  }
}

export interface AlmacenProgreso {
  progreso: Progreso;
  /** Error de la última compra, para enseñarlo en la guarida. */
  errorCompra: string | null;
  comprar(id: IdMejora): void;
  /** Añade cartas robadas a la colección (las que se pueden robar) y la guarda. */
  marcarRobadas(ids: readonly string[]): void;
  /** Suma lo conseguido en una run terminada y devuelve la reputación ganada. */
  terminarRun(run: EstadoRun, def: DefinicionRun): Reputacion;
  /** Marca el tutorial del primer duelo como visto (o lo vuelve a activar con false). */
  marcarTutorial(visto: boolean): void;
  /** Borra todo el progreso y la run guardada. */
  borrarTodo(): void;
  /** Vuelve a leer localStorage (tests). */
  recargar(): void;
}

export const useProgreso = create<AlmacenProgreso>()((set, get) => {
  const guardar = (progreso: Progreso) => {
    set({ progreso });
    escribirProgreso(progreso);
  };

  return {
    progreso: leerProgreso(),
    errorCompra: null,

    comprar(id) {
      const { progreso, error } = comprarMejora(get().progreso, id);
      set({ errorCompra: error });
      if (!error) guardar(progreso);
    },

    marcarRobadas(ids) {
      const actual = get().progreso;
      const nuevo = marcarRobadas(
        actual,
        ids.filter((id) => ROBABLES.has(id)),
      );
      if (nuevo !== actual) guardar(nuevo);
    },

    marcarTutorial(visto) {
      if (get().progreso.tutorialVisto !== visto) guardar({ ...get().progreso, tutorialVisto: visto });
    },

    terminarRun(run, def) {
      const { progreso, reputacion } = aplicarFinDeRun(get().progreso, run, def);
      guardar(progreso);
      return reputacion;
    },

    borrarTodo() {
      try {
        almacen()?.removeItem(CLAVE_PROGRESO);
        almacen()?.removeItem(CLAVE_COLECCION_ANTIGUA);
      } catch {
        // Sin localStorage no hay nada que borrar.
      }
      borrarRunGuardada();
      set({ progreso: PROGRESO_VACIO, errorCompra: null });
    },

    recargar() {
      set({ progreso: leerProgreso(), errorCompra: null });
    },
  };
});
