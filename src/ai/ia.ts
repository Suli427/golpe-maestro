// IA rival heurística. Solo usa la vista del jugador y sus acciones legales.
//
// Puntúa cada acción legal y elige la mejor. Primero hace las acciones de preparación que
// valen la pena (evolucionar, unir Energía, jugar Entrenadores...) y, cuando ya no queda
// ninguna útil, ataca con el mejor ataque o pasa. Los empates se resuelven por la forma
// canónica de la acción, así que con la misma vista siempre elige lo mismo.

import type { Carta, TipoEnergia } from '../cards/catalogo';
import type { Accion } from '../engine/acciones';
import { claveAccion } from '../engine/controlador';
import { costeRetiradaCon, esEstadio, estadioAfecta, idEstadioVisible } from '../cards/estadios';
import { REGISTRO, requisitoDeEquipo } from '../cards/registro';
import { MAX_MANO, type UnidadEnergia } from '../engine/reglas';
import type { Decision, IdJugador, OpcionDecision, PokemonEnJuego } from '../engine/tipos';
import { esDecisionPropia, type VistaJugador } from '../engine/vista';
import {
  amenaza,
  cartaPokemon,
  danoEsperado,
  danoMaximo,
  danoPropioEsperado,
  pagable,
  potencial,
  restante,
  rivalDe,
  tiposDe,
} from './estimacion';
import type { PesosIA } from './pesos';

/** Memoria de la IA entre acciones: los usos de poderes repetibles de este turno. */
export interface MemoriaIA {
  turno: number;
  usosPoder: Record<string, number>;
}

export const MEMORIA_INICIAL: MemoriaIA = { turno: -1, usosPoder: {} };

/** Acciones que terminan el turno: se dejan para cuando no queda nada útil que hacer. */
const FINALES: ReadonlySet<Accion['tipo']> = new Set(['atacar', 'pasar']);

/** Poderes sin límite de usos por turno: la IA los limita con su memoria. */
const PODERES_REPETIBLES: ReadonlySet<string> = new Set(['Damage Swap', 'Energy Trans']);

interface Contexto {
  vista: VistaJugador;
  pesos: PesosIA;
  memoria: MemoriaIA;
  yo: IdJugador;
  rival: IdJugador;
}

// --- Utilidades sobre la vista ---

function carta(ctx: Contexto, uid: string): Carta | null {
  return ctx.vista.definiciones[ctx.vista.cartas[uid] ?? ''] ?? null;
}

/**
 * Lo que un Estadio favorece a la IA: +1 por cada Pokémon rival en juego al que perjudica y −1
 * por cada uno propio (Team Aqua Hideout encarece la retirada; Team Magma Hideout pone daño).
 */
function valorEstadio(ctx: Contexto, id: string | null): number {
  if (!id) return 0;
  const cuenta = (lista: PokemonEnJuego[]) =>
    lista.filter((p) => {
      const c = carta(ctx, p.carta);
      return c !== null && estadioAfecta(id, c);
    }).length;
  const j = ctx.vista.jugadores[ctx.rival];
  return cuenta([...(j.activo ? [j.activo] : []), ...j.banca]) - cuenta(propios(ctx));
}

function propios(ctx: Contexto): PokemonEnJuego[] {
  const j = ctx.vista.jugadores[ctx.yo];
  return [...(j.activo ? [j.activo] : []), ...j.banca];
}

/**
 * ¿Queda en tu mazo una evolución Dark que puedas usar pronto (su Pokémon previo está en juego o
 * en tu mano) y que no tengas ya en la mano? Usa `mazoPropio`, que no revela el orden.
 */
function hayEvolucionDarkUtil(ctx: Contexto): boolean {
  const { vista } = ctx;
  const nombre = (id: string | undefined) => (id ? vista.definiciones[id]?.nombre : undefined);
  const enMano = new Set(vista.mano.map((uid) => nombre(vista.cartas[uid])));
  const previos = new Set([...propios(ctx).map((p) => nombre(vista.cartas[p.carta])), ...enMano]);
  return vista.mazoPropio.some((id) => {
    const c = vista.definiciones[id];
    return (
      c?.categoria === 'Pokémon' && c.fase !== 'Básico' && c.nombre.startsWith('Dark ') && c.evolucionaDe !== null && previos.has(c.evolucionaDe) && !enMano.has(c.nombre)
    );
  });
}

