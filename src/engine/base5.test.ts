// Team Rocket (base5): evoluciones de los Pokémon Oscuros y los efectos registrados con los
// bloques actuales y sus ampliaciones (Hydrocannon, Rage, Magnetism, estados al propio
// Pokémon, Fascinate, Evolutionary Light, Magnetic Lines, Afternoon Nap...).
import { describe, expect, it } from 'vitest';
import type { Accion } from './acciones';

import { accionesLegales } from './legales';
import { CARA, CRUZ, ID, aplicarAccion, estadoDePrueba, semillaPara, tipos, type EstadoPrueba, type JugadorDePrueba } from './pruebas/ayudas';
import type { IdJugador } from './tipos';

const T = {
  darkAlakazam: 'base5-1',
  darkBlastoise: 'base5-3',
  darkCharizard: 'base5-4',
  darkDragonite: 'base5-5',
  darkHypno: 'base5-9',
  darkSlowbro: 'base5-12',
  dratini: 'base5-53',
  darkMagneton: 'base5-11',
  darkCharmeleon: 'base5-32',
  darkDragonair: 'base5-33',
  darkFlareon: 'base5-35',
  darkGloom: 'base5-36',
  darkGolduck: 'base5-37',
  darkKadabra: 'base5-39',
  darkPersian: 'base5-42',
  darkPrimeape: 'base5-43',
  darkWartortle: 'base5-46',
  charmander: 'base5-50',
  drowzee: 'base5-54',
  magnemite: 'base5-60',
  mankey: 'base5-61',
  slowpoke: 'base5-67',
  darkRaichu: 'base5-83',
  bossesWay: 'base5-73',
  imposterOak: 'base5-76',
  garbageRun: 'base5-77',
  sleep: 'base5-79',
} as const;
const DCE = 'base1-96';
/** Defensor neutro: Dragonair, PS 80, sin Debilidad. */
const NEUTRO = 'base1-18';

const duelo = (j0: JugadorDePrueba, j1: JugadorDePrueba, semilla = 1) =>
  estadoDePrueba({ jugadores: [j0, j1], turno: 3, jugadorActual: 0, semilla });
const atacar = (e: EstadoPrueba, ataque: number) => aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque });
const poder = (e: EstadoPrueba, pokemon: string) => aplicarAccion(e, { tipo: 'usarPoder', jugador: 0, pokemon, poder: 0 });
const jugar = (e: EstadoPrueba, carta: string) => aplicarAccion(e, { tipo: 'jugarCarta', jugador: 0, carta });
const decidir = (e: EstadoPrueba, eleccion: string[], jugador: IdJugador = 0) => aplicarAccion(e, { tipo: 'decidir', jugador, eleccion });
const evolucionar = (e: EstadoPrueba, carta: string, objetivo: string) =>
  aplicarAccion(e, { tipo: 'evolucionar', jugador: 0, carta, objetivo });
const legal = (e: EstadoPrueba, accion: Accion) => accionesLegales(e).some((a) => JSON.stringify(a) === JSON.stringify(accion));
const danoRival = (e: EstadoPrueba) => e.jugadores[1].activo?.dano;

