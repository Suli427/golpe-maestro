// Tipos del estado del duelo. Todo el estado es serializable (JSON) para poder
// guardarlo y compararlo en los tests.

import type { CartaPokemon, TipoEnergia } from '../cards/catalogo';
import type { EstadoRng } from './rng';

export type IdJugador = 0 | 1;

/** Un Pokémon en juego (Activo o en Banca). */
export interface PokemonEnJuego {
  /** Id de instancia de la carta (p. ej. "j0-07"). */
  carta: string;
  /** Energías unidas, en el orden en que se unieron. */
  energias: TipoEnergia[];
  dano: number;
  /** Turno en que entró en juego (lo usará la evolución). */
  turnoEnJuego: number;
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
  | { tipo: 'empate'; motivo: 'limiteTurnos' };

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
  | { tipo: 'retirar'; jugador: IdJugador; anterior: string; nuevo: string; descartadas: TipoEnergia[] }
  | {
      tipo: 'ataque';
      jugador: IdJugador;
      atacante: string;
      ataque: string;
      objetivo: string;
      dano: number;
      debilidad: boolean;
    }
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
  /** Jugador que debe elegir nuevo Activo en la fase sustituirActivo. */
  pendienteSustituir: IdJugador | null;
  resultado: Resultado | null;
  rng: EstadoRng;
  registro: Evento[];
}
