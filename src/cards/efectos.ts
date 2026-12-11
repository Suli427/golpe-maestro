// Lenguaje de efectos de carta. Los efectos se describen como datos (bloques
// reutilizables) y el motor los interpreta, así src/cards no depende del motor
// y el motor sigue siendo puro.

import type { TipoEnergia } from './catalogo';

export type EstadoEspecial = 'envenenado' | 'quemado' | 'dormido' | 'paralizado' | 'confundido';

/** Lado relativo al jugador que usa la carta o el ataque. */
export type Lado = 'propio' | 'rival';

/**
 * Pokémon al que se refiere un paso: el atacante, el Pokémon Defensor, el Activo propio o
 * el rival, el Pokémon que usa un Poder Pokémon (`usuario`) o el Pokémon elegido antes en
 * un paso `elegir` con esa clave.
 */
export type RefPokemon = 'atacante' | 'defensor' | 'activoPropio' | 'activoRival' | 'usuario' | { clave: string };

export type FiltroPokemon =
  | 'conDano'
  | 'conEnergia'
  | 'conDanoYEnergia'
  | 'evolucionado'
  /** Evolucionado y que no es un Pokémon-ex (Double Rainbow Energy). */
  | 'evolucionadoNoEx'
  /** Con daño y con otro Pokémon propio que pueda recibir un contador sin quedar fuera de combate (Damage Swap). */
  | 'puedeCederDano'
  /** Puede recibir un contador de daño sin quedar fuera de combate (Damage Swap). */
  | 'aguantaContador'
  /** Básico propio sobre el que se puede poner la Fase 2 elegida con esa clave (Pokémon Breeder). */
  | { basicoDe: string }
  /** Con alguna carta de Energía de ese tipo unida (Energy Trans). */
  | { conEnergiaTipo: TipoEnergia }
  /** Pokémon de ese tipo (Rain Dance). */
  | { deTipo: TipoEnergia }
  /** Con ese texto en el nombre («Team Aqua»); con `conEnergia`, solo si tiene Energía básica unida (Power Shift). */
  | { nombreContiene: string; conEnergia?: 'basica' | 'cualquiera' };

export type FiltroCarta =
  | 'pokemon'
  | 'basico'
  | 'entrenador'
  /** Carta de evolución: Pokémon que no es Básico (Evolutionary Light). */
  | 'evolucion'
  /** Carta de evolución con «Dark» en el nombre (The Boss's Way). */
  | 'evolucionOscura'
  /** Fase 2 con un Básico propio en juego sobre el que se podría poner (Pokémon Breeder). */
  | 'fase2ConBasicoEnJuego'
  /** Pokémon (Básico o evolución) o carta de Energía (PokéNav). */
  | 'pokemonOEnergia'
  /** Pokémon (o solo Básico) con ese texto en el nombre (Team Aqua Ball, Conspirator, Aqua Call). */
  | { pokemonConNombre: string; basico?: boolean }
  /** Básico de ese tipo o con ese texto en el nombre (Call for Family). */
  | { basicoDeTipoONombre: { tipo: TipoEnergia; nombre: string } };

/**
 * Condición de un paso `si` o de un cálculo `masSi`. En un ataque, las que no dependen de una
 * elección se comprueban antes del daño («already has damage counters»).
 */
export type Condicion =
  /** El defensor tiene algún estado especial, o ese en concreto. */
  | { tipo: 'defensorConEstado'; estado?: EstadoEspecial }
  /** El defensor tiene al menos `minimo` contadores de daño. */
  | { tipo: 'defensorConContadores'; minimo: number }
  | { tipo: 'defensorEx' }
  | { tipo: 'defensorConNombre'; nombre: string }
  /** Tienes más cartas en la mano que el rival (Dark Hand). */
  | { tipo: 'masCartasEnManoQueRival' }
  /** El atacante tiene alguna Energía (básica, con `soloBasica`) unida. */
  | { tipo: 'atacanteConEnergia'; soloBasica?: boolean }
  /** Se eligió algo con esa clave (no se comprueba antes del daño). */
  | { tipo: 'elegido'; clave: string }
  /** La carta elegida con esa clave lleva ese texto en el nombre (Schemer). */
  | { tipo: 'elegidoConNombre'; clave: string; nombre: string };