describe('Pokémon Oscuros: evolución', () => {
  it('la Fase 1 oscura evoluciona del Básico normal, de base1 o de base5', () => {
    for (const charmander of [ID.charmander, T.charmander]) {
      // j0-01 Charmander, mano: j0-02 Dark Charmeleon
      const e = duelo({ activo: charmander, mano: [T.darkCharmeleon] }, { activo: NEUTRO });
      expect(evolucionar(e, 'j0-02', 'j0-01').jugadores[0].activo?.carta).toBe('j0-02');
    }
  });

  it('la Fase 2 oscura solo evoluciona de la Fase 1 oscura, y la normal solo de la normal', () => {
    // j0-01/j0-02 Charmander + Dark Charmeleon; j0-03/j0-04 Charmander + Charmeleon; mano: j0-05 Dark Charizard, j0-06 Charizard
    const e = duelo(
      {
        activo: { id: T.darkCharmeleon, debajo: [ID.charmander] },
        banca: [{ id: ID.charmeleon, debajo: [ID.charmander] }],
        mano: [T.darkCharizard, ID.charizard],
      },
      { activo: NEUTRO },
    );
    expect(() => evolucionar(e, 'j0-05', 'j0-04')).toThrow(/no evoluciona de Charmeleon/);
    expect(() => evolucionar(e, 'j0-06', 'j0-02')).toThrow(/no evoluciona de Dark Charmeleon/);
    expect(evolucionar(e, 'j0-05', 'j0-02').jugadores[0].activo?.debajo).toEqual(['j0-01', 'j0-02']);
    expect(evolucionar(e, 'j0-06', 'j0-04').jugadores[0].banca[0]?.debajo).toEqual(['j0-03', 'j0-04']);
  });
});

describe('Cálculos de daño nuevos', () => {
  it('Hydrocannon: +20 por cada Energía Agua que no paga el coste, hasta +40', () => {
    const con = (n: number) =>
      danoRival(atacar(duelo({ activo: { id: T.darkBlastoise, energias: Array(n).fill('Agua') } }, { activo: NEUTRO }), 0));
    expect(con(2)).toBe(30);
    expect(con(3)).toBe(50);
    expect(con(4)).toBe(70);
    expect(con(5)).toBe(70);
  });

  it('Rage: +10 por cada contador de daño de Dark Flareon', () => {
    const e = duelo({ activo: { id: T.darkFlareon, energias: ['Fuego'], dano: 30 } }, { activo: NEUTRO });
    expect(danoRival(atacar(e, 0))).toBe(40);
  });

  it('Magnetism: +10 por cada Magnemite, Magneton y Dark Magneton de tu Banca', () => {
    const e = duelo(
      { activo: { id: T.magnemite, energias: ['Rayo', 'Rayo'] }, banca: ['base1-53', T.darkMagneton, 'base1-67'] },
      { activo: NEUTRO },
    );
    expect(danoRival(atacar(e, 1))).toBe(30);
  });
});

