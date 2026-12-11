// Estimaciones de la IA a partir de la vista: daño esperado de un ataque, amenaza del
// Activo rival y potencial de un Pokémon según sus Energías. Sin tocar el estado del motor.

import type { CartaPokemon, TipoEnergia } from '../cards/catalogo';
import type { Paso } from '../cards/efectos';
import { REGISTRO, definicionAtaque } from '../cards/registro';
import { BONO_DEBILIDAD, energiaExtra, energiasQueFaltan, puedePagar, type UnidadEnergia } from '../engine/reglas';
import type { IdJugador, PokemonEnJuego } from '../engine/tipos';
import type { VistaJugador } from '../engine/vista';

export function rivalDe(vista: VistaJugador): IdJugador {
  return vista.jugador === 0 ? 1 : 0;
}

export function cartaPokemon(vista: VistaJugador, uid: string): CartaPokemon | null {
  const carta = vista.definiciones[vista.cartas[uid] ?? ''];
  return carta?.categoria === 'Pokémon' ? carta : null;
}

/** PS que le quedan. */
export function restante(vista: VistaJugador, p: PokemonEnJuego): number {
  return (cartaPokemon(vista, p.carta)?.ps ?? 0) - p.dano;
}

export function tiposDe(p: PokemonEnJuego, turno: number): UnidadEnergia[] {
  const como = p.efectos.energiaComo;
  return p.energias.map((e) => (como && como.turno === turno ? como.tipo : (e.comodin ?? e.tipo)));
}

/** Energías que faltan para pagar un coste (las concretas primero, después las Incoloras). */
export function faltantes(energias: readonly UnidadEnergia[], coste: readonly TipoEnergia[]): number {
  const { porTipo, cualquiera } = energiasQueFaltan(energias, coste);
  return [...porTipo.values()].reduce((s, n) => s + n, cualquiera);
}

/** Factor de acierto y daño extra esperado de los pasos de un ataque (monedas a 50 %). */
function efectoDePasos(pasos: readonly Paso[], probabilidad = 1): { factor: number; extra: number } {
  let factor = 1;
  let extra = 0;
  for (const paso of pasos) {
    if (paso.tipo === 'anular') factor *= 1 - probabilidad;
    else if (paso.tipo === 'sumarDano') extra += paso.cantidad * probabilidad;
    // Daño al Pokémon elegido (Linear Attack): se estima contra el Activo.
    else if (paso.tipo === 'danoElegido') extra += paso.cantidad * probabilidad;
    else if (paso.tipo === 'moneda') {
      const cara = efectoDePasos(paso.cara ?? [], probabilidad * 0.5);
      const cruz = efectoDePasos(paso.cruz ?? [], probabilidad * 0.5);
      factor *= cara.factor * cruz.factor;
      extra += cara.extra + cruz.extra;
    }
  }
  return { factor, extra };
}

function copiaAtaques(pasos: readonly Paso[]): boolean {
  return pasos.some((p) => p.tipo === 'copiarAtaque' || (p.tipo === 'moneda' && copiaAtaques([...(p.cara ?? []), ...(p.cruz ?? [])])));
}

/** Daño propio esperado de un ataque (Take Down, Double-edge...). */
export function danoPropioEsperado(carta: CartaPokemon, indice: number): number {
  const pasos = definicionAtaque(carta, indice)?.efectos ?? [];
  const contar = (lista: readonly Paso[], p: number): number =>
    lista.reduce((s, paso) => {
      if (paso.tipo === 'danoPropio') return s + paso.cantidad * p;
      if (paso.tipo === 'moneda') return s + contar(paso.cara ?? [], p * 0.5) + contar(paso.cruz ?? [], p * 0.5);
      return s;
    }, 0);
  return contar(pasos, 1);
}

/**
 * Daño esperado del ataque `indice` de `atacante` contra `defensor`, con monedas a 50 %,
 * Debilidad (+20), PlusPower, Defender y protecciones. No comprueba el coste.
 */