function buscar(ctx: Contexto, uid: string): PokemonEnJuego | null {
  for (const j of ctx.vista.jugadores) {
    for (const p of [j.activo, ...j.banca]) if (p?.carta === uid) return p;
  }
  return null;
}

/** Energía especial: unidades que aporta, si se descarta al final del turno y a qué Pokémon se puede unir. */
function energiaEspecial(ctx: Contexto, id: string): { unidades: UnidadEnergia[]; deUnTurno: boolean; admite: (p: PokemonEnJuego) => boolean } {
  const def = REGISTRO[id]?.energiaEspecial;
  const unidades = (def?.aporta ?? ['Incoloro']).map((t): UnidadEnergia => def?.comodin ?? t);
  const soloEn = def?.soloEn;
  const admite = (p: PokemonEnJuego): boolean => {
    const c = cartaPokemon(ctx.vista, p.carta);
    if (!c || soloEn === undefined) return c !== null;
    if (soloEn === 'evolucionadoNoEx') return p.debajo.length > 0 && !c.esEx;
    if (typeof soloEn === 'object' && 'nombreContiene' in soloEn) return c.nombre.includes(soloEn.nombreContiene);
    return true;
  };
  return { unidades, deUnTurno: def?.descartarFinTurno === true, admite };
}

/** Energía que solo dura el turno (Aqua Energy): vale si deja atacar ya al Activo con un ataque mejor. */
function valorEnergiaDeUnTurno(ctx: Contexto, p: PokemonEnJuego, unidades: readonly UnidadEnergia[]): number {
  if (!esActivo(ctx, p.carta)) return -1;
  const c = cartaPokemon(ctx.vista, p.carta);
  if (!c) return -1;
  // Power Saver: sin bastantes Pokémon del equipo en juego no podrá atacar igualmente.
  const equipo = requisitoDeEquipo(c);
  if (equipo) {
    const enJuego = ctx.vista.jugadores.flatMap((j) => [j.activo, ...j.banca]).filter((q) => q !== null);
    if (enJuego.filter((q) => cartaPokemon(ctx.vista, q.carta)?.nombre.includes(equipo.nombre)).length < equipo.minimo) return -1;
  }
  const yo = ctx.vista.jugadores[ctx.yo];
  const antes = [...tiposDe(p, ctx.vista.turno), ...(yo.energiaDisponible ? [yo.energiaDisponible] : [])];
  const despues = [...antes, ...unidades];
  const objetivo = ctx.vista.jugadores[ctx.rival].activo;
  const mejor = (energias: readonly UnidadEnergia[]) =>
    Math.max(0, ...c.ataques.map((_, i) => (pagable(c, i, energias) ? danoEsperado(ctx.vista, p, i, objetivo) : 0)));
  const mejora = mejor(despues) - mejor(antes);
  return mejora > 0 ? 3 + mejora / 10 : -1;
}

function esActivo(ctx: Contexto, uid: string): boolean {
  return ctx.vista.jugadores.some((j) => j.activo?.carta === uid);
}

/** ¿El Activo propio va a caer en el próximo turno rival? */
function activoEnPeligro(ctx: Contexto): boolean {
  const activo = ctx.vista.jugadores[ctx.yo].activo;
  return activo !== null && amenaza(ctx.vista, activo) >= restante(ctx.vista, activo);
}

/** Valor de un Pokémon como Activo: aguante y capacidad de atacar. */
function valorComoActivo(ctx: Contexto, p: PokemonEnJuego): number {
  const vida = restante(ctx.vista, p);
  const cae = amenaza(ctx.vista, p) >= vida ? 15 * ctx.pesos.prudencia : 0;
  return vida / 10 + potencial(ctx.vista, p) / 5 - cae;
}

/** Mayor daño esperado del Activo propio este turno (con los ataques que puede pagar). */
function mejorAtaque(ctx: Contexto, objetivo: PokemonEnJuego | null, extra = 0): number {
  const activo = ctx.vista.jugadores[ctx.yo].activo;
  const c = activo ? cartaPokemon(ctx.vista, activo.carta) : null;
  if (!activo || !c || activo.estados.rotacion === 'dormido' || activo.estados.rotacion === 'paralizado') return 0;
  let mejor = 0;
  c.ataques.forEach((_, i) => {
    if (pagable(c, i, tiposDe(activo, ctx.vista.turno))) mejor = Math.max(mejor, danoEsperado(ctx.vista, activo, i, objetivo) + extra);
  });
  return mejor;
}

