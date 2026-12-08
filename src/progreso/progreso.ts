// Progreso entre runs: reputación, mejoras de la guarida, colección, trofeos y runs
// completadas. Funciones puras; el almacén de la interfaz lo guarda en localStorage.

import {
  OPCIONES_BOTIN,
  REINTENTOS,
  cartaValidaParaBolsillo,
  cartasEstrella,
  cartasRobables,
  resumenObjetivos,
  type DefinicionRun,
  type EstadoRun,
  type OpcionesRun,
} from '../run';
import datosGuarida from '../story/guarida.json';

export type IdMejora = 'contactos' | 'ojo-experto' | 'plan-b' | 'bolsillo-secreto';

export interface Mejora {
  id: IdMejora;
  nombre: string;
  coste: number;
  descripcion: string;
}

/** Mejoras de la guarida, en el orden en que se muestran. */
export const MEJORAS: readonly Mejora[] = datosGuarida.mejoras as Mejora[];

const IDS_MEJORAS = new Set<string>(MEJORAS.map((m) => m.id));

/** Reputación que da cada logro de la run. */
export const REPUTACION = { duelo: 10, objetivo: 5, secreto: 10, completar: 20 } as const;

export interface Medallas {
  /** La run terminó con éxito. */
  completada: boolean;
  /** Todos los objetivos normales cumplidos. */
  objetivos: boolean;
  /** Todos los objetivos secretos cumplidos. */
  secretos: boolean;
}

export const SIN_MEDALLAS: Medallas = { completada: false, objetivos: false, secretos: false };

/** Resumen de la última run terminada, para la pantalla de inicio. */
export interface UltimaRun {
  run: string;
  resultado: 'exito' | 'fracaso';
  objetivos: number;
  totalObjetivos: number;
  secretos: number;
  totalSecretos: number;
}

export interface Progreso {
  reputacion: number;
  mejoras: IdMejora[];
  /** Cartas robadas (ids de catálogo, sin repetir). */
  coleccion: string[];
  /** Cartas estrella de los jefes vencidos. */
  estrellas: string[];
  /** Medallas por id de run (las mejores conseguidas). */
  medallas: Record<string, Medallas>;
  /** Ids de las runs completadas con éxito. */
  runsCompletadas: string[];
  /** Última run terminada (éxito o fracaso), o null. */
  ultimaRun: UltimaRun | null;
  /** Si ya se vio (o se saltó) el tutorial del primer duelo. */
  tutorialVisto: boolean;
}

export const PROGRESO_VACIO: Progreso = {
  reputacion: 0,
  mejoras: [],
  coleccion: [],
  estrellas: [],
  medallas: {},
  runsCompletadas: [],
  ultimaRun: null,
  tutorialVisto: false,
};

export function tieneMejora(progreso: Progreso, id: IdMejora): boolean {
  return progreso.mejoras.includes(id);
}

/** Compra una mejora con reputación. Si ya la tienes o no te llega, devuelve el error y no cambia nada. */
export function comprarMejora(progreso: Progreso, id: IdMejora): { progreso: Progreso; error: string | null } {
  const mejora = MEJORAS.find((m) => m.id === id);
  if (!mejora) return { progreso, error: 'Esa mejora no existe.' };
  if (tieneMejora(progreso, id)) return { progreso, error: `Ya tienes ${mejora.nombre}.` };
  if (progreso.reputacion < mejora.coste) {
    return { progreso, error: `Te faltan ${mejora.coste - progreso.reputacion} de reputación.` };
  }
  return {
    progreso: { ...progreso, reputacion: progreso.reputacion - mejora.coste, mejoras: [...progreso.mejoras, id] },
    error: null,
  };
}

/** Lo que el jugador elige al empezar la run (solo si tiene la mejora correspondiente). */
export interface EleccionInicio {
  mazoInicial?: string;
  bolsillo?: string | null;
}

