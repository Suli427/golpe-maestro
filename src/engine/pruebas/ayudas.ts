// Ayudas para los tests del motor: cartas del catálogo y estados montados a mano.
// Solo se importa desde los tests.

import datosCatalogo from '../../../data/era-original.json';
import type { Carta, CartaPokemon, Catalogo, TipoEnergia } from '../../cards/catalogo';
import { REGISTRO } from '../../cards/registro';
import type { Accion } from '../acciones';
import { nuevoPokemon } from '../consultas';
import { aplicarAccion as aplicarAccionMotor, crearDuelo as crearDueloMotor, type ConfigDuelo } from '../duelo';
import { crearRng, lanzarMoneda } from '../rng';
import type { EstadoDuelo, Estados, Evento, IdJugador, Jugador, PokemonEnJuego } from '../tipos';

const catalogo = datosCatalogo as Catalogo;

/**
 * Estado de los tests: el del motor más el registro acumulado de todos sus eventos.
 * El motor no guarda eventos en el estado; estas ayudas los van sumando para comprobarlos.
 */
export type EstadoPrueba = EstadoDuelo & { registro: Evento[] };

/** crearDuelo del motor con un registro vacío. */
export function crearDuelo(config: ConfigDuelo): EstadoPrueba {
  return { ...crearDueloMotor(config), registro: [] };
}

/** aplicarAccion del motor que acumula los eventos nuevos en `registro`. */
export function aplicarAccion(estado: EstadoDuelo, accion: Accion): EstadoPrueba {
  const { registro, ...limpio } = estado as Partial<EstadoPrueba> & EstadoDuelo;
  const { estado: nuevo, eventos } = aplicarAccionMotor(limpio, accion);
  return { ...nuevo, registro: [...(registro ?? []), ...eventos] };
}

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
  pikachu: 'base1-58', // PS 40, debilidad Lucha. [Incoloro] 10; Thunder Jolt [Rayo, Incoloro] 30, cruz: 10 a sí mismo
  clefairy: 'base1-5', // Sing (moneda: Dormido); Metronome no implementado
  charmander: 'base1-46', // Básico, PS 50
  // charmeleon (arriba) evoluciona de Charmander; Charizard de Charmeleon
} as const;

/** Semilla con la que las primeras monedas del RNG salen como se pide (true = cara). */
export function semillaPara(...caras: boolean[]): number {
  for (let semilla = 1; semilla < 100_000; semilla++) {
    let rng = crearRng(semilla);
    const coincide = caras.every((cara) => {
      const tirada = lanzarMoneda(rng);
      rng = tirada.rng;
      return tirada.valor === cara;
    });
    if (coincide) return semilla;
  }
  throw new Error('No se encontró semilla');
}

export const CARA = true;
export const CRUZ = false;

export interface PokemonDePrueba {
  id: string;
  /** Energías de la Zona unidas. */
  energias?: TipoEnergia[];
  /** Ids de catálogo de Energías especiales unidas (después de las de la Zona). */
  especiales?: string[];
  /** Ids de catálogo de las fases anteriores, de abajo arriba. */
  debajo?: string[];
  dano?: number;
  estados?: Partial<Estados>;
  turnoEnJuego?: number;
}

export interface JugadorDePrueba {
  activo: string | PokemonDePrueba;
  banca?: (string | PokemonDePrueba)[];
  mano?: string[];
  mazo?: string[];
  descarte?: string[];
  tiposEnergia?: TipoEnergia[];
  energiaDisponible?: TipoEnergia | null;
  /** Por defecto, el primer tipo de la Zona. */
  energiaSiguiente?: TipoEnergia;
  puntos?: number;
  haRetirado?: boolean;
  partidarioJugado?: boolean;
  energiaEspecialJugada?: boolean;
}

/** Tipos de las Energías unidas a un Pokémon (para comparar en los tests). */
export function tipos(p: PokemonEnJuego | null | undefined): TipoEnergia[] {
  return (p?.energias ?? []).map((e) => e.tipo);
}

/**
 * Monta un estado en fase de turno. Las cartas se indican por id de catálogo y
 * reciben ids de instancia "jN-xx" en el orden activo, banca, mano, mazo, descarte
 * (y dentro de cada Pokémon: las fases de debajo, la carta y sus Energías especiales).
 */
export function estadoDePrueba(opciones: {
  jugadores: [JugadorDePrueba, JugadorDePrueba];
  jugadorActual?: IdJugador;
  turno?: number;
  semilla?: number;
}): EstadoPrueba {
  const definiciones: Record<string, Carta> = {};
  const instancias: Record<string, string> = {};

  const jugadores = opciones.jugadores.map((datos, indice): Jugador => {
    let n = 0;
    const instancia = (id: string): string => {
      definiciones[id] = carta(id);
      const uid = `j${indice}-${String(++n).padStart(2, '0')}`;
      instancias[uid] = id;
      return uid;
    };
    const enJuego = (p: string | PokemonDePrueba): PokemonEnJuego => {
      const d: PokemonDePrueba = typeof p === 'string' ? { id: p } : p;
      const debajo = (d.debajo ?? []).map(instancia);
      const pokemon = nuevoPokemon(instancia(d.id), d.turnoEnJuego ?? 0);
      pokemon.debajo = debajo;
      pokemon.energias = (d.energias ?? []).map((tipo) => ({ tipo, carta: null }));
      for (const id of d.especiales ?? []) {
        const uid = instancia(id);
        const definicion = REGISTRO[id]?.energiaEspecial;
        if (!definicion) throw new Error(`${id} no es una Energía especial registrada`);
        for (const tipo of definicion.aporta) pokemon.energias.push({ tipo, carta: uid });
      }
      pokemon.dano = d.dano ?? 0;
      pokemon.estados = { ...pokemon.estados, ...d.estados };
      return pokemon;
    };
    return {
      activo: enJuego(datos.activo),
      banca: (datos.banca ?? []).map(enJuego),
      mano: (datos.mano ?? []).map(instancia),
      mazo: (datos.mazo ?? []).map(instancia),
      descarte: (datos.descarte ?? []).map(instancia),
      tiposEnergia: datos.tiposEnergia ?? ['Lucha'],
      energiaDisponible: datos.energiaDisponible ?? null,
      energiaSiguiente: datos.energiaSiguiente ?? (datos.tiposEnergia ?? ['Lucha'])[0]!,
      puntos: datos.puntos ?? 0,
      preparado: true,
      haRetirado: datos.haRetirado ?? false,
      partidarioJugado: datos.partidarioJugado ?? false,
      energiaEspecialJugada: datos.energiaEspecialJugada ?? false,
      poderesUsados: [],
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
    pendientesSustituir: [],
    trasSustituir: null,
    cola: [],
    contexto: null,
    decision: null,
    resultado: null,
    rng: crearRng(opciones.semilla ?? 1),
    registro: [],
  };
}
