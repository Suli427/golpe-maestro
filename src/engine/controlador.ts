// Controlador de partida: hace jugar a dos participantes (IA, interfaz o políticas de test)
// dándoles solo su vista, sus acciones legales y sus eventos filtrados.

import type { Accion } from './acciones';
import { aplicarAccion } from './duelo';
import { AccionInvalida } from './errores';
import type { EstadoDuelo, Evento, IdJugador } from './tipos';
import { accionesLegalesDe, eventosVisibles, quienActua, vistaJugador, type EventoVisible, type VistaJugador } from './vista';

export interface Participante {
  /** Elige una de las acciones legales. */
  elegir(vista: VistaJugador, legales: readonly Accion[]): Accion;
  /** Recibe los eventos que ve tras cada acción (de cualquiera de los dos jugadores). */
  observar?(eventos: readonly EventoVisible[], cartas: Readonly<Record<string, string>>): void;
}

/** Forma canónica de una acción, para compararlas (el orden de la elección no importa). */
export function claveAccion(accion: Accion): string {
  const normal = accion.tipo === 'decidir' ? { ...accion, eleccion: [...accion.eleccion].sort() } : accion;
  return JSON.stringify(normal, Object.keys(normal).sort());
}

export function esLegal(accion: Accion, legales: readonly Accion[]): boolean {
  const clave = claveAccion(accion);
  return legales.some((a) => claveAccion(a) === clave);
}

export interface Paso {
  jugador: IdJugador;
  accion: Accion;
  estado: EstadoDuelo;
  eventos: Evento[];
}

/** Pide la siguiente acción al participante que debe actuar y la aplica. Rechaza acciones ilegales. */
export function avanzar(estado: EstadoDuelo, participantes: readonly [Participante, Participante]): Paso {
  const jugador = quienActua(estado)[0];
  if (jugador === undefined) throw new AccionInvalida('Nadie puede actuar: el duelo ha terminado.');
  const legales = accionesLegalesDe(estado, jugador);
  const accion = participantes[jugador].elegir(vistaJugador(estado, jugador), legales);
  if (!esLegal(accion, legales)) {
    throw new AccionInvalida(`El jugador ${jugador} ha intentado una acción ilegal: ${JSON.stringify(accion)}`);
  }
  const resultado = aplicarAccion(estado, accion);
  for (const indice of [0, 1] as const) {
    const visibles = eventosVisibles(resultado.estado, resultado.eventos, indice);
    participantes[indice].observar?.(visibles.eventos, visibles.cartas);
  }
  return { jugador, accion, estado: resultado.estado, eventos: resultado.eventos };
}

/**
 * Juega la partida hasta el final (o hasta `maxAcciones`, por seguridad) y devuelve el
 * estado final y el número de acciones aplicadas.
 */
export function jugarPartida(
  inicial: EstadoDuelo,
  participantes: readonly [Participante, Participante],
  opciones: { maxAcciones?: number; alAplicar?: (paso: Paso) => void } = {},
): { estado: EstadoDuelo; acciones: number } {
  const maximo = opciones.maxAcciones ?? 5000;
  let estado = inicial;
  let acciones = 0;
  while (estado.fase !== 'terminado') {
    if (acciones >= maximo) throw new Error(`La partida no ha terminado tras ${maximo} acciones.`);
    const paso = avanzar(estado, participantes);
    opciones.alAplicar?.(paso);
    estado = paso.estado;
    acciones++;
  }
  return { estado, acciones };
}
