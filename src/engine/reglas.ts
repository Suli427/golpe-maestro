// Constantes y cálculos de reglas (Pocket + reglamento de conversión de CLAUDE.md).

import type { Ataque, CartaPokemon, TipoEnergia } from '../cards/catalogo';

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

/** Un ataque está soportado si no tiene texto y su daño es un número fijo. */
export function ataqueSoportado(ataque: Ataque): boolean {
  return ataque.texto === null && ataque.dano !== null && /^\d+$/.test(ataque.dano);
}

/** Daño impreso de un ataque soportado. */
export function danoFijo(ataque: Ataque): number {
  return Number(ataque.dano);
}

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

/** Daño final contra el defensor: Debilidad +20 si hace daño; la Resistencia se ignora. */
export function calcularDano(
  atacante: CartaPokemon,
  defensor: CartaPokemon,
  danoBase: number,
): { dano: number; debilidad: boolean } {
  const debilidad =
    danoBase > 0 && defensor.debilidades.some((d) => atacante.tipos.includes(d.tipo));
  return { dano: danoBase + (debilidad ? BONO_DEBILIDAD : 0), debilidad };
}

/**
 * Puntos que da un Pokémon al quedar fuera de combate (los Premios que daba).
 * En la era original todos daban 1; EX, GX, V, ex y VMAX llegarán con sus épocas.
 */
export function puntosPorKO(_carta: CartaPokemon): number {
  return 1;
}
