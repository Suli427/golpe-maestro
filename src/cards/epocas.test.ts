// Integridad del catálogo generado de cada época y de su capa de español.
import { describe, expect, it } from 'vitest';
import eraOriginal from '../../data/era-original.json';
import eraEx from '../../data/era-ex.json';
import datosTraducciones from '../../data/traducciones-es.json';
import type { Carta, CartaPokemon, Catalogo, Epoca, Traducciones } from './catalogo';
import { TIPOS_ZONA, epocaDeId } from './datos';

const traducciones = datosTraducciones as Traducciones;
const FASES = ['Básico', 'Fase 1', 'Fase 2'];

const EPOCAS: { catalogo: Catalogo; epoca: Epoca; series: [string, number][] }[] = [
  {
    catalogo: eraOriginal as Catalogo,
    epoca: 'original',
    series: [
      ['base1', 102],
      ['base2', 64],
      ['base3', 62],
      ['base5', 83],
    ],
  },
  {
    catalogo: eraEx as Catalogo,
    epoca: 'ex',
    series: [
      ['ex1', 109],
      ['ex2', 100],
      ['ex3', 100],
      ['ex4', 97],
    ],
  },
];

const todas: Carta[] = EPOCAS.flatMap((e) => e.catalogo.cartas);
const pokemonDe = (catalogo: Catalogo) => catalogo.cartas.filter((c): c is CartaPokemon => c.categoria === 'Pokémon');

describe.each(EPOCAS)('Catálogo de la época $epoca', ({ catalogo, epoca, series }) => {
  const tipos = [...TIPOS_ZONA[epoca], 'Incoloro'];

  it('tiene sus series con sus cartas', () => {
    expect(catalogo.epoca).toBe(epoca);
    expect(catalogo.series.map((s) => [s.id, s.total])).toEqual(series);
    expect(catalogo.cartas).toHaveLength(series.reduce((n, [, total]) => n + total, 0));
  });

  it('los ids son únicos, coinciden con serie y número y son de la época', () => {
    const ids = catalogo.cartas.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const carta of catalogo.cartas) {
      expect(carta.id).toBe(`${carta.serie}-${carta.numero}`);
      expect(epocaDeId(carta.id), carta.id).toBe(epoca);
    }
  });

  it('cada carta tiene nombre e imágenes', () => {
    for (const carta of catalogo.cartas) {
      expect(carta.nombre, carta.id).not.toBe('');
      expect(carta.imagen.pequena, carta.id).toMatch(/^https:\/\//);
      expect(carta.imagen.grande, carta.id).toMatch(/^https:\/\//);
    }
  });

  it('los Pokémon tienen valores normalizados válidos y tipos de su época', () => {
    for (const carta of pokemonDe(catalogo)) {
      expect(carta.ps, carta.id).toBeGreaterThan(0);
      expect(FASES, carta.id).toContain(carta.fase);
      for (const tipo of carta.tipos) expect(tipos, carta.id).toContain(tipo);
      for (const ataque of carta.ataques) {
        for (const tipo of ataque.coste) expect(tipos, carta.id).toContain(tipo);
      }
      for (const debilidad of carta.debilidades) expect(tipos, carta.id).toContain(debilidad.tipo);
      expect(carta.fase === 'Básico', carta.id).toBe(carta.evolucionaDe === null);
    }
  });

  it('cada Pokémon evolucionado evoluciona de una carta de su época', () => {
    const nombres = new Set(catalogo.cartas.map((c) => c.nombre));
    const huerfanos = pokemonDe(catalogo).filter((c) => c.evolucionaDe !== null && !nombres.has(c.evolucionaDe));
    expect(huerfanos.map((c) => `${c.id} ← ${c.evolucionaDe}`)).toEqual([]);
  });

  it('las traducciones completas tienen tantos ataques y Poderes como la carta', () => {
    const distintas: string[] = [];
    for (const carta of pokemonDe(catalogo)) {
      const tr = traducciones[carta.id];
      if (!tr || tr.origen === 'pendiente') continue;
      if (tr.ataques && tr.ataques.length !== carta.ataques.length) distintas.push(`${carta.id}: ataques`);
      if (tr.poderes && tr.poderes.length !== carta.poderes.length) distintas.push(`${carta.id}: Poderes`);
    }
    expect(distintas).toEqual([]);
  });
});

describe('Capa de español', () => {
  it('cada carta de cualquier época tiene su entrada en las traducciones, y solo esas', () => {
    expect(Object.keys(traducciones).sort()).toEqual(todas.map((c) => c.id).sort());
  });

  it('las traducciones de solo nombre tienen nombre y ningún texto', () => {
    for (const [id, tr] of Object.entries(traducciones)) {
      if (tr.origen !== 'tcgdex-nombre') continue;
      expect(tr.nombre, id).toBeTruthy();
      expect([tr.poderes, tr.ataques, tr.texto], id).toEqual([null, null, null]);
    }
  });
});

describe('Catálogo de la época EX: lo nuevo', () => {
  const ex = eraEx as Catalogo;
  const porId = new Map(ex.cartas.map((c) => [c.id, c]));
  const poke = (id: string) => porId.get(id) as CartaPokemon;

  it('marca los Pokémon-ex (y solo esos)', () => {
    const conEx = pokemonDe(ex).filter((c) => c.esEx).map((c) => c.id);
    expect(conEx).toHaveLength(31);
    for (const id of conEx) expect(porId.get(id)?.nombre, id).toMatch(/ ex$/);
    expect(pokemonDe(eraOriginal as Catalogo).some((c) => c.esEx)).toBe(false);
  });

  it('los Pokémon de doble tipo de los equipos son de su tipo y Oscuro', () => {
    expect(poke('ex4-3').tipos).toEqual(['Agua', 'Oscuro']);
    expect(poke('ex4-9').tipos).toEqual(['Lucha', 'Oscuro']);
    expect(pokemonDe(ex).filter((c) => c.tipos.length > 1)).toHaveLength(13);
  });

  it('distingue Poké-Power y Poké-Body', () => {
    expect(poke('ex4-3').poderes.map((p) => p.tipo)).toEqual(['Poké-Body']);
    expect(poke('ex4-4').poderes.map((p) => p.tipo)).toEqual(['Poké-Power']);
    const tiposPoder = new Set(pokemonDe(ex).flatMap((c) => c.poderes.map((p) => p.tipo)));
    expect([...tiposPoder].sort()).toEqual(['Poké-Body', 'Poké-Power']);
  });

  it('los Entrenadores tienen su subtipo en español', () => {
    const subtipo = (id: string) => {
      const c = porId.get(id);
      return c?.categoria === 'Entrenador' ? c.subtipo : undefined;
    };
    expect(subtipo('ex4-71')).toBe('Partidario');
    expect(subtipo('ex4-75')).toBe('Objeto');
    expect(subtipo('ex4-76')).toBe('Herramienta');
    expect(subtipo('ex4-78')).toBe('Estadio');
    expect(subtipo('ex4-79')).toBe('Máquina Técnica');
  });

  it('tiene Metálico en los tipos y en las Debilidades', () => {
    expect(poke('ex4-16').debilidades.map((d) => d.tipo)).toEqual(['Metálico']);
    expect(pokemonDe(ex).some((c) => c.tipos.includes('Metálico'))).toBe(true);
  });
});
