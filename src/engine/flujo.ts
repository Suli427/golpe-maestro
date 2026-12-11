// Flujo del duelo: turnos, revisión entre turnos, daño, KO y victoria.
// Estas funciones mutan el borrador que crea aplicarAccion.

import type { TipoEnergia } from '../cards/catalogo';
import type { EstadoEspecial } from '../cards/efectos';
import { REGISTRO } from '../cards/registro';
import { cartaDe, cartasUnidas, duenoDe, enJuego, otro, quitarCartasDeEnergia } from './consultas';
import { LIMITE_TURNOS, MAX_MANO, PUNTOS_VICTORIA, DANO_QUEMADURA, estadoQueAnulaPoder, puntosPorKO } from './reglas';
import { enteroEntre, lanzarMoneda, type EstadoRng } from './rng';
import type { EstadoDuelo, Evento, IdJugador, PokemonEnJuego, Resultado } from './tipos';

// Los eventos no se guardan en el estado: aplicarAccion abre una lista para su borrador
// y la devuelve junto al estado nuevo.
const eventosEnCurso = new WeakMap<EstadoDuelo, Evento[]>();

/** Ejecuta `cambio` sobre el borrador y devuelve los eventos que registra. */
export function capturarEventos(borrador: EstadoDuelo, cambio: () => void): Evento[] {
  const eventos: Evento[] = [];
  eventosEnCurso.set(borrador, eventos);
  try {
    cambio();
  } finally {
    eventosEnCurso.delete(borrador);
  }
  return eventos;
}

export function registrar(estado: EstadoDuelo, evento: Evento): void {
  eventosEnCurso.get(estado)?.push(evento);
}

export function terminar(estado: EstadoDuelo, resultado: Resultado): void {
  estado.fase = 'terminado';
  estado.resultado = resultado;
  estado.pendientesSustituir = [];
  estado.trasSustituir = null;
  estado.cola = [];
  estado.contexto = null;
  estado.decision = null;
  registrar(estado, { tipo: 'fin', resultado });
}

/** Lanza una moneda con el RNG del duelo y la registra. true = cara. */
export function lanzar(estado: EstadoDuelo, jugador: IdJugador, motivo: string): boolean {
  const tirada = lanzarMoneda(estado.rng);
  estado.rng = tirada.rng;
  registrar(estado, { tipo: 'moneda', jugador, cara: tirada.valor, motivo });
  return tirada.valor;
}

// --- Daño y estados ---

/** ¿La protección del Pokémon evita este daño de un ataque rival en el turno actual? */
function proteccionEvitaDano(estado: EstadoDuelo, pokemon: PokemonEnJuego, dano: number): boolean {
  const p = pokemon.efectos.proteccion;
  if (!p || p.turno !== estado.turno) return false;
  return p.tipo === 'dano' || p.tipo === 'todo' || (p.tipo === 'danoHasta30' && dano <= 30);
}

/** ¿La protección del Pokémon evita los efectos (no el daño) de un ataque rival? */
export function proteccionEvitaEfectos(estado: EstadoDuelo, pokemon: PokemonEnJuego): boolean {
  const p = pokemon.efectos.proteccion;
  return p !== null && p.turno === estado.turno && p.tipo === 'todo';
}

/**
 * Pone daño a un Pokémon. El daño de ataques se reduce con Defender, y si viene de un
 * ataque del rival respeta su protección. Devuelve el daño realmente hecho.
 */
