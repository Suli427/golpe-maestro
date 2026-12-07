// Validación de mazos según las reglas del proyecto.

import type { Carta } from '../cards/catalogo';
import { cartaJugable } from '../cards/registro';

export const TAMANO_MAZO = 20;
export const MAX_COPIAS = 2;

/** Devuelve la lista de errores del mazo; vacía si es legal. */
export function validarMazo(cartas: readonly Carta[]): string[] {
  const errores: string[] = [];

  if (cartas.length !== TAMANO_MAZO) {
    errores.push(`El mazo tiene ${cartas.length} cartas y debe tener ${TAMANO_MAZO}.`);
  }

  const copias = new Map<string, number>();
  for (const carta of cartas) copias.set(carta.nombre, (copias.get(carta.nombre) ?? 0) + 1);
  for (const [nombre, n] of copias) {
    if (n > MAX_COPIAS) errores.push(`Hay ${n} copias de ${nombre}; el máximo es ${MAX_COPIAS}.`);
  }

  if (!cartas.some((c) => c.categoria === 'Pokémon' && c.fase === 'Básico')) {
    errores.push('El mazo necesita al menos un Pokémon Básico.');
  }

  for (const carta of new Map(cartas.map((c) => [c.id, c])).values()) {
    if (carta.categoria === 'Energía' && carta.subtipo === 'Básica') {
      errores.push(`${carta.nombre} (${carta.id}): la Energía básica no va en el mazo, la genera la Zona de Energía.`);
    } else if (!cartaJugable(carta)) {
      errores.push(`${carta.nombre} (${carta.id}): sus efectos aún no están implementados.`);
    }
  }

  return errores;
}
