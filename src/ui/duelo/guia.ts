// Guía del turno (fase 7b): qué puede hacer ahora el humano, los pasos del turno y por qué
// un ataque no está disponible. Funciones puras: solo usan la vista del humano y sus
// acciones legales, nunca el estado completo del motor.

import type { CartaPokemon, TipoEnergia } from '../../cards/catalogo';
import { definicionAtaque, requisitoDeEquipo } from '../../cards/registro';
import { puedePagar, type Accion, type PokemonEnJuego, type VistaJugador } from '../../engine';
import { cartaDeCatalogo, textoDe } from '../catalogo';

/** Lo que el humano tiene seleccionado (igual que `Seleccion` del almacén). */
export type SeleccionGuia = { tipo: 'mano'; carta: string } | { tipo: 'zona' } | { tipo: 'retirada' };

/** Acciones que hacen avanzar el turno: con alguna pendiente, terminar el turno es perder algo. */
const TIPOS_UTILES = new Set<Accion['tipo']>(['unirEnergia', 'jugarBasico', 'evolucionar', 'jugarCarta', 'usarPoder', 'atacar']);

export function accionesUtiles(legales: readonly Accion[]): Accion[] {
  return legales.filter((a) => TIPOS_UTILES.has(a.tipo));
}

/** Estado de un paso del turno: el que toca ahora, otro con algo pendiente o sin nada que hacer. */
export type EstadoPaso = 'actual' | 'pendiente' | 'listo';

export interface PasoTurno {
  clave: 'energia' | 'cartas' | 'atacar';
  nombre: string;
  estado: EstadoPaso;
}

export interface Guia {
  /** Qué hacer ahora, en una frase. */
  frase: string;
  pasos: PasoTurno[];
}

/** Guía del turno propio. Fuera del turno propio (o en una decisión) no hay guía. */
export function guiaDelTurno(vista: VistaJugador, legales: readonly Accion[], seleccion: SeleccionGuia | null): Guia | null {
  if (vista.fase !== 'turno' || vista.jugadorActual !== vista.jugador) return null;
  const quedaEnergia = legales.some((a) => a.tipo === 'unirEnergia');
  const quedanCartas = legales.some((a) => a.tipo === 'jugarBasico' || a.tipo === 'evolucionar' || a.tipo === 'jugarCarta' || a.tipo === 'usarPoder');
  const puedeAtacar = legales.some((a) => a.tipo === 'atacar');
  const quedan = [quedaEnergia, quedanCartas, puedeAtacar];
  const actual = quedan.indexOf(true);
  const pasos: PasoTurno[] = (
    [
      ['energia', 'Energía'],
      ['cartas', 'Cartas'],
      ['atacar', 'Atacar'],
    ] as const
  ).map(([clave, nombre], i) => ({ clave, nombre, estado: i === actual ? 'actual' : quedan[i] ? 'pendiente' : 'listo' }));
  return { frase: fraseDelTurno(vista, legales, seleccion, quedaEnergia, quedanCartas, puedeAtacar), pasos };
}

function fraseDelTurno(
  vista: VistaJugador,
  legales: readonly Accion[],
  seleccion: SeleccionGuia | null,
  quedaEnergia: boolean,
  quedanCartas: boolean,
  puedeAtacar: boolean,
): string {
  if (seleccion?.tipo === 'zona') return 'Toca un Pokémon con borde dorado para unirle la Energía';
  if (seleccion?.tipo === 'retirada') return 'Elige qué Pokémon de la Banca sale al combate';
  if (seleccion?.tipo === 'mano') {
    const carta = seleccion.carta;
    if (legales.some((a) => a.tipo === 'jugarBasico' && a.carta === carta)) return 'Toca un hueco libre de la Banca para bajarlo';
    if (legales.some((a) => a.tipo === 'evolucionar' && a.carta === carta)) return 'Elige a quién evolucionar';
    const definicion = vista.definiciones[vista.cartas[carta] ?? ''];
    if (definicion?.categoria === 'Energía') return 'Elige a qué Pokémon unirla';
    return 'Toca un destino con borde dorado';
  }
  if (quedaEnergia) return 'Une una Energía a un Pokémon';
  if (quedanCartas) return 'Juega cartas de tu mano';
  if (puedeAtacar) return 'Ataca o termina el turno';
  return 'Termina el turno';
}

