// Vista por jugador: lo que un jugador puede saber del duelo. La IA y la interfaz solo
// usan esta vista, los eventos filtrados y las acciones legales; nunca el estado completo.
//
// La vista no incluye la semilla ni el orden de los mazos, ni las cartas de la mano rival.
// Sí incluye qué cartas quedan en tu propio mazo, ordenadas por id: cualquier jugador conoce
// su lista y lo deduce restando lo que ya ha visto.
// Los ids de instancia se asignan al azar al crear el duelo, así que un id no revela qué
// carta es: el mapa `cartas` dice qué carta es cada id visible.

import type { Carta } from '../cards/catalogo';
import type { Accion } from './acciones';
import { otro } from './consultas';
import { accionesLegales } from './legales';
import type {
  EstadioEnJuego,
  Decision,
  EstadoDuelo,
  Evento,
  FuenteDecision,
  Fase,
  IdJugador,
  Jugador,
  PokemonEnJuego,
  QueSeElige,
  Resultado,
} from './tipos';

/** Lo que se ve de un jugador: su campo, su descarte y cuántas cartas tiene en la mano y el mazo. */
export interface JugadorVisible {
  activo: PokemonEnJuego | null;
  banca: PokemonEnJuego[];
  descarte: string[];
  cartasEnMano: number;
  cartasEnMazo: number;
  tiposEnergia: Jugador['tiposEnergia'];
  energiaDisponible: Jugador['energiaDisponible'];
  energiaSiguiente: Jugador['energiaSiguiente'];
  puntos: number;
  preparado: boolean;
  haRetirado: boolean;
  partidarioJugado: boolean;
  energiaEspecialJugada: boolean;
  estadioJugado: boolean;
  poderesUsados: string[];
}

/** Decisión de otro jugador: se sabe quién decide y por qué, pero no las opciones. */
export interface DecisionAjena {
  jugador: IdJugador;
  motivo: string;
  que: QueSeElige;
  fuente: FuenteDecision;
}

export interface VistaJugador {
  /** Jugador al que pertenece la vista. */
  jugador: IdJugador;
  turno: number;
  fase: Fase;
  jugadorActual: IdJugador;
  primerJugador: IdJugador;
  resultado: Resultado | null;
  /** La mano propia (ids de instancia). */
  mano: string[];
  jugadores: [JugadorVisible, JugadorVisible];
  /** Jugadores que deben elegir un Activo nuevo tras un KO. */
  pendientesSustituir: IdJugador[];
  /** Completa si decide este jugador; si decide el rival, sin las opciones. */
  decision: Decision | DecisionAjena | null;
  /** Carta jugada que se está resolviendo (aún sin zona), si la hay. */
  cartaEnCurso: string | null;
  /** Id de catálogo de cada id de instancia visible. */
  cartas: Record<string, string>;
  /** Ids de catálogo de las cartas que quedan en tu mazo, ordenados por id (sin revelar el orden del mazo). */
  mazoPropio: string[];
  /** Definiciones de catálogo de las cartas visibles. */
  definiciones: Record<string, Carta>;
  /** Estadio en juego (público), con quién lo jugó; su carta está en `cartas`. */
  estadio: EstadioEnJuego | null;
}

/** ¿Es la decisión completa (con opciones)? */
export function esDecisionPropia(decision: VistaJugador['decision']): decision is Decision {
  return decision !== null && 'validas' in decision;
}

function idsEnJuego(pokemon: PokemonEnJuego): string[] {
  return [
    pokemon.carta,
    ...pokemon.debajo,
    ...pokemon.energias.flatMap((e) => (e.carta === null ? [] : [e.carta])),
    ...pokemon.temporales.map((t) => t.carta),
  ];
}

