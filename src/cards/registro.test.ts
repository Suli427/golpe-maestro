import { describe, expect, it } from 'vitest';
import datosCatalogo from '../../data/era-original.json';
import datosEx from '../../data/era-ex.json';
import type { Catalogo } from './catalogo';
import { REGISTRO, ataqueSimple, cartaJugable, definicionAtaque } from './registro';

const catalogo = datosCatalogo as Catalogo;
const porId = new Map([...catalogo.cartas, ...(datosEx as Catalogo).cartas].map((c) => [c.id, c]));
const pokemonBase1 = catalogo.cartas.filter((c) => c.serie === 'base1' && c.categoria === 'Pokémon');

describe('Registro de efectos', () => {
  it('cada entrada apunta a una carta y a un ataque que existen, con el mismo nombre', () => {
    for (const [id, entrada] of Object.entries(REGISTRO)) {
      const carta = porId.get(id);
      expect(carta, id).toBeDefined();
      if (carta?.categoria !== 'Pokémon') continue;
      for (const [indice, definicion] of Object.entries(entrada.ataques ?? {})) {
        expect(carta.ataques[Number(indice)]?.nombre, `${id} ataque ${indice}`).toBe(definicion.nombre);
      }
    }
  });

  it('no registra ataques simples (sin texto y con daño fijo), que funcionan sin entrada', () => {
    for (const [id, entrada] of Object.entries(REGISTRO)) {
      const carta = porId.get(id);
      if (carta?.categoria !== 'Pokémon') continue;
      for (const indice of Object.keys(entrada.ataques ?? {})) {
        expect(ataqueSimple(carta.ataques[Number(indice)]!), `${id} ataque ${indice}`).toBe(false);
      }
    }
  });

  it('implementa los 114 ataques de los Pokémon de base1', () => {
    const fuera: string[] = [];
    let total = 0;
    for (const carta of pokemonBase1) {
      if (carta.categoria !== 'Pokémon') continue;
      carta.ataques.forEach((ataque, i) => {
        total++;
        if (definicionAtaque(carta, i) === null) fuera.push(`${carta.id} ${ataque.nombre}`);
      });
    }
    expect(total).toBe(114);
    expect(fuera).toEqual([]);
  });

  it('una carta solo es jugable si todos sus ataques y Poderes están implementados', () => {
    const jugable = (id: string) => cartaJugable(porId.get(id)!);
    expect(jugable('base1-7')).toBe(true); // Hitmonchan: ataques simples
    expect(jugable('base1-58')).toBe(true); // Pikachu: Thunder Jolt registrado
    expect(jugable('base1-5')).toBe(true); // Clefairy: Metronome registrado
    expect(jugable('base1-4')).toBe(true); // Charizard: Poder Energy Burn registrado
    expect(cartaJugable(porId.get('base1-8')!, {})).toBe(false); // Machamp sin su Poder registrado
    expect(jugable('base1-91')).toBe(true); // Bill: Entrenador registrado
    expect(jugable('base1-96')).toBe(true); // Doble Incolora: Energía especial registrada
    expect(jugable('base1-70')).toBe(false); // Clefairy Doll: con Fósil
    expect(jugable('base1-81')).toBe(false); // Energy Retrieval: excluida
    expect(jugable('base1-97')).toBe(false); // Energía básica: no va en el mazo
    expect(jugable('base2-1')).toBe(false); // Clefable de Jungla: aún sin registro
  });

  it('los 69 Pokémon de base1 son jugables, con sus 6 Poderes Pokémon registrados', () => {
    expect(pokemonBase1).toHaveLength(69);
    expect(pokemonBase1.filter((c) => !cartaJugable(c)).map((c) => c.nombre)).toEqual([]);
    const poderes = pokemonBase1.flatMap((c) =>
      c.categoria === 'Pokémon' ? c.poderes.map((p, i) => [p.nombre, REGISTRO[c.id]?.poderes?.[i]?.nombre]) : [],
    );
    expect(poderes).toEqual([
      ['Damage Swap', 'Damage Swap'],
      ['Rain Dance', 'Rain Dance'],
      ['Energy Burn', 'Energy Burn'],
      ['Strikes Back', 'Strikes Back'],
      ['Energy Trans', 'Energy Trans'],
      ['Buzzap', 'Buzzap'],
    ]);
  });

  it('registra todos los Entrenadores de base1 menos Clefairy Doll y Energy Retrieval, con cuentaComoPartidario explícito', () => {
    const entrenadores = catalogo.cartas.filter((c) => c.serie === 'base1' && c.categoria === 'Entrenador');
    expect(entrenadores.filter((c) => !cartaJugable(c)).map((c) => c.nombre)).toEqual(['Clefairy Doll', 'Energy Retrieval']);
    const partidarios = entrenadores
      .filter((c) => REGISTRO[c.id]?.entrenador?.cuentaComoPartidario === true)
      .map((c) => c.nombre);
    // Regla general: muestran a una persona. Excepciones: Super Energy Removal, Energy Removal y Gust of Wind.
    expect(partidarios).toEqual([
      'Impostor Professor Oak',
      'Lass',
      'Pokémon Breeder',
      'Pokémon Trader',
      'Super Energy Removal',
      'Professor Oak',
      'Bill',
      'Energy Removal',
      'Gust of Wind',
    ]);
    for (const c of entrenadores.filter((c) => cartaJugable(c))) {
      expect(typeof REGISTRO[c.id]?.entrenador?.cuentaComoPartidario, c.nombre).toBe('boolean');
    }
  });
  it('base5: son jugables los Pokémon cuyos ataques y Poderes salen con los bloques actuales', () => {
    const pokemonBase5 = catalogo.cartas.filter((c) => c.serie === 'base5' && c.categoria === 'Pokémon');
    const jugables = [...new Set(pokemonBase5.filter((c) => cartaJugable(c)).map((c) => c.nombre))].sort();
    expect(jugables).toEqual(
      [
        'Dark Alakazam', 'Dark Blastoise', 'Dark Charizard', 'Dark Charmeleon', 'Dark Dragonair', 'Dark Dragonite', 'Dark Hypno', 'Dark Kadabra', 'Dark Magneton', 'Dark Slowbro', 'Dark Flareon', 'Dark Gloom', 'Dark Golduck',
        'Dark Jolteon', 'Dark Persian', 'Dark Raichu', 'Dark Raticate', 'Dark Vaporeon',
        'Charmander', 'Dratini', 'Drowzee', 'Eevee', 'Ekans', 'Grimer', 'Koffing', 'Machop', 'Magnemite', 'Mankey',
        'Oddish', 'Ponyta', 'Porygon', 'Psyduck', 'Slowpoke', 'Squirtle', 'Voltorb', 'Zubat',
      ].sort(),
    );
    // Rattata (Trickery cambia un Premio) queda excluido: Dark Raticate evoluciona del de base1.
    expect(cartaJugable(porId.get('base5-66')!)).toBe(false);
    // Las cartas holo y no holo comparten entrada.
    expect(REGISTRO['base5-3']).toBe(REGISTRO['base5-20']);
  });

  it('base5: Entrenadores registrados y excluidos, con cuentaComoPartidario según la ilustración', () => {
    const entrenadores = catalogo.cartas.filter((c) => c.serie === 'base5' && c.categoria === 'Entrenador');
    const jugables = entrenadores.filter((c) => cartaJugable(c));
    expect(jugables.map((c) => [c.nombre, REGISTRO[c.id]?.entrenador?.cuentaComoPartidario])).toEqual([
      ["The Boss's Way", true],
      ["Imposter Oak's Revenge", true],
      ['Nightly Garbage Run', false],
      ['Sleep!', false],
    ]);
    // Excluidas: Here Comes Team Rocket! (no hay Premios) y Challenge!.
    for (const id of ['base5-15', 'base5-71', 'base5-74']) expect(REGISTRO[id], id).toBeUndefined();
  });
});
