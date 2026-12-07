// Ayudas para los tests del motor: cartas del catálogo y estados montados a mano.
// Solo se importa desde los tests.

import datosCatalogo from '../../../data/era-original.json';
import type { Carta, CartaPokemon, Catalogo, TipoEnergia } from '../../cards/catalogo';
import { crearRng } from '../rng';
import type { EstadoDuelo, IdJugador, Jugador, PokemonEnJuego } from '../tipos';

const catalogo = datosCatalogo as Catalogo;

export function carta(id: string): Carta {
  const encontrada = catalogo.cartas.find((c) => c.id === id);
  if (!encontrada) throw new Error(`No existe la carta ${id}`);
  return encontrada;
}

export function pokemon(id: string): CartaPokemon {
  const c = carta(id);
  if (c.categoria !== 'Pokémon') throw new Error(`${id} no es un Pokémon`);
  return c;
}

/** Cartas usadas en los tests de reglas. */
export const ID = {
  rattata: 'base1-61', // Incoloro, PS 30, retirada 0, debilidad Lucha. [Incoloro] 20
  machop: 'base1-52', // Lucha, PS 50, retirada 1, debilidad Psíquico. [Lucha] 20
  hitmonchan: 'base1-7', // Lucha, PS 70, retirada 2. [Lucha] 20; [Lucha, Lucha, Incoloro] 40
  diglett: 'base1-47', // Lucha, PS 30, retirada 0. [Lucha] 10; [Lucha, Lucha] 30
  charizard: 'base1-4', // Fase 2; Fire Spin tiene texto (no soportado)
  charmeleon: 'base1-24', // Fase 1
  pikachu: 'base1-58', // [Incoloro] 10 simple; Thunder Jolt [Rayo, Incoloro] tiene texto
} as const;

export interface PokemonDePrueba {
  id: string;
  energias?: TipoEnergia[];
  dano?: number;
}

export interface JugadorDePrueba {
  activo: string | PokemonDePrueba;
  banca?: (string | PokemonDePrueba)[];
  mano?: string[];
  mazo?: string[];
  tiposEnergia?: TipoEnergia[];
  energiaDisponible?: TipoEnergia | null;
  puntos?: number;
  haRetirado?: boolean;
}

/**
 * Monta un estado en fase de turno. Las cartas se indican por id de catálogo y
 * reciben ids de instancia "jN-xx" en el orden activo, banca, mano, mazo.
 */
export function estadoDePrueba(opciones: {
  jugadores: [JugadorDePrueba, JugadorDePrueba];
  jugadorActual?: IdJugador;
  turno?: number;
  semilla?: number;
}): EstadoDuelo {
  const definiciones: Record<string, CartaPokemon> = {};
  const instancias: Record<string, string> = {};

  const jugadores = opciones.jugadores.map((datos, indice): Jugador => {
    let n = 0;
    const instancia = (id: string): string => {
      definiciones[id] = pokemon(id);
      const uid = `j${indice}-${String(++n).padStart(2, '0')}`;
      instancias[uid] = id;
      return uid;
    };
    const enJuego = (p: string | PokemonDePrueba): PokemonEnJuego => {
      const d = typeof p === 'string' ? { id: p } : p;
      return { carta: instancia(d.id), energias: [...(d.energias ?? [])], dano: d.dano ?? 0, turnoEnJuego: 0 };
    };
    return {
      activo: enJuego(datos.activo),
      banca: (datos.banca ?? []).map(enJuego),
      mano: (datos.mano ?? []).map(instancia),
      mazo: (datos.mazo ?? []).map(instancia),
      descarte: [],
      tiposEnergia: datos.tiposEnergia ?? ['Lucha'],
      energiaDisponible: datos.energiaDisponible ?? null,
      puntos: datos.puntos ?? 0,
      preparado: true,
      haRetirado: datos.haRetirado ?? false,
    };
  }) as [Jugador, Jugador];

  return {
    definiciones,
    instancias,
    jugadores,
    primerJugador: 0,
    jugadorActual: opciones.jugadorActual ?? 0,
    turno: opciones.turno ?? 3,
    fase: 'turno',
    pendienteSustituir: null,
    resultado: null,
    rng: crearRng(opciones.semilla ?? 1),
    registro: [],
  };
}