/** Cuánto mejora el potencial de un Pokémon al unirle estas Energías. */
function ganancia(ctx: Contexto, p: PokemonEnJuego, nuevas: readonly UnidadEnergia[]): number {
  const antes = tiposDe(p, ctx.vista.turno);
  return potencial(ctx.vista, p, [...antes, ...nuevas]) - potencial(ctx.vista, p, antes);
}

/** Puntuación de unir Energía a un Pokémon propio. */
function valorEnergia(ctx: Contexto, p: PokemonEnJuego, nuevas: readonly UnidadEnergia[]): number {
  const activo = esActivo(ctx, p.carta);
  const c = cartaPokemon(ctx.vista, p.carta);
  // Energía para poder retirarse, por si hace falta.
  const retirada = activo && c && p.energias.length < costeRetiradaCon(c, idEstadioVisible(ctx.vista)) ? 1 : 0;
  const peso = activo ? ctx.pesos.energiaActivo : ctx.pesos.energiaBanca;
  return peso * (ganancia(ctx, p, nuevas) / 10) + retirada + (activo ? 1 : 0.5);
}

/** Valor de una carta en la mano, el mazo o el descarte (para buscarla o descartarla). */
function valorCarta(ctx: Contexto, id: string | null): number {
  const c = id ? ctx.vista.definiciones[id] : undefined;
  if (!c) return 0;
  if (c.categoria === 'Energía') return 4;
  if (c.categoria === 'Entrenador') return 3;
  const enJuego = propios(ctx).map((p) => cartaPokemon(ctx.vista, p.carta)?.nombre);
  if (c.fase === 'Básico') return ctx.vista.jugadores[ctx.yo].banca.length < 3 ? 5 + c.ps / 30 : 2;
  return c.evolucionaDe !== null && enJuego.includes(c.evolucionaDe) ? 8 : 2;
}

// --- Puntuación de las acciones ---

