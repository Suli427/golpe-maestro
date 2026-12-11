// Guardado de la run en curso en localStorage, con número de versión: el estado de la run, la
// línea del diálogo y, si se está jugando un duelo, el estado del duelo y lo que el jugador
// ha visto de él. Va aparte del progreso entre runs. Lecturas y escrituras protegidas.

import type { Epoca } from '../../cards/catalogo';
import { epocaCargada } from '../../cards/datos';
import type { EstadoDuelo } from '../../engine';
import { REINTENTOS, epocasDeRun, type DefinicionRun, type EstadoObjetivo, type EstadoRun, type SeguimientoObjetivos } from '../../run';
import { cartaPorId } from '../../story/mazos';
import { RUNS } from '../../story/runs';

export const CLAVE_RUN = 'golpe-maestro:run';
export const VERSION_RUN = 1;

/** Lo que se guarda de un duelo en curso de la run. */
export interface DueloGuardado {
  estado: EstadoDuelo;
  conocidas: Record<string, string>;
  historial: { texto: string; inicioTurno: boolean }[];
  ultima: string[];
  seguimiento: SeguimientoObjetivos;
  estadosObjetivos: EstadoObjetivo[];
}

export interface RunGuardada {
  run: EstadoRun;
  linea: number;
  duelo: DueloGuardado | null;
}

function almacen(): Storage | undefined {
  return globalThis.localStorage;
}

/** Guarda la run en curso. Devuelve false si no se ha podido. */
export function guardarRun(datos: RunGuardada): boolean {
  try {
    const s = almacen();
    if (!s) return false;
    s.setItem(CLAVE_RUN, JSON.stringify({ version: VERSION_RUN, ...datos }));
    return true;
  } catch {
    return false;
  }
}

export function borrarRunGuardada(): void {
  try {
    almacen()?.removeItem(CLAVE_RUN);
  } catch {
    // Sin localStorage no hay nada que borrar.
  }
}

/** ¿Hay una run guardada válida? */
export function hayRunGuardada(): boolean {
  return leerRunGuardada() !== null;
}

/** Definición de la run de unos datos guardados (sin validar el resto), o null. */
function definicionGuardada(datos: unknown): DefinicionRun | null {
  if (!esObjeto(datos) || !esObjeto(datos.run)) return null;
  const id = datos.run.run;
  return RUNS.find((r) => r.definicion.id === id)?.definicion ?? null;
}

function leerTexto(): string | null {
  try {
    return almacen()?.getItem(CLAVE_RUN) ?? null;
  } catch {
    return null;
  }
}

/**
 * Épocas del catálogo que hay que cargar para leer la run guardada (vacío si no hay ninguna).
 * Hasta que estén cargadas, leerRunGuardada no puede comprobar sus cartas.
 */
export function epocasRunGuardada(): Epoca[] {
  try {
    const texto = leerTexto();
    const def = texto ? definicionGuardada(JSON.parse(texto)) : null;
    return def ? epocasDeRun(def) : [];
  } catch {
    return [];
  }
}

/**
 * Lee la run guardada con su definición. Devuelve null si no hay, si es de otra versión o si
 * los datos no son válidos (en ese caso se borran, para no ofrecer una run que no se puede seguir).
 * También devuelve null, sin borrar nada, si las épocas de su catálogo aún no están cargadas
 * (epocasRunGuardada).
 */
export function leerRunGuardada(): (RunGuardada & { def: DefinicionRun }) | null {
  const texto = leerTexto();
  if (!texto) return null;
  try {
    const datos = JSON.parse(texto) as unknown;
    const def = definicionGuardada(datos);
    if (def && !epocasDeRun(def).every(epocaCargada)) return null;
    const valida = validarRunGuardada(datos);
    if (valida) return valida;
  } catch {
    // Formato roto: se descarta.
  }
  borrarRunGuardada();
  return null;
}

const esEntero = (x: unknown, min = 0): x is number => Number.isInteger(x) && (x as number) >= min;
const esTexto = (x: unknown): x is string => typeof x === 'string';
const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

function sonCartas(x: unknown): x is string[] {
  if (!Array.isArray(x) || !x.every(esTexto)) return false;
  for (const id of x) cartaPorId(id); // lanza si la carta no existe
  return true;
}

