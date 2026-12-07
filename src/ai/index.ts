// IA rival heurística: elige acciones por prioridades y cada jefe ajusta sus pesos.
// Solo usa la vista del jugador (vistaJugador) y sus acciones legales, nunca el estado.

import type { Participante } from '../engine/controlador';
import { elegirAccion, MEMORIA_INICIAL, type MemoriaIA } from './ia';
import { EQUILIBRADA, type PesosIA } from './pesos';

export { elegirAccion, MEMORIA_INICIAL, type MemoriaIA } from './ia';
export { EQUILIBRADA, AGRESIVA, type PesosIA } from './pesos';

/** Participante controlado por la IA, que guarda su memoria entre acciones. */
export function crearIA(pesos: PesosIA = EQUILIBRADA): Participante {
  let memoria: MemoriaIA = MEMORIA_INICIAL;
  return {
    elegir(vista, legales) {
      const resultado = elegirAccion(vista, legales, pesos, memoria);
      memoria = resultado.memoria;
      return resultado.accion;
    },
  };
}
