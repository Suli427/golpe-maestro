// Cadenas de evolución del catálogo: de qué Básico viene cada Fase 2.
// Lo usa Pokémon Breeder, que pone una Fase 2 sobre su Básico aunque la Fase 1
// no esté en el mazo.

import datosCatalogo from '../../data/era-original.json';
import type { Catalogo } from './catalogo';

const catalogo = datosCatalogo as Catalogo;

const evolucionaDe = new Map<string, string>();
for (const carta of catalogo.cartas) {
  if (carta.categoria === 'Pokémon' && carta.evolucionaDe) evolucionaDe.set(carta.nombre, carta.evolucionaDe);
}

/** Nombre del Básico del que viene una Fase 2 (p. ej. "Charizard" → "Charmander"), o null. */
export function basicoDeFase2(nombre: string): string | null {
  const fase1 = evolucionaDe.get(nombre);
  return fase1 === undefined ? null : (evolucionaDe.get(fase1) ?? null);
}