/** Qué se puede elegir en un paso `elegir`. */
export type Seleccion =
  | { de: 'pokemon'; lado: Lado; zona: 'todos' | 'banca'; filtro?: FiltroPokemon; excluir?: RefPokemon }
  /** Cartas de la mano propia (sin contar la carta que se está jugando). */
  | { de: 'mano'; filtro?: FiltroCarta }
  | { de: 'descarte'; lado: Lado; filtro?: FiltroCarta }
  | { de: 'mazo'; filtro?: FiltroCarta }
  /** Cartas del mazo propio entre las posiciones `desde` y `hasta` (Pokédex). */
  | { de: 'topeMazo'; desde: number; hasta: number; filtro?: FiltroCarta }
  /** Cartas de Energía unidas a un Pokémon (la Energía de la Zona cuenta como una carta por unidad). */
  /** Con `soloBasica`, solo la Energía básica (la de la Zona), sin las cartas de Energía especial. */
  | { de: 'energia'; en: RefPokemon; tipo?: TipoEnergia; soloBasica?: boolean }
  /** Combinaciones mínimas de Energías del Activo propio que pagan su coste de retirada. */
  | { de: 'energiaRetirada' }
  /** Ataques de un Pokémon. */
  /** Ataques de un Pokémon; con `copiable`, sin los que copian ataques (Metronome). */
  | { de: 'ataque'; en: RefPokemon; copiable?: boolean }
  /** Un tipo de Energía (sin Incoloro); con `deLaZona`, solo los que genera tu Zona (Overheat). */
  | { de: 'tipoEnergia'; deLaZona?: boolean }
  /** Cartas de evolución de la pila de un Pokémon (Devolution Spray). */
  | { de: 'evolucion'; en: RefPokemon }
  /** Un número de 0 a `hasta` («hasta N»); con `limite: 'mazo'`, no más que las cartas del mazo propio (Third Eye). */
  | { de: 'cantidad'; hasta: number; limite?: 'mazo' }
  /** El Estadio en juego (como mucho uno). */
  | { de: 'estadio' };

/**
 * Cómo se calcula el daño principal a partir del daño impreso (el número de "30+", "10×", "50-").
 * Después se suma la Debilidad (+20).
 */