function puntuarEntrenador(ctx: Contexto, uid: string): number {
  const c = carta(ctx, uid);
  if (!c) return -1;
  const { vista, pesos } = ctx;
  const yo = vista.jugadores[ctx.yo];
  const rival = vista.jugadores[ctx.rival];
  const otrasEnMano = vista.mano.length - 1;
  const activo = yo.activo;
  const enPeligro = activoEnPeligro(ctx);

  if (c.categoria === 'Energía') {
    // Energía especial: al mejor Pokémon propio que la admita.
    const { unidades, deUnTurno, admite } = energiaEspecial(ctx, c.id);
    const valores = propios(ctx)
      .filter(admite)
      .map((p) => (deUnTurno ? valorEnergiaDeUnTurno(ctx, p, unidades) : valorEnergia(ctx, p, unidades)));
    return valores.length === 0 ? -1 : Math.max(...valores) - 0.5;
  }

  if (esEstadio(c.id)) {
    // Solo si favorece más que el Estadio que hay (que se descartaría).
    const mejora = valorEstadio(ctx, c.id) - valorEstadio(ctx, idEstadioVisible(vista));
    return mejora > 0 ? 1 + mejora : -1;
  }

  let valor: number;
  switch (c.nombre) {
    case 'Bill':
      valor = yo.cartasEnMazo > 0 ? 8 : -1;
      break;
    case 'Professor Oak':
      valor = 9 - 2 * otrasEnMano;
      break;
    case 'Impostor Professor Oak':
      valor = rival.cartasEnMano - 4;
      break;
    case 'Computer Search':
      valor = otrasEnMano >= 4 ? 2 : -1;
      break;
    case 'Item Finder':
      valor = otrasEnMano >= 4 ? 1 : -1;
      break;
    case 'Pokémon Breeder':
      valor = 18;
      break;
    case 'Pokémon Trader':
    case 'Maintenance':
    case 'Pokédex':
      valor = 1;
      break;
    case 'Revive':
      valor = yo.banca.length === 0 ? 10 : 4;
      break;
    case 'Potion':
    case 'Super Potion': {
      const cura = c.nombre === 'Potion' ? 20 : 40;
      const herido = propios(ctx).some((p) => p.dano >= cura);
      valor = herido ? 3 + (activo && activo.dano >= cura && enPeligro ? 4 : 0) : -1;
      break;
    }
    case 'Full Heal':
      valor = activo?.estados.rotacion ? 7 : 4;
      break;
    case 'Defender':
      valor = activo && enPeligro && amenaza(vista, activo) - 20 < restante(vista, activo) ? 8 : -1;
      break;
    case 'PlusPower': {
      const defensor = rival.activo;
      if (!defensor) {
        valor = -1;
        break;
      }
      const vida = restante(vista, defensor);
      valor = mejorAtaque(ctx, defensor) < vida && mejorAtaque(ctx, defensor, 10) >= vida ? 9 : -1;
      break;
    }
    case 'Energy Removal':
    case 'Super Energy Removal': {
      const cargado = rival.activo && rival.activo.energias.length > 0;
      valor = cargado ? (c.nombre === 'Energy Removal' ? 7 : rival.activo!.energias.length >= 2 ? 6 : -1) : 2;
      break;
    }
    case 'Gust of Wind': {
      const posible = rival.banca.some((p) => mejorAtaque(ctx, p) >= restante(vista, p));
      valor = posible ? 12 : -1;
      break;
    }
    case 'Switch':
      valor = enPeligro && yo.banca.some((p) => valorComoActivo(ctx, p) > (activo ? valorComoActivo(ctx, activo) : 0)) ? pesos.retirada : -1;
      break;
    case 'Scoop Up':
      valor = enPeligro && activo && activo.debajo.length === 0 && yo.banca.length > 0 ? 3 : -5;
      break;
    // --- Team Rocket ---
    case "The Boss's Way":
      // Gasta el Partidario del turno: solo si encuentra algo que se pueda usar pronto.
      valor = hayEvolucionDarkUtil(ctx) ? 7 : -1;
      break;
    case "Imposter Oak's Revenge": {
      // Gasta el Partidario y una carta de la mano, y el rival se queda con 4 nuevas: solo
      // compensa con su mano muy llena, descontando lo que vale la carta que descartas (la de
      // menos valor; un Entrenador resta 1,5 y un Básico que te hace falta, 3).
      const descarte = Math.min(...vista.mano.filter((x) => x !== uid).map((x) => valorCarta(ctx, vista.cartas[x] ?? null))) / 2;
      valor = rival.cartasEnMano >= 7 ? rival.cartasEnMano - 4 - descarte : -1;
      break;
    }
    case 'Nightly Garbage Run':
      valor = yo.cartasEnMazo < 6 ? 3 : 1;
      break;
    case 'Sleep!': {
      const defensor = rival.activo;
      valor = defensor && defensor.estados.rotacion === null && amenaza(vista, defensor) > 0 ? 3 : -1;
      break;
    }
    case 'Lass':
    case 'Pokémon Center':
    case 'Pokémon Flute':
    case 'Devolution Spray':
      valor = -3;
      break;
    default:
      valor = 1;
  }
  return valor * pesos.entrenador;
}

/** ¿El Activo propio puede pagar algún ataque este turno, contando la Energía de la Zona? */
function puedeAtacarEsteTurno(ctx: Contexto): boolean {
  const yo = ctx.vista.jugadores[ctx.yo];
  const activo = yo.activo;
  const c = activo ? cartaPokemon(ctx.vista, activo.carta) : null;
  if (!activo || !c || activo.estados.rotacion === 'dormido' || activo.estados.rotacion === 'paralizado') return false;
  const tipos = [...tiposDe(activo, ctx.vista.turno), ...(yo.energiaDisponible ? [yo.energiaDisponible] : [])];
  return c.ataques.some((_, i) => pagable(c, i, tipos));
}