export function hacerDano(
  estado: EstadoDuelo,
  pokemon: PokemonEnJuego,
  dano: number,
  origen: 'ataque' | 'propio' | 'banca' | 'veneno' | 'quemadura' | 'poder' | 'estadio',
  opciones: { debilidad?: boolean; desdeRival?: boolean; atacante?: PokemonEnJuego } = {},
): number {
  if (dano <= 0) return 0;
  if (origen === 'ataque' || origen === 'banca' || origen === 'propio') {
    const reduccion = pokemon.temporales
      .filter((t) => t.efecto === 'menosDano')
      .reduce((suma, t) => suma + t.cantidad, 0);
    if (reduccion > 0) {
      registrar(estado, { tipo: 'danoReducido', carta: pokemon.carta, cantidad: Math.min(dano, reduccion) });
      dano = Math.max(0, dano - reduccion);
      if (dano === 0) return 0;
    }
  }
  // Energy Guard: el Pokémon con Energía básica recibe menos daño de los ataques rivales.
  if (opciones.desdeRival && (origen === 'ataque' || origen === 'banca')) {
    const guarda = reduccionPorPoder(estado, pokemon);
    if (guarda > 0) {
      registrar(estado, { tipo: 'danoReducido', carta: pokemon.carta, cantidad: Math.min(dano, guarda) });
      dano = Math.max(0, dano - guarda);
      if (dano === 0) return 0;
    }
  }
  // Double Rainbow Energy: el atacante hace menos daño a los Pokémon rivales.
  if (opciones.desdeRival && opciones.atacante && (origen === 'ataque' || origen === 'banca')) {
    const menos = menosDanoHecho(estado, opciones.atacante);
    if (menos > 0) {
      dano = Math.max(0, dano - menos);
      if (dano === 0) return 0;
    }
  }
  if (opciones.desdeRival && proteccionEvitaDano(estado, pokemon, dano)) {
    registrar(estado, { tipo: 'danoEvitado', carta: pokemon.carta, dano });
    return 0;
  }
  pokemon.dano += dano;
  registrar(estado, { tipo: 'dano', carta: pokemon.carta, dano, debilidad: opciones.debilidad ?? false, origen });
  const atacante = opciones.atacante;
  if (atacante && opciones.desdeRival && atacante !== pokemon) reaccionarAlDano(estado, pokemon, atacante, origen);
  return dano;
}

/** Efectos que se disparan cuando un ataque rival hace daño: Strikes Back y Destiny Bond. */
function reaccionarAlDano(estado: EstadoDuelo, pokemon: PokemonEnJuego, atacante: PokemonEnJuego, origen: string): void {
  const carta = cartaDe(estado, pokemon.carta);
  // Poderes pasivos, con la regla de la época de su tipo (estadoQueAnulaPoder).
  for (const [i, poder] of Object.entries(REGISTRO[carta.id]?.poderes ?? {})) {
    if (poder.tipo !== 'pasivo' || poder.efecto.tipo !== 'contraataque') continue;
    if (estadoQueAnulaPoder(carta.poderes[Number(i)]?.tipo ?? 'Poder Pokémon', pokemon.estados) !== null) continue;
    registrar(estado, { tipo: 'poder', jugador: duenoDe(pokemon.carta), pokemon: pokemon.carta, poder: poder.nombre });
    // Daño del poder: sin Debilidad, y no es daño de ataque (Defender y las protecciones no lo evitan).
    hacerDano(estado, atacante, poder.efecto.cantidad, 'poder');
  }
  // Destiny Bond: si el daño de un ataque lo deja fuera de combate, el atacante también queda KO.
  const destino = pokemon.efectos.destinoCompartido;
  if (origen === 'ataque' && destino?.turno === estado.turno && pokemon.dano >= carta.ps) {
    atacante.dano = Math.max(atacante.dano, cartaDe(estado, atacante.carta).ps);
    registrar(estado, { tipo: 'destinoCompartido', carta: pokemon.carta, atacante: atacante.carta });
  }
}

export function aplicarEstado(
  estado: EstadoDuelo,
  pokemon: PokemonEnJuego,
  especial: EstadoEspecial,
  danoVeneno = 10,
): void {
  switch (especial) {
    case 'envenenado':
      pokemon.estados.veneno = danoVeneno;
      break;
    case 'quemado':
      pokemon.estados.quemado = true;
      break;
    default:
      // Dormido, Paralizado y Confundido se sustituyen entre sí.
      pokemon.estados.rotacion = especial;
  }
  registrar(estado, { tipo: 'estado', carta: pokemon.carta, estado: especial });
}

// --- Turnos ---