export type CalculoDano =
  /** El daño impreso. */
  | { tipo: 'fijo' }
  /**
   * Impreso × número de caras (o de cruces, con `porCruces`) al lanzar `monedas` monedas: un
   * número fijo, tantas como cartas de Energía de un tipo tenga el atacante (Continuous
   * Fireball) o tantas como Pokémon haya en la Banca rival (Bench Manipulation).
   */
  | { tipo: 'porCaras'; monedas: number | { cartasDeEnergia: TipoEnergia } | 'bancaRival'; porCruces?: boolean }
  /**
   * Impreso + `porUnidad` (por defecto 10) por cada Energía de `energia` unida y no usada para
   * pagar el coste, hasta `maximo` Energías.
   */
  | { tipo: 'masPorEnergiaExtra'; energia: TipoEnergia; maximo: number; porUnidad?: number }
  /** Impreso + 10 por cada carta de Energía unida al defensor. */
  | { tipo: 'masPorEnergiaDefensor' }
  /** Impreso + 10 por cada contador de daño del defensor. */
  | { tipo: 'masPorContadoresDefensor' }
  /** Impreso + 10 por cada contador de daño propio (Rage). */
  | { tipo: 'masPorContadoresPropios' }
  /** Impreso + 10 por cada Pokémon de la Banca propia con alguno de esos nombres (Magnetism). */
  | { tipo: 'masPorNombresEnBanca'; nombres: string[] }
  /** Impreso − 10 por cada contador de daño propio (mínimo 0). */
  | { tipo: 'menosPorContadoresPropios' }
  /** Impreso × número de contadores de daño propios. */
  | { tipo: 'porContadoresPropios' }
  /** La mitad de los PS que le quedan al defensor, redondeada a la decena superior. */
  | { tipo: 'mitadPSRestantesDefensor' }
  /** Un daño fijo aunque la carta no lo imprima (Double Damage; Snarl, con 0 y `sumarDano` según la moneda). */
  | { tipo: 'cantidad'; cantidad: number }
  /** Impreso + `cantidad` si se cumple la condición (Aqua Smash, Second Strike, Dark Hand). */
  | { tipo: 'masSi'; condicion: Condicion; cantidad: number }
  /** Impreso + 10 por cada Energía unida al atacante (Power Blow). */
  | { tipo: 'masPorEnergiasAtacante' }
  /** Impreso + `porCara` por cada cara al lanzar `monedas` monedas (Double Claw). */
  | { tipo: 'masPorCaras'; monedas: number; porCara: number }
  /** Impreso × número de Pokémon en juego (de los dos lados) con ese texto en el nombre (Team Play). */
  | { tipo: 'porPokemonConNombre'; nombre: string };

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
  // --- Ataques ---
  /** Lanza una moneda y ejecuta la rama que salga. */
  | { tipo: 'moneda'; cara?: Paso[]; cruz?: Paso[] }
  /** El ataque no hace nada (ni daño ni efectos). */
  | { tipo: 'anular' }
  /** Suma daño al daño principal. */
  | { tipo: 'sumarDano'; cantidad: number }
  /**
   * Aplica un estado especial a `objetivo` (por defecto, el defensor). `danoVeneno` cambia el daño
   * de Envenenado (por defecto 10).
   */
  | { tipo: 'estado'; estado: EstadoEspecial; danoVeneno?: number; objetivo?: RefPokemon }
  /** El atacante se hace daño a sí mismo (sin Debilidad). */
  | { tipo: 'danoPropio'; cantidad: number }
  /** Daño a cada Pokémon de la Banca indicada (sin Debilidad); con `filtro`, solo a los que lo cumplen (Thunderspark). */
  | { tipo: 'danoBanca'; banca: 'rival' | 'propia' | 'ambas'; cantidad: number; filtro?: FiltroPokemon }
  /** El atacante no puede atacar en tu siguiente turno (Aqua Slash). */
  | { tipo: 'sinAtacarSiguienteTurno' }
  /** El atacante elige y descarta Energías del defensor. */
  | { tipo: 'descartarEnergiaDefensor'; cantidad: number }
  /** Cura daño del atacante; con `siHizoDano`, solo si el ataque hizo daño. */
  | { tipo: 'curarPropio'; cantidad: number | 'todo'; siHizoDano?: boolean }
  /** Protege al atacante durante el siguiente turno del rival. */
  | { tipo: 'proteger'; proteccion: Proteccion }
  /** Durante el siguiente turno del rival, si el defensor ataca, lanza una moneda: con cruz, el ataque no hace nada. */
  | { tipo: 'monedaAlAtacarDefensor' }
  /** Cambia el Activo rival por uno de su Banca; elige el atacante (Lure) o el rival (Whirlwind). */
  | { tipo: 'cambiarActivoRival'; eligeRival: boolean }
  /** El atacante elige un ataque del defensor, que no podrá usarse en el siguiente turno del rival (Amnesia). */
  | { tipo: 'bloquearAtaqueDefensor' }
  /** El atacante elige un ataque del defensor y lo usa sin coste ni requisitos (Metronome). */
  | { tipo: 'copiarAtaque' }
  /** Ejecuta el ataque copiado elegido con esa clave (uso interno de copiarAtaque). */
  | { tipo: 'ejecutarCopia'; clave: string }
  /** Si el atacante recibió un ataque en el turno anterior, hace al defensor el mismo daño final y estados (Mirror Move). */
  | { tipo: 'espejo' }
  /** Si un ataque deja al atacante fuera de combate en el siguiente turno del rival, el Pokémon que atacó también queda KO (Destiny Bond). */
  | { tipo: 'destinoCompartido' }
  /** Si el defensor tiene Debilidad, el atacante la cambia por el tipo que elija (Conversion 1). */
  | { tipo: 'cambiarDebilidadDefensor' }
  /** Pone al defensor la Debilidad elegida con esa clave (uso interno de cambiarDebilidadDefensor). */
  | { tipo: 'fijarDebilidad'; clave: string }
  /** Ejecuta `entonces` si se cumple la condición; si no, `sino`. */
  | { tipo: 'si'; condicion: Condicion; entonces: Paso[]; sino?: Paso[] }
  /** Descarta las `cantidad` cartas de arriba del mazo de ese lado (Magma Burn). */
  | { tipo: 'descartarTopeMazo'; lado: Lado; cantidad: number }
  /** Pone contadores de daño (no es daño: sin Debilidad ni protecciones) al Pokémon indicado (Night Attack, Overheat). */
  | { tipo: 'ponerContadores'; objetivo: RefPokemon; cantidad: number }
  /** Pone contadores a cada Pokémon en juego de ese lado que cumple el filtro (Pain Amplifier). */
  | { tipo: 'ponerContadoresATodos'; lado: Lado; filtro?: FiltroPokemon; cantidad: number }
  /** Une 1 Energía del tipo elegido con esa clave, que no sale de la Zona (Overheat). */
  | { tipo: 'unirEnergiaElegida'; clave: string; destino: RefPokemon }
  /**
   * Daño al Pokémon rival elegido con esa clave (Linear Attack, Random Spark, Dig Under). Si es el
   * Activo, como el daño del ataque: con Debilidad (salvo `sinDebilidad`) y PlusPower; en la Banca, sin Debilidad.
   */
  | { tipo: 'danoElegido'; clave: string; cantidad: number; sinDebilidad?: boolean }
  /** Descarta el Estadio elegido con esa clave a la pila de descartes de su dueño (Knock Over). */
  | { tipo: 'descartarEstadio'; clave: string }

  // --- Poderes Pokémon ---
  /** Mueve 1 contador de daño (10) entre los Pokémon elegidos (Damage Swap). */
  | { tipo: 'moverDano'; origen: string; destino: string }
  /** Mueve la carta de Energía elegida al Pokémon elegido (Energy Trans). */
  | { tipo: 'moverEnergia'; clave: string; destino: RefPokemon }
  /** Une al Pokémon indicado 1 Energía de ese tipo que no sale de la Zona (Rain Dance, Afternoon Nap). */
  | { tipo: 'unirEnergiaExtra'; destino: RefPokemon; energia: TipoEnergia }
  /** Hasta el final del turno, todas las Energías del usuario cuentan como ese tipo (Energy Burn). */
  | { tipo: 'energiaComoTipo'; energia: TipoEnergia }
  /** El usuario queda fuera de combate y se une como Energía de 2 unidades del tipo elegido al Pokémon elegido (Buzzap). */
  | { tipo: 'convertirEnEnergia'; claveTipo: string; claveDestino: string }

  // --- Genéricos (Entrenadores, Energías especiales y ataques) ---
  /**
   * Pide a un jugador que elija entre `minimo` y `maximo` opciones de la selección y guarda
   * la elección con esa clave. Si solo hay una elección posible, se aplica sin preguntar.
   */
  /** Con `limitarBanca`, el máximo no pasa de los huecos libres de la Banca propia (Summon Minions). */
  | { tipo: 'elegir'; clave: string; seleccion: Seleccion; minimo: number; maximo: number; elige?: Lado; motivo: string; limitarBanca?: boolean }
  /** Con `{ clave }`, roba el número elegido antes con una selección de cantidad. */
  | { tipo: 'robar'; lado: Lado; cantidad: number | { clave: string } }
  /** Roba hasta tener `cantidad` cartas en la mano (Professor Birch). */
  | { tipo: 'robarHastaTener'; cantidad: number }
  /** Baraja la mano (o solo sus Entrenadores) en el mazo. */
  | { tipo: 'barajarManoEnMazo'; lado: Lado; soloEntrenadores?: boolean; publica?: boolean }
  | { tipo: 'descartarMano' }
  /** Mueve las cartas elegidas (de la mano, el descarte o el mazo de su dueño) a otra zona de su dueño. */
  /** Con `publica`, las cartas se enseñan al rival aunque vayan de la mano al mazo o al revés (Pokémon Trader). */
  | { tipo: 'mover'; clave: string; a: 'mano' | 'descarte' | 'mazo' | 'banca'; danoMitadPS?: boolean; publica?: boolean }
  | { tipo: 'barajarMazo'; lado: Lado }
  /** Ordena las `cantidad` cartas de arriba del mazo propio, eligiendo una a una (Pokédex). */
  | { tipo: 'ordenarTope'; cantidad: number }
  /** Pone la carta elegida del mazo en la posición indicada (uso interno de ordenarTope). */
  | { tipo: 'colocarArriba'; clave: string; posicion: number }
  | { tipo: 'curar'; objetivo: RefPokemon; cantidad: number | 'todo' }
  | { tipo: 'quitarEstados'; objetivo: RefPokemon }
  /** Descarta las Energías elegidas (las especiales van al descarte de su dueño). */
  | { tipo: 'descartarEnergias'; clave: string }
  /**
   * Descarta Energías del atacante: todas, `cantidad` elegidas o tantas como caras salieron
   * en el cálculo del daño (`caras`, Continuous Fireball).
   */
  | { tipo: 'descartarEnergiaAtacante'; cantidad: number | 'todas' | 'caras'; tipoEnergia?: TipoEnergia; soloBasica?: boolean }
  /** Cambia el Activo del dueño del Pokémon elegido por ese Pokémon de su Banca. */
  | { tipo: 'cambiarActivo'; clave: string }
  /** Une la carta jugada a un Pokémon con un efecto temporal sobre el daño (PlusPower, Defender). */
  | {
      tipo: 'objetoTemporal';
      objetivo: RefPokemon;
      efecto: 'masDano' | 'menosDano';
      cantidad: number;
      hasta: 'finTurno' | 'finTurnoRival';
    }
  /** Pone la Fase 2 elegida directamente sobre el Básico elegido (Pokémon Breeder). */
  | { tipo: 'evolucionarSaltando'; claveCarta: string; clavePokemon: string }
  /** Descarta la carta de evolución elegida y las que tenga encima (Devolution Spray). */
  | { tipo: 'desevolucionar'; claveFase: string }
  /**
   * Devuelve el Básico del Pokémon elegido a la mano y descarta lo demás (Scoop Up).
   * Si era el Activo, su dueño elige otro como tras un KO.
   */
  | { tipo: 'devolverAMano'; clave: string }
  /** Cura todo el daño de los Pokémon propios dañados y descarta sus Energías (Pokémon Center). */
  | { tipo: 'centroPokemon' }
  /** Une la Energía especial jugada al Pokémon elegido. */
  | { tipo: 'unirEnergiaEspecial'; clave: string }
  /** Bloquea el ataque elegido del defensor durante el siguiente turno del rival (uso interno). */
  | { tipo: 'bloquearAtaque'; clave: string };