describe('Ataques de base5', () => {
  it('Frenzied Attack: Dark Primeape queda Confundido después del daño', () => {
    const e = atacar(duelo({ activo: { id: T.darkPrimeape, energias: ['Lucha', 'Lucha'] } }, { activo: NEUTRO }), 0);
    expect(danoRival(e)).toBe(40);
    expect(e.jugadores[0].activo?.estados.rotacion).toBe('confundido');
  });

  it('Fascinate: solo si el rival tiene Banca; con cara, el atacante elige el nuevo Activo rival', () => {
    const sinBanca = duelo({ activo: { id: T.darkPersian, energias: ['Lucha'] } }, { activo: NEUTRO });
    expect(legal(sinBanca, { tipo: 'atacar', jugador: 0, ataque: 0 })).toBe(false);
    expect(() => atacar(sinBanca, 0)).toThrow(/Banca/);

    // Rival: j1-01 Dragonair, j1-02 Machop, j1-03 Rattata
    const conBanca = (cara: boolean) =>
      duelo({ activo: { id: T.darkPersian, energias: ['Lucha'] } }, { activo: NEUTRO, banca: [ID.machop, ID.rattata] }, semillaPara(cara));
    const e = atacar(conBanca(CARA), 0);
    expect(e.decision?.jugador).toBe(0);
    expect(decidir(e, ['j1-03']).jugadores[1].activo?.carta).toBe('j1-03');
    expect(atacar(conBanca(CRUZ), 0).jugadores[1].activo?.carta).toBe('j1-01');
  });

  it('Magnetic Lines: mueve 1 Energía básica del defensor a su Banca; la especial no', () => {
    // Rival: j1-01 Dragonair (Agua de la Zona + j1-02 Energía Incolora Doble), j1-03 Machop
    const e = duelo(
      { activo: { id: T.darkMagneton, energias: ['Rayo', 'Rayo'] } },
      { activo: { id: NEUTRO, energias: ['Agua'], especiales: [DCE] }, banca: [ID.machop] },
    );
    const e2 = atacar(e, 1);
    expect(danoRival(e2)).toBe(30);
    expect(tipos(e2.jugadores[1].activo)).toEqual(['Incoloro', 'Incoloro']);
    expect(tipos(e2.jugadores[1].banca[0])).toEqual(['Agua']);
  });

  it('Afternoon Nap: une 1 Energía Psíquica que no sale de la Zona', () => {
    const e = atacar(duelo({ activo: { id: T.slowpoke, energias: ['Agua'] } }, { activo: NEUTRO }), 0);
    expect(tipos(e.jugadores[0].activo)).toEqual(['Agua', 'Psíquico']);
  });

  it('Teleport Blast: después del daño, Dark Alakazam puede cambiarse por un Pokémon de su Banca', () => {
    // j0-01 Dark Alakazam, j0-02 Machop
    const e = atacar(duelo({ activo: { id: T.darkAlakazam, energias: ['Psíquico', 'Psíquico', 'Agua'] }, banca: [ID.machop] }, { activo: NEUTRO }), 0);
    expect(danoRival(e)).toBe(30);
    expect(e.decision?.validas).toEqual([[], ['j0-02']]);
    expect(decidir(e, ['j0-02']).jugadores[0].activo?.carta).toBe('j0-02');
    expect(decidir(e, []).jugadores[0].activo?.carta).toBe('j0-01');
  });

  it('Fireball: con cara hace 70 y descarta 1 Energía Fuego; con cruz no hace nada', () => {
    const e = (cara: boolean) => duelo({ activo: { id: T.darkCharmeleon, energias: ['Fuego', 'Fuego', 'Fuego'] } }, { activo: NEUTRO }, semillaPara(cara));
    const cara = atacar(e(CARA), 1);
    expect(danoRival(cara)).toBe(70);
    expect(tipos(cara.jugadores[0].activo)).toEqual(['Fuego', 'Fuego']);
    const cruz = atacar(e(CRUZ), 1);
    expect(danoRival(cruz)).toBe(0);
    expect(tipos(cruz.jugadores[0].activo)).toEqual(['Fuego', 'Fuego', 'Fuego']);
  });

  it('Playing with Fire: con cara, +20 y descarta 1 Energía Fuego', () => {
    const e = (cara: boolean) => duelo({ activo: { id: T.darkFlareon, energias: ['Fuego', 'Fuego'] } }, { activo: NEUTRO }, semillaPara(cara));
    const cara = atacar(e(CARA), 1);
    expect(danoRival(cara)).toBe(50);
    expect(tipos(cara.jugadores[0].activo)).toEqual(['Fuego']);
    expect(danoRival(atacar(e(CRUZ), 1))).toBe(30);
  });

  it('Third Eye: descarta 1 Energía y roba hasta 3 cartas, las que elija (de 0 a 3)', () => {
    const golduck = (mazo: string[]) => atacar(duelo({ activo: { id: T.darkGolduck, energias: ['Psíquico'] }, mazo }, { activo: NEUTRO }), 0);
    const e = golduck([ID.machop, ID.machop, ID.machop, ID.machop]);
    expect(e.jugadores[0].activo?.energias).toEqual([]);
    expect(e.decision).toMatchObject({ que: 'cantidad', minimo: 1, maximo: 1, validas: [['0'], ['1'], ['2'], ['3']] });
    expect(e.decision?.opciones).toContainEqual({ tipo: 'cantidad', id: '2', valor: 2 });
    expect(decidir(e, ['2']).jugadores[0].mano).toHaveLength(2);
    expect(decidir(e, ['0']).jugadores[0].mano).toHaveLength(0);
    // No ofrece más de las que quedan en el mazo, y con el mazo vacío no pregunta.
    expect(golduck([ID.machop]).decision?.validas).toEqual([['0'], ['1']]);
    const vacio = golduck([]);
    expect(vacio.decision).toBeNull();
    expect(vacio.jugadores[0].mano).toHaveLength(0);
  });

  it('Surprise Thunder: con dos caras, 20 a cada Pokémon de la Banca rival; con cara y cruz, 10', () => {
    const e = (...caras: boolean[]) =>
      atacar(duelo({ activo: { id: T.darkRaichu, energias: ['Rayo', 'Rayo', 'Rayo'] } }, { activo: NEUTRO, banca: [ID.machop, ID.rattata] }, semillaPara(...caras)), 0);
    expect(e(CARA, CARA).jugadores[1].banca.map((p) => p.dano)).toEqual([20, 20]);
    expect(e(CARA, CRUZ).jugadores[1].banca.map((p) => p.dano)).toEqual([10, 10]);
    expect(e(CRUZ).jugadores[1].banca.map((p) => p.dano)).toEqual([0, 0]);
  });

  it('Mischief baraja el mazo del rival', () => {
    const mazo = ['base1-52', 'base1-61', 'base1-7', 'base1-47', 'base1-58', 'base1-46'];
    const e = duelo({ activo: { id: T.mankey, energias: ['Lucha'] } }, { activo: NEUTRO, mazo });
    const antes = e.jugadores[1].mazo.join();
    const despues = atacar(e, 0);
    expect(despues.jugadores[1].mazo.join()).not.toBe(antes);
    expect(despues.registro).toContainEqual(expect.objectContaining({ tipo: 'barajar', jugador: 1 }));
  });
});

