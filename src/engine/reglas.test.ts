import { describe, expect, it } from 'vitest';
import { calcularDano, energiaExtra, puedePagar, puntosPorKO } from './reglas';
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

describe('energiaExtra', () => {
  it('cuenta las Energías del tipo que sobran tras pagar, usando primero otras para las Incoloras', () => {
    // Water Gun de Poliwrath: [Agua, Agua, Incoloro].
    const coste = ['Agua', 'Agua', 'Incoloro'] as const;
    expect(energiaExtra(['Agua', 'Agua', 'Agua'], coste, 'Agua')).toBe(0);
    expect(energiaExtra(['Agua', 'Agua', 'Lucha', 'Agua'], coste, 'Agua')).toBe(1);
    expect(energiaExtra(['Agua', 'Agua', 'Agua', 'Agua', 'Agua'], coste, 'Agua')).toBe(2);
    expect(energiaExtra(['Agua', 'Agua', 'Fuego', 'Fuego'], coste, 'Agua')).toBe(0);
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
