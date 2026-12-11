// Ataques: comprobación, preparación de la cola y daño principal. Los pasos de efecto
// los ejecuta el intérprete (interprete.ts).
//
// Orden: Confundido / moneda al atacar → coste extra (descartar Energía, con elección) →
// cálculo del daño y pasos que lo modifican (monedas, sumar, anular) → daño principal con
// Debilidad y PlusPower → resto de efectos en orden → KO y fin del turno (finAtaque).

import type { Ataque, CartaPokemon } from '../cards/catalogo';
import type { DefinicionAtaque, Paso } from '../cards/efectos';
import { definicionAtaque, requisitoDeEquipo } from '../cards/registro';
import { cumpleCondicion, dependeDeEleccion } from './condiciones';
import { buscarPokemon, cartaDe, cartasDeEnergia, debilidadesDe, enJuego, inmovilizado, otro, tiposUnidos } from './consultas';
import { AccionInvalida, AtaqueNoSoportado } from './errores';
import { hacerDano, lanzar, registrar } from './flujo';
import { calcularDano, energiaExtra, puedePagar } from './reglas';
import type { AtaqueEnCurso, EstadoDuelo, IdJugador, PokemonEnJuego, Tarea } from './tipos';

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
  const bloqueado = activo.efectos.ataqueBloqueado;
  if (bloqueado && bloqueado.turno === estado.turno && bloqueado.indice === indice) {
    return { error: new AccionInvalida(`${carta.nombre} no puede usar ${ataque.nombre} este turno.`) };
  }
  if (activo.efectos.sinAtacar?.turno === estado.turno) {
    return { error: new AccionInvalida(`${carta.nombre} no puede atacar este turno.`) };
  }
  const equipo = requisitoDeEquipo(carta);
  if (equipo) {
    const faltan = equipo.minimo - pokemonConNombreEnJuego(estado, equipo.nombre);
    if (faltan > 0) return { error: new AccionInvalida(`Faltan ${faltan} Pokémon del ${equipo.nombre} en juego para que ${carta.nombre} pueda atacar.`) };
  }
  if (definicion.unaVezEnJuego && activo.ataquesAgotados.includes(indice)) {
    return { error: new AccionInvalida(`${carta.nombre} ya no puede volver a usar ${ataque.nombre}.`) };
  }
  if (!puedePagar(tiposUnidos(estado, activo), ataque.coste)) {
    return { error: new AccionInvalida(`${carta.nombre} no tiene Energía suficiente para ${ataque.nombre}.`) };
  }
  const descarte = definicion.descartarEnergia;
  if (descarte && descarte.cantidad !== 'todas') {
    const disponibles = cartasDeEnergia(estado, activo).filter(
      (c) => descarte.tipo === undefined || c.tipos.includes(descarte.tipo),
    ).length;
    if (disponibles < descarte.cantidad) {
      return { error: new AccionInvalida(`${ataque.nombre} necesita descartar ${descarte.cantidad} carta(s) de Energía.`) };
    }
  }
  if (definicion.requisito === 'defensorDormido') {
    const defensor = estado.jugadores[otro(jugador)].activo;
    if (defensor?.estados.rotacion !== 'dormido') {
      return { error: new AccionInvalida(`${ataque.nombre} solo se puede usar si el Pokémon Defensor está Dormido.`) };
    }
  }
  if (definicion.requisito === 'rivalConBanca' && estado.jugadores[otro(jugador)].banca.length === 0) {
    return { error: new AccionInvalida(`${ataque.nombre} solo se puede usar si el rival tiene Pokémon en la Banca.`) };
  }
  return { definicion };
}

/**
 * Empieza el ataque `indice` del Activo del jugador: comprueba, resuelve Confundido y
 * prepara la cola (coste, daño, efectos y fin del ataque).
 */
