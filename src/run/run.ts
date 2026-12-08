// Flujo de una run: escenas, decisión de reclutamiento, duelos con reintentos, botín y editor
// del mazo. Funciones puras: reciben el estado y devuelven el siguiente; la aleatoriedad usa
// el RNG con semilla guardado en el estado.

import type { Carta, TipoEnergia } from '../cards/catalogo';
import type { ConfigDuelo, ModificadoresJugador, Resultado } from '../engine';
import { validarMazo } from '../engine/mazo';
import { barajar, crearRng, enteroEntre, siguiente, type EstadoRng } from '../engine/rng';
import { cartaPorId, type MazoDefinido } from '../story/mazos';
import type { BotinEnCurso, DefinicionRun, EfectoDecision, Escena, EstadoRun, Objetivo } from './tipos';

/** Reintentos de cada run. */
export const REINTENTOS = 2;
/** Cartas entre las que se elige cada botín. */
export const OPCIONES_BOTIN = 3;
/** Jugador humano en los duelos de la run. */
export const JUGADOR_RUN = 0;

/** Lista [id, copias] → ids de catálogo, una entrada por copia. */
export function idsDe(mazo: MazoDefinido): string[] {
  return mazo.lista.flatMap(([id, copias]) => Array.from({ length: copias }, () => id));
}

function mazoDe(def: DefinicionRun, clave: string): MazoDefinido {
  const mazo = def.mazos[clave];
  if (!mazo) throw new Error(`La run ${def.id} no tiene el mazo «${clave}».`);
  return mazo;
}

export function escenaActual(run: EstadoRun, def: DefinicionRun): Escena | null {
  return run.resultado ? null : (def.escenas[run.escena] ?? null);
}

function escenaDeTipo<T extends Escena['tipo']>(run: EstadoRun, def: DefinicionRun, tipo: T): Extract<Escena, { tipo: T }> {
  const escena = escenaActual(run, def);
  if (escena?.tipo !== tipo) throw new Error(`La escena actual no es de tipo ${tipo}.`);
  return escena as Extract<Escena, { tipo: T }>;
}

function indiceDe(def: DefinicionRun, id: string): number {
  const i = def.escenas.findIndex((e) => e.id === id);
  if (i < 0) throw new Error(`La run ${def.id} no tiene la escena «${id}».`);
  return i;
}

/** Entra en la escena `indice` (o termina la run con éxito si no quedan escenas). */
function irA(run: EstadoRun, def: DefinicionRun, indice: number): EstadoRun {
  const escena = def.escenas[indice];
  if (!escena) return { ...run, escena: indice, resultado: 'exito', botinEnCurso: null };
  const entrado = { ...run, escena: indice, botinEnCurso: null };
  return escena.tipo === 'botin' ? empezarBotin(entrado, def, escena) : entrado;
}

/** Pasa a la escena que sigue a la actual (o a `destino`, si se da). */
function seguir(run: EstadoRun, def: DefinicionRun, destino?: string): EstadoRun {
  const actual = def.escenas[run.escena];
  const id = destino ?? actual?.siguiente;
  return irA(run, def, id ? indiceDe(def, id) : run.escena + 1);
}

export function crearRun(def: DefinicionRun, semilla: number): EstadoRun {
  const inicial = mazoDe(def, def.mazoInicial);
  const ids = idsDe(inicial);
  const run: EstadoRun = {
    run: def.id,
    escena: 0,
    rng: crearRng(semilla),
    decision: null,
    coleccion: ids,
    mazo: ids,
    tiposEnergia: [...inicial.tiposEnergia],
    reintentos: REINTENTOS,
    duelos: [],
    derrotasDueloActual: 0,
    botin: [],
    botinEnCurso: null,
    resultado: null,
  };
  return irA(run, def, 0);
}

/** Avanza desde una narración, un diálogo o un botín ya elegido. */
export function avanzar(run: EstadoRun, def: DefinicionRun): EstadoRun {
  const escena = escenaActual(run, def);
  if (!escena) throw new Error('La run ha terminado.');
  if (escena.tipo === 'botin') {
    if ((run.botinEnCurso?.pendientes ?? 0) > 0) throw new Error('Aún quedan cartas de botín por elegir.');
  } else if (escena.tipo !== 'narracion' && escena.tipo !== 'dialogo') {
    throw new Error(`La escena ${escena.tipo} no se avanza así.`);
  }
  return seguir(run, def);
}

