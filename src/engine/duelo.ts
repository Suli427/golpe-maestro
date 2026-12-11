// Núcleo del motor: creación del duelo y aplicación de acciones.
//
// aplicarAccion(estado, accion) devuelve { estado, eventos }: el estado nuevo y los eventos
// que ha producido la acción. Nunca modifica el estado que recibe.
// Si la acción no es válida, lanza AccionInvalida (o AtaqueNoSoportado).

import type { Carta, TipoEnergia } from '../cards/catalogo';
import { cartaJugable } from '../cards/registro';
import type { Accion } from './acciones';
import { iniciarAtaque } from './ataque';
import {
  cartaDe,
  definicionDe,
  esBasico,
  inmovilizado,
  limpiarEstadosYEfectos,
  nuevoPokemon,
  pokemonEnJuego,
} from './consultas';
import { AccionInvalida } from './errores';
import { alJugarBasicoConEstadio, costeRetirada } from './estadio';
import { capturarEventos, tirarEnergia, finalizarTurno, iniciarTurno, pasarAlSiguienteTurno, registrar } from './flujo';
import { decidir, iniciarCarta, iniciarPoder, iniciarPoderAlJugar, iniciarRetirada, procesarCola } from './interprete';
import { MANO_INICIAL, MAX_BANCA, ULTIMO_TURNO_SIN_EVOLUCION } from './reglas';
import { barajar, crearRng, lanzarMoneda, type EstadoRng } from './rng';
import type { EstadoDuelo, Evento, IdJugador, Jugador } from './tipos';

export { cartaDe, esBasico, otro, pokemonEnJuego } from './consultas';

export interface ConfigDuelo {
  mazos: [readonly Carta[], readonly Carta[]];
  /** Tipos que genera la Zona de Energía de cada jugador (de 1 a 3, sin Incoloro). */
  tiposEnergia: [readonly TipoEnergia[], readonly TipoEnergia[]];
  semilla: number;
  /** Ventajas o desventajas iniciales de cada jugador (decisiones de la run). */
  modificadores?: [ModificadoresJugador, ModificadoresJugador];
}

/** Cambios en el arranque del duelo para un jugador. */
export interface ModificadoresJugador {
  /** Cartas de la mano inicial (por defecto 5; Credenciales falsas: 4 para el rival). */
  manoInicial?: number;
  /** Puntos con los que empieza (Soborno: 1). */
  puntosIniciales?: number;
}

// --- Creación del duelo ---

function crearJugador(
  indice: IdJugador,
  mazo: readonly Carta[],
  tiposEnergia: readonly TipoEnergia[],
  definiciones: Record<string, Carta>,
  instancias: Record<string, string>,
  rng: EstadoRng,
  modificadores: ModificadoresJugador = {},
): { jugador: Jugador; rng: EstadoRng } {
  const manoInicial = modificadores.manoInicial ?? MANO_INICIAL;
  if (manoInicial < 1 || manoInicial > MANO_INICIAL) throw new Error(`Jugador ${indice}: mano inicial no válida (${manoInicial}).`);
  if (tiposEnergia.length < 1 || tiposEnergia.length > 3) {
    throw new Error(`Jugador ${indice}: la Zona de Energía necesita de 1 a 3 tipos.`);
  }
  if (tiposEnergia.includes('Incoloro')) {
    throw new Error(`Jugador ${indice}: la Zona de Energía no genera Energía Incolora.`);
  }

  for (const carta of mazo) {
    // Solo pueden usarse cartas con todos sus efectos implementados.
    if (!cartaJugable(carta)) {
      throw new Error(`Carta no implementada todavía: ${carta.nombre} (${carta.id}).`);
    }
    definiciones[carta.id] = carta;
  }

  const basico = (carta: Carta) => carta.categoria === 'Pokémon' && carta.fase === 'Básico';
  if (!mazo.some(basico)) {
    throw new Error(`Jugador ${indice}: el mazo necesita al menos un Pokémon Básico.`);
  }

  // Mano inicial con al menos un Básico: se vuelve a barajar sin penalización hasta que salga.
  let estadoRng = rng;
  let barajado: Carta[];
  do {
    const tirada = barajar(estadoRng, mazo);
    estadoRng = tirada.rng;
    barajado = tirada.valor;
  } while (!barajado.slice(0, manoInicial).some(basico));

  // Ids de instancia sin información: después de barajar, cada carta recibe un número al azar,
  // sin relación con el orden de la lista del mazo ni con su posición en el mazo barajado.
  const numeros = barajar(
    estadoRng,
    barajado.map((_, i) => i + 1),
  );
  estadoRng = numeros.rng;
  const siguiente = tirarEnergia(estadoRng, tiposEnergia);
  estadoRng = siguiente.rng;
  const uids = barajado.map((carta, i) => {
    const uid = `j${indice}-${String(numeros.valor[i]).padStart(2, '0')}`;
    instancias[uid] = carta.id;
    return uid;
  });

  return {
    rng: estadoRng,
    jugador: {
      mazo: uids.slice(manoInicial),
      mano: uids.slice(0, manoInicial),
      descarte: [],
      activo: null,
      banca: [],
      tiposEnergia: [...tiposEnergia],
      energiaDisponible: null,
      energiaSiguiente: siguiente.valor,
      puntos: modificadores.puntosIniciales ?? 0,
      preparado: false,
      haRetirado: false,
      partidarioJugado: false,
      energiaEspecialJugada: false,
      estadioJugado: false,
      poderesUsados: [],
    },
  };
}