const DECISIONES = new Set(['credenciales', 'soborno', 'ganarte-puesto']);
const ESTADOS_OBJETIVO = new Set(['pendiente', 'cumplido', 'fallido']);

/** Comprueba la forma de una run guardada; lanza o devuelve null si no es válida. */
function validarRunGuardada(datos: unknown): (RunGuardada & { def: DefinicionRun }) | null {
  if (!esObjeto(datos) || datos.version !== VERSION_RUN) return null;
  const run = datos.run;
  if (!esObjeto(run) || !esTexto(run.run)) return null;
  const def = RUNS.find((r) => r.definicion.id === run.run)?.definicion;
  if (!def) return null;
  // Antes de los niveles del Bolsillo se guardaba una sola carta o null: pasa a lista.
  if (run.bolsillo === null || run.bolsillo === undefined) run.bolsillo = [];
  else if (esTexto(run.bolsillo)) run.bolsillo = [run.bolsillo];
  const ok =
    esTexto(run.nombre) &&
    esTexto(run.mazoInicial) &&
    def.mazosIniciales.includes(run.mazoInicial) &&
    esEntero(run.opcionesBotin, 1) &&
    sonCartas(run.bolsillo) &&
    esEntero(run.escena) &&
    run.escena < def.escenas.length &&
    esEntero(run.rng) &&
    (run.decision === null || DECISIONES.has(run.decision as string)) &&
    sonCartas(run.coleccion) &&
    sonCartas(run.mazo) &&
    sonCartas(run.botin) &&
    Array.isArray(run.tiposEnergia) &&
    run.tiposEnergia.every(esTexto) &&
    esEntero(run.reintentos) &&
    esEntero(run.reintentosIniciales) &&
    run.reintentosIniciales <= REINTENTOS + 1 &&
    run.reintentos <= run.reintentosIniciales &&
    Array.isArray(run.duelos) &&
    run.duelos.every((d) => esObjeto(d) && esTexto(d.rival) && esEntero(d.cumplidos) && esEntero(d.cumplidosSecretos) && esEntero(d.derrotas)) &&
    esEntero(run.derrotasDueloActual) &&
    (run.botinEnCurso === null ||
      (esObjeto(run.botinEnCurso) &&
        sonCartas(run.botinEnCurso.opciones) &&
        sonCartas(run.botinEnCurso.restantes) &&
        sonCartas(run.botinEnCurso.obtenidas) &&
        esEntero(run.botinEnCurso.pendientes))) &&
    // Una run terminada no se guarda: si aparece, no se puede seguir.
    run.resultado === null;
  if (!ok || !esEntero(datos.linea)) return null;

  let duelo: DueloGuardado | null = null;
  if (datos.duelo !== null && datos.duelo !== undefined) {
    const d = datos.duelo;
    if (def.escenas[run.escena as number]?.tipo !== 'duelo') return null;
    if (
      !esObjeto(d) ||
      !esObjeto(d.estado) ||
      !esObjeto(d.conocidas) ||
      !Array.isArray(d.historial) ||
      !d.historial.every((l) => esObjeto(l) && esTexto(l.texto) && typeof l.inicioTurno === 'boolean') ||
      !Array.isArray(d.ultima) ||
      !d.ultima.every(esTexto) ||
      !esObjeto(d.seguimiento) ||
      !Array.isArray(d.estadosObjetivos) ||
      !d.estadosObjetivos.every((e) => ESTADOS_OBJETIVO.has(e as string))
    ) {
      return null;
    }
    const estado = d.estado as unknown as EstadoDuelo;
    if (!esObjeto(estado.instancias) || !Array.isArray(estado.jugadores) || !esTexto(estado.fase)) return null;
    // Las definiciones de carta se toman del catálogo actual, no de lo guardado.
    const ids = [...new Set(Object.values(estado.instancias))];
    if (!sonCartas(ids)) return null;
    duelo = {
      estado: { ...estado, definiciones: Object.fromEntries(ids.map((id) => [id, cartaPorId(id)])) },
      conocidas: d.conocidas as Record<string, string>,
      historial: d.historial as DueloGuardado['historial'],
      ultima: d.ultima as string[],
      seguimiento: d.seguimiento as unknown as SeguimientoObjetivos,
      estadosObjetivos: d.estadosObjetivos as EstadoObjetivo[],
    };
  }
  return { def, run: run as unknown as EstadoRun, linea: datos.linea, duelo };
}
