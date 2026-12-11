// Tipos del estado del duelo. Todo el estado es serializable (JSON) para poder
// guardarlo y compararlo en los tests.

import type { Carta, TipoEnergia } from '../cards/catalogo';
import type { EstadoEspecial, Paso, Proteccion } from '../cards/efectos';
import type { EstadoRng } from './rng';

export type IdJugador = 0 | 1;

/** Estados especiales de un Pokémon Activo. */
export interface Estados {
  /** Daño de Envenenado en cada revisión (10, o 20 con Toxic); null si no está Envenenado. */
  veneno: number | null;
  quemado: boolean;
  /** Dormido, Paralizado y Confundido se sustituyen entre sí. */
  rotacion: 'dormido' | 'paralizado' | 'confundido' | null;
}

/** Efectos de ataque que duran hasta el final del turno indicado. */
export interface EfectosTemporales {
  proteccion: { tipo: Proteccion; turno: number } | null;
  /** Si ataca en ese turno, lanza una moneda: con cruz, el ataque no hace nada. */
  monedaAlAtacar: { turno: number } | null;
  /** Ataque (por índice) que no puede usar en ese turno (Amnesia). */
  ataqueBloqueado: { indice: number; turno: number } | null;
  /** Todas sus Energías cuentan como este tipo durante ese turno (Energy Burn). */
  energiaComo: { tipo: TipoEnergia; turno: number } | null;
  /** Debilidad cambiada por Conversion 1 (mientras siga Activo y sin evolucionar). */
  debilidad: TipoEnergia | null;
  /** Si un ataque lo deja fuera de combate en ese turno, el atacante también queda KO (Destiny Bond). */
  destinoCompartido: { turno: number } | null;
  /** No puede atacar en ese turno (Aqua Slash). Opcional en duelos guardados antes de la época EX. */
  sinAtacar?: { turno: number } | null;
  /** Último ataque rival recibido: daño final y estados (Mirror Move). */
  ataqueRecibido: { turno: number; dano: number; estados: { estado: EstadoEspecial; danoVeneno?: number }[] } | null;
}

/**
 * Una unidad de Energía unida. La de la Zona no es una carta del mazo (`carta` null) y
 * cuenta como una carta de Energía; una Energía especial aporta una unidad por cada
 * Energía que da, todas con el id de su carta.
 */
export interface EnergiaUnida {
  tipo: TipoEnergia;
  carta: string | null;
  /** Energía comodín: al pagar un coste, la unidad cuenta como cualquiera de estos tipos. */
  comodin?: TipoEnergia[];
}

/** Entrenador unido a un Pokémon con un efecto temporal sobre el daño (PlusPower, Defender). */
export interface ObjetoTemporal {
  carta: string;
  efecto: 'masDano' | 'menosDano';
  cantidad: number;
  /** Se descarta al final de este turno. */
  turno: number;
}

/** Un Pokémon en juego (Activo o en Banca). */
export interface PokemonEnJuego {
  /** Id de instancia de la carta de arriba (p. ej. "j0-07"). */
  carta: string;
  /** Cartas de las fases anteriores, de abajo arriba. */
  debajo: string[];
  /** Energías unidas, en el orden en que se unieron. */
  energias: EnergiaUnida[];
  temporales: ObjetoTemporal[];
  /** Ataques (por índice) que no puede volver a usar mientras siga en juego (Leek Slap). */
  ataquesAgotados: number[];
  dano: number;
  /** Turno en que entró en juego o evolucionó por última vez. */
  turnoEnJuego: number;
  estados: Estados;
  efectos: EfectosTemporales;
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
  /** Energía que generará la Zona en su próximo turno (se tira por adelantado y es pública, como en Pocket). */
  energiaSiguiente: TipoEnergia;
  puntos: number;
  /** Ya colocó su Activo y su Banca iniciales. */
  preparado: boolean;
  haRetirado: boolean;
  /** Ya jugó un Partidario este turno. */
  partidarioJugado: boolean;
  /** Ya unió una Energía especial este turno. */
  energiaEspecialJugada: boolean;
  /** Poderes con límite usados este turno: "<pokemon>:<índice>" o "jugador:<nombre del poder>". */
  poderesUsados: string[];
  /** Ya jugó un Estadio este turno (opcional en duelos guardados antes de los Estadios). */
  estadioJugado?: boolean;
}