/** Elige una opción de la decisión de reclutamiento. */
export function decidir(run: EstadoRun, def: DefinicionRun, efecto: EfectoDecision): EstadoRun {
  const escena = escenaDeTipo(run, def, 'decision');
  if (!escena.opciones.some((o) => o.efecto === efecto)) throw new Error(`La decisión no ofrece «${efecto}».`);
  return seguir({ ...run, decision: efecto }, def);
}

// --- Duelos ---

export interface DueloPreparado {
  run: EstadoRun;
  config: ConfigDuelo;
  rival: MazoDefinido;
  quien: string;
  objetivos: Objetivo[];
}

/** Modificadores del duelo según la decisión de reclutamiento: [jugador, rival]. */
export function modificadoresDe(decision: EfectoDecision | null): [ModificadoresJugador, ModificadoresJugador] {
  if (decision === 'credenciales') return [{}, { manoInicial: 4 }];
  if (decision === 'soborno') return [{ puntosIniciales: 1 }, {}];
  return [{}, {}];
}

/** Configuración del duelo de la escena actual, con una semilla nueva en cada intento. */
export function prepararDuelo(run: EstadoRun, def: DefinicionRun): DueloPreparado {
  const escena = escenaDeTipo(run, def, 'duelo');
  const rival = mazoDe(def, escena.rival);
  const tirada = enteroEntre(run.rng, 0, 2 ** 31 - 1);
  const config: ConfigDuelo = {
    mazos: [run.mazo.map(cartaPorId), idsDe(rival).map(cartaPorId)],
    tiposEnergia: [run.tiposEnergia, rival.tiposEnergia],
    semilla: tirada.valor,
    modificadores: modificadoresDe(run.decision),
  };
  return { run: { ...run, rng: tirada.rng }, config, rival, quien: escena.quien, objetivos: escena.objetivos };
}

/**
 * Anota el final del duelo actual. Ganar pasa al botín; perder o empatar gasta un reintento
 * y repite el duelo, y sin reintentos la run fracasa.
 */
export function terminarDuelo(run: EstadoRun, def: DefinicionRun, resultado: Resultado, cumplidos: number): EstadoRun {
  const escena = escenaDeTipo(run, def, 'duelo');
  if (resultado.tipo === 'victoria' && resultado.ganador === JUGADOR_RUN) {
    const registro = { rival: escena.rival, cumplidos, total: escena.objetivos.length, derrotas: run.derrotasDueloActual };
    return seguir({ ...run, duelos: [...run.duelos, registro], derrotasDueloActual: 0 }, def, escena.victoria);
  }
  if (run.reintentos <= 0) return { ...run, resultado: 'fracaso' };
  const tras = { ...run, reintentos: run.reintentos - 1, derrotasDueloActual: run.derrotasDueloActual + 1 };
  return escena.derrota ? seguir(tras, def, escena.derrota) : tras;
}

// --- Botín ---

/** Cartas que se pueden elegir en `opciones`: la decisión quita o añade una. */
export function eleccionesDeBotin(decision: EfectoDecision | null, cumplidos: number): number {
  const ajuste = decision === 'soborno' ? -1 : decision === 'ganarte-puesto' ? 1 : 0;
  return Math.max(0, 1 + cumplidos + ajuste);
}

/** ¿Te sirve la carta con tu Zona de Energía? Entrenadores, Energías especiales y Pokémon de tus tipos. */
export function cartaUtil(carta: Carta, tipos: readonly TipoEnergia[]): boolean {
  if (carta.categoria === 'Entrenador') return true;
  if (carta.categoria === 'Energía') return carta.subtipo === 'Especial';
  return carta.tipos.some((t) => tipos.includes(t));
}

/**
 * Saca hasta 3 cartas distintas de las que quedan en el mazo rival. Si ninguna te sirve
 * (cartaUtil) y en el mazo queda alguna que sí, cambia la última por una de esas.
 */
export function sacarOpciones(
  rng: EstadoRng,
  restantes: readonly string[],
  tipos: readonly TipoEnergia[],
): { opciones: string[]; rng: EstadoRng } {
  const distintas = [...new Set(restantes)].sort();
  const tirada = barajar(rng, distintas);
  const opciones = tirada.valor.slice(0, OPCIONES_BOTIN);
  const util = (id: string) => cartaUtil(cartaPorId(id), tipos);
  if (opciones.length === 0 || opciones.some(util)) return { opciones, rng: tirada.rng };
  const candidatas = tirada.valor.slice(OPCIONES_BOTIN).filter(util);
  if (candidatas.length === 0) return { opciones, rng: tirada.rng };
  const otra = siguiente(tirada.rng);
  opciones[opciones.length - 1] = candidatas[Math.floor(otra.valor * candidatas.length)] as string;
  return { opciones, rng: otra.rng };
}

