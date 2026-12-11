// Cartas de los mazos iniciales de la run B (ex1 y ex3, fase B3b).
import { describe, expect, it } from 'vitest';
import { accionesLegales } from './legales';
import { CARA, CRUZ, ID, aplicarAccion, estadoDePrueba, semillaPara, type JugadorDePrueba } from './pruebas/ayudas';
import type { Accion } from './acciones';

const RALTS = 'ex1-67';
const KIRLIA = 'ex1-34';
const SWELLOW = 'ex1-46';
const SHELGON = 'ex3-41';
const PHANPY = 'ex1-62';
const ENERGY_REMOVAL_2 = 'ex1-80';
const POKE_BALL = 'ex1-86';
const POKENAV = 'ex1-88';
const BIRCH = 'ex1-89';
const NEUTRO = 'base1-18'; // Dragonair, 80 PS, sin Debilidad

const atacar = (ataque: number): Accion => ({ tipo: 'atacar', jugador: 0, ataque });
const decidir = (eleccion: string[], jugador: 0 | 1 = 0): Accion => ({ tipo: 'decidir', jugador, eleccion });
const jugar = (carta: string): Accion => ({ tipo: 'jugarCarta', jugador: 0, carta });
const poder = (pokemon: string): Accion => ({ tipo: 'usarPoder', jugador: 0, pokemon, poder: 0 });
const estado = (j0: JugadorDePrueba, j1: JugadorDePrueba, semilla?: number) =>
  estadoDePrueba(semilla === undefined ? { jugadores: [j0, j1] } : { jugadores: [j0, j1], semilla });

describe('Pokémon de los mazos iniciales de la run B', () => {
  it('Hypnoblast deja Dormido al defensor', () => {
    const tras = aplicarAccion(estado({ activo: { id: RALTS, energias: ['Psíquico', 'Psíquico'] } }, { activo: NEUTRO }), atacar(1));
    expect(tras.jugadores[1].activo?.dano).toBe(20);
  });

  it('Removal Beam: con cara descarta 1 Energía del defensor', () => {
    const e = estado({ activo: { id: KIRLIA, energias: ['Psíquico'] } }, { activo: { id: NEUTRO, energias: ['Agua'] } }, semillaPara(CARA));
    const tras = aplicarAccion(e, atacar(0));
    expect(tras.jugadores[1].activo?.energias).toEqual([]);
    const cruz = aplicarAccion(estado({ activo: { id: KIRLIA, energias: ['Psíquico'] } }, { activo: { id: NEUTRO, energias: ['Agua'] } }, semillaPara(CRUZ)), atacar(0));
    expect(cruz.jugadores[1].activo?.energias).toHaveLength(1);
  });

  it('Drive Off: solo desde el Activo, una vez por turno, y el rival elige el sustituto', () => {
    const enBanca = estado({ activo: ID.machop, banca: [SWELLOW] }, { activo: NEUTRO, banca: [ID.rattata] });
    expect(accionesLegales(enBanca)).not.toContainEqual(poder('j0-02'));
    const sinBanca = estado({ activo: SWELLOW }, { activo: NEUTRO });
    expect(accionesLegales(sinBanca)).not.toContainEqual(poder('j0-01'));
    let e = estado({ activo: SWELLOW }, { activo: NEUTRO, banca: [ID.rattata, ID.machop] });
    e = aplicarAccion(e, poder('j0-01'));
    expect(e.decision?.jugador).toBe(1);
    e = aplicarAccion(e, decidir(['j1-03'], 1));
    expect(e.jugadores[1].activo?.carta).toBe('j1-03');
    expect(accionesLegales(e)).not.toContainEqual(poder('j0-01'));
  });

  it('Energy Guard: −10 al daño de los ataques rivales solo con Energía básica unida', () => {
    const golpe = (energias: ('Psíquico')[]) =>
      aplicarAccion(
        estado({ activo: { id: ID.machop, energias: ['Lucha'] } }, { activo: { id: SHELGON, energias } }),
        atacar(0),
      ).jugadores[1].activo?.dano;
    expect(golpe([])).toBe(20);
    expect(golpe(['Psíquico'])).toBe(10);
  });

  it('Trembler: con cara 10 y Paralizado; con cruz, nada', () => {
    const trembler = (semilla: number) => aplicarAccion(estado({ activo: { id: PHANPY, energias: ['Lucha', 'Lucha'] } }, { activo: NEUTRO }, semilla), atacar(1));
    const cara = trembler(semillaPara(CARA));
    expect(cara.jugadores[1].activo?.dano).toBe(10);
    expect(cara.jugadores[1].activo?.estados.rotacion).toBe('paralizado');
    const cruz = trembler(semillaPara(CRUZ));
    expect(cruz.jugadores[1].activo?.dano).toBe(0);
    expect(cruz.jugadores[1].activo?.estados.rotacion).toBeNull();
  });
});

describe('Entrenadores de los mazos iniciales de la run B', () => {
  it('Professor Birch: Partidario que roba hasta tener 6 cartas', () => {
    let e = estado({ activo: ID.machop, mano: [BIRCH, ID.rattata], mazo: Array.from({ length: 8 }, () => ID.rattata) }, { activo: NEUTRO });
    e = aplicarAccion(e, jugar('j0-02'));
    expect(e.jugadores[0].mano).toHaveLength(6);
    expect(e.jugadores[0].partidarioJugado).toBe(true);
  });

  it('Poké Ball: con cara busca un Pokémon; con cruz, nada', () => {
    const ball = (semilla: number) => aplicarAccion(estado({ activo: ID.machop, mano: [POKE_BALL], mazo: [KIRLIA, ENERGY_REMOVAL_2] }, { activo: NEUTRO }, semilla), jugar('j0-02'));
    expect(ball(semillaPara(CARA)).jugadores[0].mano).toEqual(['j0-03']);
    expect(ball(semillaPara(CRUZ)).jugadores[0].mano).toEqual([]);
  });

  it('PokéNav: de las 3 de arriba, solo un Pokémon o una Energía; las otras se quedan', () => {
    const e = aplicarAccion(
      estado({ activo: ID.machop, mano: [POKENAV], mazo: [BIRCH, RALTS, 'ex4-86', ID.rattata] }, { activo: NEUTRO }),
      jugar('j0-02'),
    );
    expect(e.decision?.validas.flat().sort()).toEqual(['j0-04', 'j0-05']);
    const tras = aplicarAccion(e, decidir(['j0-04']));
    expect(tras.jugadores[0].mano).toEqual(['j0-04']);
    expect(tras.jugadores[0].mazo).toEqual(['j0-03', 'j0-05', 'j0-06']);
  });

  it('Energy Removal 2: con cara descarta 1 Energía de un Pokémon rival; es un Objeto', () => {
    let e = estado({ activo: ID.machop, mano: [ENERGY_REMOVAL_2] }, { activo: { id: NEUTRO, energias: ['Agua'] } }, semillaPara(CARA));
    e = aplicarAccion(e, jugar('j0-02'));
    expect(e.jugadores[1].activo?.energias).toEqual([]);
    expect(e.jugadores[0].partidarioJugado).toBe(false);
  });
});
