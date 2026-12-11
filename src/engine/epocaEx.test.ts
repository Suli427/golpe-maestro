// Mecánicas base de la época EX: puntos de los Pokémon-ex, doble tipo, Zona con Oscuro y
// Metálico y la regla de cada tipo de Poder (Poder Pokémon, Poké-Power, Poké-Body).
import { describe, expect, it } from 'vitest';
import { accionesLegales } from './legales';
import { ID, aplicarAccion, estadoDePrueba, pokemon } from './pruebas/ayudas';
import { calcularDano, estadoQueAnulaPoder, puntosPorKO } from './reglas';
import type { Estados } from './tipos';

const SIN_ESTADOS: Estados = { veneno: null, quemado: false, rotacion: null };
const HITMONCHAN_EX = 'ex1-98'; // Básico, 90 PS
const GROUDON = 'ex4-9'; // Team Magma's Groudon: Lucha y Oscuro
const MIGHTYENA = 'ex4-15'; // Team Aqua's Mightyena: Oscuro
const DUSKULL = 'ex2-61'; // Debilidad Oscuro
const ELECTRIKE = 'ex1-30'; // Debilidad Lucha
const NEUTRO = 'base1-18'; // Dragonair, sin Debilidad

describe('Época EX: reglas base', () => {
  it('un Pokémon-ex da 2 puntos al quedar fuera de combate; el resto, 1', () => {
    expect(puntosPorKO(pokemon(HITMONCHAN_EX))).toBe(2);
    expect(puntosPorKO(pokemon(GROUDON))).toBe(1);
    // Machop (Low Kick, 20) deja fuera de combate a Hitmonchan ex con 80 de daño.
    const e = estadoDePrueba({
      jugadores: [
        { activo: { id: ID.machop, energias: ['Lucha'] } },
        { activo: { id: HITMONCHAN_EX, dano: 80 }, banca: [ID.rattata] },
      ],
      turno: 3,
    });
    const tras = aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 0 });
    expect(tras.jugadores[0].puntos).toBe(2);
  });

  it('con doble tipo, la Debilidad se aplica si coincide cualquiera de los tipos del atacante (+20 una vez)', () => {
    expect(calcularDano(pokemon(GROUDON), pokemon(DUSKULL), 20)).toEqual({ dano: 40, debilidad: true });
    expect(calcularDano(pokemon(GROUDON), pokemon(ELECTRIKE), 20)).toEqual({ dano: 40, debilidad: true });
    expect(calcularDano(pokemon(GROUDON), pokemon(NEUTRO), 20)).toEqual({ dano: 20, debilidad: false });
    expect(calcularDano(pokemon(MIGHTYENA), pokemon(ELECTRIKE), 20)).toEqual({ dano: 20, debilidad: false });
  });

  it('la Zona genera Oscuro y Metálico si son los tipos del mazo', () => {
    let e = estadoDePrueba({
      jugadores: [
        { activo: ID.machop, tiposEnergia: ['Oscuro', 'Metálico'], mazo: Array.from({ length: 20 }, () => ID.rattata) },
        { activo: ID.machop, tiposEnergia: ['Oscuro', 'Metálico'], mazo: Array.from({ length: 20 }, () => ID.rattata) },
      ],
      turno: 3,
    });
    const vistas = new Set<string>();
    for (let i = 0; i < 16; i++) {
      e = aplicarAccion(e, { tipo: 'pasar', jugador: e.jugadorActual });
      const generada = e.jugadores[e.jugadorActual].energiaDisponible;
      if (generada) vistas.add(generada);
    }
    expect([...vistas].sort()).toEqual(['Metálico', 'Oscuro']);
  });

  it('cada tipo de Poder tiene su regla de la época', () => {
    const con = (estados: Partial<Estados>) => ({ ...SIN_ESTADOS, ...estados });
    // Poder Pokémon (era original): solo Dormido, Confundido o Paralizado.
    expect(estadoQueAnulaPoder('Poder Pokémon', con({ rotacion: 'dormido' }))).toBe('dormido');
    expect(estadoQueAnulaPoder('Poder Pokémon', con({ veneno: 10, quemado: true }))).toBeNull();
    // Poké-Power: cualquier estado, también Envenenado o Quemado.
    expect(estadoQueAnulaPoder('Poké-Power', con({ veneno: 10 }))).toBe('envenenado');
    expect(estadoQueAnulaPoder('Poké-Power', con({ quemado: true }))).toBe('quemado');
    expect(estadoQueAnulaPoder('Poké-Power', con({ rotacion: 'confundido' }))).toBe('confundido');
    expect(estadoQueAnulaPoder('Poké-Power', SIN_ESTADOS)).toBeNull();
    // Poké-Body: siempre funciona.
    expect(estadoQueAnulaPoder('Poké-Body', con({ veneno: 10, quemado: true, rotacion: 'paralizado' }))).toBeNull();
  });

  it('un Poder Pokémon de la era original sigue funcionando Envenenado', () => {
    // Alakazam (Damage Swap) Envenenado y con daño: puede mover contadores.
    const e = estadoDePrueba({
      jugadores: [{ activo: { id: 'base1-1', dano: 20, estados: { veneno: 10 } }, banca: [ID.machop] }, { activo: NEUTRO }],
      turno: 3,
    });
    expect(accionesLegales(e)).toContainEqual({ tipo: 'usarPoder', jugador: 0, pokemon: 'j0-01', poder: 0 });
  });
});
