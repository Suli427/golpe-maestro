import { describe, expect, it } from 'vitest';
import { MAZOS_RUN_A } from '../../story/mazos';
import { erroresCortos } from './erroresMazo';

const ABRA = 'base1-43';
const KADABRA = 'base1-32';
const BILL = 'base1-91';

/** El mazo inicial de la run A como lista de ids: 20 cartas legales. */
const INICIAL = MAZOS_RUN_A.inicial.lista.flatMap(([id, n]) => Array.from({ length: n }, () => id));

describe('Errores del editor en frases cortas', () => {
  it('un mazo correcto no tiene errores', () => {
    expect(INICIAL).toHaveLength(20);
    expect(erroresCortos(INICIAL, ['Psíquico'])).toEqual([]);
  });

  it('dice cuántas cartas faltan o sobran', () => {
    expect(erroresCortos(INICIAL.slice(0, 19), ['Psíquico'])).toEqual(['Falta 1 carta.']);
    expect(erroresCortos([ABRA], ['Psíquico'])).toEqual(['Faltan 19 cartas.']);
    expect(erroresCortos([...INICIAL, KADABRA], ['Psíquico'])).toEqual(['Sobra 1 carta.']);
    expect(erroresCortos([...INICIAL, KADABRA, ...INICIAL.slice(0, 1)], ['Psíquico'])).toEqual(['Sobran 2 cartas.', 'Máximo 2 copias de Abra.']);
  });

  it('explica las copias de más, el Básico que falta y los tipos de la Zona', () => {
    expect(erroresCortos([ABRA, ABRA, ABRA], ['Psíquico'])).toContain('Máximo 2 copias de Abra.');
    expect(erroresCortos([BILL, KADABRA], ['Psíquico'])).toContain('Falta un Pokémon Básico.');
    expect(erroresCortos(INICIAL, [])).toEqual(['Elige 1 o 2 tipos de Energía.']);
    expect(erroresCortos(INICIAL, ['Agua', 'Fuego', 'Rayo'])).toEqual(['Elige 1 o 2 tipos de Energía.']);
  });
});
