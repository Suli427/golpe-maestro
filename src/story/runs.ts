// Runs disponibles: escenas (src/story/run-*.json) unidas a sus mazos.

import type { DefinicionRun, Escena } from '../run/tipos';
import { MAZOS_RUN_A } from './mazos';
import datosRunA from './run-a.json';

export const RUN_A: DefinicionRun = {
  id: datosRunA.id,
  nombre: datosRunA.nombre,
  ciudad: datosRunA.ciudad,
  lugares: datosRunA.lugares as DefinicionRun['lugares'],
  series: datosRunA.series,
  mazosIniciales: datosRunA.mazosIniciales,
  personajes: datosRunA.personajes,
  mazos: MAZOS_RUN_A,
  escenas: datosRunA.escenas as Escena[],
  fin: datosRunA.fin,
  resultadoDuelo: datosRunA.resultadoDuelo,
};

/** Runs que se pueden elegir, con su descripción para la pantalla de selección. */
export const RUNS: { definicion: DefinicionRun; descripcion: string }[] = [
  { definicion: RUN_A, descripcion: datosRunA.descripcion },
];