export function iniciarAtaque(estado: EstadoDuelo, jugador: IdJugador, indice: number): void {
  const comprobado = comprobarAtaque(estado, jugador, indice);
  if ('error' in comprobado) throw comprobado.error;
  const { definicion } = comprobado;

  const atacante = estado.jugadores[jugador].activo!;
  const ataque = cartaDe(estado, atacante.carta).ataques[indice]!;
  const defensor = estado.jugadores[otro(jugador)].activo;
  if (!defensor) throw new AccionInvalida('El rival no tiene Pokémon Activo.');

  registrar(estado, { tipo: 'ataque', jugador, atacante: atacante.carta, ataque: ataque.nombre, objetivo: defensor.carta });
  // Leek Slap: queda agotado aunque el ataque falle.
  if (definicion.unaVezEnJuego) atacante.ataquesAgotados.push(indice);
  estado.contexto = {
    jugador,
    carta: null,
    ataque: { indice, atacante: atacante.carta, defensor: defensor.carta, danoExtra: 0, hizoDano: false },
    elecciones: {},
  };

  // Confundido (Pocket): con cruz el ataque no ocurre.
  if (atacante.estados.rotacion === 'confundido' && !lanzar(estado, jugador, 'Confundido')) {
    registrar(estado, { tipo: 'ataqueFallido', jugador, atacante: atacante.carta, ataque: ataque.nombre, motivo: 'confundido' });
    estado.cola = [{ tipo: 'finAtaque' }];
    return;
  }
  if (atacante.efectos.monedaAlAtacar?.turno === estado.turno && !lanzar(estado, jugador, 'Moneda al atacar')) {
    registrar(estado, { tipo: 'ataqueFallido', jugador, atacante: atacante.carta, ataque: ataque.nombre, motivo: 'monedaAlAtacar' });
    estado.cola = [{ tipo: 'finAtaque' }];
    return;
  }

  // Para Mirror Move: el defensor recibe este ataque (daño y estados se apuntan al resolverlo).
  defensor.efectos.ataqueRecibido = { turno: estado.turno, dano: 0, estados: [] };

  const cola: Tarea[] = [];
  if (definicion.descartarEnergia) {
    const { cantidad, tipo } = definicion.descartarEnergia;
    const paso: Paso =
      tipo === undefined
        ? { tipo: 'descartarEnergiaAtacante', cantidad }
        : { tipo: 'descartarEnergiaAtacante', cantidad, tipoEnergia: tipo };
    cola.push({ tipo: 'paso', paso });
  }
  cola.push({ tipo: 'calcularDano' }, { tipo: 'finAtaque' });
  estado.cola = cola;
}

/** Pokémon en juego de los dos jugadores con ese texto en el nombre (Power Saver, Team Play). */
export function pokemonConNombreEnJuego(estado: EstadoDuelo, nombre: string): number {
  return estado.jugadores.flatMap(enJuego).filter((p) => cartaDe(estado, p.carta).nombre.includes(nombre)).length;
}

/** Datos del ataque en curso. */
export function ataqueEnCurso(estado: EstadoDuelo): {
  ataque: AtaqueEnCurso;
  jugador: IdJugador;
  atacante: PokemonEnJuego;
  defensor: PokemonEnJuego;
} {
  const ataque = estado.contexto?.ataque;
  if (!ataque || !estado.contexto) throw new Error('No hay un ataque en curso.');
  const atacante = buscarPokemon(estado, ataque.atacante)?.pokemon;
  const defensor = buscarPokemon(estado, ataque.defensor)?.pokemon;
  if (!atacante || !defensor) throw new Error('El atacante o el defensor ya no están en juego.');
  return { ataque, jugador: estado.contexto.jugador, atacante, defensor };
}

/** Daño principal antes de la Debilidad, o null si el ataque no hace daño. */
function danoPrincipal(
  estado: EstadoDuelo,
  jugador: IdJugador,
  definicion: DefinicionAtaque,
  ataque: Ataque,
  atacante: PokemonEnJuego,
  defensor: PokemonEnJuego,
): number | null {
  const impreso = danoImpreso(ataque);
  const calculo = definicion.dano ?? { tipo: 'fijo' };
  const ctx = estado.contexto!;
  switch (calculo.tipo) {
    case 'fijo':
      return ataque.dano === null ? null : impreso;
    case 'porCaras': {
      const { monedas } = calculo;
      const n =
        typeof monedas === 'number'
          ? monedas
          : monedas === 'bancaRival'
            ? estado.jugadores[otro(jugador)].banca.length
            : cartasDeEnergia(estado, atacante).filter((c) => c.tipos.includes(monedas.cartasDeEnergia)).length;
      let caras = 0;
      for (let i = 0; i < n; i++) if (lanzar(estado, jugador, ataque.nombre)) caras++;
      ataqueEnCurso(estado).ataque.caras = caras;
      return impreso * (calculo.porCruces ? n - caras : caras);
    }
    case 'masPorEnergiaExtra':
      return impreso + (calculo.porUnidad ?? 10) * Math.min(calculo.maximo, energiaExtra(tiposUnidos(estado, atacante), ataque.coste, calculo.energia));
    case 'masPorEnergiaDefensor':
      return impreso + 10 * cartasDeEnergia(estado, defensor).length;
    case 'masPorContadoresDefensor':
      return impreso + defensor.dano;
    case 'masPorContadoresPropios':
      return impreso + atacante.dano;
    case 'masPorNombresEnBanca': {
      const nombres = calculo.nombres;
      return impreso + 10 * estado.jugadores[jugador].banca.filter((p) => nombres.includes(cartaDe(estado, p.carta).nombre)).length;
    }
    case 'menosPorContadoresPropios':
      return Math.max(0, impreso - atacante.dano);
    case 'porContadoresPropios':
      return impreso * (atacante.dano / 10);
    case 'mitadPSRestantesDefensor': {
      const restantes = Math.max(0, cartaDe(estado, defensor.carta).ps - defensor.dano);
      return Math.ceil(restantes / 20) * 10;
    }
    case 'cantidad':
      return calculo.cantidad;
    case 'masSi':
      return impreso + (cumpleCondicion(estado, ctx, calculo.condicion) ? calculo.cantidad : 0);
    case 'masPorEnergiasAtacante':
      return impreso + 10 * atacante.energias.length;
    case 'masPorCaras': {
      let caras = 0;
      for (let i = 0; i < calculo.monedas; i++) if (lanzar(estado, jugador, ataque.nombre)) caras++;
      return impreso + calculo.porCara * caras;
    }
    case 'porPokemonConNombre':
      return impreso * pokemonConNombreEnJuego(estado, calculo.nombre);
    default: {
      const desconocido: never = calculo;
      throw new Error(`Cálculo de daño desconocido: ${JSON.stringify(desconocido)}`);
    }
  }
}