/** Crea un duelo: baraja, reparte la mano inicial y decide con una moneda quién empieza. */
export function crearDuelo(config: ConfigDuelo): EstadoDuelo {
  const definiciones: Record<string, Carta> = {};
  const instancias: Record<string, string> = {};

  const [m0, m1] = config.modificadores ?? [{}, {}];
  const j0 = crearJugador(0, config.mazos[0], config.tiposEnergia[0], definiciones, instancias, crearRng(config.semilla), m0);
  const j1 = crearJugador(1, config.mazos[1], config.tiposEnergia[1], definiciones, instancias, j0.rng, m1);
  const moneda = lanzarMoneda(j1.rng);
  const primerJugador: IdJugador = moneda.valor ? 0 : 1;

  return {
    definiciones,
    instancias,
    jugadores: [j0.jugador, j1.jugador],
    primerJugador,
    jugadorActual: primerJugador,
    turno: 0,
    fase: 'preparacion',
    pendientesSustituir: [],
    trasSustituir: null,
    cola: [],
    contexto: null,
    decision: null,
    resultado: null,
    rng: moneda.rng,
    estadio: null,
  };
}

// --- Acciones (mutan el borrador) ---

function exigirTurnoDe(estado: EstadoDuelo, accion: Accion): Jugador {
  if (estado.fase !== 'turno') {
    throw new AccionInvalida(`No se puede ${accion.tipo} en la fase ${estado.fase}.`);
  }
  if (accion.jugador !== estado.jugadorActual) {
    throw new AccionInvalida(`No es el turno del jugador ${accion.jugador}.`);
  }
  return estado.jugadores[accion.jugador];
}

function colocarInicial(estado: EstadoDuelo, accion: Extract<Accion, { tipo: 'colocarInicial' }>): void {
  if (estado.fase !== 'preparacion') throw new AccionInvalida('La preparación ya terminó.');
  const jugador = estado.jugadores[accion.jugador];
  if (jugador.preparado) throw new AccionInvalida(`El jugador ${accion.jugador} ya se preparó.`);

  const elegidas = [accion.activo, ...accion.banca];
  if (accion.banca.length > MAX_BANCA) {
    throw new AccionInvalida(`La Banca admite como mucho ${MAX_BANCA} Pokémon.`);
  }
  if (new Set(elegidas).size !== elegidas.length) throw new AccionInvalida('Hay cartas repetidas.');
  for (const uid of elegidas) {
    if (!jugador.mano.includes(uid)) throw new AccionInvalida(`La carta ${uid} no está en la mano.`);
    if (!esBasico(estado, uid)) throw new AccionInvalida(`${cartaDe(estado, uid).nombre} no es un Pokémon Básico.`);
  }

  jugador.mano = jugador.mano.filter((uid) => !elegidas.includes(uid));
  jugador.activo = nuevoPokemon(accion.activo, 0);
  jugador.banca = accion.banca.map((uid) => nuevoPokemon(uid, 0));
  jugador.preparado = true;

  if (estado.jugadores.every((j) => j.preparado)) {
    estado.turno = 1;
    iniciarTurno(estado, estado.primerJugador);
  }
}

function unirEnergia(estado: EstadoDuelo, accion: Extract<Accion, { tipo: 'unirEnergia' }>): void {
  const jugador = exigirTurnoDe(estado, accion);
  const energia = jugador.energiaDisponible;
  if (energia === null) throw new AccionInvalida('No hay Energía disponible en la Zona este turno.');
  const destino = pokemonEnJuego(jugador, accion.destino);
  if (!destino) throw new AccionInvalida(`La carta ${accion.destino} no es un Pokémon tuyo en juego.`);
  destino.energias.push({ tipo: energia, carta: null });
  jugador.energiaDisponible = null;
  registrar(estado, { tipo: 'unirEnergia', jugador: accion.jugador, destino: accion.destino, energia });
}