export function danoEsperado(
  vista: VistaJugador,
  atacante: PokemonEnJuego,
  indice: number,
  defensor: PokemonEnJuego | null,
  turno = vista.turno,
): number {
  const carta = cartaPokemon(vista, atacante.carta);
  if (!carta) return 0;
  const ataque = carta.ataques[indice];
  const definicion = definicionAtaque(carta, indice);
  if (!ataque || !definicion) return 0;
  const impreso = Number.parseInt(ataque.dano ?? '0', 10) || 0;
  const cartaDefensor = defensor ? cartaPokemon(vista, defensor.carta) : null;

  // Metronome: el mejor ataque del Defensor, con el tipo del atacante.
  if (copiaAtaques(definicion.efectos ?? [])) {
    if (!defensor || !cartaDefensor) return 0;
    let mejor = 0;
    cartaDefensor.ataques.forEach((a, i) => {
      const copiado = definicionAtaque(cartaDefensor, i);
      if (!copiado || copiaAtaques(copiado.efectos ?? [])) return;
      const dano = Number.parseInt(a.dano ?? '0', 10) || 0;
      const debil = dano > 0 && cartaDefensor.debilidades.some((d) => carta.tipos.includes(d.tipo)) ? BONO_DEBILIDAD : 0;
      mejor = Math.max(mejor, dano + debil);
    });
    return mejor * (atacante.estados.rotacion === 'confundido' ? 0.5 : 1);
  }

  let base = impreso;
  const calculo = definicion.dano ?? { tipo: 'fijo' };
  switch (calculo.tipo) {
    case 'fijo':
      break;
    case 'porCaras': {
      // Valor esperado: la mitad de las monedas salen cara (o cruz).
      const { monedas } = calculo;
      let n: number;
      if (typeof monedas === 'number') n = monedas;
      else if (monedas === 'bancaRival') {
        const rival = vista.jugadores.find((j) => j.activo?.carta !== atacante.carta && !j.banca.some((p) => p.carta === atacante.carta));
        n = rival?.banca.length ?? 0;
      } else {
        // Cartas de Energía de ese tipo: cada unidad de la Zona es una carta; las especiales cuentan una vez.
        const cartas = new Set(
          atacante.energias.filter((e) => e.tipo === monedas.cartasDeEnergia).map((e, i) => e.carta ?? `zona${i}`),
        );
        n = cartas.size;
      }
      base = impreso * n * 0.5;
      break;
    }
    case 'masPorEnergiaExtra':
      base = impreso + (calculo.porUnidad ?? 10) * Math.min(calculo.maximo, energiaExtra(tiposDe(atacante, turno), ataque.coste, calculo.energia));
      break;
    case 'masPorEnergiaDefensor':
      base = impreso + 10 * (defensor?.energias.length ?? 0);
      break;
    case 'masPorContadoresDefensor':
      base = impreso + (defensor?.dano ?? 0);
      break;
    case 'masPorContadoresPropios':
      base = impreso + atacante.dano;
      break;
    case 'masPorNombresEnBanca':
      {
        // Banca del dueño del atacante.
        const dueno = vista.jugadores.find((j) => j.activo?.carta === atacante.carta || j.banca.some((p) => p.carta === atacante.carta));
        const nombres = calculo.nombres;
        base = impreso + 10 * (dueno?.banca ?? []).filter((p) => nombres.includes(cartaPokemon(vista, p.carta)?.nombre ?? '')).length;
      }
      break;
    case 'menosPorContadoresPropios':
      base = Math.max(0, impreso - atacante.dano);
      break;
    case 'porContadoresPropios':
      base = impreso * (atacante.dano / 10);
      break;
    case 'mitadPSRestantesDefensor':
      base = defensor && cartaDefensor ? Math.ceil((cartaDefensor.ps - defensor.dano) / 20) * 10 : 0;
      break;
  }
  const pasos = efectoDePasos(definicion.efectos ?? []);
  let dano = base + pasos.extra;
  if (!defensor || !cartaDefensor) return dano * pasos.factor;

  const debilidades = defensor.efectos.debilidad ? [defensor.efectos.debilidad] : cartaDefensor.debilidades.map((d) => d.tipo);
  if (!definicion.sinDebilidad && dano > 0 && debilidades.some((t) => carta.tipos.includes(t))) dano += BONO_DEBILIDAD;
  if (dano > 0) dano += atacante.temporales.filter((t) => t.efecto === 'masDano').reduce((s, t) => s + t.cantidad, 0);
  // Double Rainbow Energy: −10 al daño que hace.
  for (const uid of new Set(atacante.energias.flatMap((e) => (e.carta === null ? [] : [e.carta])))) {
    dano -= REGISTRO[vista.cartas[uid] ?? '']?.energiaEspecial?.menosDanoHecho ?? 0;
  }
  dano -= defensor.temporales.filter((t) => t.efecto === 'menosDano').reduce((s, t) => s + t.cantidad, 0);
  dano = Math.max(0, dano);

  const proteccion = defensor.efectos.proteccion;
  if (proteccion && proteccion.turno >= turno) {
    if (proteccion.tipo !== 'danoHasta30' || dano <= 30) dano = 0;
  }
  let acierto = pasos.factor;
  if (atacante.estados.rotacion === 'confundido') acierto *= 0.5;
  if (atacante.efectos.monedaAlAtacar && atacante.efectos.monedaAlAtacar.turno >= turno) acierto *= 0.5;
  return dano * acierto;
}