function empezarBotin(run: EstadoRun, def: DefinicionRun, escena: Extract<Escena, { tipo: 'botin' }>): EstadoRun {
  const ultimo = run.duelos.at(-1);
  if (!ultimo) throw new Error('No hay botín sin un duelo ganado.');
  const estrella = escena.estrella ? [escena.estrella] : [];
  let botin: BotinEnCurso = {
    opciones: [],
    pendientes: eleccionesDeBotin(run.decision, ultimo.cumplidos),
    restantes: idsDe(mazoDe(def, ultimo.rival)),
    obtenidas: estrella,
  };
  let rng = run.rng;
  if (botin.pendientes > 0) {
    const sacadas = sacarOpciones(rng, botin.restantes, run.tiposEnergia);
    botin = { ...botin, opciones: sacadas.opciones, pendientes: sacadas.opciones.length > 0 ? botin.pendientes : 0 };
    rng = sacadas.rng;
  }
  return { ...run, rng, coleccion: [...run.coleccion, ...estrella], botin: [...run.botin, ...estrella], botinEnCurso: botin };
}

/** Se queda una de las cartas ofrecidas; si quedan elecciones, saca otras 3. */
export function elegirBotin(run: EstadoRun, def: DefinicionRun, id: string): EstadoRun {
  escenaDeTipo(run, def, 'botin');
  const actual = run.botinEnCurso;
  if (!actual || actual.pendientes <= 0 || !actual.opciones.includes(id)) throw new Error(`No se puede elegir ${id} como botín.`);
  const restantes = [...actual.restantes];
  restantes.splice(restantes.indexOf(id), 1);
  const pendientes = actual.pendientes - 1;
  let rng = run.rng;
  let opciones: string[] = [];
  if (pendientes > 0) {
    const sacadas = sacarOpciones(rng, restantes, run.tiposEnergia);
    opciones = sacadas.opciones;
    rng = sacadas.rng;
  }
  const quedan = opciones.length > 0 ? pendientes : 0;
  return {
    ...run,
    rng,
    coleccion: [...run.coleccion, id],
    botin: [...run.botin, id],
    botinEnCurso: { opciones, pendientes: quedan, restantes, obtenidas: [...actual.obtenidas, id] },
  };
}

// --- Editor del mazo ---

/** Errores del mazo elegido en el editor; vacío si es válido. */
export function validarMazoRun(coleccion: readonly string[], mazo: readonly string[], tipos: readonly TipoEnergia[]): string[] {
  const errores = validarMazo(mazo.map(cartaPorId));
  const tengo = contar(coleccion);
  for (const [id, n] of contar(mazo)) {
    const disponibles = tengo.get(id) ?? 0;
    if (n > disponibles) errores.push(`${cartaPorId(id).nombre}: llevas ${n} copias y solo tienes ${disponibles}.`);
  }
  if (tipos.length < 1 || tipos.length > 2) errores.push('Elige 1 o 2 tipos para la Zona de Energía.');
  if (new Set(tipos).size !== tipos.length) errores.push('Los tipos de la Zona de Energía no se pueden repetir.');
  if (tipos.includes('Incoloro')) errores.push('La Zona de Energía no genera Energía Incolora.');
  return errores;
}

function contar(ids: readonly string[]): Map<string, number> {
  const mapa = new Map<string, number>();
  for (const id of ids) mapa.set(id, (mapa.get(id) ?? 0) + 1);
  return mapa;
}

/** Guarda el mazo del editor y sigue. Si no es válido, devuelve los errores y no cambia nada. */
export function guardarMazo(
  run: EstadoRun,
  def: DefinicionRun,
  mazo: readonly string[],
  tipos: readonly TipoEnergia[],
): { run: EstadoRun; errores: string[] } {
  escenaDeTipo(run, def, 'mazo');
  const errores = validarMazoRun(run.coleccion, mazo, tipos);
  if (errores.length > 0) return { run, errores };
  return { run: seguir({ ...run, mazo: [...mazo], tiposEnergia: [...tipos] }, def), errores };
}

/** Total de objetivos cumplidos en la run. */
export function objetivosCumplidos(run: EstadoRun): number {
  return run.duelos.reduce((n, d) => n + d.cumplidos, 0);
}