describe('Poderes Pokémon de base5', () => {
  it('Pollen Stench: con cara, el Activo rival queda Confundido; con cruz, el propio', () => {
    // j0-01 Machop Activo, j0-02 Dark Gloom en la Banca
    const e = (cara: boolean) => poder(duelo({ activo: ID.machop, banca: [T.darkGloom] }, { activo: NEUTRO }, semillaPara(cara)), 'j0-02');
    expect(e(CARA).jugadores[1].activo?.estados.rotacion).toBe('confundido');
    expect(e(CARA).jugadores[0].activo?.estados.rotacion).toBe(null);
    expect(e(CRUZ).jugadores[0].activo?.estados.rotacion).toBe('confundido');
    // Una vez por turno.
    expect(legal(e(CARA), { tipo: 'usarPoder', jugador: 0, pokemon: 'j0-02', poder: 0 })).toBe(false);
  });

  it('Long-Distance Hypnosis: con cara, el Activo rival queda Dormido; con cruz, el propio', () => {
    const e = (cara: boolean) => poder(duelo({ activo: ID.machop, banca: [T.drowzee] }, { activo: NEUTRO }, semillaPara(cara)), 'j0-02');
    expect(e(CARA).jugadores[1].activo?.estados.rotacion).toBe('dormido');
    expect(e(CRUZ).jugadores[0].activo?.estados.rotacion).toBe('dormido');
  });

  it('Evolutionary Light: busca una carta de evolución en el mazo y la enseña', () => {
    // j0-01 Dark Dragonair; mazo: j0-02 Dark Charmeleon, j0-03 Squirtle, j0-04 Charmeleon
    const e = poder(duelo({ activo: T.darkDragonair, mazo: [T.darkCharmeleon, 'base1-63', ID.charmeleon] }, { activo: NEUTRO }), 'j0-01');
    expect(e.decision?.validas).toEqual([[], ['j0-04'], ['j0-02']]);
    const e2 = decidir(e, ['j0-02']);
    expect(e2.jugadores[0].mano).toEqual(['j0-02']);
    expect(e2.registro).toContainEqual(expect.objectContaining({ tipo: 'moverCarta', carta: 'j0-02', publica: true }));
  });

  it('Matter Exchange: descarta 1 carta de la mano para robar 1', () => {
    // j0-01 Dark Kadabra; mano: j0-02 Machop; mazo: j0-03 Rattata
    const e = poder(duelo({ activo: T.darkKadabra, mano: [ID.machop], mazo: [ID.rattata] }, { activo: NEUTRO }), 'j0-01');
    expect(e.jugadores[0].mano).toEqual(['j0-03']);
    expect(e.jugadores[0].descarte).toEqual(['j0-02']);
    expect(legal(duelo({ activo: T.darkKadabra, mazo: [ID.rattata] }, { activo: NEUTRO }), { tipo: 'usarPoder', jugador: 0, pokemon: 'j0-01', poder: 0 })).toBe(false);
  });

  it('Gather Fire: mueve 1 Energía Fuego de otro Pokémon propio a Charmander', () => {
    // j0-01 Charmeleon (Fuego, Agua), j0-02 Charmander
    const e = poder(duelo({ activo: { id: ID.charmeleon, energias: ['Fuego', 'Agua'] }, banca: [T.charmander] }, { activo: NEUTRO }), 'j0-02');
    expect(tipos(e.jugadores[0].activo)).toEqual(['Agua']);
    expect(tipos(e.jugadores[0].banca[0])).toEqual(['Fuego']);
    const sinFuego = duelo({ activo: { id: ID.charmeleon, energias: ['Agua'] }, banca: [{ id: T.charmander, energias: ['Fuego'] }] }, { activo: NEUTRO });
    expect(legal(sinFuego, { tipo: 'usarPoder', jugador: 0, pokemon: 'j0-02', poder: 0 })).toBe(false);
  });
});