/**
 * Tarea calcularDano: calcula el daño base, lanza las monedas de los efectos y aplica los
 * pasos que modifican el daño. Devuelve las tareas siguientes (daño principal y efectos),
 * o ninguna si el ataque queda anulado.
 */
export function prepararDano(estado: EstadoDuelo): Tarea[] {
  const { ataque: enCurso, jugador, atacante, defensor } = ataqueEnCurso(estado);
  // Con Metronome se usa el ataque copiado, sin su coste (las Energías extra cuentan todas).
  const copiada = enCurso.copia ? estado.definiciones[enCurso.copia.carta] : undefined;
  const cartaOrigen = copiada?.categoria === 'Pokémon' ? copiada : cartaDe(estado, atacante.carta);
  const indice = enCurso.copia ? enCurso.copia.indice : enCurso.indice;
  const impreso = cartaOrigen.ataques[indice]!;
  const ataque = enCurso.copia ? { ...impreso, coste: [] } : impreso;
  const definicion = definicionAtaque(cartaOrigen, indice)!;

  const base = danoPrincipal(estado, jugador, definicion, ataque, atacante, defensor);
  const pendientes: Paso[] = [];
  let anulado = false;
  const evaluar = (pasos: readonly Paso[]): void => {
    for (const paso of pasos) {
      if (anulado) return;
      switch (paso.tipo) {
        case 'moneda': {
          const cara = lanzar(estado, jugador, 'Efecto de ataque');
          evaluar((cara ? paso.cara : paso.cruz) ?? []);
          break;
        }
        case 'anular':
          anulado = true;
          break;
        case 'sumarDano':
          enCurso.danoExtra += paso.cantidad;
          break;
        case 'si':
          // Las condiciones que no dependen de una elección se comprueban antes del daño.
          if (dependeDeEleccion(paso.condicion)) pendientes.push(paso);
          else evaluar(cumpleCondicion(estado, estado.contexto!, paso.condicion) ? paso.entonces : (paso.sino ?? []));
          break;
        default:
          pendientes.push(paso);
      }
    }
  };
  evaluar(definicion.efectos ?? []);

  if (anulado) {
    registrar(estado, { tipo: 'ataqueAnulado', jugador, atacante: atacante.carta, ataque: ataque.nombre });
    return [];
  }
  return [{ tipo: 'danoPrincipal', base }, ...pendientes.map((paso): Tarea => ({ tipo: 'paso', paso }))];
}

/** Tarea danoPrincipal: daño al defensor con Debilidad (+20) y PlusPower. */
export function aplicarDanoPrincipal(estado: EstadoDuelo, base: number | null): void {
  if (base === null) return;
  const { ataque, atacante, defensor } = ataqueEnCurso(estado);
  const cartaAtacante: CartaPokemon = cartaDe(estado, atacante.carta);
  const copiada = ataque.copia ? estado.definiciones[ataque.copia.carta] : undefined;
  const cartaOrigen = copiada?.categoria === 'Pokémon' ? copiada : cartaAtacante;
  const sinDebilidad = definicionAtaque(cartaOrigen, ataque.copia ? ataque.copia.indice : ataque.indice)?.sinDebilidad === true;
  const calculado = calcularDano(
    cartaAtacante,
    cartaDe(estado, defensor.carta),
    base + ataque.danoExtra,
    sinDebilidad ? [] : debilidadesDe(estado, defensor),
  );
  let dano = calculado.dano;
  // PlusPower: +10 si el ataque hace daño al defensor (después de la Debilidad).
  if (dano > 0) {
    dano += atacante.temporales.filter((t) => t.efecto === 'masDano').reduce((suma, t) => suma + t.cantidad, 0);
  }
  const hecho = hacerDano(estado, defensor, dano, 'ataque', { debilidad: calculado.debilidad, desdeRival: true, atacante });
  ataque.hizoDano = hecho > 0;
  if (defensor.efectos.ataqueRecibido?.turno === estado.turno) defensor.efectos.ataqueRecibido.dano = hecho;
}