export function vistaJugador(estado: EstadoDuelo, jugador: IdJugador): VistaJugador {
  const rival = otro(jugador);
  // En la preparación los Pokémon se colocan boca abajo: el campo rival no se ve hasta empezar.
  const ocultarCampoRival = estado.fase === 'preparacion';

  const visible = (indice: IdJugador): JugadorVisible => {
    const j = estado.jugadores[indice];
    const oculto = indice === rival && ocultarCampoRival;
    return {
      activo: oculto ? null : structuredClone(j.activo),
      banca: oculto ? [] : structuredClone(j.banca),
      descarte: [...j.descarte],
      cartasEnMano: j.mano.length,
      cartasEnMazo: j.mazo.length,
      tiposEnergia: [...j.tiposEnergia],
      energiaDisponible: j.energiaDisponible,
      energiaSiguiente: j.energiaSiguiente,
      puntos: j.puntos,
      preparado: j.preparado,
      haRetirado: j.haRetirado,
      partidarioJugado: j.partidarioJugado,
      energiaEspecialJugada: j.energiaEspecialJugada,
      estadioJugado: j.estadioJugado ?? false,
      poderesUsados: [...j.poderesUsados],
    };
  };
  const jugadores: [JugadorVisible, JugadorVisible] = [visible(0), visible(1)];

  let decision: VistaJugador['decision'] = null;
  if (estado.decision) {
    const { jugador: decide, motivo, que, fuente } = estado.decision;
    decision = decide === jugador ? structuredClone(estado.decision) : { jugador: decide, motivo, que, fuente: { ...fuente } };
  }

  const cartaEnCurso = estado.contexto?.carta ?? null;
  const ids = [
    ...estado.jugadores[jugador].mano,
    ...jugadores.flatMap((j) => [...j.descarte, ...[j.activo, ...j.banca].flatMap((p) => (p ? idsEnJuego(p) : []))]),
    ...(cartaEnCurso ? [cartaEnCurso] : []),
    ...(estado.estadio ? [estado.estadio.carta] : []),
  ];
  const cartas: Record<string, string> = {};
  for (const uid of ids) {
    const id = estado.instancias[uid];
    if (id !== undefined) cartas[uid] = id;
  }

  const mazoPropio = estado.jugadores[jugador].mazo.map((uid) => estado.instancias[uid]!).sort();
  const catalogo = new Set([...Object.values(cartas), ...mazoPropio]);
  if (decision) {
    if (decision.fuente.carta) catalogo.add(decision.fuente.carta);
    if (esDecisionPropia(decision)) {
      for (const o of decision.opciones) {
        if ((o.tipo === 'pokemon' || o.tipo === 'carta' || o.tipo === 'energia') && o.carta) catalogo.add(o.carta);
      }
    }
  }
  const definiciones: Record<string, Carta> = {};
  for (const id of catalogo) {
    const carta = estado.definiciones[id];
    if (carta) definiciones[id] = carta;
  }

  return {
    jugador,
    turno: estado.turno,
    fase: estado.fase,
    jugadorActual: estado.jugadorActual,
    primerJugador: estado.primerJugador,
    resultado: estado.resultado,
    mano: [...estado.jugadores[jugador].mano],
    jugadores,
    pendientesSustituir: [...estado.pendientesSustituir],
    decision,
    cartaEnCurso,
    cartas,
    mazoPropio,
    definiciones,
    estadio: estado.estadio ? { ...estado.estadio } : null,
  };
}

// --- Eventos ---

/**
 * Evento tal como lo ve un jugador. Las cartas que el rival roba o mueve entre zonas ocultas
 * (mano y mazo) y lo que elige en ellas quedan sin id (null).
 */
export type EventoVisible =
  | Exclude<Evento, { tipo: 'robar' } | { tipo: 'moverCarta' } | { tipo: 'eleccion' }>
  | { tipo: 'robar'; jugador: IdJugador; carta: string | null }
  | (Omit<Extract<Evento, { tipo: 'moverCarta' }>, 'carta'> & { carta: string | null })
  | (Omit<Extract<Evento, { tipo: 'eleccion' }>, 'eleccion'> & { eleccion: string[] | null });

const ZONAS_OCULTAS: ReadonlySet<string> = new Set(['mano', 'mazo']);
const ELECCIONES_OCULTAS: ReadonlySet<QueSeElige> = new Set(['mano', 'mazo', 'topeMazo']);

/** Ids de instancia que aparecen en un evento visible. */
function idsDeEvento(evento: EventoVisible): string[] {
  const ids: string[] = [];
  for (const [clave, valor] of Object.entries(evento)) {
    if (clave === 'tipo' || clave === 'motivo' || clave === 'ataque' || clave === 'poder') continue;
    if (typeof valor === 'string') ids.push(valor);
    else if (Array.isArray(valor)) for (const v of valor) if (typeof v === 'string') ids.push(v);
  }
  return ids;
}

/**
 * Filtra los eventos de una acción para un jugador y devuelve también qué carta es cada id
 * que aparece en ellos (aunque esa carta ya no esté a la vista, p. ej. tras Scoop Up).
 */
export function eventosVisibles(
  estado: EstadoDuelo,
  eventos: readonly Evento[],
  jugador: IdJugador,
): { eventos: EventoVisible[]; cartas: Record<string, string> } {
  const filtrados = eventos.map((evento): EventoVisible => {
    switch (evento.tipo) {
      case 'robar':
        return evento.jugador === jugador ? evento : { ...evento, carta: null };
      case 'moverCarta': {
        const oculto = evento.jugador !== jugador && !evento.publica && ZONAS_OCULTAS.has(evento.desde) && ZONAS_OCULTAS.has(evento.a);
        return oculto ? { ...evento, carta: null } : evento;
      }
      case 'eleccion':
        return evento.jugador !== jugador && ELECCIONES_OCULTAS.has(evento.que) ? { ...evento, eleccion: null } : evento;
      default:
        return evento;
    }
  });
  const cartas: Record<string, string> = {};
  for (const evento of filtrados) {
    for (const uid of idsDeEvento(evento)) {
      const id = estado.instancias[uid];
      if (id !== undefined) cartas[uid] = id;
    }
  }
  return { eventos: filtrados, cartas };
}

// --- Turnos ---

/** Jugadores que deben actuar ahora (en la preparación pueden ser los dos). */
export function quienActua(estado: EstadoDuelo): IdJugador[] {
  switch (estado.fase) {
    case 'preparacion':
      return ([0, 1] as const).filter((i) => !estado.jugadores[i].preparado);
    case 'turno':
      return [estado.jugadorActual];
    case 'decision':
      return estado.decision ? [estado.decision.jugador] : [];
    case 'sustituirActivo':
      return [...estado.pendientesSustituir];
    case 'terminado':
      return [];
  }
}

/** Acciones legales de un jugador. */
export function accionesLegalesDe(estado: EstadoDuelo, jugador: IdJugador): Accion[] {
  return accionesLegales(estado).filter((a) => a.jugador === jugador);
}