/** Condición para poder jugar un Entrenador o usar un Poder Pokémon. */
export type RequisitoEntrenador =
  /** Tener al menos `cantidad` cartas en la mano además de la que se juega. */
  | { tipo: 'otrasCartasEnMano'; cantidad: number }
  /** Que la selección tenga al menos una opción. */
  | { tipo: 'hayOpciones'; seleccion: Seleccion }
  | { tipo: 'bancaLibre'; lado: Lado }
  | { tipo: 'pokemonEnJuego'; minimo: number }
  | { tipo: 'cartasEnMazo'; minimo: number }
  | { tipo: 'activoConEstado' }
  /** El Pokémon que usa el Poder es el Activo (Call for Help). */
  | { tipo: 'usuarioActivo' };

export interface DefinicionAtaque {
  /** Nombre del ataque en el catálogo (se comprueba en un test). */
  nombre: string;
  /** Por defecto, `fijo`. */
  dano?: CalculoDano;
  /** Coste extra para usar el ataque: descartar Energías del atacante. */
  descartarEnergia?: { cantidad: number | 'todas'; tipo?: TipoEnergia };
  /** Condición para poder usar el ataque: el defensor Dormido o el rival con Pokémon en Banca. */
  requisito?: 'defensorDormido' | 'rivalConBanca';
  /** No se aplica la Debilidad al daño de este ataque (Mind Shock, Bench Manipulation). */
  sinDebilidad?: boolean;
  /** No se puede volver a usar mientras el Pokémon siga en juego (Leek Slap). */
  unaVezEnJuego?: boolean;
  efectos?: Paso[];
}