function puntuarPoder(ctx: Contexto, pokemon: string, poder: number): number {
  const c = cartaPokemon(ctx.vista, pokemon);
  const nombre = c?.poderes[poder]?.nombre ?? '';
  if (PODERES_REPETIBLES.has(nombre) && (ctx.memoria.usosPoder[`${pokemon}:${poder}`] ?? 0) >= ctx.pesos.usosPoderRepetible) {
    return -1;
  }
  const activo = ctx.vista.jugadores[ctx.yo].activo;
  switch (nombre) {
    case 'Rain Dance':
      return 2 + Math.max(0, ...propios(ctx).map((p) => (cartaPokemon(ctx.vista, p.carta)?.tipos.includes('Agua') ? ganancia(ctx, p, ['Agua']) / 5 : 0)));
    case 'Energy Burn': {
      // Útil si así puede pagar un ataque que con sus tipos reales no paga.
      const p = buscar(ctx, pokemon);
      if (!c || !p || activo?.carta !== pokemon) return -1;
      const reales = tiposDe(p, ctx.vista.turno);
      const fuego = reales.map((): TipoEnergia => 'Fuego');
      return c.ataques.some((_, i) => !pagable(c, i, reales) && pagable(c, i, fuego)) ? 8 : -1;
    }
    case 'Energy Trans': {
      if (!activo) return -1;
      const ac = cartaPokemon(ctx.vista, activo.carta);
      const necesita = ac?.ataques.some((a, i) => !pagable(ac, i, tiposDe(activo, ctx.vista.turno)) && (a.coste.includes('Planta') || a.coste.includes('Incoloro')));
      const hayPlanta = ctx.vista.jugadores[ctx.yo].banca.some((p) => p.energias.some((e) => e.tipo === 'Planta'));
      return necesita && hayPlanta ? 6 : -1;
    }
    case 'Pollen Stench':
    case 'Long-Distance Hypnosis':
      // Con cruz el estado se lo lleva el Activo propio: solo si este turno no va a atacar.
      return activo && ctx.vista.jugadores[ctx.rival].activo?.estados.rotacion === null && !puedeAtacarEsteTurno(ctx) ? 3 : -1;
    case 'Matter Exchange':
      // Cambia la carta menos útil de la mano por una del mazo.
      return ctx.vista.jugadores[ctx.yo].cartasEnMazo > 0 && ctx.vista.mano.some((uid) => valorCarta(ctx, uid) <= 2) ? 2 : -1;
    case 'Evolutionary Light':
      return ctx.vista.jugadores[ctx.yo].cartasEnMazo > 0 ? 6 : -1;
    case 'Gather Fire': {
      // Útil si Charmander es el Activo y la Energía Fuego le deja atacar.
      const p = buscar(ctx, pokemon);
      if (!c || !p || activo?.carta !== pokemon) return -1;
      const reales = tiposDe(p, ctx.vista.turno);
      return c.ataques.some((_, i) => !pagable(c, i, reales) && pagable(c, i, [...reales, 'Fuego'])) ? 6 : -1;
    }
    case 'Overheat': {
      // 1 Energía a cambio de 2 contadores: solo si le falta Energía para algún ataque y aguanta bien el daño.
      const p = buscar(ctx, pokemon);
      if (!c || !p || c.ps - p.dano <= 40) return -1;
      const reales = tiposDe(p, ctx.vista.turno);
      return c.ataques.some((_, i) => !pagable(c, i, reales)) ? 4 : -1;
    }
    case 'Drive Off': {
      // Aparta al Activo rival si amenaza con dejar fuera de combate al propio (el rival elige el sustituto).
      const rivalActivo = ctx.vista.jugadores[ctx.rival].activo;
      if (!activo || !rivalActivo) return -1;
      return amenaza(ctx.vista, activo) >= restante(ctx.vista, activo) ? 4 : -1;
    }
    case 'Call for Help':
      // Busca un Pokémon del Team Magma: solo si queda alguno en el mazo.
      return ctx.vista.mazoPropio.some((id) => ctx.vista.definiciones[id]?.categoria === 'Pokémon' && ctx.vista.definiciones[id]?.nombre.includes('Team Magma'))
        ? 5
        : -1;
    case 'Power Shift':
    case 'Magma Switch': {
      // Mueve Energía al Activo si le falta para atacar y otro Pokémon del equipo tiene Energía.
      if (!activo) return -1;
      const ac = cartaPokemon(ctx.vista, activo.carta);
      const equipo = nombre === 'Power Shift' ? 'Team Aqua' : 'Team Magma';
      const leFalta = ac?.ataques.some((_, i) => !pagable(ac, i, tiposDe(activo, ctx.vista.turno)));
      const hayEnergia = ctx.vista.jugadores[ctx.yo].banca.some((p) => p.energias.length > 0 && cartaPokemon(ctx.vista, p.carta)?.nombre.includes(equipo));
      return leFalta && hayEnergia ? 5 : -1;
    }
    default:
      // Damage Swap, Buzzap y los que no conoce: no los usa.
      return -1;
  }
}

