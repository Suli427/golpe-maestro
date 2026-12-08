// Objetivos de atraco: se siguen con los eventos que ve el jugador (nunca los ocultos del rival).

import type { EstadoEspecial } from '../cards/efectos';
import type { EventoVisible, IdJugador, Resultado, VistaJugador } from '../engine';
import { cartaPorId } from '../story/mazos';
import type { EstadoObjetivo, Objetivo } from './tipos';

/** Lo que hace falta recordar de un duelo para evaluar sus objetivos. */
export interface SeguimientoObjetivos {
  /** Turnos propios empezados. */
  turnosPropios: number;
  /** Nombres (del catálogo) de los Pokémon rivales que han quedado fuera de combate. */
  koRivales: string[];
  /** Pokémon propios que han quedado fuera de combate. */
  perdidos: number;
  /** Estados especiales que han recibido tus Pokémon. */
  estadosPropios: EstadoEspecial[];
  /** Veces que te has retirado (la acción de retirarse; Cambio no cuenta). */
  retiradas: number;
  /** Puntos que ha sumado el rival durante el duelo. */
  puntosRival: number;
}

export const SEGUIMIENTO_INICIAL: SeguimientoObjetivos = {
  turnosPropios: 0,
  koRivales: [],
  perdidos: 0,
  estadosPropios: [],
  retiradas: 0,
  puntosRival: 0,
};

/** Ids de instancia de tus cartas que ve tu vista: en juego (también las de debajo), en la mano y en el descarte. */
export function cartasPropias(vista: VistaJugador): Set<string> {
  const propio = vista.jugadores[vista.jugador];
  const enJuego = [propio.activo, ...propio.banca].flatMap((p) => (p ? [p.carta, ...p.debajo] : []));
  return new Set([...enJuego, ...vista.mano, ...propio.descarte]);
}

/**
 * Añade al seguimiento los eventos visibles de una acción.
 * `cartas` da el id de catálogo de cada instancia que aparece en ellos, y `propias` las
 * instancias del jugador (`cartasPropias` de su vista tras la acción): los eventos de estado
 * no dicen de quién es el Pokémon.
 */
export function seguirEventos(
  seguimiento: SeguimientoObjetivos,
  eventos: readonly EventoVisible[],
  cartas: Readonly<Record<string, string>>,
  jugador: IdJugador,
  propias: ReadonlySet<string>,
): SeguimientoObjetivos {
  const s = { ...seguimiento };
  for (const evento of eventos) {
    switch (evento.tipo) {
      case 'inicioTurno':
        if (evento.jugador === jugador) s.turnosPropios++;
        break;
      case 'ko': {
        if (evento.jugador === jugador) s.perdidos++;
        else {
          const id = cartas[evento.carta];
          if (id) s.koRivales = [...s.koRivales, cartaPorId(id).nombre];
        }
        if (evento.puntosPara !== jugador) s.puntosRival += evento.puntos;
        break;
      }
      case 'estado':
        if (propias.has(evento.carta)) s.estadosPropios = [...s.estadosPropios, evento.estado];
        break;
      case 'retirar':
        if (evento.jugador === jugador) s.retiradas++;
        break;
    }
  }
  return s;
}

/**
 * Estado de cada objetivo. Durante el duelo (`resultado` null) un objetivo puede estar
 * pendiente; al terminar, solo se cumplen si el jugador gana.
 */
export function evaluarObjetivos(
  objetivos: readonly Objetivo[],
  seguimiento: SeguimientoObjetivos,
  resultado: Resultado | null,
  jugador: IdJugador,
): EstadoObjetivo[] {
  const gana = resultado?.tipo === 'victoria' && resultado.ganador === jugador;
  return objetivos.map((objetivo): EstadoObjetivo => {
    let estado: EstadoObjetivo;
    switch (objetivo.tipo) {
      case 'ganarAntesDeTurno':
        estado = seguimiento.turnosPropios >= objetivo.turno ? 'fallido' : gana ? 'cumplido' : 'pendiente';
        break;
      case 'koCarta':
        estado = seguimiento.koRivales.includes(objetivo.nombre) ? 'cumplido' : 'pendiente';
        break;
      case 'sinPerderPokemon':
        estado = sinFallo(seguimiento.perdidos > 0, gana);
        break;
      case 'sinEstado':
        estado = sinFallo(seguimiento.estadosPropios.includes(objetivo.estado), gana);
        break;
      case 'sinRetirar':
        estado = sinFallo(seguimiento.retiradas > 0, gana);
        break;
      case 'sinPuntosRival':
        estado = sinFallo(seguimiento.puntosRival > 0, gana);
        break;
    }
    if (!resultado) return estado;
    return gana && estado === 'cumplido' ? 'cumplido' : 'fallido';
  });
}

/** Objetivo de «ganar sin que pase algo»: falla en cuanto pasa y se cumple al ganar. */
function sinFallo(paso: boolean, gana: boolean): EstadoObjetivo {
  return paso ? 'fallido' : gana ? 'cumplido' : 'pendiente';
}

/** Objetivos cumplidos al terminar el duelo. */
export function contarCumplidos(estados: readonly EstadoObjetivo[]): number {
  return estados.filter((e) => e === 'cumplido').length;
}

/** Cumplidos separados en normales y secretos. */
export function cumplidosPorClase(
  objetivos: readonly Objetivo[],
  estados: readonly EstadoObjetivo[],
): { normales: number; secretos: number } {
  let normales = 0;
  let secretos = 0;
  objetivos.forEach((o, i) => {
    if (estados[i] !== 'cumplido') return;
    if (o.secreto) secretos++;
    else normales++;
  });
  return { normales, secretos };
}

/** ¿Se muestra el texto del objetivo? Los secretos solo cuando se cumplen. */
export function objetivoVisible(objetivo: Objetivo, estado: EstadoObjetivo): boolean {
  return !objetivo.secreto || estado === 'cumplido';
}