describe('Entrenadores de base5', () => {
  it("The Boss's Way: busca una carta de evolución Dark y cuenta como Partidario", () => {
    // mano: j0-02 The Boss's Way; mazo: j0-03 Dark Charmeleon, j0-04 Charmeleon, j0-05 Dark Wartortle
    const e = jugar(duelo({ activo: ID.machop, mano: [T.bossesWay], mazo: [T.darkCharmeleon, ID.charmeleon, T.darkWartortle] }, { activo: NEUTRO }), 'j0-02');
    expect(e.decision?.validas).toEqual([['j0-03'], ['j0-05']]);
    const e2 = decidir(e, ['j0-05']);
    expect(e2.jugadores[0].mano).toEqual(['j0-05']);
    expect(e2.jugadores[0].partidarioJugado).toBe(true);
  });

  it("Imposter Oak's Revenge: descarta 1 carta; el rival baraja su mano en el mazo y roba 4", () => {
    const e = duelo(
      { activo: ID.machop, mano: [T.imposterOak, ID.rattata] },
      { activo: NEUTRO, mano: [ID.machop, ID.machop], mazo: Array(6).fill(ID.rattata) },
    );
    const e2 = jugar(e, 'j0-02');
    expect(e2.jugadores[0].descarte).toEqual(['j0-03', 'j0-02']);
    expect(e2.jugadores[1].mano).toHaveLength(4);
    expect(e2.jugadores[1].mazo).toHaveLength(4);
    expect(e2.jugadores[0].partidarioJugado).toBe(true);
    // Hace falta otra carta en la mano para descartarla.
    expect(legal(duelo({ activo: ID.machop, mano: [T.imposterOak] }, { activo: NEUTRO }), { tipo: 'jugarCarta', jugador: 0, carta: 'j0-02' })).toBe(false);
  });

  it('Nightly Garbage Run: hasta 3 Pokémon del descarte vuelven al mazo', () => {
    // mano: j0-02; descarte: j0-03 Machop, j0-04 Rattata, j0-05 Bill, j0-06 Hitmonchan, j0-07 Diglett
    const e = duelo({ activo: ID.machop, mano: [T.garbageRun], descarte: [ID.machop, ID.rattata, 'base1-91', ID.hitmonchan, ID.diglett] }, { activo: NEUTRO });
    const e2 = jugar(e, 'j0-02');
    expect(e2.decision?.maximo).toBe(3);
    const e3 = decidir(e2, ['j0-03', 'j0-04', 'j0-07']);
    expect([...e3.jugadores[0].mazo].sort()).toEqual(['j0-03', 'j0-04', 'j0-07']);
    expect(e3.jugadores[0].descarte).toEqual(['j0-05', 'j0-06', 'j0-02']);
    expect(e3.jugadores[0].partidarioJugado).toBe(false);
  });

  it('Nightly Garbage Run: con 1 Pokémon en el descarte pregunta igualmente y permite no elegir ninguno', () => {
    // mano: j0-02; descarte: j0-03 Machop, j0-04 Bill
    const e = duelo({ activo: ID.machop, mano: [T.garbageRun], descarte: [ID.machop, 'base1-91'] }, { activo: NEUTRO });
    const e2 = jugar(e, 'j0-02');
    expect(e2.fase).toBe('decision');
    expect(e2.decision).toMatchObject({ minimo: 0, maximo: 1, validas: [[], ['j0-03']] });
    const ninguno = decidir(e2, []);
    expect(ninguno.jugadores[0].descarte).toEqual(['j0-03', 'j0-04', 'j0-02']);
    expect(ninguno.jugadores[0].mazo).toEqual([]);
    expect(decidir(e2, ['j0-03']).jugadores[0].mazo).toEqual(['j0-03']);
  });

  it('Sleep!: con cara, el Activo rival queda Dormido', () => {
    const e = (cara: boolean) => jugar(duelo({ activo: ID.machop, mano: [T.sleep] }, { activo: NEUTRO }, semillaPara(cara)), 'j0-02');
    expect(e(CARA).jugadores[1].activo?.estados.rotacion).toBe('dormido');
    expect(e(CRUZ).jugadores[1].activo?.estados.rotacion).toBe(null);
  });
});