function jugarBasico(estado: EstadoDuelo, accion: Extract<Accion, { tipo: 'jugarBasico' }>): void {
  const jugador = exigirTurnoDe(estado, accion);
  if (!jugador.mano.includes(accion.carta)) throw new AccionInvalida(`La carta ${accion.carta} no está en la mano.`);
  if (!esBasico(estado, accion.carta)) {
    throw new AccionInvalida(`${cartaDe(estado, accion.carta).nombre} no es un Pokémon Básico.`);
  }
  if (jugador.banca.length >= MAX_BANCA) throw new AccionInvalida(`La Banca está llena (${MAX_BANCA}).`);
  jugador.mano = jugador.mano.filter((uid) => uid !== accion.carta);
  const pokemon = nuevoPokemon(accion.carta, estado.turno);
  jugador.banca.push(pokemon);
  registrar(estado, { tipo: 'jugarBasico', jugador: accion.jugador, carta: accion.carta });
  alJugarBasicoConEstadio(estado, pokemon);
  if (iniciarPoderAlJugar(estado, accion.jugador, accion.carta)) procesarCola(estado);
}

/** Motivo por el que no se puede evolucionar, o null si se puede. */
export function motivoNoEvolucion(estado: EstadoDuelo, jugador: IdJugador, carta: string, objetivo: string): string | null {
  const j = estado.jugadores[jugador];
  if (!j.mano.includes(carta)) return `La carta ${carta} no está en la mano.`;
  const evolucion = definicionDe(estado, carta);
  if (evolucion.categoria !== 'Pokémon' || evolucion.fase === 'Básico') return `${evolucion.nombre} no es una carta de evolución.`;
  const pokemon = pokemonEnJuego(j, objetivo);
  if (!pokemon) return `La carta ${objetivo} no es un Pokémon tuyo en juego.`;
  const previo = cartaDe(estado, pokemon.carta);
  if (evolucion.evolucionaDe !== previo.nombre) return `${evolucion.nombre} no evoluciona de ${previo.nombre}.`;
  if (estado.turno <= ULTIMO_TURNO_SIN_EVOLUCION) return 'No se puede evolucionar en el primer turno de cada jugador.';
  if (pokemon.turnoEnJuego >= estado.turno) {
    return `${previo.nombre} entró en juego o evolucionó este turno y no puede evolucionar todavía.`;
  }
  return null;
}

function evolucionar(estado: EstadoDuelo, accion: Extract<Accion, { tipo: 'evolucionar' }>): void {
  const jugador = exigirTurnoDe(estado, accion);
  const motivo = motivoNoEvolucion(estado, accion.jugador, accion.carta, accion.objetivo);
  if (motivo) throw new AccionInvalida(motivo);
  const pokemon = pokemonEnJuego(jugador, accion.objetivo)!;
  jugador.mano = jugador.mano.filter((uid) => uid !== accion.carta);
  // Conserva Energías y daño; quita estados y efectos de ataques.
  pokemon.debajo.push(pokemon.carta);
  pokemon.carta = accion.carta;
  pokemon.turnoEnJuego = estado.turno;
  limpiarEstadosYEfectos(pokemon);
  registrar(estado, { tipo: 'evolucionar', jugador: accion.jugador, carta: accion.carta, sobre: accion.objetivo });
  if (iniciarPoderAlJugar(estado, accion.jugador, accion.carta)) procesarCola(estado);
}

function retirar(estado: EstadoDuelo, accion: Extract<Accion, { tipo: 'retirar' }>): void {
  const jugador = exigirTurnoDe(estado, accion);
  const activo = jugador.activo;
  if (!activo) throw new AccionInvalida('No hay Pokémon Activo.');
  if (jugador.haRetirado) throw new AccionInvalida('Solo se puede retirar una vez por turno.');
  if (inmovilizado(activo)) {
    throw new AccionInvalida(`${cartaDe(estado, activo.carta).nombre} está ${activo.estados.rotacion} y no puede retirarse.`);
  }
  const i = jugador.banca.findIndex((p) => p.carta === accion.nuevoActivo);
  const nuevo = jugador.banca[i];
  if (!nuevo) throw new AccionInvalida(`La carta ${accion.nuevoActivo} no está en tu Banca.`);
  const coste = costeRetirada(estado, activo);
  if (activo.energias.length < coste) {
    throw new AccionInvalida(`Retirar cuesta ${coste} Energías y solo tiene ${activo.energias.length}.`);
  }
  // El jugador elige qué Energías descarta (si hay más de una forma de pagar).
  iniciarRetirada(estado, accion.jugador, nuevo.carta);
  procesarCola(estado);
}