/** `decision`: el motor espera la respuesta de un jugador en mitad de una acción. */
export type Fase = 'preparacion' | 'turno' | 'decision' | 'sustituirActivo' | 'terminado';

/** Tarea de la cola de efectos. Se ejecutan en orden y pueden pausarse con una decisión. */
export type Tarea =
  | { tipo: 'paso'; paso: Paso }
  /** Ataque: calcula el daño principal y prepara sus efectos. */
  | { tipo: 'calcularDano' }
  /** Ataque: hace el daño principal (antes de la Debilidad), o nada si es null. */
  | { tipo: 'danoPrincipal'; base: number | null }
  /** Fin del ataque: KO y fin del turno. */
  | { tipo: 'finAtaque' }
  /** Fin de una carta jugada desde la mano: al descarte si sigue sin destino, y KO. */
  | { tipo: 'finCarta' }
  /** Fin de la retirada, una vez elegidas las Energías. */
  | { tipo: 'completarRetirada'; nuevoActivo: string };

/** Ataque en curso. */
export interface AtaqueEnCurso {
  indice: number;
  /** Ataque copiado con Metronome: id de catálogo e índice del ataque original. */
  copia?: { carta: string; indice: number };
  atacante: string;
  defensor: string;
  danoExtra: number;
  hizoDano: boolean;
  /** Caras que salieron al calcular el daño (porCaras), para los efectos que dependen de ellas. */
  caras?: number;
}

/** Contexto de la acción cuya cola se está resolviendo. */
export interface ContextoEfecto {
  /** Jugador que juega la carta, ataca o se retira. */
  jugador: IdJugador;
  /** Carta jugada que aún no está en ninguna zona (va al descarte en finCarta). */
  carta: string | null;
  /** Pokémon que usa un Poder Pokémon, y el índice del poder. */
  usuario?: string | null;
  poder?: number;
  ataque: AtaqueEnCurso | null;
  /** Elecciones hechas, por clave. */
  elecciones: Record<string, string[]>;
}

/** Zona de la que sale una carta movida (`juego`: estaba en juego). */
export type ZonaCarta = 'mano' | 'descarte' | 'mazo' | 'juego';

/** Qué se elige en una decisión. */
export type QueSeElige = 'pokemon' | 'mano' | 'mazo' | 'topeMazo' | 'descarte' | 'energia' | 'ataque' | 'tipoEnergia' | 'evolucion' | 'cantidad' | 'estadio';

/**
 * Una opción de una decisión, con lo necesario para dibujarla sin consultar el estado.
 * `id` es lo que se envía en `decidir`; `carta` es siempre un id de catálogo.
 */
export type OpcionDecision =
  | { tipo: 'pokemon'; id: string; carta: string; dueno: IdJugador; zona: 'activo' | 'banca' }
  /** Carta de la mano, el mazo, el descarte o la pila de evolución. */
  | { tipo: 'carta'; id: string; carta: string }
  /** Carta de Energía unida: `carta` es null para la Energía de la Zona. */
  | { tipo: 'energia'; id: string; pokemon: string; tipos: TipoEnergia[]; carta: string | null }
  | { tipo: 'ataque'; id: string; pokemon: string; indice: number; nombre: string }
  | { tipo: 'tipoEnergia'; id: string; energia: TipoEnergia }
  /** Un número («roba hasta 3»): `id` es el número en texto. */
  | { tipo: 'cantidad'; id: string; valor: number };

