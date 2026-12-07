import { describe, expect, it } from 'vitest';
import { validarMazo } from './mazo';
import { ID, carta } from './pruebas/ayudas';

/** 20 cartas legales: 10 nombres distintos × 2. */
const ids = ['base1-7', 'base1-26', 'base1-28', 'base1-41', 'base1-47', 'base1-52', 'base1-60', 'base1-61', 'base1-65', 'base1-67'];
const legal = ids.flatMap((id) => [carta(id), carta(id)]);

describe('validarMazo', () => {
  it('acepta un mazo legal', () => {
    expect(validarMazo(legal)).toEqual([]);
  });

  it('exige 20 cartas', () => {
    expect(validarMazo(legal.slice(1))).toHaveLength(1);
  });

  it('no admite más de 2 copias por nombre, aunque sean de series distintas', () => {
    // Machop de Edición Básica y de Team Rocket se llaman igual.
    const mazo = [carta('base5-59'), ...legal.slice(1)];
    expect(validarMazo(mazo)).toEqual(['Hay 3 copias de Machop; el máximo es 2.']);
  });

  it('exige al menos un Pokémon Básico', () => {
    const sinBasicos = Array.from({ length: 20 }, (_, i) => carta(i % 2 ? ID.charmeleon : 'base1-30'));
    expect(validarMazo(sinBasicos)).toContain('El mazo necesita al menos un Pokémon Básico.');
  });

  it('rechaza cartas sin efecto implementado', () => {
    const mazo = [...legal.slice(0, 18), carta('base1-5'), carta('base1-81')]; // Clefairy (Metronome) y Energy Retrieval
    expect(validarMazo(mazo)).toEqual([
      'Clefairy (base1-5): sus efectos aún no están implementados.',
      'Energy Retrieval (base1-81): sus efectos aún no están implementados.',
    ]);
  });

  it('rechaza la Energía básica', () => {
    const mazo = [...legal.slice(0, 19), carta('base1-97')]; // Energía Lucha básica
    expect(validarMazo(mazo).some((e) => e.includes('Zona de Energía'))).toBe(true);
  });
});