/** Mazos iniciales que puedes elegir: el de siempre y, con Contactos, los alternativos. */
export function mazosDisponibles(progreso: Progreso, def: DefinicionRun): string[] {
  return tieneMejora(progreso, 'contactos') ? [...def.mazosIniciales] : def.mazosIniciales.slice(0, 1);
}

/** Cartas de tu colección que puedes llevar en el Bolsillo secreto: de la época y sin las cartas estrella (vacío sin la mejora). */
export function cartasParaBolsillo(progreso: Progreso, def: DefinicionRun): string[] {
  if (!tieneMejora(progreso, 'bolsillo-secreto')) return [];
  return progreso.coleccion.filter((id) => cartaValidaParaBolsillo(def, id));
}

/** Opciones de una run nueva con las mejoras compradas. Lo elegido sin la mejora se ignora. */
export function opcionesDeRun(progreso: Progreso, def: DefinicionRun, eleccion: EleccionInicio = {}): OpcionesRun {
  const mazos = mazosDisponibles(progreso, def);
  const bolsillo = eleccion.bolsillo ?? null;
  return {
    mazoInicial: eleccion.mazoInicial && mazos.includes(eleccion.mazoInicial) ? eleccion.mazoInicial : mazos[0],
    opcionesBotin: tieneMejora(progreso, 'ojo-experto') ? OPCIONES_BOTIN + 1 : OPCIONES_BOTIN,
    reintentos: tieneMejora(progreso, 'plan-b') ? REINTENTOS + 1 : REINTENTOS,
    bolsillo: bolsillo !== null && cartasParaBolsillo(progreso, def).includes(bolsillo) ? bolsillo : null,
  };
}

export interface Reputacion {
  duelos: number;
  objetivos: number;
  secretos: number;
  completar: number;
  total: number;
}

/**
 * Reputación de una run terminada: 10 por duelo ganado, 5 por objetivo, 10 por objetivo
 * secreto y 20 por completarla. Si la run fracasa, solo cuentan los duelos ganados.
 */
export function reputacionDe(run: EstadoRun, def: DefinicionRun): Reputacion {
  const exito = run.resultado === 'exito';
  const resumen = resumenObjetivos(run, def);
  const duelos = run.duelos.length * REPUTACION.duelo;
  const objetivos = exito ? resumen.normales * REPUTACION.objetivo : 0;
  const secretos = exito ? resumen.secretos * REPUTACION.secreto : 0;
  const completar = exito ? REPUTACION.completar : 0;
  return { duelos, objetivos, secretos, completar, total: duelos + objetivos + secretos + completar };
}

/** Medallas de una run terminada; una run fracasada no gana ninguna. */
export function medallasDe(run: EstadoRun, def: DefinicionRun): Medallas {
  if (run.resultado !== 'exito') return SIN_MEDALLAS;
  const r = resumenObjetivos(run, def);
  return { completada: true, objetivos: r.normales === r.totalNormales, secretos: r.secretos === r.totalSecretos };
}

/** Suma al progreso lo conseguido en una run terminada (éxito o fracaso). */
export function aplicarFinDeRun(progreso: Progreso, run: EstadoRun, def: DefinicionRun): { progreso: Progreso; reputacion: Reputacion } {
  if (!run.resultado) throw new Error('La run no ha terminado.');
  const reputacion = reputacionDe(run, def);
  const nuevas = medallasDe(run, def);
  const previas = progreso.medallas[def.id] ?? SIN_MEDALLAS;
  const estrellas = cartasEstrella(def).filter((id) => run.botin.includes(id));
  const robables = new Set(cartasRobables(def));
  const resumen = resumenObjetivos(run, def);
  return {
    reputacion,
    progreso: {
      ...progreso,
      reputacion: progreso.reputacion + reputacion.total,
      mejoras: progreso.mejoras,
      coleccion: unir(progreso.coleccion, run.botin.filter((id) => robables.has(id))),
      estrellas: unir(progreso.estrellas, estrellas),
      medallas: {
        ...progreso.medallas,
        [def.id]: {
          completada: previas.completada || nuevas.completada,
          objetivos: previas.objetivos || nuevas.objetivos,
          secretos: previas.secretos || nuevas.secretos,
        },
      },
      runsCompletadas: run.resultado === 'exito' ? unir(progreso.runsCompletadas, [def.id]) : progreso.runsCompletadas,
      ultimaRun: {
        run: def.id,
        resultado: run.resultado,
        objetivos: resumen.normales,
        totalObjetivos: resumen.totalNormales,
        secretos: resumen.secretos,
        totalSecretos: resumen.totalSecretos,
      },
    },
  };
}