function puntuarRetirada(ctx: Contexto, nuevo: string): number {
  const activo = ctx.vista.jugadores[ctx.yo].activo;
  const candidato = buscar(ctx, nuevo);
  if (!activo || !candidato) return -1;
  const cartaActivo = cartaPokemon(ctx.vista, activo.carta);
  const coste = cartaActivo ? costeRetiradaCon(cartaActivo, idEstadioVisible(ctx.vista)) : 0;
  const mejora = valorComoActivo(ctx, candidato) - valorComoActivo(ctx, activo);
  if (mejora <= 0) return -1;
  // Se retira si va a caer, o si no puede hacer nada y hay alguien listo en la Banca.
  const inutil = danoMaximo(ctx.vista, activo) < 10 || (potencial(ctx.vista, activo) < 10 && mejorAtaque(ctx, ctx.vista.jugadores[ctx.rival].activo) === 0);
  if (!activoEnPeligro(ctx) && !inutil) return -1;
  return ctx.pesos.retirada * (inutil && !activoEnPeligro(ctx) ? 0.5 : 1) + mejora / 5 - 2 * coste * ctx.pesos.prudencia;
}

function puntuarAtaque(ctx: Contexto, indice: number): number {
  const { vista, pesos } = ctx;
  const activo = vista.jugadores[ctx.yo].activo;
  const defensor = vista.jugadores[ctx.rival].activo;
  const c = activo ? cartaPokemon(vista, activo.carta) : null;
  if (!activo || !c) return 0;
  const dano = danoEsperado(vista, activo, indice, defensor);
  const ko = defensor !== null && dano >= restante(vista, defensor);
  let valor = ko ? pesos.ko + dano : 1 + pesos.dano * dano;
  // Efectos sin daño (estados, protecciones...) valen algo.
  if (c.ataques[indice]?.texto) valor += 3;
  // Penaliza dejarse KO a sí mismo y descartar Energías si no deja KO.
  if (danoPropioEsperado(c, indice) >= restante(vista, activo)) valor -= pesos.ko * pesos.prudencia;
  const ataque = c.ataques[indice];
  if (!ko && ataque?.texto?.includes('Discard')) valor -= 5 * pesos.prudencia;
  return valor;
}

function puntuarColocacion(ctx: Contexto, activo: string, banca: readonly string[]): number {
  const valor = (uid: string) => {
    const c = cartaPokemon(ctx.vista, uid);
    if (!c) return 0;
    const ataques = c.ataques.map((a) => (Number.parseInt(a.dano ?? '0', 10) || 10) / (1 + a.coste.length));
    return c.ps / 10 + Math.max(0, ...ataques) / 5 - c.costeRetirada;
  };
  return valor(activo) * 2 + banca.length * ctx.pesos.basicoBanca;
}

function puntuar(ctx: Contexto, accion: Accion): number {
  const { vista, pesos } = ctx;
  switch (accion.tipo) {
    case 'colocarInicial':
      return puntuarColocacion(ctx, accion.activo, accion.banca);
    case 'unirEnergia': {
      const energia = vista.jugadores[ctx.yo].energiaDisponible;
      const p = buscar(ctx, accion.destino);
      return energia && p ? valorEnergia(ctx, p, [energia]) : 0;
    }
    case 'jugarBasico':
      return pesos.basicoBanca * (vista.jugadores[ctx.yo].banca.length === 0 ? 2 : 1);
    case 'evolucionar': {
      const nueva = cartaPokemon(vista, accion.carta);
      const vieja = buscar(ctx, accion.objetivo);
      const antes = vieja ? cartaPokemon(vista, vieja.carta) : null;
      return pesos.evolucion + ((nueva?.ps ?? 0) - (antes?.ps ?? 0)) / 10 + (esActivo(ctx, accion.objetivo) ? 2 : 0);
    }
    case 'retirar':
      return puntuarRetirada(ctx, accion.nuevoActivo);
    case 'atacar':
      return puntuarAtaque(ctx, accion.ataque);
    case 'pasar':
      return 0;
    case 'elegirActivo': {
      const p = buscar(ctx, accion.carta);
      return p ? valorComoActivo(ctx, p) : 0;
    }
    case 'jugarCarta':
      return puntuarEntrenador(ctx, accion.carta);
    case 'usarPoder':
      return puntuarPoder(ctx, accion.pokemon, accion.poder);
    case 'decidir':
      return 0;
  }
}

