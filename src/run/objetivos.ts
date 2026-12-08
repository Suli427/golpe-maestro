// Objetivos de atraco: se siguen con los eventos que ve el jugador (nunca los ocultos del rival).

import type { EventoVisible, IdJugador, Resultado } from '../engine';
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
}

export const SEGUIMIENTO_INICIAL: SeguimientoObjetivos = { turnosPropios: 0, koRivales: [], perdidos: 0 };

/**
 * Añade al seguimiento los eventos visibles de una acción.
 * `cartas` da el id de catálogo de cada instancia que aparece en ellos.
 */
export function seguirEventos(
  seguimiento: SeguimientoObjetivos,
  eventos: readonly EventoVisible[],
  cartas: Readonly<Record<string, string>>,
  jugador: IdJugador,
): SeguimientoObjetivos {
  let { turnosPropios, koRivales, perdidos } = seguimiento;
  for (const evento of eventos) {
    if (evento.tipo === 'inicioTurno' && evento.jugador === jugador) turnosPropios++;
    else if (evento.tipo === 'ko') {
      if (evento.jugador === jugador) perdidos++;
      else {
        const id = cartas[evento.carta];
        if (id) koRivales = [...koRivales, cartaPorId(id).nombre];
      }
    }
  }
  return { turnosPropios, koRivales, perdidos };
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
        estado = seguimiento.perdidos > 0 ? 'fallido' : gana ? 'cumplido' : 'pendiente';
        break;
    }
    if (!resultado) return estado;
    return gana && estado === 'cumplido' ? 'cumplido' : 'fallido';
  });
}

/** Objetivos cumplidos al terminar el duelo. */
export function contarCumplidos(estados: readonly EstadoObjetivo[]): number {
  return estados.filter((e) => e === 'cumplido').length;
}
