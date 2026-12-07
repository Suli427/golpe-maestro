// Resolución de ataques: interpreta las definiciones del registro de src/cards.
//
// Orden: Confundido / moneda al atacar → coste extra (descartar Energía) → cálculo del
// daño y pasos que lo modifican (monedas, sumar, anular) → daño principal con Debilidad
// → resto de efectos en orden → KO (en trasAtaque).

import type { Ataque, CartaPokemon, TipoEnergia } from '../cards/catalogo';
import type { DefinicionAtaque, Paso } from '../cards/efectos';
import { definicionAtaque } from '../cards/registro';
import { cartaDe, inmovilizado, otro } from './consultas';
import { AccionInvalida, AtaqueNoSoportado } from './errores';
import { aplicarEstado, hacerDano, lanzar, proteccionEvitaEfectos, registrar } from './flujo';
import { calcularDano, energiaExtra, puedePagar } from './reglas';
import type { EstadoDuelo, IdJugador, PokemonEnJuego } from './tipos';

/** Número impreso del daño ("30+" → 30, "10×" → 10, "?" o sin daño → 0). */
function danoImpreso(ataque: Ataque): number {
  const n = Number.parseInt(ataque.dano ?? '', 10);
  return Number.isNaN(n) ? 0 : n;
}

/**
 * Comprueba si el jugador puede usar el ataque `indice` de su Activo.
 * Devuelve la definición o el error que lanzaría aplicarAccion.
 */
export function comprobarAtaque(
  estado: EstadoDuelo,
  jugador: IdJugador,
  indice: number,
): { definicion: DefinicionAtaque } | { error: AccionInvalida } {
  const activo = estado.jugadores[jugador].activo;
  if (!activo) return { error: new AccionInvalida('No hay Pokémon Activo.') };
  const carta = cartaDe(estado, activo.carta);
  const ataque = carta.ataques[indice];
  if (!ataque) return { error: new AccionInvalida(`${carta.nombre} no tiene ataque ${indice}.`) };
  const definicion = definicionAtaque(carta, indice);
  if (!definicion) {
    return {
      error: new AtaqueNoSoportado(`Ataque no soportado todavía: ${ataque.nombre} de ${carta.nombre} (${carta.id}).`),
    };
  }
  if (inmovilizado(activo)) {
    return { error: new AccionInvalida(`${carta.nombre} está ${activo.estados.rotacion} y no puede atacar.`) };
  }
  if (!puedePagar(activo.energias, ataque.coste)) {
    return { error: new AccionInvalida(`${carta.nombre} no tiene Energía suficiente para ${ataque.nombre}.`) };
  }
  const descarte = definicion.descartarEnergia;
  if (descarte && descarte.cantidad !== 'todas') {
    const disponibles = activo.energias.filter((t) => descarte.tipo === undefined || t === descarte.tipo).length;
    if (disponibles < descarte.cantidad) {
      return { error: new AccionInvalida(`${ataque.nombre} necesita descartar ${descarte.cantidad} Energía(s).`) };
    }
  }
  if (definicion.requisito === 'defensorDormido') {
    const defensor = estado.jugadores[otro(jugador)].activo;
    if (defensor?.estados.rotacion !== 'dormido') {
      return { error: new AccionInvalida(`${ataque.nombre} solo se puede usar si el Pokémon Defensor está Dormido.`) };
    }
  }
  return { definicion };
}

/** Quita Energías del Pokémon: las últimas unidas del tipo pedido (o de cualquiera). */
function quitarEnergias(pokemon: PokemonEnJuego, cantidad: number | 'todas', tipo?: TipoEnergia): TipoEnergia[] {
  if (cantidad === 'todas') return pokemon.energias.splice(0);
  const quitadas: TipoEnergia[] = [];
  for (let i = pokemon.energias.length - 1; i >= 0 && quitadas.length < cantidad; i--) {
    if (tipo === undefined || pokemon.energias[i] === tipo) quitadas.push(...pokemon.energias.splice(i, 1));
  }
  return quitadas.reverse();
}

