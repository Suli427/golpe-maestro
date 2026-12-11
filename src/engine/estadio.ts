/**
 * Estadios: una carta compartida por los dos jugadores que se queda en juego hasta que entra
 * otro Estadio o un efecto la descarta (Knock Over). Reglas (Pocket y el TCG): 1 Estadio por
 * turno; no se puede jugar uno con el mismo nombre que el que está en juego; el anterior va a
 * la pila de descartes de quien lo jugó.
 */

import { costeRetiradaCon, efectoEstadio, reglaAfecta } from '../cards/estadios';
import { cartaDe, definicionDe } from './consultas';
import { hacerDano, registrar } from './flujo';
import type { EstadoDuelo, IdJugador, PokemonEnJuego } from './tipos';

/** Id de catálogo del Estadio en juego, o null. */
export function idEstadio(estado: EstadoDuelo): string | null {
  return estado.estadio ? (estado.instancias[estado.estadio.carta] ?? null) : null;
}

export function costeRetirada(estado: EstadoDuelo, pokemon: PokemonEnJuego): number {
  return costeRetiradaCon(cartaDe(estado, pokemon.carta), idEstadio(estado));
}

/** Motivo por el que no se puede jugar este Estadio, o null. */
export function motivoNoJugarEstadio(estado: EstadoDuelo, jugador: IdJugador, uid: string): string | null {
  if (estado.jugadores[jugador].estadioJugado) return 'Solo se puede jugar un Estadio por turno.';
  const enJuego = estado.estadio ? definicionDe(estado, estado.estadio.carta) : null;
  const carta = definicionDe(estado, uid);
  if (enJuego?.nombre === carta.nombre) return `${carta.nombre} ya está en juego.`;
  return null;
}

/** Descarta el Estadio en juego (si lo hay) a la pila de quien lo jugó. */
export function descartarEstadio(estado: EstadoDuelo): void {
  const estadio = estado.estadio;
  if (!estadio) return;
  estado.estadio = null;
  estado.jugadores[estadio.dueno].descarte.push(estadio.carta);
  registrar(estado, { tipo: 'estadioDescartado', jugador: estadio.dueno, carta: estadio.carta });
}

/** Pone en juego el Estadio que juega `jugador` (ya fuera de su mano); el anterior se descarta. */
export function ponerEstadio(estado: EstadoDuelo, jugador: IdJugador, uid: string): void {
  descartarEstadio(estado);
  estado.estadio = { carta: uid, dueno: jugador };
  estado.jugadores[jugador].estadioJugado = true;
  registrar(estado, { tipo: 'estadio', jugador, carta: uid });
}

/** Efecto del Estadio al jugar un Básico desde la mano (Team Magma Hideout). */
export function alJugarBasicoConEstadio(estado: EstadoDuelo, pokemon: PokemonEnJuego): void {
  const regla = efectoEstadio(idEstadio(estado))?.contadoresAlJugarBasico;
  if (!regla || !reglaAfecta(cartaDe(estado, pokemon.carta), regla)) return;
  hacerDano(estado, pokemon, regla.cantidad * 10, 'estadio');
}