/** Lo que provoca la decisión: un ataque, un Poder Pokémon, una carta jugada o la retirada. */
export interface FuenteDecision {
  tipo: 'ataque' | 'poder' | 'carta' | 'retirada';
  /** Nombre del ataque, del poder o de la carta (vacío en la retirada). */
  nombre: string;
  /** Id de catálogo de la carta (el Pokémon que ataca o usa el poder, o la carta jugada). */
  carta: string | null;
}

/** Decisión pendiente: el jugador debe responder con una de las elecciones válidas. */
export interface Decision {
  jugador: IdJugador;
  clave: string;
  motivo: string;
  que: QueSeElige;
  fuente: FuenteDecision;
  /** Cuántas opciones lleva como mínimo y como máximo una elección válida. */
  minimo: number;
  maximo: number;
  /** Todas las opciones que aparecen en alguna elección válida. */
  opciones: OpcionDecision[];
  /** Combinaciones válidas (ids de las opciones). Las equivalentes aparecen una vez. */
  validas: string[][];
}

export type Resultado =
  | { tipo: 'victoria'; ganador: IdJugador; motivo: 'puntos' | 'sinPokemon' }
  | { tipo: 'empate'; motivo: 'limiteTurnos' | 'victoriaSimultanea' };

export type Evento =
  | { tipo: 'inicioTurno'; turno: number; jugador: IdJugador }
  | { tipo: 'robar'; jugador: IdJugador; carta: string }
  | { tipo: 'sinRobar'; jugador: IdJugador; motivo: 'primerTurno' | 'mazoVacio' }
  /** Con 10 cartas en la mano, la carta robada va al descarte. */
  | { tipo: 'robarDescartada'; jugador: IdJugador; carta: string }
  | { tipo: 'energiaGenerada'; jugador: IdJugador; energia: TipoEnergia }
  | { tipo: 'energiaPerdida'; jugador: IdJugador; energia: TipoEnergia }
  | { tipo: 'unirEnergia'; jugador: IdJugador; destino: string; energia: TipoEnergia }
  | { tipo: 'unirEnergiaEspecial'; jugador: IdJugador; destino: string; carta: string }
  | { tipo: 'jugarBasico'; jugador: IdJugador; carta: string }
  | { tipo: 'jugarCarta'; jugador: IdJugador; carta: string }
  | { tipo: 'estadio'; jugador: IdJugador; carta: string }
  | { tipo: 'estadioDescartado'; jugador: IdJugador; carta: string }
  | { tipo: 'eleccion'; jugador: IdJugador; motivo: string; que: QueSeElige; eleccion: string[] }
  | { tipo: 'evolucionar'; jugador: IdJugador; carta: string; sobre: string }
  | { tipo: 'retirar'; jugador: IdJugador; anterior: string; nuevo: string; descartadas: TipoEnergia[] }
  | { tipo: 'cambioActivo'; jugador: IdJugador; anterior: string; nuevo: string }
  /** Carta que cambia de zona de su dueño. `publica`: se enseña al rival aunque vaya entre zonas ocultas. */
  | {
      tipo: 'moverCarta';
      jugador: IdJugador;
      carta: string;
      desde: ZonaCarta;
      a: 'mano' | 'descarte' | 'mazo' | 'banca';
      publica?: boolean;
    }
  | { tipo: 'barajar'; jugador: IdJugador }
  | { tipo: 'descartarMano'; jugador: IdJugador; cartas: string[] }
  | { tipo: 'objetoTemporal'; carta: string; pokemon: string }
  | { tipo: 'objetoDescartado'; carta: string; pokemon: string }
  | { tipo: 'desevolucionar'; jugador: IdJugador; pokemon: string; descartadas: string[] }
  | { tipo: 'devolverAMano'; jugador: IdJugador; carta: string; descartadas: string[] }
  | { tipo: 'moneda'; jugador: IdJugador; cara: boolean; motivo: string }
  | { tipo: 'ataque'; jugador: IdJugador; atacante: string; ataque: string; objetivo: string }
  | { tipo: 'ataqueFallido'; jugador: IdJugador; atacante: string; ataque: string; motivo: 'confundido' | 'monedaAlAtacar' }
  | { tipo: 'ataqueAnulado'; jugador: IdJugador; atacante: string; ataque: string }
  | { tipo: 'ataqueBloqueado'; carta: string; ataque: string }
  | { tipo: 'dano'; carta: string; dano: number; debilidad: boolean; origen: 'ataque' | 'propio' | 'banca' | 'veneno' | 'quemadura' | 'poder' | 'estadio' }
  | { tipo: 'poder'; jugador: IdJugador; pokemon: string; poder: string }
  | { tipo: 'contadorMovido'; de: string; a: string }
  | { tipo: 'energiaMovida'; de: string; a: string; energias: TipoEnergia[] }
  | { tipo: 'energiaExtra'; destino: string; energia: TipoEnergia }
  | { tipo: 'energiaComo'; carta: string; energia: TipoEnergia }
  | { tipo: 'convertidoEnEnergia'; jugador: IdJugador; carta: string; destino: string; energia: TipoEnergia }
  | { tipo: 'destinoCompartido'; carta: string; atacante: string }
  | { tipo: 'debilidadCambiada'; carta: string; debilidad: TipoEnergia }
  | { tipo: 'ataqueCopiado'; carta: string; ataque: string }
  | { tipo: 'danoEvitado'; carta: string; dano: number }
  | { tipo: 'danoReducido'; carta: string; cantidad: number }
  | { tipo: 'efectoEvitado'; carta: string }
  | { tipo: 'curar'; carta: string; cantidad: number }
  | { tipo: 'energiaDescartada'; carta: string; energias: TipoEnergia[] }
  | { tipo: 'estado'; carta: string; estado: EstadoEspecial }
  | { tipo: 'estadoCurado'; carta: string; estado: EstadoEspecial }
  | { tipo: 'proteccion'; carta: string; proteccion: Proteccion }
  | { tipo: 'revision'; turno: number }
  | { tipo: 'ko'; jugador: IdJugador; carta: string; puntosPara: IdJugador; puntos: number }
  | { tipo: 'nuevoActivo'; jugador: IdJugador; carta: string }
  | { tipo: 'fin'; resultado: Resultado };

