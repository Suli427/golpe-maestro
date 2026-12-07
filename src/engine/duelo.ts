// Núcleo del motor: creación del duelo y aplicación de acciones.
//
// aplicarAccion(estado, accion) devuelve un estado nuevo y nunca modifica el que recibe.
// Si la acción no es válida, lanza AccionInvalida (o AtaqueNoSoportado).

import type { Carta, CartaPokemon, TipoEnergia } from '../cards/catalogo';
import type { Accion } from './acciones';
import { AccionInvalida, AtaqueNoSoportado } from './errores';
import {
  LIMITE_TURNOS,
  MANO_INICIAL,
  MAX_BANCA,
  MAX_MANO,
  PUNTOS_VICTORIA,
  ataqueSoportado,
  calcularDano,
  danoFijo,
  puedePagar,
  puntosPorKO,
} from './reglas';
import { barajar, crearRng, enteroEntre, lanzarMoneda, type EstadoRng } from './rng';
import type { EstadoDuelo, Evento, IdJugador, Jugador, PokemonEnJuego, Resultado } from './tipos';

export interface ConfigDuelo {
  mazos: [readonly Carta[], readonly Carta[]];
  /** Tipos que genera la Zona de Energía de cada jugador (de 1 a 3, sin Incoloro). */
  tiposEnergia: [readonly TipoEnergia[], readonly TipoEnergia[]];
  semilla: number;
}

// --- Consultas auxiliares (también las usa accionesLegales) ---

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

// --- Creación del duelo ---

function crearJugador(
  indice: IdJugador,
  mazo: readonly Carta[],
  tiposEnergia: readonly TipoEnergia[],
  definiciones: Record<string, CartaPokemon>,
  instancias: Record<string, string>,
  rng: EstadoRng,
): { jugador: Jugador; rng: EstadoRng } {
  if (tiposEnergia.length < 1 || tiposEnergia.length > 3) {
    throw new Error(`Jugador ${indice}: la Zona de Energía necesita de 1 a 3 tipos.`);
  }
  if (tiposEnergia.includes('Incoloro')) {
    throw new Error(`Jugador ${indice}: la Zona de Energía no genera Energía Incolora.`);
  }

  const uids = mazo.map((carta, i) => {
    if (carta.categoria !== 'Pokémon') {
      // Fase 3a: aún no hay Entrenadores ni Energías especiales en el motor.
      throw new Error(`Carta no soportada todavía en el motor: ${carta.nombre} (${carta.id}).`);
    }
    definiciones[carta.id] = carta;
    const uid = `j${indice}-${String(i + 1).padStart(2, '0')}`;
    instancias[uid] = carta.id;
    return uid;
  });

  const basico = (uid: string) => definiciones[instancias[uid] ?? '']?.fase === 'Básico';
  if (!uids.some(basico)) {
    throw new Error(`Jugador ${indice}: el mazo necesita al menos un Pokémon Básico.`);
  }

  // Mano inicial con al menos un Básico: se vuelve a barajar sin penalización hasta que salga.
  let estadoRng = rng;
  let barajado: string[];
  do {
    const tirada = barajar(estadoRng, uids);
    estadoRng = tirada.rng;
    barajado = tirada.valor;
  } while (!barajado.slice(0, MANO_INICIAL).some(basico));

  return {
    rng: estadoRng,
    jugador: {
      mazo: barajado.slice(MANO_INICIAL),
      mano: barajado.slice(0, MANO_INICIAL),
      descarte: [],
      activo: null,
      banca: [],
      tiposEnergia: [...tiposEnergia],
      energiaDisponible: null,
      puntos: 0,
      preparado: false,
      haRetirado: false,
    },
  };
}

/** Crea un duelo: baraja, reparte la mano inicial y decide con una moneda quién empieza. */
export function crearDuelo(config: ConfigDuelo): EstadoDuelo {
  const definiciones: Record<string, CartaPokemon> = {};
  const instancias: Record<string, string> = {};
  let rng = crearRng(config.semilla);

  const j0 = crearJugador(0, config.mazos[0], config.tiposEnergia[0], definiciones, instancias, rng);
  const j1 = crearJugador(1, config.mazos[1], config.tiposEnergia[1], definiciones, instancias, j0.rng);
  const moneda = lanzarMoneda(j1.rng);
  rng = moneda.rng;
  const primerJugador: IdJugador = moneda.valor ? 0 : 1;

  return {
    definiciones,
    instancias,
    jugadores: [j0.jugador, j1.jugador],
    primerJugador,
    jugadorActual: primerJugador,
    turno: 0,
    fase: 'preparacion',
    pendienteSustituir: null,
    resultado: null,
    rng,
    registro: [],
  };
}

