// Consultas y constructores auxiliares sobre el estado (sin efectos secundarios).

import type { Carta, CartaPokemon, TipoEnergia } from '../cards/catalogo';
import { AccionInvalida } from './errores';
import type { EfectosTemporales, EstadoDuelo, IdJugador, Jugador, PokemonEnJuego } from './tipos';
import type { UnidadEnergia } from './reglas';

export function otro(jugador: IdJugador): IdJugador {
  return jugador === 0 ? 1 : 0;
}

/** Dueño de una instancia de carta: los ids son "j0-xx" o "j1-xx". */
export function duenoDe(uid: string): IdJugador {
  return uid.startsWith('j1-') ? 1 : 0;
}

/** Definición de catálogo de una instancia de carta (cualquier categoría). */
export function definicionDe(estado: EstadoDuelo, uid: string): Carta {
  const id = estado.instancias[uid];
  const carta = id === undefined ? undefined : estado.definiciones[id];
  if (!carta) throw new AccionInvalida(`La carta ${uid} no existe en este duelo.`);
  return carta;
}

/** Definición de catálogo de una instancia de carta Pokémon. */
export function cartaDe(estado: EstadoDuelo, uid: string): CartaPokemon {
  const carta = definicionDe(estado, uid);
  if (carta.categoria !== 'Pokémon') throw new AccionInvalida(`${carta.nombre} no es un Pokémon.`);
  return carta;
}

export function esPokemon(estado: EstadoDuelo, uid: string): boolean {
  return definicionDe(estado, uid).categoria === 'Pokémon';
}

export function esBasico(estado: EstadoDuelo, uid: string): boolean {
  const carta = definicionDe(estado, uid);
  return carta.categoria === 'Pokémon' && carta.fase === 'Básico';
}

/** Pokémon en juego (Activo o Banca) de un jugador con ese id de instancia. */
export function pokemonEnJuego(jugador: Jugador, uid: string): PokemonEnJuego | undefined {
  if (jugador.activo?.carta === uid) return jugador.activo;
  return jugador.banca.find((p) => p.carta === uid);
}

/** Pokémon en juego de cualquiera de los dos jugadores, con su dueño. */
export function buscarPokemon(estado: EstadoDuelo, uid: string): { pokemon: PokemonEnJuego; dueno: IdJugador } | undefined {
  for (const dueno of [0, 1] as const) {
    const pokemon = pokemonEnJuego(estado.jugadores[dueno], uid);
    if (pokemon) return { pokemon, dueno };
  }
  return undefined;
}

export function enJuego(jugador: Jugador): PokemonEnJuego[] {
  return jugador.activo ? [jugador.activo, ...jugador.banca] : [...jugador.banca];
}

function efectosVacios(): EfectosTemporales {
  return {
    proteccion: null,
    monedaAlAtacar: null,
    ataqueBloqueado: null,
    energiaComo: null,
    debilidad: null,
    destinoCompartido: null,
    ataqueRecibido: null,
  };
}

export function nuevoPokemon(carta: string, turno: number): PokemonEnJuego {
  return {
    carta,
    debajo: [],
    energias: [],
    temporales: [],
    ataquesAgotados: [],
    dano: 0,
    turnoEnJuego: turno,
    estados: { veneno: null, quemado: false, rotacion: null },
    efectos: efectosVacios(),
  };
}

/** Quita estados especiales y efectos de ataques (al retirarse, evolucionar o ir a la Banca). */
export function limpiarEstadosYEfectos(pokemon: PokemonEnJuego): void {
  pokemon.estados = { veneno: null, quemado: false, rotacion: null };
  pokemon.efectos = efectosVacios();
}

/** Dormido o Paralizado: no puede atacar ni retirarse. */
export function inmovilizado(pokemon: PokemonEnJuego): boolean {
  return pokemon.estados.rotacion === 'dormido' || pokemon.estados.rotacion === 'paralizado';
}

/** Tipos de las Energías unidas (para pagar costes), con Energy Burn si está activo este turno. */
export function tiposUnidos(estado: EstadoDuelo, pokemon: PokemonEnJuego): UnidadEnergia[] {
  const como = pokemon.efectos.energiaComo;
  if (como && como.turno === estado.turno) return pokemon.energias.map(() => como.tipo);
  return pokemon.energias.map((e) => e.comodin ?? e.tipo);
}

/** Tipos de Debilidad efectivos del Pokémon (Conversion 1 la cambia si tiene). */
export function debilidadesDe(estado: EstadoDuelo, pokemon: PokemonEnJuego): TipoEnergia[] {
  const tipos = cartaDe(estado, pokemon.carta).debilidades.map((d) => d.tipo);
  return pokemon.efectos.debilidad !== null && tipos.length > 0 ? [pokemon.efectos.debilidad] : tipos;
}

/** Una carta de Energía unida: una unidad de la Zona, o todas las unidades de una Energía especial. */
export interface CartaDeEnergia {
  /** Id para elegirla: el de la carta especial, o "<pokemon>/e<índice>" para la de la Zona. */
  id: string;
  tipos: TipoEnergia[];
  carta: string | null;
  /** Clave de equivalencia: dos cartas con la misma clave son intercambiables. */
  equivalencia: string;
}

export function cartasDeEnergia(estado: EstadoDuelo, pokemon: PokemonEnJuego): CartaDeEnergia[] {
  const cartas: CartaDeEnergia[] = [];
  pokemon.energias.forEach((e, i) => {
    if (e.carta === null) {
      cartas.push({ id: `${pokemon.carta}/e${i}`, tipos: [e.tipo], carta: null, equivalencia: `zona:${e.tipo}` });
      return;
    }
    const existente = cartas.find((c) => c.carta === e.carta);
    if (existente) existente.tipos.push(e.tipo);
    else cartas.push({ id: e.carta, tipos: [e.tipo], carta: e.carta, equivalencia: `carta:${estado.instancias[e.carta]}` });
  });
  return cartas;
}

/**
 * Quita del Pokémon las cartas de Energía indicadas. Las especiales van al descarte de su
 * dueño; la Energía de la Zona desaparece. Devuelve los tipos quitados.
 */
export function quitarCartasDeEnergia(estado: EstadoDuelo, pokemon: PokemonEnJuego, ids: readonly string[]): TipoEnergia[] {
  const cartas = cartasDeEnergia(estado, pokemon).filter((c) => ids.includes(c.id));
  const indicesZona = new Set(cartas.filter((c) => c.carta === null).map((c) => Number(c.id.split('/e')[1])));
  const especiales = new Set(cartas.flatMap((c) => (c.carta === null ? [] : [c.carta])));
  const quitados: TipoEnergia[] = [];
  pokemon.energias = pokemon.energias.filter((e, i) => {
    const quitar = e.carta === null ? indicesZona.has(i) : especiales.has(e.carta);
    if (quitar) quitados.push(e.tipo);
    return !quitar;
  });
  for (const carta of especiales) estado.jugadores[duenoDe(carta)].descarte.push(carta);
  return quitados;
}

/** Todas las cartas unidas a un Pokémon que no son la suya ni las de debajo (Energías especiales y objetos). */
export function cartasUnidas(pokemon: PokemonEnJuego): string[] {
  const especiales = [...new Set(pokemon.energias.flatMap((e) => (e.carta === null ? [] : [e.carta])))];
  return [...especiales, ...pokemon.temporales.map((t) => t.carta)];
}