/** ¿Puede pagar el ataque con estas Energías? */
export function pagable(carta: CartaPokemon, indice: number, energias: readonly UnidadEnergia[]): boolean {
  const ataque = carta.ataques[indice];
  return ataque !== undefined && definicionAtaque(carta, indice) !== null && puedePagar(energias, ataque.coste);
}

/**
 * Daño máximo esperado que puede hacer el Activo rival a `objetivo` en su próximo turno,
 * suponiendo que une una Energía más de su Zona.
 */
export function amenaza(vista: VistaJugador, objetivo: PokemonEnJuego): number {
  const rival = vista.jugadores[rivalDe(vista)];
  const atacante = rival.activo;
  if (!atacante) return 0;
  // Dormido o Paralizado ahora: probablemente no ataque el próximo turno.
  const factor = atacante.estados.rotacion === 'paralizado' ? 0 : atacante.estados.rotacion === 'dormido' ? 0.5 : 1;
  const carta = cartaPokemon(vista, atacante.carta);
  if (!carta || factor === 0) return 0;
  const energias = tiposDe(atacante, vista.turno + 1);
  const opciones = rival.tiposEnergia.map((t) => [...energias, t]);
  let maximo = 0;
  carta.ataques.forEach((_, i) => {
    if (!opciones.some((e) => pagable(carta, i, e))) return;
    // Sus protecciones y objetos temporales de este turno ya no cuentan.
    maximo = Math.max(maximo, danoEsperado(vista, { ...atacante, temporales: [] }, i, objetivo, vista.turno + 1));
  });
  return maximo * factor;
}

/** Mayor daño esperado de sus ataques contra el Activo rival, sin mirar el coste. */
export function danoMaximo(vista: VistaJugador, p: PokemonEnJuego): number {
  const carta = cartaPokemon(vista, p.carta);
  const defensor = vista.jugadores[rivalDe(vista)].activo;
  return Math.max(0, ...(carta?.ataques.map((_, i) => danoEsperado(vista, p, i, defensor)) ?? []));
}

/**
 * Potencial ofensivo: daño del mejor ataque contra el Activo rival, descontado por las
 * Energías que aún le faltan (un ataque sin daño vale poco). Sirve para decidir dónde
 * unir Energía y quién debe ser el Activo.
 */
export function potencial(vista: VistaJugador, p: PokemonEnJuego, energias: readonly UnidadEnergia[] = tiposDe(p, vista.turno)): number {
  const carta = cartaPokemon(vista, p.carta);
  if (!carta) return 0;
  const defensor = vista.jugadores[rivalDe(vista)].activo;
  let mejor = 0;
  carta.ataques.forEach((ataque, i) => {
    if (definicionAtaque(carta, i) === null) return;
    const dano = Math.max(3, danoEsperado(vista, { ...p, energias: energias.map((u) => (typeof u === 'string' ? { tipo: u, carta: null } : { tipo: u[0] ?? 'Incoloro', carta: null, comodin: [...u] })) }, i, defensor));
    mejor = Math.max(mejor, dano / (1 + faltantes(energias, ataque.coste)));
  });
  return mejor;
}
