// Efectos visuales pasajeros del duelo (fase 7b): daño flotante, KO, monedas, Energía que se
// une y cartas que llegan a la mano. Salen de los eventos visibles de cada acción; la
// pantalla los dibuja con animaciones cortas (menos de 600 ms) que se apagan con
// prefers-reduced-motion. La franja y el historial siguen contando lo mismo con texto.

import type { TipoEnergia } from '../../cards/catalogo';
import type { EventoVisible, IdJugador } from '../../engine';

export type EfectoVisual =
  | { id: number; tipo: 'dano'; carta: string; valor: number; debilidad: boolean }
  | { id: number; tipo: 'ko'; carta: string; jugador: IdJugador }
  | { id: number; tipo: 'monedas'; jugador: IdJugador; caras: boolean[] }
  | { id: number; tipo: 'energia'; carta: string; energia: TipoEnergia | null }
  | { id: number; tipo: 'llegaMano'; carta: string };

/** Duración máxima de cualquier animación del duelo. */
export const DURACION_EFECTO_MS = 550;

let contador = 0;

/**
 * Efectos de los eventos visibles de una acción, vistos por `humano`. Las monedas seguidas de
 * un mismo jugador se juntan en un solo efecto («cara, cruz, cara»).
 */
export function efectosDeEventos(eventos: readonly EventoVisible[], humano: IdJugador): EfectoVisual[] {
  const efectos: EfectoVisual[] = [];
  for (const evento of eventos) {
    switch (evento.tipo) {
      case 'dano':
        if (evento.dano > 0) efectos.push({ id: ++contador, tipo: 'dano', carta: evento.carta, valor: evento.dano, debilidad: evento.debilidad });
        break;
      case 'ko':
        efectos.push({ id: ++contador, tipo: 'ko', carta: evento.carta, jugador: evento.jugador });
        break;
      case 'moneda': {
        const ultimo = efectos.at(-1);
        if (ultimo?.tipo === 'monedas' && ultimo.jugador === evento.jugador) ultimo.caras.push(evento.cara);
        else efectos.push({ id: ++contador, tipo: 'monedas', jugador: evento.jugador, caras: [evento.cara] });
        break;
      }
      case 'unirEnergia':
      case 'energiaExtra':
        efectos.push({ id: ++contador, tipo: 'energia', carta: evento.destino, energia: evento.energia });
        break;
      case 'unirEnergiaEspecial':
        efectos.push({ id: ++contador, tipo: 'energia', carta: evento.destino, energia: null });
        break;
      case 'robar':
        if (evento.jugador === humano && evento.carta) efectos.push({ id: ++contador, tipo: 'llegaMano', carta: evento.carta });
        break;
      case 'moverCarta':
        if (evento.jugador === humano && evento.a === 'mano' && evento.carta) efectos.push({ id: ++contador, tipo: 'llegaMano', carta: evento.carta });
        break;
      default:
        break;
    }
  }
  return efectos;
}