// --- Decisiones ---

/** Puntuación de una opción para quien decide: mayor es mejor. */
function puntuarOpcion(ctx: Contexto, decision: Decision, opcion: OpcionDecision): number {
  const { vista } = ctx;
  const fuente = decision.fuente.nombre;
  switch (opcion.tipo) {
    case 'pokemon': {
      const p = buscar(ctx, opcion.id);
      if (!p) return 0;
      const vida = restante(vista, p);
      // Magnetic Lines: la Energía va al Pokémon rival que menos la aprovecha.
      if (opcion.dueno !== ctx.yo && fuente === 'Magnetic Lines') return -potencial(vista, p) / 10;
      // Daño al Pokémon elegido (Linear Attack): el que quede fuera de combate y, si no, el más cargado.
      const danoElegido = /recibe (\d+) de daño/.exec(decision.motivo);
      if (opcion.dueno !== ctx.yo && danoElegido) {
        const dano = Number(danoElegido[1]);
        return (dano >= vida ? 30 + (cartaPokemon(vista, p.carta)?.esEx ? 10 : 0) : 0) + p.energias.length * 2 - vida / 20;
      }
      if (opcion.dueno !== ctx.yo) {
        // Pokémon rival: el más fácil de dejar KO (Gust of Wind) o el más cargado de Energía.
        return -vida / 10 + p.energias.length * 2 + (mejorAtaque(ctx, p) >= vida ? 20 : 0);
      }
      // Pokémon propio que pierde algo: el que menos importa.
      if (
        ((fuente === 'Energy Trans' || fuente === 'Power Shift' || fuente === 'Magma Switch') && decision.clave === 'origen') ||
        (fuente === 'Super Energy Removal' && decision.clave === 'propio') ||
        fuente === 'Devolution Spray'
      ) {
        return (esActivo(ctx, p.carta) ? -10 : 0) - potencial(vista, p) / 10;
      }
      // Teleport Blast: cambiarse solo si el de la Banca es mejor Activo que el atacante.
      if (fuente === 'Teleport Blast') {
        const activo = vista.jugadores[ctx.yo].activo;
        return valorComoActivo(ctx, p) - (activo ? valorComoActivo(ctx, activo) : 0);
      }
      if (fuente === 'Scoop Up') return esActivo(ctx, p.carta) ? 10 : -vida / 10;
      // Curaciones: el más dañado.
      if (decision.motivo.includes('curar')) return p.dano / 10 + (esActivo(ctx, p.carta) ? 2 : 0);
      // Energía que se une (Energía especial, Rain Dance, Energy Trans, Buzzap...).
      if (fuente === 'Rain Dance') return valorEnergia(ctx, p, ['Agua']);
      const especial = Object.values(vista.definiciones).find((d) => d.nombre === fuente && d.categoria === 'Energía');
      if (especial) {
        const { unidades, deUnTurno } = energiaEspecial(ctx, especial.id);
        return deUnTurno ? valorEnergiaDeUnTurno(ctx, p, unidades) : valorEnergia(ctx, p, unidades);
      }
      if (fuente === 'Energy Trans') return valorEnergia(ctx, p, ['Planta']);
      if (fuente === 'Power Shift' || fuente === 'Magma Switch') return valorEnergia(ctx, p, ['Incoloro']);
      if (fuente === 'Buzzap' || fuente === 'Defender') return esActivo(ctx, p.carta) ? 10 : potencial(vista, p) / 10;
      // Nuevo Activo propio (Whirlwind rival, Switch...): el mejor para ese puesto.
      return valorComoActivo(ctx, p);
    }
    case 'energia': {
      const dueno = propios(ctx).some((p) => p.carta === opcion.pokemon);
      // Más valiosa: la especial y la de tipos que pide su Pokémon.
      const p = buscar(ctx, opcion.pokemon);
      const c = p ? cartaPokemon(vista, p.carta) : null;
      const pedida = c?.ataques.some((a) => opcion.tipos.some((t) => a.coste.includes(t))) ? 2 : 0;
      const valor = opcion.tipos.length * 3 + pedida;
      return dueno ? -valor : valor;
    }
    case 'carta':
      // Knock Over: descartar el Estadio solo si perjudica más a la IA que al rival.
      if (decision.que === 'estadio') return -valorEstadio(ctx, opcion.carta);
      // Descartar o devolver de la mano: la menos valiosa. Buscar o recuperar: la más valiosa.
      return decision.que === 'mano' ? -valorCarta(ctx, opcion.carta) : valorCarta(ctx, opcion.carta);
    case 'ataque': {
      const atacante = buscar(ctx, opcion.pokemon);
      if (!atacante) return 0;
      // Metronome (copiar) o Amnesia (bloquear): el ataque que más daño hace.
      const objetivo = vista.jugadores[ctx.yo].activo;
      return danoEsperado(vista, atacante, opcion.indice, objetivo === atacante ? vista.jugadores[ctx.rival].activo : objetivo);
    }
    case 'tipoEnergia': {
      // El tipo que más piden los ataques de los Pokémon propios.
      return propios(ctx).reduce((s, p) => {
        const c = cartaPokemon(vista, p.carta);
        return s + (c?.ataques.reduce((n, a) => n + a.coste.filter((t) => t === opcion.energia).length, 0) ?? 0);
      }, 0);
    }
    case 'cantidad': {
      // Robar hasta N (Third Eye): tantas como quepan en la mano; las que pasarían del
      // límite de 10 irían al descarte, así que restan.
      const hueco = Math.max(0, MAX_MANO - vista.jugadores[ctx.yo].cartasEnMano);
      const utiles = Math.min(opcion.valor, hueco);
      return utiles * 2 - (opcion.valor - utiles) * 3;
    }
  }
}