// --- Flujo de turnos (mutan el borrador que crea aplicarAccion) ---

function registrar(estado: EstadoDuelo, evento: Evento): void {
  estado.registro.push(evento);
}

function terminar(estado: EstadoDuelo, resultado: Resultado): void {
  estado.fase = 'terminado';
  estado.resultado = resultado;
  estado.pendienteSustituir = null;
  registrar(estado, { tipo: 'fin', resultado });
}

function robar(estado: EstadoDuelo, indice: IdJugador): void {
  const jugador = estado.jugadores[indice];
  const carta = jugador.mazo.shift();
  if (carta === undefined) {
    // Con el mazo vacío no se roba y no se pierde.
    registrar(estado, { tipo: 'sinRobar', jugador: indice, motivo: 'mazoVacio' });
    return;
  }
  if (jugador.mano.length >= MAX_MANO) {
    // Con la mano llena se roba igualmente y la carta va al descarte (como en Pocket).
    jugador.descarte.push(carta);
    registrar(estado, { tipo: 'robarDescartada', jugador: indice, carta });
    return;
  }
  jugador.mano.push(carta);
  registrar(estado, { tipo: 'robar', jugador: indice, carta });
}

function iniciarTurno(estado: EstadoDuelo, indice: IdJugador): void {
  const jugador = estado.jugadores[indice];
  estado.fase = 'turno';
  estado.jugadorActual = indice;
  jugador.haRetirado = false;
  registrar(estado, { tipo: 'inicioTurno', turno: estado.turno, jugador: indice });

  // El que empieza no roba ni recibe Energía en su primer turno.
  if (estado.turno === 1) {
    registrar(estado, { tipo: 'sinRobar', jugador: indice, motivo: 'primerTurno' });
    return;
  }

  robar(estado, indice);

  // La Zona de Energía genera 1 Energía de un tipo al azar entre los del mazo.
  const tirada = enteroEntre(estado.rng, 0, jugador.tiposEnergia.length - 1);
  estado.rng = tirada.rng;
  const energia = jugador.tiposEnergia[tirada.valor];
  if (energia !== undefined) {
    jugador.energiaDisponible = energia;
    registrar(estado, { tipo: 'energiaGenerada', jugador: indice, energia });
  }
}

function finalizarTurno(estado: EstadoDuelo): void {
  const indice = estado.jugadorActual;
  const jugador = estado.jugadores[indice];
  // La Energía no unida se pierde al final del turno.
  if (jugador.energiaDisponible !== null) {
    registrar(estado, { tipo: 'energiaPerdida', jugador: indice, energia: jugador.energiaDisponible });
    jugador.energiaDisponible = null;
  }
  if (estado.turno >= LIMITE_TURNOS) {
    terminar(estado, { tipo: 'empate', motivo: 'limiteTurnos' });
    return;
  }
  estado.turno += 1;
  iniciarTurno(estado, otro(indice));
}

/** El Activo de `indice` queda fuera de combate. */
function fueraDeCombate(estado: EstadoDuelo, indice: IdJugador): void {
  const jugador = estado.jugadores[indice];
  const pokemon = jugador.activo;
  if (!pokemon) return;
  const rival = otro(indice);
  const puntos = puntosPorKO(cartaDe(estado, pokemon.carta));

  // El Pokémon va al descarte; sus Energías venían de la Zona y desaparecen.
  jugador.descarte.push(pokemon.carta);
  jugador.activo = null;
  estado.jugadores[rival].puntos += puntos;
  registrar(estado, { tipo: 'ko', jugador: indice, carta: pokemon.carta, puntosPara: rival, puntos });

  if (estado.jugadores[rival].puntos >= PUNTOS_VICTORIA) {
    terminar(estado, { tipo: 'victoria', ganador: rival, motivo: 'puntos' });
  } else if (jugador.banca.length === 0) {
    terminar(estado, { tipo: 'victoria', ganador: rival, motivo: 'sinPokemon' });
  } else {
    estado.fase = 'sustituirActivo';
    estado.pendienteSustituir = indice;
  }
}

// --- Acciones ---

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

  const nuevo = (carta: string): PokemonEnJuego => ({ carta, energias: [], dano: 0, turnoEnJuego: 0 });
  jugador.mano = jugador.mano.filter((uid) => !elegidas.includes(uid));
  jugador.activo = nuevo(accion.activo);
  jugador.banca = accion.banca.map(nuevo);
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
  destino.energias.push(energia);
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
  jugador.banca.push({ carta: accion.carta, energias: [], dano: 0, turnoEnJuego: estado.turno });
  registrar(estado, { tipo: 'jugarBasico', jugador: accion.jugador, carta: accion.carta });
}