/** Añade cartas robadas a la colección (sin repetir). */
export function marcarRobadas(progreso: Progreso, ids: readonly string[]): Progreso {
  const coleccion = unir(progreso.coleccion, ids);
  return coleccion.length === progreso.coleccion.length ? progreso : { ...progreso, coleccion };
}

function unir(a: readonly string[], b: readonly string[]): string[] {
  return [...new Set([...a, ...b])];
}

// --- Validación de datos guardados ---

function listaDe(valor: unknown, valido: (x: string) => boolean): string[] {
  if (!Array.isArray(valor)) return [];
  return [...new Set(valor.filter((x): x is string => typeof x === 'string' && valido(x)))];
}

/**
 * Progreso a partir de datos leídos de localStorage (sin la versión, que se comprueba antes).
 * Lo que no tenga el formato esperado se descarta: ids desconocidos, números negativos...
 * `robables` son las cartas que se pueden robar y `runs`, los ids de run que existen.
 */
export function sanearProgreso(datos: unknown, robables: ReadonlySet<string>, estrellas: ReadonlySet<string>, runs: ReadonlySet<string>): Progreso {
  if (typeof datos !== 'object' || datos === null) return PROGRESO_VACIO;
  const d = datos as Record<string, unknown>;
  const reputacion = typeof d.reputacion === 'number' && Number.isFinite(d.reputacion) && d.reputacion > 0 ? Math.floor(d.reputacion) : 0;
  const medallas: Record<string, Medallas> = {};
  if (typeof d.medallas === 'object' && d.medallas !== null) {
    for (const [id, m] of Object.entries(d.medallas as Record<string, unknown>)) {
      if (!runs.has(id) || typeof m !== 'object' || m === null) continue;
      const x = m as Record<string, unknown>;
      medallas[id] = { completada: x.completada === true, objetivos: x.objetivos === true, secretos: x.secretos === true };
    }
  }
  return {
    reputacion,
    mejoras: listaDe(d.mejoras, (x) => IDS_MEJORAS.has(x)) as IdMejora[],
    coleccion: listaDe(d.coleccion, (x) => robables.has(x)),
    estrellas: listaDe(d.estrellas, (x) => estrellas.has(x)),
    medallas,
    runsCompletadas: listaDe(d.runsCompletadas, (x) => runs.has(x)),
    ultimaRun: sanearUltimaRun(d.ultimaRun, runs),
    // Lo guardado antes de la fase 7b no lo tiene: el tutorial sale una vez.
    tutorialVisto: d.tutorialVisto === true,
  };
}

function sanearUltimaRun(valor: unknown, runs: ReadonlySet<string>): UltimaRun | null {
  if (typeof valor !== 'object' || valor === null) return null;
  const u = valor as Record<string, unknown>;
  const n = (x: unknown) => (Number.isInteger(x) && (x as number) >= 0 ? (x as number) : null);
  const [objetivos, totalObjetivos, secretos, totalSecretos] = [n(u.objetivos), n(u.totalObjetivos), n(u.secretos), n(u.totalSecretos)];
  if (typeof u.run !== 'string' || !runs.has(u.run) || (u.resultado !== 'exito' && u.resultado !== 'fracaso')) return null;
  if (objetivos === null || totalObjetivos === null || secretos === null || totalSecretos === null) return null;
  if (objetivos > totalObjetivos || secretos > totalSecretos) return null;
  return { run: u.run, resultado: u.resultado, objetivos, totalObjetivos, secretos, totalSecretos };
}