/** Energías que faltan para pagar un coste: por tipo concreto y de cualquier tipo (Incoloras). */
export function energiasQueFaltan(unidas: readonly TipoEnergia[], coste: readonly TipoEnergia[]): { porTipo: Map<TipoEnergia, number>; cualquiera: number } {
  const restantes = [...unidas];
  const porTipo = new Map<TipoEnergia, number>();
  let incoloras = 0;
  for (const tipo of coste) {
    if (tipo === 'Incoloro') {
      incoloras++;
      continue;
    }
    const i = restantes.indexOf(tipo);
    if (i === -1) porTipo.set(tipo, (porTipo.get(tipo) ?? 0) + 1);
    else restantes.splice(i, 1);
  }
  return { porTipo, cualquiera: Math.max(0, incoloras - restantes.length) };
}

/** «Falta 1 Energía Lucha.», «Faltan 3 Energías: 2 Lucha y 1 de cualquier tipo.» */
export function fraseEnergiasQueFaltan(faltan: ReturnType<typeof energiasQueFaltan>): string {
  const partes: [number, string][] = [...faltan.porTipo].map(([tipo, n]) => [n, tipo]);
  if (faltan.cualquiera > 0) partes.push([faltan.cualquiera, 'de cualquier tipo']);
  const total = partes.reduce((s, [n]) => s + n, 0);
  const verbo = total === 1 ? 'Falta' : 'Faltan';
  const [primera] = partes;
  if (partes.length === 1 && primera) return `${verbo} ${total} ${total === 1 ? 'Energía' : 'Energías'} ${primera[1]}.`;
  const lista = partes.map(([n, t]) => `${n} ${t}`);
  const unidas = lista.length > 1 ? `${lista.slice(0, -1).join(', ')} y ${lista.at(-1)}` : (lista[0] ?? '');
  return `${verbo} ${total} Energías: ${unidas}.`;
}

/** Tipos de las Energías unidas para pagar costes (con Energy Burn si está activo este turno). */
function tiposParaPagar(pokemon: PokemonEnJuego, turno: number): TipoEnergia[] {
  const como = pokemon.efectos.energiaComo;
  if (como && como.turno === turno) return pokemon.energias.map(() => como.tipo);
  return pokemon.energias.map((e) => e.tipo);
}

/** Cartas de Energía unidas (una unidad de la Zona o una Energía especial entera) y sus tipos. */
function cartasDeEnergia(pokemon: PokemonEnJuego): TipoEnergia[][] {
  const cartas: { carta: string | null; tipos: TipoEnergia[] }[] = [];
  for (const e of pokemon.energias) {
    const existente = e.carta === null ? undefined : cartas.find((c) => c.carta === e.carta);
    if (existente) existente.tipos.push(e.tipo);
    else cartas.push({ carta: e.carta, tipos: [e.tipo] });
  }
  return cartas.map((c) => c.tipos);
}

const NOMBRE_ESTADO = { dormido: 'Dormido', paralizado: 'Paralizado' } as const;

/**
 * Por qué el ataque `indice` del Activo propio no se puede usar ahora, en una frase; null si se
 * puede. Sigue las mismas comprobaciones que el motor (un test lo compara con las acciones
 * legales en partidas al azar). Con `legales`, añade una pista si unir la Energía de la Zona
 * al Activo lo deja listo para este turno.
 */
