// Lenguaje de efectos de carta. Los efectos se describen como datos (bloques
// reutilizables) y el motor los interpreta, así src/cards no depende del motor
// y el motor sigue siendo puro.

import type { TipoEnergia } from './catalogo';

export type EstadoEspecial = 'envenenado' | 'quemado' | 'dormido' | 'paralizado' | 'confundido';

/**
 * Cómo se calcula el daño principal a partir del daño impreso (el número de "30+", "10×", "50-").
 * Después se suma la Debilidad (+20).
 */
export type CalculoDano =
  /** El daño impreso. */
  | { tipo: 'fijo' }
  /** Impreso × número de caras al lanzar `monedas` monedas. */
  | { tipo: 'porCaras'; monedas: number }
  /** Impreso + 10 por cada Energía de `energia` unida y no usada para pagar el coste, hasta `maximo`. */
  | { tipo: 'masPorEnergiaExtra'; energia: TipoEnergia; maximo: number }
  /** Impreso + 10 por cada Energía unida al defensor. */
  | { tipo: 'masPorEnergiaDefensor' }
  /** Impreso + 10 por cada contador de daño del defensor. */
  | { tipo: 'masPorContadoresDefensor' }
  /** Impreso − 10 por cada contador de daño propio (mínimo 0). */
  | { tipo: 'menosPorContadoresPropios' }
  /** Impreso × número de contadores de daño propios. */
  | { tipo: 'porContadoresPropios' }
  /** La mitad de los PS que le quedan al defensor, redondeada a la decena superior. */
  | { tipo: 'mitadPSRestantesDefensor' };

/** Efecto que dura hasta el final del siguiente turno del rival. */
export type Proteccion =
  /** Evita el daño de los ataques; el resto de efectos sí ocurre. */
  | 'dano'
  /** Evita el daño y todos los efectos de los ataques. */
  | 'todo'
  /** Evita el daño si es de 30 o menos (tras la Debilidad). */
  | 'danoHasta30';

/** Pasos de un efecto. Se ejecutan en orden; las monedas usan el RNG del duelo. */
export type Paso =
  /** Lanza una moneda y ejecuta la rama que salga. */
  | { tipo: 'moneda'; cara?: Paso[]; cruz?: Paso[] }
  /** El ataque no hace nada (ni daño ni efectos). */
  | { tipo: 'anular' }
  /** Suma daño al daño principal. */
  | { tipo: 'sumarDano'; cantidad: number }
  /** Aplica un estado especial al defensor. `danoVeneno` cambia el daño de Envenenado (por defecto 10). */
  | { tipo: 'estado'; estado: EstadoEspecial; danoVeneno?: number }
  /** El atacante se hace daño a sí mismo (sin Debilidad). */
  | { tipo: 'danoPropio'; cantidad: number }
  /** Daño a cada Pokémon de la Banca indicada (sin Debilidad). */
  | { tipo: 'danoBanca'; banca: 'rival' | 'propia' | 'ambas'; cantidad: number }
  /** Descarta Energías del defensor. */
  | { tipo: 'descartarEnergiaDefensor'; cantidad: number }
  /** Cura daño del atacante; con `siHizoDano`, solo si el ataque hizo daño. */
  | { tipo: 'curarPropio'; cantidad: number | 'todo'; siHizoDano?: boolean }
  /** Protege al atacante durante el siguiente turno del rival. */
  | { tipo: 'proteger'; proteccion: Proteccion }
  /** Durante el siguiente turno del rival, si el defensor ataca, lanza una moneda: con cruz, el ataque no hace nada. */
  | { tipo: 'monedaAlAtacarDefensor' };

export interface DefinicionAtaque {
  /** Nombre del ataque en el catálogo (se comprueba en un test). */
  nombre: string;
  /** Por defecto, `fijo`. */
  dano?: CalculoDano;
  /** Coste extra para usar el ataque: descartar Energías del atacante. */
  descartarEnergia?: { cantidad: number | 'todas'; tipo?: TipoEnergia };
  /** Condición para poder usar el ataque. */
  requisito?: 'defensorDormido';
  efectos?: Paso[];
}

/** Poder Pokémon (se implementa en la fase 3c). */
export interface DefinicionPoder {
  nombre: string;
  efectos: Paso[];
}

/** Entrenador (se implementa en la fase 3c). */
export interface DefinicionEntrenador {
  /** Era original: los Entrenadores que muestran a una persona cuentan como Partidario (1 por turno). */
  cuentaComoPartidario: boolean;
  efectos: Paso[];
}

/** Entrada del registro de una carta, indexada por id de catálogo. */
export interface RegistroCarta {
  /** Por índice de ataque. Los ataques sin texto y con daño fijo no necesitan entrada. */
  ataques?: Record<number, DefinicionAtaque>;
  /** Por índice de Poder Pokémon. */
  poderes?: Record<number, DefinicionPoder>;
  entrenador?: DefinicionEntrenador;
}