function retirar(estado: EstadoDuelo, accion: Extract<Accion, { tipo: 'retirar' }>): void {
  const jugador = exigirTurnoDe(estado, accion);
  const activo = jugador.activo;
  if (!activo) throw new AccionInvalida('No hay Pokémon Activo.');
  if (jugador.haRetirado) throw new AccionInvalida('Solo se puede retirar una vez por turno.');
  const i = jugador.banca.findIndex((p) => p.carta === accion.nuevoActivo);
  const nuevo = jugador.banca[i];
  if (!nuevo) throw new AccionInvalida(`La carta ${accion.nuevoActivo} no está en tu Banca.`);
  const coste = cartaDe(estado, activo.carta).costeRetirada;
  if (activo.energias.length < coste) {
    throw new AccionInvalida(`Retirar cuesta ${coste} Energías y solo tiene ${activo.energias.length}.`);
  }
  // TODO(interfaz): que el jugador elija qué Energías descarta; de momento, las últimas unidas.
  const descartadas = activo.energias.splice(activo.energias.length - coste, coste);
  jugador.banca[i] = activo;
  jugador.activo = nuevo;
  jugador.haRetirado = true;
  registrar(estado, {
    tipo: 'retirar',
    jugador: accion.jugador,
    anterior: activo.carta,
    nuevo: nuevo.carta,
    descartadas,
  });
}

function atacar(estado: EstadoDuelo, accion: Extract<Accion, { tipo: 'atacar' }>): void {
  const jugador = exigirTurnoDe(estado, accion);
  const activo = jugador.activo;
  if (!activo) throw new AccionInvalida('No hay Pokémon Activo.');
  const atacante = cartaDe(estado, activo.carta);
  const ataque = atacante.ataques[accion.ataque];
  if (!ataque) throw new AccionInvalida(`${atacante.nombre} no tiene ataque ${accion.ataque}.`);
  if (!ataqueSoportado(ataque)) {
    throw new AtaqueNoSoportado(
      `Ataque no soportado todavía: ${ataque.nombre} de ${atacante.nombre} (${atacante.id}).`,
    );
  }
  if (!puedePagar(activo.energias, ataque.coste)) {
    throw new AccionInvalida(`${atacante.nombre} no tiene Energía suficiente para ${ataque.nombre}.`);
  }

  const indiceRival = otro(accion.jugador);
  const objetivo = estado.jugadores[indiceRival].activo;
  if (!objetivo) throw new AccionInvalida('El rival no tiene Pokémon Activo.');
  const defensor = cartaDe(estado, objetivo.carta);
  const { dano, debilidad } = calcularDano(atacante, defensor, danoFijo(ataque));
  objetivo.dano += dano;
  registrar(estado, {
    tipo: 'ataque',
    jugador: accion.jugador,
    atacante: activo.carta,
    ataque: ataque.nombre,
    objetivo: objetivo.carta,
    dano,
    debilidad,
  });

  if (objetivo.dano >= defensor.ps) fueraDeCombate(estado, indiceRival);
  // Atacar termina el turno (si hay que sustituir el Activo, termina tras elegirlo).
  if (estado.fase === 'turno') finalizarTurno(estado);
}

function pasar(estado: EstadoDuelo, accion: Extract<Accion, { tipo: 'pasar' }>): void {
  exigirTurnoDe(estado, accion);
  finalizarTurno(estado);
}

function elegirActivo(estado: EstadoDuelo, accion: Extract<Accion, { tipo: 'elegirActivo' }>): void {
  if (estado.fase !== 'sustituirActivo' || estado.pendienteSustituir !== accion.jugador) {
    throw new AccionInvalida(`El jugador ${accion.jugador} no tiene que elegir un nuevo Activo.`);
  }
  const jugador = estado.jugadores[accion.jugador];
  const i = jugador.banca.findIndex((p) => p.carta === accion.carta);
  const nuevo = jugador.banca[i];
  if (!nuevo) throw new AccionInvalida(`La carta ${accion.carta} no está en tu Banca.`);
  jugador.banca.splice(i, 1);
  jugador.activo = nuevo;
  estado.pendienteSustituir = null;
  estado.fase = 'turno';
  registrar(estado, { tipo: 'nuevoActivo', jugador: accion.jugador, carta: accion.carta });
  finalizarTurno(estado);
}

/** Aplica una acción y devuelve el estado nuevo. No modifica `estado`. */
export function aplicarAccion(estado: EstadoDuelo, accion: Accion): EstadoDuelo {
  if (estado.fase === 'terminado') throw new AccionInvalida('El duelo ha terminado.');
  const borrador = structuredClone(estado);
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
    default: {
      const desconocida: never = accion;
      throw new AccionInvalida(`Acción desconocida: ${JSON.stringify(desconocida)}`);
    }
  }
  return borrador;
}
