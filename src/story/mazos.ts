// Mazos de las runs (src/story/run-*-mazos.json): los iniciales del jugador y los de los rivales.

import { cartaPorId } from '../cards/datos';
import type { Carta, TipoEnergia } from '../cards/catalogo';
import datos from './run-a-mazos.json';
import datosRunB from './run-b-mazos.json';

export { cartaPorId };

export interface MazoDefinido {
  nombre: string;
  tiposEnergia: TipoEnergia[];
  /** Pares [id de catálogo, copias]. */
  lista: [string, number][];
}

export type NombreMazoRunA = keyof typeof datos;

type MazoJson = { nombre: string; tiposEnergia: string[]; mazo: (string | number)[][] };

function leerMazos<K extends string>(json: Record<K, MazoJson>): Record<K, MazoDefinido> {
  return Object.fromEntries(
    Object.entries<MazoJson>(json).map(([clave, d]) => [
      clave,
      { nombre: d.nombre, tiposEnergia: d.tiposEnergia as TipoEnergia[], lista: d.mazo.map(([id, n]) => [String(id), Number(n)]) },
    ]),
  ) as Record<K, MazoDefinido>;
}

export const MAZOS_RUN_A: Record<NombreMazoRunA, MazoDefinido> = leerMazos(datos);

export type NombreMazoRunB = keyof typeof datosRunB;

/** Mazos de la run B (Team Aqua y Team Magma, época EX). */
export const MAZOS_RUN_B: Record<NombreMazoRunB, MazoDefinido> = leerMazos(datosRunB);

/** Cartas del catálogo de una lista [id, copias]. */
export function cartasDe(lista: readonly (readonly [string, number])[]): Carta[] {
  return lista.flatMap(([id, copias]) => {
    const carta = cartaPorId(id);
    return Array.from({ length: copias }, () => carta);
  });
}
