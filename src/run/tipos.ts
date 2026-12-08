// Tipos de la run: la definición (escenas y mazos, leída de src/story) y el estado en curso.

import type { TipoEnergia } from '../cards/catalogo';
import type { EstadoRng } from '../engine/rng';
import type { MazoDefinido } from '../story/mazos';

/** Efecto de la decisión de reclutamiento. */
export type EfectoDecision = 'credenciales' | 'soborno' | 'ganarte-puesto';

/** Objetivo de atraco de un duelo. Los textos viven en el JSON de la run. */
export type Objetivo =
  /** Ganar antes de empezar tu turno número `turno` (se cuentan solo tus turnos). */
  | { tipo: 'ganarAntesDeTurno'; turno: number; texto: string }
  /** Dejar fuera de combate a un Pokémon rival con este nombre (el del catálogo, en inglés). */
  | { tipo: 'koCarta'; nombre: string; texto: string }
  /** Ganar sin que quede fuera de combate ninguno de tus Pokémon. */
  | { tipo: 'sinPerderPokemon'; texto: string };

export type EstadoObjetivo = 'pendiente' | 'cumplido' | 'fallido';

export interface Personaje {
  nombre: string;
  /** Color del retrato provisional (círculo con iniciales). */
  color: string;
}

interface EscenaBase {
  /** Id para saltar a ella desde otra escena. */
  id?: string;
  /** Escena siguiente; si falta, la siguiente de la lista. */
  siguiente?: string;
}

export type Escena = EscenaBase &
  (
    | { tipo: 'narracion'; texto: string }
    | { tipo: 'dialogo'; lineas: { quien: string; texto: string }[] }
    | {
        tipo: 'decision';
        texto: string;
        opciones: { efecto: EfectoDecision; texto: string; coste: string }[];
      }
    | {
        tipo: 'duelo';
        /** Clave del mazo rival en `mazos`. */
        rival: string;
        /** Personaje que dirige el mazo rival. */
        quien: string;
        objetivos: Objetivo[];
        /** Escena tras ganar; si falta, la siguiente. */
        victoria?: string;
        /** Escena tras perder con reintentos; si falta, se repite el duelo. */
        derrota?: string;
      }
    | {
        tipo: 'botin';
        texto: string;
        /** Carta estrella del jefe, que se añade además del botín elegido. */
        estrella?: string;
      }
    | { tipo: 'mazo'; texto: string }
  );

export type TipoEscena = Escena['tipo'];

export interface DefinicionRun {
  id: string;
  nombre: string;
  /** Series del TCG permitidas en la run. */
  series: string[];
  /** Clave del mazo inicial del jugador en `mazos`. */
  mazoInicial: string;
  personajes: Record<string, Personaje>;
  mazos: Record<string, MazoDefinido>;
  escenas: Escena[];
  /** Textos de la pantalla final. */
  fin: { exito: string; fracaso: string };
  /** Textos del panel final de cada duelo. */
  resultadoDuelo: { victoria: string; derrota: string; empate: string };
}

/** Botín que se está eligiendo tras un duelo. */
export interface BotinEnCurso {
  /** Ids de catálogo entre los que elegir ahora (vacío si ya no quedan elecciones). */
  opciones: string[];
  /** Elecciones que quedan, contando la actual. */
  pendientes: number;
  /** Cartas que quedan en el mazo rival para las siguientes elecciones. */
  restantes: string[];
  /** Cartas obtenidas en este botín (también la estrella). */
  obtenidas: string[];
}

export interface RegistroDuelo {
  rival: string;
  /** Objetivos cumplidos en la victoria. */
  cumplidos: number;
  total: number;
  /** Derrotas (o empates) antes de ganar. */
  derrotas: number;
}

export interface EstadoRun {
  run: string;
  /** Índice de la escena actual. */
  escena: number;
  rng: EstadoRng;
  decision: EfectoDecision | null;
  /** Ids de catálogo de todas las cartas que tienes en la run (una entrada por copia). */
  coleccion: string[];
  /** Ids de catálogo del mazo actual (20). */
  mazo: string[];
  tiposEnergia: TipoEnergia[];
  reintentos: number;
  /** Duelos ganados, en orden. */
  duelos: RegistroDuelo[];
  /** Derrotas en el duelo actual. */
  derrotasDueloActual: number;
  /** Cartas conseguidas como botín, en orden. */
  botin: string[];
  botinEnCurso: BotinEnCurso | null;
  resultado: 'exito' | 'fracaso' | null;
}