interface Contexto {
  estado: EstadoDuelo;
  jugador: IdJugador;
  atacante: PokemonEnJuego;
  defensor: PokemonEnJuego;
  anulado: boolean;
  danoExtra: number;
  /** Pasos con efecto, que se aplican después del daño principal. */
  pendientes: Paso[];
  hizoDano: boolean;
}

/** Primera pasada: monedas y modificadores del daño; el resto se deja pendiente. */
function evaluar(ctx: Contexto, pasos: readonly Paso[]): void {
  for (const paso of pasos) {
    if (ctx.anulado) return;
    switch (paso.tipo) {
      case 'moneda': {
        const cara = lanzar(ctx.estado, ctx.jugador, 'Efecto de ataque');
        evaluar(ctx, (cara ? paso.cara : paso.cruz) ?? []);
        break;
      }
      case 'anular':
        ctx.anulado = true;
        break;
      case 'sumarDano':
        ctx.danoExtra += paso.cantidad;
        break;
      default:
        ctx.pendientes.push(paso);
    }
  }
}

/** Segunda pasada: aplica un paso con efecto. */
function aplicarPaso(ctx: Contexto, paso: Paso): void {
  const { estado, atacante, defensor } = ctx;
  const defensorProtegido = () => {
    if (!proteccionEvitaEfectos(estado, defensor)) return false;
    registrar(estado, { tipo: 'efectoEvitado', carta: defensor.carta });
    return true;
  };

  switch (paso.tipo) {
    case 'estado':
      if (!defensorProtegido()) aplicarEstado(estado, defensor, paso.estado, paso.danoVeneno);
      break;
    case 'danoPropio':
      hacerDano(estado, atacante, paso.cantidad, 'propio');
      break;
    case 'danoBanca': {
      const propios = paso.banca === 'propia' || paso.banca === 'ambas';
      const rivales = paso.banca === 'rival' || paso.banca === 'ambas';
      if (rivales) {
        for (const p of estado.jugadores[otro(ctx.jugador)].banca) {
          hacerDano(estado, p, paso.cantidad, 'banca', { desdeRival: true });
        }
      }
      if (propios) {
        for (const p of estado.jugadores[ctx.jugador].banca) hacerDano(estado, p, paso.cantidad, 'banca');
      }
      break;
    }
    case 'descartarEnergiaDefensor': {
      if (defensorProtegido()) break;
      // TODO(3c, decisión pendiente): que el atacante elija qué Energía se descarta.
      const energias = quitarEnergias(defensor, paso.cantidad);
      if (energias.length > 0) registrar(estado, { tipo: 'energiaDescartada', carta: defensor.carta, energias });
      break;
    }
    case 'curarPropio': {
      if (paso.siHizoDano && !ctx.hizoDano) break;
      const cantidad = Math.min(atacante.dano, paso.cantidad === 'todo' ? atacante.dano : paso.cantidad);
      if (cantidad > 0) {
        atacante.dano -= cantidad;
        registrar(estado, { tipo: 'curar', carta: atacante.carta, cantidad });
      }
      break;
    }
    case 'proteger':
      atacante.efectos.proteccion = { tipo: paso.proteccion, turno: estado.turno + 1 };
      registrar(estado, { tipo: 'proteccion', carta: atacante.carta, proteccion: paso.proteccion });
      break;
    case 'monedaAlAtacarDefensor':
      if (!defensorProtegido()) defensor.efectos.monedaAlAtacar = { turno: estado.turno + 1 };
      break;
    case 'moneda':
    case 'anular':
    case 'sumarDano':
      // Ya resueltos en la primera pasada.
      break;
  }
}

