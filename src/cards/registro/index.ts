// Registro de efectos de todas las cartas, indexado por id de catálogo,
// y consultas sobre qué cartas se pueden usar.

import type { Ataque, Carta, CartaPokemon } from '../catalogo';
import type { DefinicionAtaque, RegistroCarta } from '../efectos';
import { REGISTRO_BASE1 } from './base1';
import { REGISTRO_BASE5 } from './base5';
import { REGISTRO_EX1 } from './ex1';
import { REGISTRO_EX3 } from './ex3';
import { REGISTRO_EX4 } from './ex4';

export const REGISTRO: Readonly<Record<string, RegistroCarta>> = {
  ...REGISTRO_BASE1,
  ...REGISTRO_BASE5,
  ...REGISTRO_EX1,
  ...REGISTRO_EX3,
  ...REGISTRO_EX4,
};

/**
 * Power Saver: si un Poké-Body de la carta le impide atacar sin bastantes Pokémon de su equipo en
 * juego, el texto del nombre y el mínimo (contando los dos lados y a sí mismo).
 */
export function requisitoDeEquipo(carta: CartaPokemon): { nombre: string; minimo: number } | null {
  for (const poder of Object.values(REGISTRO[carta.id]?.poderes ?? {})) {
    if (poder.tipo === 'pasivo' && poder.efecto.tipo === 'requiereEquipo') return { nombre: poder.efecto.nombre, minimo: poder.efecto.minimo };
  }
  return null;
}

/** Un ataque simple (sin texto y con daño fijo) funciona sin entrada en el registro. */
export function ataqueSimple(ataque: Ataque): boolean {
  return ataque.texto === null && ataque.dano !== null && /^\d+$/.test(ataque.dano);
}

/**
 * Definición ejecutable del ataque `indice` de la carta, o null si no está implementado.
 */
export function definicionAtaque(
  carta: CartaPokemon,
  indice: number,
  registro: Readonly<Record<string, RegistroCarta>> = REGISTRO,
): DefinicionAtaque | null {
  const ataque = carta.ataques[indice];
  if (!ataque) return null;
  const registrado = registro[carta.id]?.ataques?.[indice];
  if (registrado) return registrado;
  return ataqueSimple(ataque) ? { nombre: ataque.nombre } : null;
}

/**
 * Una carta es jugable si todo lo que hace está implementado. Las que no lo son
 * no pueden aparecer en ningún mazo.
 */
export function cartaJugable(carta: Carta, registro: Readonly<Record<string, RegistroCarta>> = REGISTRO): boolean {
  const entrada = registro[carta.id];
  switch (carta.categoria) {
    case 'Pokémon':
      return (
        carta.ataques.every((_, i) => definicionAtaque(carta, i, registro) !== null) &&
        carta.poderes.every((_, i) => entrada?.poderes?.[i] !== undefined)
      );
    case 'Entrenador':
      return entrada?.entrenador !== undefined;
    case 'Energía':
      // La Energía básica no va en el mazo: la genera la Zona de Energía.
      return carta.subtipo === 'Especial' && entrada?.energiaEspecial !== undefined;
  }
}
