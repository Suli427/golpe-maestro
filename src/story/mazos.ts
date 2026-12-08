// Mazos de la run A (src/story/run-a-mazos.json): el inicial del jugador y los de los rivales.

import datosCatalogo from '../../data/era-original.json';
import type { Carta, Catalogo, TipoEnergia } from '../cards/catalogo';
import datos from './run-a-mazos.json';

const porId = new Map((datosCatalogo as Catalogo).cartas.map((c) => [c.id, c]));

export interface MazoDefinido {
  nombre: string;
  tiposEnergia: TipoEnergia[];
  /** Pares [id de catálogo, copias]. */
  lista: [string, number][];
}

export type NombreMazoRunA = keyof typeof datos;

export const MAZOS_RUN_A: Record<NombreMazoRunA, MazoDefinido> = Object.fromEntries(
  Object.entries(datos).map(([clave, d]) => [
    clave,
    { nombre: d.nombre, tiposEnergia: d.tiposEnergia as TipoEnergia[], lista: d.mazo.map(([id, n]) => [String(id), Number(n)]) },
  ]),
) as Record<NombreMazoRunA, MazoDefinido>;

/** Carta del catálogo por su id. */
export function cartaPorId(id: string): Carta {
  const carta = porId.get(id);
  if (!carta) throw new Error(`No existe la carta ${id} en el catálogo.`);
  return carta;
}

/** Cartas del catálogo de una lista [id, copias]. */
export function cartasDe(lista: readonly (readonly [string, number])[]): Carta[] {
  return lista.flatMap(([id, copias]) => {
    const carta = cartaPorId(id);
    return Array.from({ length: copias }, () => carta);
  });
}
