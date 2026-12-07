// Acciones que los jugadores (o la IA) envían al motor.

import type { IdJugador } from './tipos';

export type Accion =
  /** Preparación: elegir Activo y hasta 3 en Banca entre los Básicos de la mano. */
  | { tipo: 'colocarInicial'; jugador: IdJugador; activo: string; banca: string[] }
  /** Unir la Energía de la Zona a un Pokémon propio en juego. */
  | { tipo: 'unirEnergia'; jugador: IdJugador; destino: string }
  /** Jugar un Pokémon Básico de la mano a la Banca. */
  | { tipo: 'jugarBasico'; jugador: IdJugador; carta: string }
  /** Evolucionar un Pokémon en juego con una carta de la mano. */
  | { tipo: 'evolucionar'; jugador: IdJugador; carta: string; objetivo: string }
  /** Retirar el Activo y poner en su lugar un Pokémon de la Banca. */
  | { tipo: 'retirar'; jugador: IdJugador; nuevoActivo: string }
  /** Atacar con el ataque de ese índice del Activo. Termina el turno. */
  | { tipo: 'atacar'; jugador: IdJugador; ataque: number }
  /** Terminar el turno sin atacar. */
  | { tipo: 'pasar'; jugador: IdJugador }
  /** Tras un KO, elegir el nuevo Activo de la Banca. */
  | { tipo: 'elegirActivo'; jugador: IdJugador; carta: string }
  /** Jugar un Entrenador o unir una Energía especial desde la mano. */
  | { tipo: 'jugarCarta'; jugador: IdJugador; carta: string }
  /** Usar el Poder Pokémon de ese índice de un Pokémon propio en juego. */
  | { tipo: 'usarPoder'; jugador: IdJugador; pokemon: string; poder: number }
  /** Responder a la decisión pendiente con una de sus elecciones válidas. */
  | { tipo: 'decidir'; jugador: IdJugador; eleccion: string[] };

export type TipoAccion = Accion['tipo'];