/**
 * Poder Pokémon. Regla de la época: no funciona si su Pokémon está Dormido, Confundido o
 * Paralizado. Los activos se usan con la acción usarPoder; los pasivos los aplica el motor.
 */
export type DefinicionPoder =
  | {
      nombre: string;
      tipo: 'activo';
      /** Límite de usos: una vez por turno por Pokémon, o una vez por turno por jugador. Sin límite si falta. */
      limite?: 'unaVezPorTurno' | 'unaVezPorTurnoJugador';
      requisitos?: RequisitoEntrenador[];
      efectos: Paso[];
    }
  /**
   * Se activa al jugar la carta desde la mano (al evolucionar o al jugar el Básico): Summon
   * Minions, Reel In. Al entrar no tiene estados, así que siempre funciona.
   */
  | {
      nombre: string;
      tipo: 'alJugar';
      efectos: Paso[];
    }
  | {
      nombre: string;
      tipo: 'pasivo';
      /**
       * `contraataque`: cuando un ataque rival le hace daño, hace `cantidad` de daño al atacante (Strikes Back).
       * `requiereEquipo`: no puede atacar si hay menos de `minimo` Pokémon en juego (de los dos lados, él incluido)
       * con `nombre` en el suyo (Power Saver, con la regla de la run B: 3 o más).
       * `reducirDano`: el daño que le hacen los ataques rivales baja `cantidad`, después de la Debilidad,
       * mientras tenga alguna Energía básica unida (Energy Guard).
       */
      efecto:
        | { tipo: 'contraataque'; cantidad: number }
        | { tipo: 'requiereEquipo'; nombre: string; minimo: number }
        | { tipo: 'reducirDano'; cantidad: number; conEnergiaBasica: true };
    };