/** Daño principal antes de la Debilidad, o null si el ataque no hace daño. */
function danoPrincipal(
  ctx: Contexto,
  definicion: DefinicionAtaque,
  ataque: Ataque,
  cartaAtacante: CartaPokemon,
  cartaDefensor: CartaPokemon,
): number | null {
  const impreso = danoImpreso(ataque);
  const calculo = definicion.dano ?? { tipo: 'fijo' };
  switch (calculo.tipo) {
    case 'fijo':
      return ataque.dano === null ? null : impreso;
    case 'porCaras': {
      let caras = 0;
      for (let i = 0; i < calculo.monedas; i++) if (lanzar(ctx.estado, ctx.jugador, ataque.nombre)) caras++;
      return impreso * caras;
    }
    case 'masPorEnergiaExtra':
      return impreso + 10 * Math.min(calculo.maximo, energiaExtra(ctx.atacante.energias, ataque.coste, calculo.energia));
    case 'masPorEnergiaDefensor':
      return impreso + 10 * ctx.defensor.energias.length;
    case 'masPorContadoresDefensor':
      return impreso + ctx.defensor.dano;
    case 'menosPorContadoresPropios':
      return Math.max(0, impreso - ctx.atacante.dano);
    case 'porContadoresPropios':
      return impreso * (ctx.atacante.dano / 10);
    case 'mitadPSRestantesDefensor': {
      const restantes = Math.max(0, cartaDefensor.ps - ctx.defensor.dano);
      return Math.ceil(restantes / 20) * 10;
    }
    default: {
      const desconocido: never = calculo;
      throw new Error(`Cálculo de daño desconocido en ${cartaAtacante.id}: ${JSON.stringify(desconocido)}`);
    }
  }
}

/** Resuelve el ataque `indice` del Activo del jugador. No termina el turno (eso lo hace trasAtaque). */
export function resolverAtaque(estado: EstadoDuelo, jugador: IdJugador, indice: number): void {
  const comprobado = comprobarAtaque(estado, jugador, indice);
  if ('error' in comprobado) throw comprobado.error;
  const { definicion } = comprobado;

  const atacante = estado.jugadores[jugador].activo!;
  const cartaAtacante = cartaDe(estado, atacante.carta);
  const ataque = cartaAtacante.ataques[indice]!;
  const defensor = estado.jugadores[otro(jugador)].activo;
  if (!defensor) throw new AccionInvalida('El rival no tiene Pokémon Activo.');
  const cartaDefensor = cartaDe(estado, defensor.carta);

  registrar(estado, { tipo: 'ataque', jugador, atacante: atacante.carta, ataque: ataque.nombre, objetivo: defensor.carta });

  // Confundido (Pocket): con cruz el ataque no ocurre.
  if (atacante.estados.rotacion === 'confundido' && !lanzar(estado, jugador, 'Confundido')) {
    registrar(estado, { tipo: 'ataqueFallido', jugador, atacante: atacante.carta, ataque: ataque.nombre, motivo: 'confundido' });
    return;
  }
  if (atacante.efectos.monedaAlAtacar?.turno === estado.turno && !lanzar(estado, jugador, 'Moneda al atacar')) {
    registrar(estado, { tipo: 'ataqueFallido', jugador, atacante: atacante.carta, ataque: ataque.nombre, motivo: 'monedaAlAtacar' });
    return;
  }

  // Coste extra: descartar Energías del atacante.
  // TODO(3c, decisión pendiente): que el jugador elija qué Energías descarta; de momento, las últimas unidas.
  if (definicion.descartarEnergia) {
    const { cantidad, tipo } = definicion.descartarEnergia;
    const energias = quitarEnergias(atacante, cantidad, tipo);
    registrar(estado, { tipo: 'energiaDescartada', carta: atacante.carta, energias });
  }

  const ctx: Contexto = {
    estado,
    jugador,
    atacante,
    defensor,
    anulado: false,
    danoExtra: 0,
    pendientes: [],
    hizoDano: false,
  };
  const base = danoPrincipal(ctx, definicion, ataque, cartaAtacante, cartaDefensor);
  evaluar(ctx, definicion.efectos ?? []);
  if (ctx.anulado) {
    registrar(estado, { tipo: 'ataqueAnulado', jugador, atacante: atacante.carta, ataque: ataque.nombre });
    return;
  }

  if (base !== null) {
    const { dano, debilidad } = calcularDano(cartaAtacante, cartaDefensor, base + ctx.danoExtra);
    ctx.hizoDano = hacerDano(estado, defensor, dano, 'ataque', { debilidad, desdeRival: true }) > 0;
  }
  for (const paso of ctx.pendientes) aplicarPaso(ctx, paso);
}
