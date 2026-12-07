import { describe, expect, it } from 'vitest';
import { textoVisible, type CartaEntrenador, type CartaPokemon, type Traduccion } from './catalogo';

const pokemon: CartaPokemon = {
  id: 'base1-4',
  serie: 'base1',
  numero: '4',
  nombre: 'Charizard',
  rareza: 'Rare Holo',
  imagen: { pequena: 'p.png', grande: 'g.png' },
  categoria: 'Pokémon',
  ps: 120,
  tipos: ['Fuego'],
  fase: 'Fase 2',
  evolucionaDe: 'Charmeleon',
  poderes: [{ nombre: 'Energy Burn', tipo: 'Poder Pokémon', texto: 'Power text' }],
  ataques: [{ nombre: 'Fire Spin', coste: ['Fuego'], dano: '100', texto: 'Attack text' }],
  debilidades: [{ tipo: 'Agua', valor: '×2' }],
  costeRetirada: 3,
};

const entrenador: CartaEntrenador = {
  id: 'base1-91',
  serie: 'base1',
  numero: '91',
  nombre: 'Bill',
  rareza: 'Common',
  imagen: { pequena: 'p.png', grande: 'g.png' },
  categoria: 'Entrenador',
  subtipo: null,
  texto: 'Draw 2 cards.',
};

const pendiente: Traduccion = {
  origen: 'pendiente',
  nombre: null,
  poderes: null,
  ataques: null,
  texto: null,
};

describe('textoVisible', () => {
  it('sin traducción muestra el inglés', () => {
    const visible = textoVisible(pokemon);
    expect(visible.nombre).toBe('Charizard');
    expect(visible.poderes).toEqual([{ nombre: 'Energy Burn', texto: 'Power text' }]);
    expect(visible.ataques).toEqual([{ nombre: 'Fire Spin', texto: 'Attack text' }]);
    expect(visible.enEspanol).toBe(false);
  });

  it('una traducción pendiente se trata como si no existiera', () => {
    expect(textoVisible(pokemon, pendiente)).toEqual(textoVisible(pokemon));
  });

  it('con traducción muestra el español', () => {
    const visible = textoVisible(pokemon, {
      origen: 'manual',
      nombre: 'Charizard',
      poderes: [{ nombre: 'Quemar Energía', texto: 'Texto del poder' }],
      ataques: [{ nombre: 'Giro Fuego', texto: 'Texto del ataque' }],
      texto: null,
    });
    expect(visible.poderes).toEqual([{ nombre: 'Quemar Energía', texto: 'Texto del poder' }]);
    expect(visible.ataques).toEqual([{ nombre: 'Giro Fuego', texto: 'Texto del ataque' }]);
    expect(visible.enEspanol).toBe(true);
  });

  it('con solo el nombre de TCGdex, usa ese nombre y el resto en inglés', () => {
    const visible = textoVisible(
      { ...pokemon, nombre: 'Nidoran ♂' },
      { origen: 'tcgdex-nombre', nombre: 'Nidoran macho', poderes: null, ataques: null, texto: null },
    );
    expect(visible.nombre).toBe('Nidoran macho');
    expect(visible.ataques).toEqual([{ nombre: 'Fire Spin', texto: 'Attack text' }]);
    expect(visible.enEspanol).toBe(false);
  });

  it('si a la traducción le falta un campo, usa el inglés en ese campo', () => {
    const visible = textoVisible(pokemon, {
      origen: 'manual',
      nombre: null,
      poderes: null,
      ataques: [{ nombre: 'Giro Fuego', texto: null }],
      texto: null,
    });
    expect(visible.nombre).toBe('Charizard');
    expect(visible.poderes[0]?.nombre).toBe('Energy Burn');
    expect(visible.ataques[0]).toEqual({ nombre: 'Giro Fuego', texto: 'Attack text' });
  });

  it('muestra el texto de un Entrenador en español o en inglés', () => {
    expect(textoVisible(entrenador).texto).toBe('Draw 2 cards.');
    const traducido = textoVisible(entrenador, {
      origen: 'manual',
      nombre: 'Bill',
      poderes: null,
      ataques: null,
      texto: 'Roba 2 cartas.',
    });
    expect(traducido.texto).toBe('Roba 2 cartas.');
    expect(traducido.poderes).toEqual([]);
    expect(traducido.ataques).toEqual([]);
  });
});
