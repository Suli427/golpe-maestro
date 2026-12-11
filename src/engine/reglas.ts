// Constantes y cálculos de reglas (Pocket + reglamento de conversión de CLAUDE.md).

import type { CartaPokemon, PoderPokemon, TipoEnergia } from '../cards/catalogo';
import type { EstadoEspecial } from '../cards/efectos';
import type { Estados } from './tipos';

export const MANO_INICIAL = 5;
export const MAX_MANO = 10;
export const MAX_BANCA = 3;
export const PUNTOS_VICTORIA = 3;
/**
 * Al terminar este turno (contando los de los dos jugadores) sin ganador, el duelo es empate.
 * Pocket usa 50 en los combates en solitario, y aquí siempre se juega contra la IA.
 */
export const LIMITE_TURNOS = 50;
/** Bonificación de Debilidad: ×2 en la carta → +20 en Pocket. */
export const BONO_DEBILIDAD = 20;
/** Daño de Quemado en cada revisión (Pocket). */
export const DANO_QUEMADURA = 20;
/** Turnos 1 y 2: primer turno de cada jugador, sin evolución. */
export const ULTIMO_TURNO_SIN_EVOLUCION = 2;

/**
 * Comprueba si las Energías unidas pagan el coste. Primero se cubren los tipos
 * concretos y después las Incoloras con cualquier Energía sobrante.
 */
export function puedePagar(energias: readonly TipoEnergia[], coste: readonly TipoEnergia[]): boolean {
  const restantes = [...energias];
  let incoloras = 0;
  for (const tipo of coste) {
    if (tipo === 'Incoloro') {
      incoloras++;
      continue;
    }
    const i = restantes.indexOf(tipo);
    if (i === -1) return false;
    restantes.splice(i, 1);
  }
  return restantes.length >= incoloras;
}

/**
 * Energías de `tipo` unidas que no hacen falta para pagar el coste, pagando las
 * Incoloras primero con Energías de otros tipos.
 */
export function energiaExtra(energias: readonly TipoEnergia[], coste: readonly TipoEnergia[], tipo: TipoEnergia): number {
  const delTipo = energias.filter((t) => t === tipo).length;
  const otras = energias.length - delTipo;
  const costeDelTipo = coste.filter((c) => c === tipo).length;
  const costeOtros = coste.filter((c) => c !== tipo && c !== 'Incoloro').length;
  const incoloras = coste.filter((c) => c === 'Incoloro').length;
  const incolorasConElTipo = Math.max(0, incoloras - Math.max(0, otras - costeOtros));
  return Math.max(0, delTipo - costeDelTipo - incolorasConElTipo);
}

/**
 * Daño final contra el defensor: Debilidad +20 si hace daño; la Resistencia se ignora.
 * `debilidades` sustituye a las impresas del defensor (Conversion 1).
 */
export function calcularDano(
  atacante: CartaPokemon,
  defensor: CartaPokemon,
  danoBase: number,
  debilidades: readonly TipoEnergia[] = defensor.debilidades.map((d) => d.tipo),
): { dano: number; debilidad: boolean } {
  const debilidad = danoBase > 0 && debilidades.some((tipo) => atacante.tipos.includes(tipo));
  return { dano: danoBase + (debilidad ? BONO_DEBILIDAD : 0), debilidad };
}

/**
 * Puntos que da un Pokémon al quedar fuera de combate (los Premios que daba): 2 los Pokémon-ex
 * de la época EX y 1 el resto. GX, V y VMAX llegarán con sus épocas.
 */
export function puntosPorKO(carta: CartaPokemon): number {
  return carta.esEx ? 2 : 1;
}

/**
 * Estado que impide que funcione un Poder de ese tipo, o null si funciona. Regla de cada época:
 * - Poder Pokémon (era original): no funciona Dormido, Confundido ni Paralizado.
 * - Poké-Power (EX): no funciona con ningún estado especial, tampoco Envenenado ni Quemado.
 * - Poké-Body (EX): funciona siempre.
 * En la Banca no hay estados, así que allí siempre funciona.
 */
export function estadoQueAnulaPoder(tipo: PoderPokemon['tipo'], estados: Estados): EstadoEspecial | null {
  if (tipo === 'Poké-Body') return null;
  if (estados.rotacion !== null) return estados.rotacion;
  if (tipo === 'Poké-Power') {
    if (estados.veneno !== null) return 'envenenado';
    if (estados.quemado) return 'quemado';
  }
  return null;
}