export interface EstadoDuelo {
  /** Definiciones de carta usadas en el duelo, por id de catálogo. */
  definiciones: Record<string, Carta>;
  /** Id de instancia → id de catálogo. */
  instancias: Record<string, string>;
  jugadores: [Jugador, Jugador];
  primerJugador: IdJugador;
  jugadorActual: IdJugador;
  /** Turno global: 1 es el primer turno del que empieza, 2 el primero del otro, etc. */
  turno: number;
  fase: Fase;
  /** Jugadores que deben elegir nuevo Activo, en orden (fase sustituirActivo). */
  pendientesSustituir: IdJugador[];
  /**
   * Qué hacer cuando todos hayan sustituido: terminar el turno actual, empezar el siguiente
   * o seguir con el turno (KO o Activo vacío tras jugar una carta).
   */
  trasSustituir: 'finTurno' | 'siguienteTurno' | 'continuarTurno' | null;
  /** Tareas pendientes de la acción en curso (vacía entre acciones). */
  cola: Tarea[];
  contexto: ContextoEfecto | null;
  decision: Decision | null;
  resultado: Resultado | null;
  rng: EstadoRng;
  /** Estadio en juego, compartido por los dos jugadores (opcional en duelos guardados antes de los Estadios). */
  estadio?: EstadioEnJuego | null;
}

/** El Estadio en juego: su carta y quién lo jugó (a su descarte va al irse). */
export interface EstadioEnJuego {
  carta: string;
  dueno: IdJugador;
}
