// Mazos fijos del duelo de prueba (definidos en src/story/duelo-prueba.json).

import type { Carta, TipoEnergia } from '../../cards/catalogo';
import datos from '../../story/duelo-prueba.json';
import { cartaDeCatalogo } from '../catalogo';

export interface LadoDuelo {
  nombre: string;
  tiposEnergia: TipoEnergia[];
  /** Cartas del mazo: se leen del catálogo al pedirlas (la era original ya debe estar cargada). */
  readonly mazo: Carta[];
}

function lado(d: { nombre: string; tiposEnergia: string[]; mazo: (string | number)[][] }): LadoDuelo {
  let mazo: Carta[] | null = null;
  return {
    nombre: d.nombre,
    tiposEnergia: d.tiposEnergia as TipoEnergia[],
    get mazo() {
      mazo ??= d.mazo.flatMap(([id, copias]) => Array.from({ length: Number(copias) }, () => cartaDeCatalogo(String(id))));
      return mazo;
    },
  };
}

export const JUGADOR = lado(datos.jugador);
export const RIVAL = lado(datos.rival);
export const TEXTOS_RESULTADO = datos.resultado;
