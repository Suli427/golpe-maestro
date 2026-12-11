import { describe, expect, it } from 'vitest';
import traducciones from '../../data/traducciones-es.json';
import type { Traducciones } from '../cards/catalogo';
import { cartaJugable } from '../cards/registro';
import { crearIA } from '../ai';
import { jugarPartida } from '../engine/controlador';
import { crearDuelo } from '../engine/duelo';
import { validarMazo } from '../engine/mazo';
import { MAZOS_RUN_A, MAZOS_RUN_B, cartasDe } from './mazos';
import { RUN_A } from './runs';
import { itLargo } from '../testsLargos';

// Series de la era original (run A).
const SERIES_RUN_A = ['base1', 'base2', 'base3', 'base5'];

describe('Mazos de la run A', () => {
  for (const [clave, mazo] of Object.entries(MAZOS_RUN_A)) {
    it(`${clave}: legal, jugable y de la época de la run`, () => {
      const cartas = cartasDe(mazo.lista);
      expect(validarMazo(cartas)).toEqual([]);
      expect(cartas.filter((c) => !cartaJugable(c)).map((c) => c.id)).toEqual([]);
      expect(cartas.filter((c) => !SERIES_RUN_A.includes(c.serie)).map((c) => c.id)).toEqual([]);
      expect(mazo.tiposEnergia.length).toBeGreaterThanOrEqual(1);
      expect(mazo.tiposEnergia.length).toBeLessThanOrEqual(3);
    });
  }

  it('los mazos iniciales solo llevan comunes e infrecuentes, sin Fase 2', () => {
    for (const clave of RUN_A.mazosIniciales) {
      const cartas = cartasDe(MAZOS_RUN_A[clave as keyof typeof MAZOS_RUN_A].lista);
      expect(cartas.filter((c) => c.rareza !== 'Common' && c.rareza !== 'Uncommon').map((c) => c.nombre), clave).toEqual([]);
      expect(cartas.filter((c) => c.categoria === 'Pokémon' && c.fase === 'Fase 2').map((c) => c.nombre), clave).toEqual([]);
    }
  });

  it('el mazo alternativo de Lucha es de otro tipo que el inicial', () => {
    expect(RUN_A.mazosIniciales).toEqual(['inicial', 'inicialLucha']);
    expect(MAZOS_RUN_A.inicialLucha.tiposEnergia).toEqual(['Lucha']);
    expect(MAZOS_RUN_A.inicial.tiposEnergia).not.toContain('Lucha');
  });

  it('todas sus cartas están traducidas al español', () => {
    const sinTraducir = Object.values(MAZOS_RUN_A)
      .flatMap((m) => m.lista.map(([id]) => id))
      .filter((id) => {
        const origen = (traducciones as Traducciones)[id]?.origen;
        return origen !== 'manual' && origen !== 'tcgdex';
      });
    expect([...new Set(sinTraducir)]).toEqual([]);
  });

  itLargo('la IA juega partidas completas de los mazos iniciales contra cada rival', () => {
    for (const propio of [MAZOS_RUN_A.inicial, MAZOS_RUN_A.inicialLucha])
    for (const rival of [MAZOS_RUN_A.recluta, MAZOS_RUN_A.comandante, MAZOS_RUN_A.giovanni]) {
      for (const semilla of [1, 2, 3]) {
        const inicial = crearDuelo({
          mazos: [cartasDe(propio.lista), cartasDe(rival.lista)],
          tiposEnergia: [propio.tiposEnergia, rival.tiposEnergia],
          semilla,
        });
        // jugarPartida rechaza cualquier acción ilegal.
        expect(jugarPartida(inicial, [crearIA(), crearIA()]).estado.fase).toBe('terminado');
      }
    }
  });

  it('Giovanni lleva su carta estrella, Dark Charizard', () => {
    expect(cartasDe(MAZOS_RUN_A.giovanni.lista).some((c) => c.nombre === 'Dark Charizard')).toBe(true);
  });
});

