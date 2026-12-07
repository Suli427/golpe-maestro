// Ayudas para los tests de la IA: política al azar y partidas de prueba. Solo para tests.

import type { Accion } from '../engine/acciones';
import type { Participante } from '../engine/controlador';
import type { ConfigDuelo } from '../engine/duelo';
import { crearRng, enteroEntre } from '../engine/rng';
import {
  MAZO_AGUA_PSIQUICO,
  MAZO_ENTRENADORES_AGUA,
  MAZO_ENTRENADORES_FUEGO,
  MAZO_FUEGO_PLANTA,
  MAZO_FUEGO_RAYO,
  MAZO_LUCHA_AGUA,
  MAZO_PODERES_AGUA,
  MAZO_PODERES_PLANTA,
} from '../engine/pruebas/mazos';

/**
 * Política al azar con su propio RNG: elige cualquier acción legal. Para que la partida
 * termine, no usa más de 3 poderes por turno.
 */
export function crearAlAzar(semilla: number): Participante {
  let rng = crearRng(semilla);
  let turno = -1;
  let poderes = 0;
  return {
    elegir(vista, legales) {
      if (vista.turno !== turno) {
        turno = vista.turno;
        poderes = 0;
      }
      const opciones = poderes >= 3 ? legales.filter((a) => a.tipo !== 'usarPoder') : [...legales];
      const tirada = enteroEntre(rng, 0, opciones.length - 1);
      rng = tirada.rng;
      const accion: Accion = opciones[tirada.valor]!;
      if (accion.tipo === 'usarPoder') poderes++;
      return accion;
    },
  };
}

type Mazos = Pick<ConfigDuelo, 'mazos' | 'tiposEnergia'>;

/** Parejas de mazos de los tests del motor. */
export const PAREJAS: Mazos[] = [
  { mazos: [MAZO_LUCHA_AGUA, MAZO_FUEGO_RAYO], tiposEnergia: [['Lucha', 'Agua'], ['Fuego', 'Rayo', 'Agua']] },
  { mazos: [MAZO_FUEGO_PLANTA, MAZO_AGUA_PSIQUICO], tiposEnergia: [['Fuego', 'Planta'], ['Agua', 'Psíquico']] },
  { mazos: [MAZO_ENTRENADORES_FUEGO, MAZO_ENTRENADORES_AGUA], tiposEnergia: [['Fuego'], ['Agua']] },
  { mazos: [MAZO_PODERES_AGUA, MAZO_PODERES_PLANTA], tiposEnergia: [['Agua', 'Psíquico', 'Rayo'], ['Planta', 'Fuego', 'Lucha']] },
];

/** Configuración de la partida `n`: alterna parejas de mazos y qué mazo lleva cada asiento. */
export function configPartida(n: number): { config: ConfigDuelo; mazoDeIA: 0 | 1 } {
  const pareja = PAREJAS[n % PAREJAS.length]!;
  const invertir = Math.floor(n / PAREJAS.length) % 2 === 1;
  const config: ConfigDuelo = invertir
    ? { mazos: [pareja.mazos[1], pareja.mazos[0]], tiposEnergia: [pareja.tiposEnergia[1], pareja.tiposEnergia[0]], semilla: 1000 + n }
    : { ...pareja, semilla: 1000 + n };
  return { config, mazoDeIA: invertir ? 1 : 0 };
}
