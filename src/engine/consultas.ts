// Consultas y constructores auxiliares sobre el estado (sin efectos secundarios).

import type { CartaPokemon } from '../cards/catalogo';
import { AccionInvalida } from './errores';
import type { EstadoDuelo, IdJugador, Jugador, PokemonEnJuego } from './tipos';

export function otro(jugador: IdJugador): IdJugador {
  return jugador === 0 ? 1 : 0;
}

/** Definición de catálogo de una instancia de carta. */
export function cartaDe(estado: EstadoDuelo, uid: string): CartaPokemon {
  const id = estado.instancias[uid];
  const carta = id === undefined ? undefined : estado.definiciones[id];
  if (!carta) throw new AccionInvalida(`La carta ${uid} no existe en este duelo.`);
  return carta;
}

export function esBasico(estado: EstadoDuelo, uid: string): boolean {
  return cartaDe(estado, uid).fase === 'Básico';
}

/** Pokémon en juego (Activo o Banca) de un jugador con ese id de instancia. */
export function pokemonEnJuego(jugador: Jugador, uid: string): PokemonEnJuego | undefined {
  if (jugador.activo?.carta === uid) return jugador.activo;
  return jugador.banca.find((p) => p.carta === uid);
}

export function enJuego(jugador: Jugador): PokemonEnJuego[] {
  return jugador.activo ? [jugador.activo, ...jugador.banca] : [...jugador.banca];
}

export function nuevoPokemon(carta: string, turno: number): PokemonEnJuego {
  return {
    carta,
    debajo: [],
    energias: [],
    dano: 0,
    turnoEnJuego: turno,
    estados: { veneno: null, quemado: false, rotacion: null },
    efectos: { proteccion: null, monedaAlAtacar: null },
  };
}

/** Quita estados especiales y efectos de ataques (al retirarse, evolucionar o ir a la Banca). */
export function limpiarEstadosYEfectos(pokemon: PokemonEnJuego): void {
  pokemon.estados = { veneno: null, quemado: false, rotacion: null };
  pokemon.efectos = { proteccion: null, monedaAlAtacar: null };
}

/** Dormido o Paralizado: no puede atacar ni retirarse. */
export function inmovilizado(pokemon: PokemonEnJuego): boolean {
  return pokemon.estados.rotacion === 'dormido' || pokemon.estados.rotacion === 'paralizado';
}
