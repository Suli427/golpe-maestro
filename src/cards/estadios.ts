// Consultas puras sobre los Estadios, por id de catálogo: las usan el motor, la IA y la interfaz
// (que solo ven ids de catálogo). La parte que cambia el estado está en src/engine/estadio.ts.

import type { Carta, CartaPokemon } from './catalogo';
import type { DefinicionEstadio } from './efectos';
import { REGISTRO } from './registro';

/** Efecto continuo de una carta de Estadio por su id de catálogo, o null si no lo es. */
export function efectoEstadio(id: string | null | undefined): DefinicionEstadio | null {
  if (!id) return null;
  return REGISTRO[id]?.entrenador?.estadio ?? null;
}

/** ¿Es un Estadio (con su efecto en el registro)? */
export function esEstadio(id: string): boolean {
  return efectoEstadio(id) !== null;
}

/** ¿Afecta la regla a este Pokémon? (`salvoNombre`: no a los que llevan ese texto en el nombre). */
export function reglaAfecta(carta: Carta, regla: { salvoNombre?: string }): boolean {
  return regla.salvoNombre === undefined || !carta.nombre.includes(regla.salvoNombre);
}

/** ¿Le afecta a este Pokémon alguno de los efectos del Estadio? */
export function estadioAfecta(estadio: string | null | undefined, carta: Carta): boolean {
  const efecto = efectoEstadio(estadio);
  if (!efecto) return false;
  return [efecto.retiradaExtra, efecto.contadoresAlJugarBasico].some((regla) => regla !== undefined && reglaAfecta(carta, regla));
}

/** Coste de retirada de un Pokémon con el Estadio en juego (su id de catálogo o null). */
export function costeRetiradaCon(carta: CartaPokemon, estadio: string | null | undefined): number {
  const extra = efectoEstadio(estadio)?.retiradaExtra;
  return carta.costeRetirada + (extra && reglaAfecta(carta, extra) ? extra.cantidad : 0);
}

/** Id de catálogo del Estadio en juego según la vista de un jugador. */
export function idEstadioVisible(vista: { estadio: { carta: string } | null; cartas: Record<string, string> }): string | null {
  return vista.estadio ? (vista.cartas[vista.estadio.carta] ?? null) : null;
}
