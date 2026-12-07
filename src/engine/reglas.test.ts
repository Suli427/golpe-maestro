import { describe, expect, it } from 'vitest';
import { ataqueSoportado, calcularDano, puedePagar, puntosPorKO } from './reglas';
import { ID, pokemon } from './pruebas/ayudas';

describe('puedePagar', () => {
  it('los tipos concretos necesitan Energía de ese tipo', () => {
    expect(puedePagar(['Lucha'], ['Lucha'])).toBe(true);
    expect(puedePagar(['Agua'], ['Lucha'])).toBe(false);
  });

  it('las Incoloras se pagan con cualquier Energía sobrante', () => {
    expect(puedePagar(['Agua', 'Fuego'], ['Incoloro', 'Incoloro'])).toBe(true);
    expect(puedePagar(['Lucha', 'Lucha', 'Agua'], ['Lucha', 'Lucha', 'Incoloro'])).toBe(true);
    expect(puedePagar(['Lucha', 'Agua'], ['Lucha', 'Lucha', 'Incoloro'])).toBe(false);
    expect(puedePagar(['Lucha', 'Lucha'], ['Lucha', 'Lucha', 'Incoloro'])).toBe(false);
  });

  it('un coste vacío siempre se puede pagar', () => {
    expect(puedePagar([], [])).toBe(true);
  });
});

describe('ataqueSoportado', () => {
  it('solo admite daño fijo sin texto', () => {
    const base = { nombre: 'X', coste: [] };
    expect(ataqueSoportado({ ...base, dano: '30', texto: null })).toBe(true);
    expect(ataqueSoportado({ ...base, dano: '30+', texto: null })).toBe(false);
    expect(ataqueSoportado({ ...base, dano: '10×', texto: null })).toBe(false);
    expect(ataqueSoportado({ ...base, dano: '30', texto: 'Flip a coin.' })).toBe(false);
    expect(ataqueSoportado({ ...base, dano: null, texto: null })).toBe(false);
  });
});

describe('calcularDano', () => {
  it('la Debilidad suma 20 (no multiplica por 2)', () => {
    // Machop (Lucha) contra Rattata (debilidad Lucha).
    expect(calcularDano(pokemon(ID.machop), pokemon(ID.rattata), 20)).toEqual({ dano: 40, debilidad: true });
  });

  it('sin Debilidad el daño es el impreso', () => {
    expect(calcularDano(pokemon(ID.rattata), pokemon(ID.machop), 20)).toEqual({ dano: 20, debilidad: false });
  });

  it('la Resistencia se ignora', () => {
    // Charizard tiene Resistencia a Lucha (-30), que no se aplica.
    expect(pokemon(ID.charizard)).toBeDefined();
    expect(calcularDano(pokemon(ID.machop), pokemon(ID.charizard), 20).dano).toBe(20);
  });
});

describe('puntosPorKO', () => {
  it('en la era original todo Pokémon da 1 punto', () => {
    expect(puntosPorKO(pokemon(ID.charizard))).toBe(1);
    expect(puntosPorKO(pokemon(ID.rattata))).toBe(1);
  });
});