export interface DefinicionEntrenador {
  /**
   * Cuenta como Partidario (1 por turno). Regla general en la era original: los Entrenadores
   * que muestran a una persona; excepciones documentadas en CLAUDE.md.
   */
  cuentaComoPartidario: boolean;
  requisitos?: RequisitoEntrenador[];
  efectos: Paso[];
  /** Si es un Estadio: se queda en juego, compartido, hasta que entra otro. */
  estadio?: DefinicionEstadio;
}

/**
 * Efecto continuo de un Estadio. `salvoNombre`: no afecta a los Pokémon cuyo nombre contiene
 * ese texto («Team Aqua» en Team Aqua Hideout).
 */
export interface DefinicionEstadio {
  /** Cada Pokémon (de los dos jugadores) paga tantas Energías más para retirarse. */
  retiradaExtra?: { cantidad: number; salvoNombre?: string };
  /** Al jugar un Básico desde la mano, su jugador le pone tantos contadores de daño. */
  contadoresAlJugarBasico?: { cantidad: number; salvoNombre?: string };
}

/** Energía especial: se une desde la mano (máximo 1 por turno, sin gastar la Zona). */
export interface DefinicionEnergiaEspecial {
  /** Energía que aporta mientras está unida (una entrada por unidad; con `comodin`, el tipo que se dibuja). */
  aporta: TipoEnergia[];
  /** Cada unidad cuenta, al pagar un coste, como cualquiera de estos tipos (Aqua Energy: Agua u Oscuro). */
  comodin?: TipoEnergia[];
  /** Solo se puede unir a un Pokémon que cumpla el filtro (y se descarta si deja de cumplirlo). */
  soloEn?: FiltroPokemon;
  /** Se descarta al final del turno de quien la unió (Aqua Energy, Magma Energy). */
  descartarFinTurno?: boolean;
  /** El daño que hacen los ataques del Pokémon a los Pokémon rivales baja esta cantidad, después de la Debilidad (Double Rainbow Energy). */
  menosDanoHecho?: number;
}

/** Entrada del registro de una carta, indexada por id de catálogo. */
export interface RegistroCarta {
  /** Por índice de ataque. Los ataques sin texto y con daño fijo no necesitan entrada. */
  ataques?: Record<number, DefinicionAtaque>;
  /** Por índice de Poder Pokémon. */
  poderes?: Record<number, DefinicionPoder>;
  entrenador?: DefinicionEntrenador;
  energiaEspecial?: DefinicionEnergiaEspecial;
}
