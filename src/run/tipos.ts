// Tipos de la run: la definición (escenas y mazos, leída de src/story) y el estado en curso.

import type { TipoEnergia } from '../cards/catalogo';
import type { EstadoEspecial } from '../cards/efectos';
import type { EstadoRng } from '../engine/rng';
import type { MazoDefinido } from '../story/mazos';

/** Efecto de la decisión de reclutamiento. */
export type EfectoDecision = 'credenciales' | 'soborno' | 'ganarte-puesto';

/**
 * Objetivo de atraco de un duelo. Los textos viven en el JSON de la run. Un objetivo
 * `secreto` se muestra como «???» hasta que se cumple.
 */
export type Objetivo = { texto: string; secreto?: boolean } & (
  /** Ganar antes de empezar tu turno número `turno` (se cuentan solo tus turnos). */
  | { tipo: 'ganarAntesDeTurno'; turno: number }
  /** Dejar fuera de combate a un Pokémon rival con este nombre (el del catálogo, en inglés). */
  | { tipo: 'koCarta'; nombre: string }
  /** Ganar sin que quede fuera de combate ninguno de tus Pokémon. */
  | { tipo: 'sinPerderPokemon' }
  /** Ganar sin que ninguno de tus Pokémon reciba este estado especial. */
  | { tipo: 'sinEstado'; estado: EstadoEspecial }
  /** Ganar sin retirar nunca a tu Activo (la acción de retirarse; Cambio no cuenta). */
  | { tipo: 'sinRetirar' }
  /** Ganar sin que el rival consiga ningún punto. */
  | { tipo: 'sinPuntosRival' }
);

export type EstadoObjetivo = 'pendiente' | 'cumplido' | 'fallido';

/** Lugar de una escena: decide el ambiente que se dibuja detrás. */
export type Lugar = 'casino' | 'almacén' | 'laboratorio' | 'despacho' | 'calle';

export const LUGARES: readonly Lugar[] = ['casino', 'almacén', 'laboratorio', 'despacho', 'calle'];

export interface Personaje {
  nombre: string;
  /** Cargo o descripción corta, bajo el nombre en los diálogos. */
  cargo?: string;
  /** Color del retrato provisional (círculo con iniciales). */
  color: string;
}

interface EscenaBase {
  /** Id para saltar a ella desde otra escena. */
  id?: string;
  /** Dónde ocurre la escena. */
  lugar: Lugar;
  /** Escena siguiente; si falta, la siguiente de la lista. */
  siguiente?: string;
}

export type Escena = EscenaBase &
  (
    /** Narración; los párrafos se separan con una línea en blanco. */
    | { tipo: 'narracion'; texto: string }
    | { tipo: 'dialogo'; lineas: LineaDialogo[] }
    | {
        tipo: 'decision';
        texto: string;
        opciones: OpcionDecision[];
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

/** Clave del personaje protagonista: su nombre es el que elige el jugador. */
export const PROTAGONISTA = 'protagonista';

/** Marca que se sustituye por el nombre del protagonista en todos los textos. */
export const MARCA_NOMBRE = '{nombre}';

export interface LineaDialogo {
  quien: string;
  texto: string;
  /** Acotación (gesto o lugar), que se muestra aparte y en cursiva. */
  acotacion?: string;
  /** Si está, la línea solo aparece con esa decisión de reclutamiento. */
  decision?: EfectoDecision;
}

export interface OpcionDecision {
  efecto: EfectoDecision;
  /** Nombre corto de la opción. */
  texto: string;
  /** Lo que pasa en la historia. */
  descripcion: string;
  /** Efecto en el juego, explicado (texto de interfaz). */
  coste: string;
}

export interface DefinicionRun {
  id: string;
  nombre: string;
  /** Ciudad donde ocurre la run (cabeceras: «Team Rocket · Ciudad Azulona»). */
  ciudad: string;
  /** Texto de cada lugar para la etiqueta de la escena. */
  lugares: Record<Lugar, string>;
  /** Series del TCG permitidas en la run. */
  series: string[];
  /**
   * Claves de los mazos iniciales del jugador en `mazos`: el primero es el de siempre y los
   * demás son alternativos (mejora Contactos).
   */
  mazosIniciales: string[];
  personajes: Record<string, Personaje>;
  mazos: Record<string, MazoDefinido>;
  escenas: Escena[];
  /** Textos de la pantalla final (la run fracasada admite párrafos separados por una línea en blanco). */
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
  /** Objetivos normales cumplidos en la victoria. */
  cumplidos: number;
  /** Objetivos secretos cumplidos en la victoria. */
  cumplidosSecretos: number;
  /** Derrotas (o empates) antes de ganar. */
  derrotas: number;
}

/** Opciones de una run nueva, según las mejoras de la guarida y lo que elige el jugador. */
export interface OpcionesRun {
  /** Clave del mazo inicial (uno de `mazosIniciales`); si falta, el primero. */
  mazoInicial?: string;
  /** Cartas entre las que se elige cada botín (3, o 4 con Ojo de experto). */
  opcionesBotin?: number;
  /** Reintentos de la run (2, o 3 con Plan B). */
  reintentos?: number;
  /** Cartas de tu colección que entran en la colección de la run (Bolsillo secreto), con nombres distintos. */
  bolsillo?: readonly string[];
}

export interface EstadoRun {
  run: string;
  /** Clave del mazo inicial elegido. */
  mazoInicial: string;
  /** Cartas entre las que se elige cada botín. */
  opcionesBotin: number;
  /** Cartas del Bolsillo secreto (ya incluidas en `coleccion`); vacío sin bolsillo. */
  bolsillo: string[];
  /** Nombre del protagonista, elegido al empezar. */
  nombre: string;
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
  /** Reintentos con los que empezó la run. */
  reintentosIniciales: number;
  /** Duelos ganados, en orden. */
  duelos: RegistroDuelo[];
  /** Derrotas en el duelo actual. */
  derrotasDueloActual: number;
  /** Cartas conseguidas como botín, en orden. */
  botin: string[];
  botinEnCurso: BotinEnCurso | null;
  resultado: 'exito' | 'fracaso' | null;
}