function puntuarDecision(ctx: Contexto, decision: Decision, eleccion: readonly string[]): number {
  const porId = new Map(decision.opciones.map((o) => [o.id, o]));
  return eleccion.reduce((s, id) => {
    const opcion = porId.get(id);
    return s + (opcion ? puntuarOpcion(ctx, decision, opcion) : 0);
  }, 0);
}

// --- Elección ---

/** La de mayor puntuación; en un empate, la de menor forma canónica (determinista). */
function mejor(acciones: readonly Accion[], puntuacion: (a: Accion) => number): { accion: Accion; puntos: number } | null {
  let elegida: { accion: Accion; puntos: number; clave: string } | null = null;
  for (const accion of acciones) {
    const puntos = puntuacion(accion);
    const clave = claveAccion(accion);
    if (!elegida || puntos > elegida.puntos || (puntos === elegida.puntos && clave < elegida.clave)) {
      elegida = { accion, puntos, clave };
    }
  }
  return elegida;
}

/**
 * Elige una de las acciones legales a partir de la vista. Devuelve también la memoria
 * actualizada, que hay que pasar en la siguiente llamada.
 */
export function elegirAccion(
  vista: VistaJugador,
  legales: readonly Accion[],
  pesos: PesosIA,
  memoriaAnterior: MemoriaIA = MEMORIA_INICIAL,
): { accion: Accion; memoria: MemoriaIA } {
  if (legales.length === 0) throw new Error('La IA no tiene acciones legales.');
  const memoria: MemoriaIA = memoriaAnterior.turno === vista.turno ? memoriaAnterior : { turno: vista.turno, usosPoder: {} };
  const ctx: Contexto = { vista, pesos, memoria, yo: vista.jugador, rival: rivalDe(vista) };

  let accion: Accion;
  const decision = vista.decision;
  if (vista.fase === 'decision' && esDecisionPropia(decision)) {
    accion = mejor(legales, (a) => (a.tipo === 'decidir' ? puntuarDecision(ctx, decision, a.eleccion) : -Infinity))!.accion;
  } else {
    // Primero lo que prepara el ataque; después atacar o pasar.
    const preparacion = mejor(
      legales.filter((a) => !FINALES.has(a.tipo)),
      (a) => puntuar(ctx, a),
    );
    if (preparacion && (preparacion.puntos > 0 || !legales.some((a) => FINALES.has(a.tipo)))) {
      accion = preparacion.accion;
    } else {
      accion = mejor(
        legales.filter((a) => FINALES.has(a.tipo)),
        (a) => puntuar(ctx, a),
      )!.accion;
    }
  }

  if (accion.tipo === 'usarPoder') {
    const clave = `${accion.pokemon}:${accion.poder}`;
    return { accion, memoria: { turno: memoria.turno, usosPoder: { ...memoria.usosPoder, [clave]: (memoria.usosPoder[clave] ?? 0) + 1 } } };
  }
  return { accion, memoria };
}