export function robar(estado: EstadoDuelo, indice: IdJugador): void {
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

export function iniciarTurno(estado: EstadoDuelo, indice: IdJugador): void {
  const jugador = estado.jugadores[indice];
  estado.fase = 'turno';
  estado.jugadorActual = indice;
  jugador.haRetirado = false;
  jugador.partidarioJugado = false;
  jugador.energiaEspecialJugada = false;
  jugador.estadioJugado = false;
  jugador.poderesUsados = [];
  // Los efectos de ataques que ya caducaron se borran.
  for (const j of estado.jugadores) {
    for (const p of enJuego(j)) {
      if (p.efectos.proteccion && p.efectos.proteccion.turno < estado.turno) p.efectos.proteccion = null;
      if (p.efectos.monedaAlAtacar && p.efectos.monedaAlAtacar.turno < estado.turno) p.efectos.monedaAlAtacar = null;
      if (p.efectos.ataqueBloqueado && p.efectos.ataqueBloqueado.turno < estado.turno) p.efectos.ataqueBloqueado = null;
    }
  }
  registrar(estado, { tipo: 'inicioTurno', turno: estado.turno, jugador: indice });

  // El que empieza no roba ni recibe Energía en su primer turno.
  if (estado.turno === 1) {
    registrar(estado, { tipo: 'sinRobar', jugador: indice, motivo: 'primerTurno' });
    return;
  }

  robar(estado, indice);

  // La Zona de Energía genera la Energía que ya se conocía y tira al azar la siguiente
  // entre los tipos del mazo.
  const energia = jugador.energiaSiguiente;
  jugador.energiaDisponible = energia;
  registrar(estado, { tipo: 'energiaGenerada', jugador: indice, energia });
  const tirada = tirarEnergia(estado.rng, jugador.tiposEnergia);
  estado.rng = tirada.rng;
  jugador.energiaSiguiente = tirada.valor;
}

/** Tipo de Energía al azar entre los de la Zona. */
export function tirarEnergia(rng: EstadoRng, tipos: readonly TipoEnergia[]): { valor: TipoEnergia; rng: EstadoRng } {
  const tirada = enteroEntre(rng, 0, tipos.length - 1);
  const valor = tipos[tirada.valor];
  if (valor === undefined) throw new Error('La Zona de Energía no tiene tipos.');
  return { valor, rng: tirada.rng };
}

/** Pasa al turno del otro jugador, o termina en empate si se llegó al límite. */
export function pasarAlSiguienteTurno(estado: EstadoDuelo): void {
  if (estado.turno >= LIMITE_TURNOS) {
    terminar(estado, { tipo: 'empate', motivo: 'limiteTurnos' });
    return;
  }
  estado.turno += 1;
  iniciarTurno(estado, otro(estado.jugadorActual));
}

/**
 * Revisión entre turnos (Pokémon Checkup) de los dos Activos: Envenenado, Quemado,
 * Dormido y Paralizado. Los KO se comprueban después, con resolverKOs.
 */
function revision(estado: EstadoDuelo): void {
  const termino = estado.jugadorActual;
  registrar(estado, { tipo: 'revision', turno: estado.turno });
  for (const indice of [termino, otro(termino)]) {
    const p = estado.jugadores[indice].activo;
    if (!p) continue;
    if (p.estados.veneno !== null) hacerDano(estado, p, p.estados.veneno, 'veneno');
    if (p.estados.quemado) {
      hacerDano(estado, p, DANO_QUEMADURA, 'quemadura');
      if (lanzar(estado, indice, 'Quemado')) {
        p.estados.quemado = false;
        registrar(estado, { tipo: 'estadoCurado', carta: p.carta, estado: 'quemado' });
      }
    }
    if (p.estados.rotacion === 'dormido' && lanzar(estado, indice, 'Dormido')) {
      p.estados.rotacion = null;
      registrar(estado, { tipo: 'estadoCurado', carta: p.carta, estado: 'dormido' });
    } else if (p.estados.rotacion === 'paralizado' && indice === termino) {
      // Se cura al final del siguiente turno de su dueño.
      p.estados.rotacion = null;
      registrar(estado, { tipo: 'estadoCurado', carta: p.carta, estado: 'paralizado' });
    }
  }
}

/**
 * Retira los Pokémon fuera de combate de los dos jugadores, reparte puntos y
 * comprueba la victoria. Si alguien se queda sin Activo, pasa a sustituirActivo.
 */
export function resolverKOs(
  estado: EstadoDuelo,
  despues: 'finTurno' | 'siguienteTurno' | 'continuarTurno',
): 'terminado' | 'sustituir' | 'sigue' {
  const orden: IdJugador[] = [otro(estado.jugadorActual), estado.jugadorActual];

  for (const indice of orden) {
    const jugador = estado.jugadores[indice];
    for (const p of enJuego(jugador)) {
      const carta = cartaDe(estado, p.carta);
      if (p.dano < carta.ps) continue;
      const rival = otro(indice);
      const puntos = puntosPorKO(carta);
      // Sus cartas van al descarte; la Energía de la Zona desaparece.
      jugador.descarte.push(...p.debajo, p.carta, ...cartasUnidas(p));
      if (jugador.activo === p) jugador.activo = null;
      else jugador.banca = jugador.banca.filter((b) => b !== p);
      estado.jugadores[rival].puntos += puntos;
      registrar(estado, { tipo: 'ko', jugador: indice, carta: p.carta, puntosPara: rival, puntos });
    }
  }

  const sinPokemon = (i: IdJugador) => enJuego(estado.jugadores[i]).length === 0;
  const gana = (i: IdJugador) => estado.jugadores[i].puntos >= PUNTOS_VICTORIA || sinPokemon(otro(i));
  const gana0 = gana(0);
  const gana1 = gana(1);
  if (gana0 && gana1) {
    terminar(estado, { tipo: 'empate', motivo: 'victoriaSimultanea' });
    return 'terminado';
  }
  if (gana0 || gana1) {
    const ganador: IdJugador = gana0 ? 0 : 1;
    const motivo = estado.jugadores[ganador].puntos >= PUNTOS_VICTORIA ? 'puntos' : 'sinPokemon';
    terminar(estado, { tipo: 'victoria', ganador, motivo });
    return 'terminado';
  }

  const pendientes = orden.filter((i) => estado.jugadores[i].activo === null);
  if (pendientes.length > 0) {
    estado.fase = 'sustituirActivo';
    estado.pendientesSustituir = pendientes;
    estado.trasSustituir = despues;
    return 'sustituir';
  }
  return 'sigue';
}

/** Descarta los objetos temporales (PlusPower, Defender) que caducan al final de este turno. */
function descartarTemporales(estado: EstadoDuelo): void {
  for (const jugador of estado.jugadores) {
    for (const p of enJuego(jugador)) {
      for (const t of p.temporales.filter((t) => t.turno <= estado.turno)) {
        jugador.descarte.push(t.carta);
        registrar(estado, { tipo: 'objetoDescartado', carta: t.carta, pokemon: p.carta });
      }
      p.temporales = p.temporales.filter((t) => t.turno > estado.turno);
    }
  }
}

/** Reducción del daño recibido por un Poké-Body pasivo (Energy Guard), con la regla de su tipo de Poder. */
function reduccionPorPoder(estado: EstadoDuelo, pokemon: PokemonEnJuego): number {
  const carta = cartaDe(estado, pokemon.carta);
  let total = 0;
  for (const [i, poder] of Object.entries(REGISTRO[carta.id]?.poderes ?? {})) {
    if (poder.tipo !== 'pasivo' || poder.efecto.tipo !== 'reducirDano') continue;
    if (estadoQueAnulaPoder(carta.poderes[Number(i)]?.tipo ?? 'Poder Pokémon', pokemon.estados) !== null) continue;
    if (poder.efecto.conEnergiaBasica && !pokemon.energias.some((e) => e.carta === null)) continue;
    total += poder.efecto.cantidad;
  }
  return total;
}

/** Reducción del daño que hace un Pokémon por sus Energías especiales (Double Rainbow Energy). */
export function menosDanoHecho(estado: EstadoDuelo, atacante: PokemonEnJuego): number {
  const cartas = new Set(atacante.energias.flatMap((e) => (e.carta === null ? [] : [e.carta])));
  let total = 0;
  for (const carta of cartas) total += REGISTRO[estado.instancias[carta] ?? '']?.energiaEspecial?.menosDanoHecho ?? 0;
  return total;
}

/** Aqua Energy y Magma Energy: se descartan al final del turno de su jugador. */
function descartarEnergiasDeUnTurno(estado: EstadoDuelo, indice: IdJugador): void {
  for (const pokemon of enJuego(estado.jugadores[indice])) {
    const cartas = [...new Set(pokemon.energias.flatMap((e) => (e.carta === null ? [] : [e.carta])))].filter(
      (c) => REGISTRO[estado.instancias[c] ?? '']?.energiaEspecial?.descartarFinTurno,
    );
    if (cartas.length === 0) continue;
    const energias = quitarCartasDeEnergia(estado, pokemon, cartas);
    registrar(estado, { tipo: 'energiaDescartada', carta: pokemon.carta, energias });
  }
}

/** Fin del turno: la Energía no unida se pierde, objetos temporales, revisión, KO y paso al siguiente turno. */
export function finalizarTurno(estado: EstadoDuelo): void {
  const indice = estado.jugadorActual;
  const jugador = estado.jugadores[indice];
  descartarTemporales(estado);
  descartarEnergiasDeUnTurno(estado, indice);
  if (jugador.energiaDisponible !== null) {
    registrar(estado, { tipo: 'energiaPerdida', jugador: indice, energia: jugador.energiaDisponible });
    jugador.energiaDisponible = null;
  }
  revision(estado);
  if (resolverKOs(estado, 'siguienteTurno') === 'sigue') pasarAlSiguienteTurno(estado);
}

/** Después de un ataque: KO y, si no hay que sustituir, fin del turno. */
export function trasAtaque(estado: EstadoDuelo): void {
  if (resolverKOs(estado, 'finTurno') === 'sigue') finalizarTurno(estado);
}
