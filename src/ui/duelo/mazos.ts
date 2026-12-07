// Mazos fijos del duelo de prueba (definidos en src/story/duelo-prueba.json).

import type { Carta, TipoEnergia } from '../../cards/catalogo';
import datos from '../../story/duelo-prueba.json';
import { cartaDeCatalogo } from '../catalogo';

export interface LadoDuelo {
  nombre: string;
  tiposEnergia: TipoEnergia[];
  mazo: Carta[];
}

function lado(d: { nombre: string; tiposEnergia: string[]; mazo: (string | number)[][] }): LadoDuelo {
  return {
    nombre: d.nombre,
    tiposEnergia: d.tiposEnergia as TipoEnergia[],
    mazo: d.mazo.flatMap(([id, copias]) => Array.from({ length: Number(copias) }, () => cartaDeCatalogo(String(id)))),
  };
}

export const JUGADOR = lado(datos.jugador);
export const RIVAL = lado(datos.rival);
export const TEXTOS_RESULTADO = datos.resultado;