export function motivoAtaque(vista: VistaJugador, indice: number, legales: readonly Accion[] = []): string | null {
  if (vista.fase !== 'turno' || vista.jugadorActual !== vista.jugador) return 'No es tu turno.';
  const yo = vista.jugadores[vista.jugador];
  const activo = yo.activo;
  if (!activo) return 'No tienes Pokémon Activo.';
  const id = vista.cartas[activo.carta] ?? '';
  const carta = cartaDeCatalogo(id) as CartaPokemon;
  const ataque = carta.ataques[indice];
  if (!ataque) return 'Ese ataque no existe.';
  const texto = textoDe(id);
  const nombre = texto.nombre;
  const nombreAtaque = texto.ataques[indice]?.nombre ?? ataque.nombre;
  const definicion = definicionAtaque(carta, indice);
  if (!definicion) return 'Este ataque todavía no se puede usar en el juego.';
  const rotacion = activo.estados.rotacion;
  if (rotacion === 'dormido' || rotacion === 'paralizado') return `${nombre} está ${NOMBRE_ESTADO[rotacion]} y no puede atacar.`;
  const bloqueado = activo.efectos.ataqueBloqueado;
  if (bloqueado && bloqueado.turno === vista.turno && bloqueado.indice === indice) return `${nombre} no puede usar ${nombreAtaque} este turno.`;
  if (activo.efectos.sinAtacar?.turno === vista.turno) return `${nombre} no puede atacar este turno.`;
  const equipo = requisitoDeEquipo(carta);
  if (equipo) {
    const enJuego = vista.jugadores.flatMap((j) => [j.activo, ...j.banca]).filter((p) => p !== null);
    const faltan = equipo.minimo - enJuego.filter((p) => cartaDeCatalogo(vista.cartas[p.carta] ?? '').nombre.includes(equipo.nombre)).length;
    if (faltan > 0) return `Falta${faltan === 1 ? '' : 'n'} ${faltan} Pokémon del ${equipo.nombre} en juego (de los dos lados) para atacar.`;
  }
  if (definicion.unaVezEnJuego && activo.ataquesAgotados.includes(indice)) return `${nombre} ya usó ${nombreAtaque} y no puede repetirlo.`;
  const unidas = tiposParaPagar(activo, vista.turno);
  if (!puedePagar(unidas, ataque.coste)) {
    let frase = fraseEnergiasQueFaltan(energiasQueFaltan(unidas, ataque.coste));
    const zona = yo.energiaDisponible;
    const puedeUnirAlActivo = legales.some((a) => a.tipo === 'unirEnergia' && a.destino === activo.carta);
    if (zona && puedeUnirAlActivo && puedePagar([...unidas, zona], ataque.coste)) {
      frase += ` Si unes la Energía de la Zona a ${nombre}, podrás usar ${nombreAtaque} este turno.`;
    }
    return frase;
  }
  const descarte = definicion.descartarEnergia;
  if (descarte && descarte.cantidad !== 'todas') {
    const disponibles = cartasDeEnergia(activo).filter((tipos) => descarte.tipo === undefined || tipos.includes(descarte.tipo)).length;
    if (disponibles < descarte.cantidad) {
      const de = descarte.tipo ? ` ${descarte.tipo}` : '';
      return `${nombreAtaque} necesita descartar ${descarte.cantidad} ${descarte.cantidad === 1 ? 'carta' : 'cartas'} de Energía${de}.`;
    }
  }
  const rival = vista.jugadores[vista.jugador === 0 ? 1 : 0];
  if (definicion.requisito === 'defensorDormido' && rival.activo?.estados.rotacion !== 'dormido') {
    return `${nombreAtaque} solo se puede usar si el Defensor está Dormido.`;
  }
  if (definicion.requisito === 'rivalConBanca' && rival.banca.length === 0) {
    return `${nombreAtaque} solo se puede usar si el rival tiene Pokémon en la Banca.`;
  }
  return null;
}