// Series de la época EX (run B).
const SERIES_RUN_B = ['ex1', 'ex2', 'ex3', 'ex4'];
const INICIALES_RUN_B = ['inicial', 'inicialLucha', 'inicialOscuro', 'inicialMetalico'] as const;
const RIVALES_RUN_B = ['reclutaAqua', 'reclutaMagma', 'silvina', 'tatiano', 'aquiles', 'magno'] as const;

describe('Mazos de la run B', () => {
  for (const [clave, mazo] of Object.entries(MAZOS_RUN_B)) {
    it(`${clave}: legal, jugable, de la época de la run y con 1 o 2 tipos de Zona`, () => {
      const cartas = cartasDe(mazo.lista);
      expect(validarMazo(cartas)).toEqual([]);
      expect(cartas.filter((c) => !cartaJugable(c)).map((c) => c.id)).toEqual([]);
      expect(cartas.filter((c) => !SERIES_RUN_B.includes(c.serie)).map((c) => c.id)).toEqual([]);
      expect(mazo.tiposEnergia.length).toBeGreaterThanOrEqual(1);
      expect(mazo.tiposEnergia.length).toBeLessThanOrEqual(2);
    });
  }

  it('los mazos iniciales solo llevan comunes e infrecuentes de ex1 a ex3, sin Fase 2 ni Pokémon-ex, y con un solo tipo de Zona', () => {
    for (const clave of INICIALES_RUN_B) {
      const mazo = MAZOS_RUN_B[clave];
      const cartas = cartasDe(mazo.lista);
      expect(cartas.filter((c) => c.rareza !== 'Common' && c.rareza !== 'Uncommon').map((c) => c.nombre), clave).toEqual([]);
      expect(cartas.filter((c) => c.categoria === 'Pokémon' && (c.fase === 'Fase 2' || c.esEx)).map((c) => c.nombre), clave).toEqual([]);
      expect(cartas.filter((c) => c.serie === 'ex4').map((c) => c.nombre), clave).toEqual([]);
      expect(mazo.tiposEnergia, clave).toHaveLength(1);
    }
  });

  it('Aquiles y Magno llevan sus cartas estrella, y los rivales solo Pokémon de su equipo', () => {
    expect(cartasDe(MAZOS_RUN_B.aquiles.lista).some((c) => c.nombre === "Team Aqua's Kyogre")).toBe(true);
    expect(cartasDe(MAZOS_RUN_B.magno.lista).some((c) => c.nombre === "Team Magma's Groudon")).toBe(true);
    for (const clave of RIVALES_RUN_B) {
      const equipo = ['reclutaAqua', 'silvina', 'aquiles'].includes(clave) ? 'Team Aqua' : 'Team Magma';
      const pokemon = cartasDe(MAZOS_RUN_B[clave].lista).filter((c) => c.categoria === 'Pokémon');
      expect(pokemon.filter((c) => !c.nombre.startsWith(equipo)).map((c) => c.nombre), clave).toEqual([]);
    }
  });

  it('todas sus cartas están traducidas al español', () => {
    const sinTraducir = Object.values(MAZOS_RUN_B)
      .flatMap((m) => m.lista.map(([id]) => id))
      .filter((id) => (traducciones as Traducciones)[id]?.origen !== 'manual' && (traducciones as Traducciones)[id]?.origen !== 'tcgdex');
    expect([...new Set(sinTraducir)]).toEqual([]);
  });

  itLargo('la IA juega partidas completas de los mazos iniciales contra cada rival', () => {
    for (const propio of INICIALES_RUN_B)
      for (const rival of RIVALES_RUN_B) {
        for (const semilla of [1, 2]) {
          const a = MAZOS_RUN_B[propio];
          const b = MAZOS_RUN_B[rival];
          const inicial = crearDuelo({ mazos: [cartasDe(a.lista), cartasDe(b.lista)], tiposEnergia: [a.tiposEnergia, b.tiposEnergia], semilla });
          expect(jugarPartida(inicial, [crearIA(), crearIA()]).estado.fase, `${propio} contra ${rival}`).toBe('terminado');
        }
      }
  });
});
