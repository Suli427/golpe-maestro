// Integridad del catálogo generado de la era original y de su capa de español.
import { describe, expect, it } from 'vitest';
import datosCatalogo from '../../data/era-original.json';
import datosTraducciones from '../../data/traducciones-es.json';
import type { Catalogo, Traducciones } from './catalogo';

const catalogo = datosCatalogo as Catalogo;
const traducciones = datosTraducciones as Traducciones;

const TIPOS = ['Planta', 'Fuego', 'Agua', 'Rayo', 'Psíquico', 'Lucha', 'Incoloro'];
const FASES = ['Básico', 'Fase 1', 'Fase 2'];

describe('Catálogo de la era original', () => {
  it('tiene las cuatro series con sus 311 cartas', () => {
    expect(catalogo.series.map((s) => [s.id, s.total])).toEqual([
      ['base1', 102],
      ['base2', 64],
      ['base3', 62],
      ['base5', 83],
    ]);
    expect(catalogo.cartas).toHaveLength(311);
  });

  it('los ids son únicos y coinciden con serie y número', () => {
    const ids = catalogo.cartas.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const carta of catalogo.cartas) {
      expect(carta.id).toBe(`${carta.serie}-${carta.numero}`);
    }
  });

  it('cada carta tiene nombre e imágenes', () => {
    for (const carta of catalogo.cartas) {
      expect(carta.nombre, carta.id).not.toBe('');
      expect(carta.imagen.pequena, carta.id).toMatch(/^https:\/\//);
      expect(carta.imagen.grande, carta.id).toMatch(/^https:\/\//);
    }
  });

  it('los Pokémon tienen valores normalizados válidos', () => {
    for (const carta of catalogo.cartas) {
      if (carta.categoria !== 'Pokémon') continue;
      expect(carta.ps, carta.id).toBeGreaterThan(0);
      expect(FASES, carta.id).toContain(carta.fase);
      for (const tipo of carta.tipos) expect(TIPOS, carta.id).toContain(tipo);
      for (const ataque of carta.ataques) {
        for (const tipo of ataque.coste) expect(TIPOS, carta.id).toContain(tipo);
      }
      for (const debilidad of carta.debilidades) expect(TIPOS, carta.id).toContain(debilidad.tipo);
      expect(carta.fase === 'Básico', carta.id).toBe(carta.evolucionaDe === null);
    }
  });

  it('cada Pokémon evolucionado evoluciona de una carta del catálogo', () => {
    const nombres = new Set(catalogo.cartas.map((c) => c.nombre));
    const huerfanos = catalogo.cartas.filter(
      (c) => c.categoria === 'Pokémon' && c.evolucionaDe !== null && !nombres.has(c.evolucionaDe),
    );
    expect(huerfanos.map((c) => `${c.id} ← ${c.categoria === 'Pokémon' ? c.evolucionaDe : ''}`)).toEqual([]);
  });

  it('cada carta tiene su entrada en las traducciones, y solo esas', () => {
    expect(Object.keys(traducciones).sort()).toEqual(catalogo.cartas.map((c) => c.id).sort());
  });

  it('las traducciones de solo nombre tienen nombre y ningún texto', () => {
    for (const [id, tr] of Object.entries(traducciones)) {
      if (tr.origen !== 'tcgdex-nombre') continue;
      expect(tr.nombre, id).toBeTruthy();
      expect([tr.poderes, tr.ataques, tr.texto], id).toEqual([null, null, null]);
    }
  });

  it('las traducciones completas tienen tantos ataques y Poderes como la carta', () => {
    const distintas: string[] = [];
    for (const carta of catalogo.cartas) {
      const tr = traducciones[carta.id];
      if (!tr || tr.origen === 'pendiente' || carta.categoria !== 'Pokémon') continue;
      if (tr.ataques && tr.ataques.length !== carta.ataques.length) distintas.push(`${carta.id}: ataques`);
      if (tr.poderes && tr.poderes.length !== carta.poderes.length) distintas.push(`${carta.id}: Poderes`);
    }
    expect(distintas).toEqual([]);
  });
});
