// Tipos del estado del duelo. Todo el estado es serializable (JSON) para poder
// guardarlo y compararlo en los tests.

import type { CartaPokemon, TipoEnergia } from '../cards/catalogo';
import type { EstadoEspecial, Proteccion } from '../cards/efectos';
import type { EstadoRng } from './rng';

export type IdJugador = 0 | 1;

/** Estados especiales de un Pokémon Activo. */
export interface Estados {
  /** Daño de Envenenado en cada revisión (10, o 20 con Toxic); null si no está Envenenado. */
  veneno: number | null;
  quemado: boolean;
  /** Dormido, Paralizado y Confundido se sustituyen entre sí. */
  rotacion: 'dormido' | 'paralizado' | 'confundido' | null;
}

/** Efectos de ataque que duran hasta el final del turno indicado. */
export interface EfectosTemporales {
  proteccion: { tipo: Proteccion; turno: number } | null;
  /** Si ataca en ese turno, lanza una moneda: con cruz, el ataque no hace nada. */
  monedaAlAtacar: { turno: number } | null;
}

/** Un Pokémon en juego (Activo o en Banca). */
export interface PokemonEnJuego {
  /** Id de instancia de la carta de arriba (p. ej. "j0-07"). */
  carta: string;
  /** Cartas de las fases anteriores, de abajo arriba. */
  debajo: string[];
  /** Energías unidas, en el orden en que se unieron. */
  energias: TipoEnergia[];
  dano: number;
  /** Turno en que entró en juego o evolucionó por última vez. */
  turnoEnJuego: number;
  estados: Estados;
  efectos: EfectosTemporales;
}

export interface Jugador {
  /** Ids de instancia; el primero es la carta de arriba. */
  mazo: string[];
  mano: string[];
  descarte: string[];
  activo: PokemonEnJuego | null;
  banca: PokemonEnJuego[];
  /** Tipos que puede generar su Zona de Energía. */
  tiposEnergia: TipoEnergia[];
  /** Energía generada este turno y aún sin unir. */
  energiaDisponible: TipoEnergia | null;
  puntos: number;
  /** Ya colocó su Activo y su Banca iniciales. */
  preparado: boolean;
  haRetirado: boolean;
}

export type Fase = 'preparacion' | 'turno' | 'sustituirActivo' | 'terminado';

export type Resultado =
  | { tipo: 'victoria'; ganador: IdJugador; motivo: 'puntos' | 'sinPokemon' }
  | { tipo: 'empate'; motivo: 'limiteTurnos' | 'victoriaSimultanea' };

export type Evento =
  | { tipo: 'inicioTurno'; turno: number; jugador: IdJugador }
  | { tipo: 'robar'; jugador: IdJugador; carta: string }
  | { tipo: 'sinRobar'; jugador: IdJugador; motivo: 'primerTurno' | 'mazoVacio' }
  /** Con 10 cartas en la mano, la carta robada va al descarte. */
  | { tipo: 'robarDescartada'; jugador: IdJugador; carta: string }
  | { tipo: 'energiaGenerada'; jugador: IdJugador; energia: TipoEnergia }
  | { tipo: 'energiaPerdida'; jugador: IdJugador; energia: TipoEnergia }
  | { tipo: 'unirEnergia'; jugador: IdJugador; destino: string; energia: TipoEnergia }
  | { tipo: 'jugarBasico'; jugador: IdJugador; carta: string }
  | { tipo: 'evolucionar'; jugador: IdJugador; carta: string; sobre: string }
  | { tipo: 'retirar'; jugador: IdJugador; anterior: string; nuevo: string; descartadas: TipoEnergia[] }
  | { tipo: 'moneda'; jugador: IdJugador; cara: boolean; motivo: string }
  | { tipo: 'ataque'; jugador: IdJugador; atacante: string; ataque: string; objetivo: string }
  | { tipo: 'ataqueFallido'; jugador: IdJugador; atacante: string; ataque: string; motivo: 'confundido' | 'monedaAlAtacar' }
  | { tipo: 'ataqueAnulado'; jugador: IdJugador; atacante: string; ataque: string }
  | { tipo: 'dano'; carta: string; dano: number; debilidad: boolean; origen: 'ataque' | 'propio' | 'banca' | 'veneno' | 'quemadura' }
  | { tipo: 'danoEvitado'; carta: string; dano: number }
  | { tipo: 'efectoEvitado'; carta: string }
  | { tipo: 'curar'; carta: string; cantidad: number }
  | { tipo: 'energiaDescartada'; carta: string; energias: TipoEnergia[] }
  | { tipo: 'estado'; carta: string; estado: EstadoEspecial }
  | { tipo: 'estadoCurado'; carta: string; estado: EstadoEspecial }
  | { tipo: 'proteccion'; carta: string; proteccion: Proteccion }
  | { tipo: 'revision'; turno: number }
  | { tipo: 'ko'; jugador: IdJugador; carta: string; puntosPara: IdJugador; puntos: number }
  | { tipo: 'nuevoActivo'; jugador: IdJugador; carta: string }
  | { tipo: 'fin'; resultado: Resultado };

export interface EstadoDuelo {
  /** Definiciones de carta usadas en el duelo, por id de catálogo. */
  definiciones: Record<string, CartaPokemon>;
  /** Id de instancia → id de catálogo. */
  instancias: Record<string, string>;
  jugadores: [Jugador, Jugador];
  primerJugador: IdJugador;
  jugadorActual: IdJugador;
  /** Turno global: 1 es el primer turno del que empieza, 2 el primero del otro, etc. */
  turno: number;
  fase: Fase;
  /** Jugadores que deben elegir nuevo Activo, en orden (fase sustituirActivo). */
  pendientesSustituir: IdJugador[];
  /** Qué hacer cuando todos hayan sustituido: terminar el turno actual o empezar el siguiente. */
  trasSustituir: 'finTurno' | 'siguienteTurno' | null;
  resultado: Resultado | null;
  rng: EstadoRng;
  registro: Evento[];
}