describe('Mecánicas nuevas de base5', () => {
  it('Sonicboom no aplica la Debilidad', () => {
    // Seel tiene Debilidad Rayo: con ella serían 40.
    const e = duelo({ activo: { id: T.darkMagneton, energias: ['Rayo', 'Rayo'] } }, { activo: 'base1-41' });
    expect(danoRival(atacar(e, 0))).toBe(20);
  });

  it('Mind Shock no aplica la Debilidad; Psypunch sí', () => {
    // Machop tiene Debilidad Psíquico.
    const kadabra = duelo({ activo: { id: T.darkKadabra, energias: ['Psíquico', 'Psíquico'] } }, { activo: ID.machop });
    expect(danoRival(atacar(kadabra, 0))).toBe(30);
    const hypno = duelo({ activo: { id: T.darkHypno, energias: ['Psíquico'] } }, { activo: ID.machop });
    expect(danoRival(atacar(hypno, 0))).toBe(40);
  });

  it('Bench Manipulation: una moneda por cada Pokémon de la Banca rival, 20 por cruz y sin Debilidad', () => {
    const e = (banca: string[], ...caras: boolean[]) =>
      atacar(duelo({ activo: { id: T.darkHypno, energias: ['Psíquico', 'Psíquico', 'Agua'] } }, { activo: ID.hitmonchan, banca }, semillaPara(...caras)), 1);
    expect(danoRival(e([ID.machop, ID.rattata], CRUZ, CRUZ))).toBe(40);
    expect(danoRival(e([ID.machop, ID.rattata], CARA, CRUZ))).toBe(20);
    expect(danoRival(e([]))).toBe(0);
    // Contra un Pokémon débil a Psíquico tampoco suma la Debilidad.
    const debil = atacar(duelo({ activo: { id: T.darkHypno, energias: ['Psíquico', 'Psíquico', 'Agua'] } }, { activo: ID.machop, banca: [ID.rattata] }, semillaPara(CRUZ)), 1);
    expect(danoRival(debil)).toBe(20);
  });

  it('Continuous Fireball: una moneda por Energía Fuego, 50 por cara, y descarta tantas Energías Fuego como caras', () => {
    // Chansey: PS 120, Debilidad Lucha.
    const e = (...caras: boolean[]) =>
      atacar(duelo({ activo: { id: T.darkCharizard, energias: ['Fuego', 'Fuego', 'Fuego', 'Agua'] } }, { activo: 'base1-3' }, semillaPara(...caras)), 1);
    const dos = e(CARA, CRUZ, CARA);
    expect(danoRival(dos)).toBe(100);
    expect(tipos(dos.jugadores[0].activo)).toEqual(['Fuego', 'Agua']);
    const ninguna = e(CRUZ, CRUZ, CRUZ);
    expect(danoRival(ninguna)).toBe(0);
    expect(tipos(ninguna.jugadores[0].activo)).toEqual(['Fuego', 'Fuego', 'Fuego', 'Agua']);
  });

  it('Summon Minions: al evolucionar, pone hasta 2 Básicos del mazo en la Banca, sin pasar de 3', () => {
    // j0-01 Dratini, j0-02 Dark Dragonair (Activo); j0-03 Machop en Banca; mano: j0-04 Dark Dragonite;
    // mazo: j0-05 Rattata, j0-06 Charmeleon, j0-07 Diglett, j0-08 Hitmonchan
    const e = duelo(
      { activo: { id: 'base5-33', debajo: [T.dratini] }, banca: [ID.machop], mano: [T.darkDragonite], mazo: [ID.rattata, ID.charmeleon, ID.diglett, ID.hitmonchan] },
      { activo: NEUTRO },
    );
    const e2 = evolucionar(e, 'j0-04', 'j0-02');
    expect(e2.registro).toContainEqual({ tipo: 'poder', jugador: 0, pokemon: 'j0-04', poder: 'Summon Minions' });
    expect(e2.decision?.maximo).toBe(2);
    expect(e2.decision?.validas.some((v) => v.includes('j0-06'))).toBe(false);
    const e3 = decidir(e2, ['j0-05', 'j0-07']);
    expect(e3.jugadores[0].banca.map((p) => p.carta).sort()).toEqual(['j0-03', 'j0-05', 'j0-07']);
    expect(e3.jugadores[0].mazo).toHaveLength(2);
    expect(e3.fase).toBe('turno');

    // Con la Banca casi llena, solo 1.
    const llena = duelo(
      { activo: { id: 'base5-33', debajo: [T.dratini] }, banca: [ID.machop, ID.machop], mano: [T.darkDragonite], mazo: [ID.rattata, ID.diglett] },
      { activo: NEUTRO },
    );
    expect(evolucionar(llena, 'j0-05', 'j0-02').decision?.maximo).toBe(1);
  });

  it('Reel In: al evolucionar, hasta 3 Pokémon del descarte vuelven a la mano', () => {
    // j0-01 Slowpoke; mano: j0-02 Dark Slowbro; descarte: j0-03 Machop, j0-04 Bill, j0-05 Rattata
    const e = duelo({ activo: T.slowpoke, mano: [T.darkSlowbro], descarte: [ID.machop, 'base1-91', ID.rattata] }, { activo: NEUTRO });
    const e2 = evolucionar(e, 'j0-02', 'j0-01');
    expect(e2.decision?.validas).toContainEqual(['j0-03', 'j0-05']);
    expect(e2.decision?.validas.some((v) => v.includes('j0-04'))).toBe(false);
    const e3 = decidir(e2, ['j0-03', 'j0-05']);
    expect(e3.jugadores[0].mano).toEqual(['j0-03', 'j0-05']);
    expect(e3.jugadores[0].descarte).toEqual(['j0-04']);
  });

  it('Reel In: con 1 Pokémon en el descarte pregunta igualmente y permite no elegir ninguno', () => {
    const e = duelo({ activo: T.slowpoke, mano: [T.darkSlowbro], descarte: [ID.machop] }, { activo: NEUTRO });
    const e2 = evolucionar(e, 'j0-02', 'j0-01');
    expect(e2.decision?.validas).toEqual([[], ['j0-03']]);
    expect(decidir(e2, []).jugadores[0].mano).toEqual([]);
  });
});