function atacar(estado: EstadoDuelo, accion: Extract<Accion, { tipo: 'atacar' }>): void {
  exigirTurnoDe(estado, accion);
  // Atacar termina el turno (si hay que sustituir algún Activo, termina tras elegirlo).
  iniciarAtaque(estado, accion.jugador, accion.ataque);
  procesarCola(estado);
}

function usarPoder(estado: EstadoDuelo, accion: Extract<Accion, { tipo: 'usarPoder' }>): void {
  exigirTurnoDe(estado, accion);
  iniciarPoder(estado, accion.jugador, accion.pokemon, accion.poder);
  procesarCola(estado);
}

function jugarCarta(estado: EstadoDuelo, accion: Extract<Accion, { tipo: 'jugarCarta' }>): void {
  exigirTurnoDe(estado, accion);
  iniciarCarta(estado, accion.jugador, accion.carta);
  procesarCola(estado);
}

function pasar(estado: EstadoDuelo, accion: Extract<Accion, { tipo: 'pasar' }>): void {
  exigirTurnoDe(estado, accion);
  finalizarTurno(estado);
}

function elegirActivo(estado: EstadoDuelo, accion: Extract<Accion, { tipo: 'elegirActivo' }>): void {
  if (estado.fase !== 'sustituirActivo' || !estado.pendientesSustituir.includes(accion.jugador)) {
    throw new AccionInvalida(`El jugador ${accion.jugador} no tiene que elegir un nuevo Activo.`);
  }
  const jugador = estado.jugadores[accion.jugador];
  const i = jugador.banca.findIndex((p) => p.carta === accion.carta);
  const nuevo = jugador.banca[i];
  if (!nuevo) throw new AccionInvalida(`La carta ${accion.carta} no está en tu Banca.`);
  jugador.banca.splice(i, 1);
  jugador.activo = nuevo;
  estado.pendientesSustituir = estado.pendientesSustituir.filter((j) => j !== accion.jugador);
  registrar(estado, { tipo: 'nuevoActivo', jugador: accion.jugador, carta: accion.carta });

  if (estado.pendientesSustituir.length > 0) return;
  const despues = estado.trasSustituir;
  estado.trasSustituir = null;
  estado.fase = 'turno';
  if (despues === 'finTurno') finalizarTurno(estado);
  else if (despues === 'siguienteTurno') pasarAlSiguienteTurno(estado);
}

export interface ResultadoAccion {
  estado: EstadoDuelo;
  /** Solo los eventos producidos por esta acción, en orden. */
  eventos: Evento[];
}

/** Aplica una acción y devuelve el estado nuevo y sus eventos. No modifica `estado`. */
export function aplicarAccion(estado: EstadoDuelo, accion: Accion): ResultadoAccion {
  if (estado.fase === 'terminado') throw new AccionInvalida('El duelo ha terminado.');
  const borrador = structuredClone(estado);
  const eventos = capturarEventos(borrador, () => ejecutarAccion(borrador, accion));
  return { estado: borrador, eventos };
}

function ejecutarAccion(borrador: EstadoDuelo, accion: Accion): void {
  switch (accion.tipo) {
    case 'colocarInicial':
      colocarInicial(borrador, accion);
      break;
    case 'unirEnergia':
      unirEnergia(borrador, accion);
      break;
    case 'jugarBasico':
      jugarBasico(borrador, accion);
      break;
    case 'evolucionar':
      evolucionar(borrador, accion);
      break;
    case 'retirar':
      retirar(borrador, accion);
      break;
    case 'atacar':
      atacar(borrador, accion);
      break;
    case 'pasar':
      pasar(borrador, accion);
      break;
    case 'elegirActivo':
      elegirActivo(borrador, accion);
      break;
    case 'jugarCarta':
      jugarCarta(borrador, accion);
      break;
    case 'usarPoder':
      usarPoder(borrador, accion);
      break;
    case 'decidir':
      decidir(borrador, accion.jugador, accion.eleccion);
      break;
    default: {
      const desconocida: never = accion;
      throw new AccionInvalida(`Acción desconocida: ${JSON.stringify(desconocida)}`);
    }
  }
}
