// Entrenadores y Energía especial de base1, y el mecanismo de decisión pendiente.
import { describe, expect, it } from 'vitest';
import type { Accion } from './acciones';

import { accionesLegales } from './legales';
import { ID, estadoDePrueba, tipos, type JugadorDePrueba, aplicarAccion, type EstadoPrueba } from './pruebas/ayudas';
import type { IdJugador } from './tipos';

const T = {
  computerSearch: 'base1-71',
  devolutionSpray: 'base1-72',
  impostor: 'base1-73',
  itemFinder: 'base1-74',
  lass: 'base1-75',
  breeder: 'base1-76',
  trader: 'base1-77',
  scoopUp: 'base1-78',
  superEnergyRemoval: 'base1-79',
  defender: 'base1-80',
  fullHeal: 'base1-82',
  maintenance: 'base1-83',
  plusPower: 'base1-84',
  pokemonCenter: 'base1-85',
  flute: 'base1-86',
  pokedex: 'base1-87',
  oak: 'base1-88',
  revive: 'base1-89',
  superPotion: 'base1-90',
  bill: 'base1-91',
  energyRemoval: 'base1-92',
  gust: 'base1-93',
  potion: 'base1-94',
  switch: 'base1-95',
  dce: 'base1-96',
} as const;

/** Defensor neutro: Dragonair, PS 80, sin Debilidad. */
const NEUTRO = 'base1-18';

const duelo = (j0: JugadorDePrueba, j1: JugadorDePrueba, turno = 3): EstadoPrueba =>
  estadoDePrueba({ jugadores: [j0, j1], turno });
const jugar = (e: EstadoPrueba, carta: string, jugador: IdJugador = 0) => aplicarAccion(e, { tipo: 'jugarCarta', jugador, carta });
const decidir = (e: EstadoPrueba, eleccion: string[], jugador: IdJugador = 0) =>
  aplicarAccion(e, { tipo: 'decidir', jugador, eleccion });
const legal = (e: EstadoPrueba, accion: Accion) => accionesLegales(e).some((a) => JSON.stringify(a) === JSON.stringify(accion));
const puedeJugar = (e: EstadoPrueba, carta: string, jugador: IdJugador = 0) => legal(e, { tipo: 'jugarCarta', jugador, carta });

describe('Partidarios y Objetos', () => {
  it('Bill roba 2; solo un Partidario por turno; los Objetos no tienen límite', () => {
    // Machop j0-01; mano j0-02 Bill, j0-03 Bill, j0-04 Potion; mazo j0-05..07
    const e = duelo(
      { activo: { id: ID.machop, dano: 40 }, mano: [T.bill, T.bill, T.potion, T.potion], mazo: [ID.rattata, ID.diglett, ID.machop] },
      { activo: ID.rattata },
    );
    const e2 = jugar(e, 'j0-02');
    expect(e2.jugadores[0].mano).toEqual(['j0-03', 'j0-04', 'j0-05', 'j0-06', 'j0-07']);
    expect(e2.jugadores[0].descarte).toEqual(['j0-02']);
    expect(e2.jugadores[0].partidarioJugado).toBe(true);
    expect(() => jugar(e2, 'j0-03')).toThrow(/un Partidario/);
    expect(puedeJugar(e2, 'j0-03')).toBe(false);

    const e3 = jugar(jugar(e2, 'j0-04'), 'j0-05');
    expect(e3.jugadores[0].activo?.dano).toBe(0);

    // El turno siguiente del mismo jugador vuelve a poder jugar un Partidario.
    const siguiente = aplicarAccion(aplicarAccion(e3, { tipo: 'pasar', jugador: 0 }), { tipo: 'pasar', jugador: 1 });
    expect(siguiente.jugadores[0].partidarioJugado).toBe(false);
    expect(puedeJugar(siguiente, 'j0-03')).toBe(true);
  });

  it('las cartas sin condiciones cumplidas no se pueden jugar', () => {
    const e = duelo({ activo: ID.machop, mano: [T.potion, T.fullHeal, T.switch, T.gust, T.scoopUp] }, { activo: ID.rattata });
    for (const carta of ['j0-02', 'j0-03', 'j0-04', 'j0-05', 'j0-06']) {
      expect(puedeJugar(e, carta)).toBe(false);
      expect(() => jugar(e, carta)).toThrow(/condiciones/);
    }
  });

  it('Professor Oak (adaptado): descarta la mano y roba 4', () => {
    const e = duelo(
      { activo: ID.machop, mano: [T.oak, T.potion, ID.rattata], mazo: [ID.diglett, ID.diglett, ID.machop, ID.rattata, ID.machop] },
      { activo: ID.rattata },
    );
    const e2 = jugar(e, 'j0-02');
    expect(e2.jugadores[0].descarte).toEqual(['j0-03', 'j0-04', 'j0-02']);
    expect(e2.jugadores[0].mano).toEqual(['j0-05', 'j0-06', 'j0-07', 'j0-08']);
  });

  it('Impostor Professor Oak (adaptado): el rival baraja su mano en el mazo y roba 3', () => {
    const e = duelo(
      { activo: ID.machop, mano: [T.impostor] },
      { activo: ID.rattata, mano: [ID.machop, ID.diglett], mazo: [ID.rattata, ID.rattata] },
    );
    const e2 = jugar(e, 'j0-02');
    const rival = e2.jugadores[1];
    expect(rival.mano).toHaveLength(3);
    expect(rival.mazo).toHaveLength(1);
    expect([...rival.mano, ...rival.mazo].sort()).toEqual(['j1-02', 'j1-03', 'j1-04', 'j1-05']);
    expect(e2.registro).toContainEqual({ tipo: 'barajar', jugador: 1 });
  });

  it('Lass: los dos jugadores barajan los Entrenadores de su mano en su mazo', () => {
    const e = duelo(
      { activo: ID.machop, mano: [T.lass, T.potion, ID.rattata] },
      { activo: ID.rattata, mano: [T.bill, ID.machop] },
    );
    const e2 = jugar(e, 'j0-02');
    expect(e2.jugadores[0].mano).toEqual(['j0-04']);
    expect(e2.jugadores[0].mazo).toEqual(['j0-03']);
    expect(e2.jugadores[0].descarte).toEqual(['j0-02']);
    expect(e2.jugadores[1].mano).toEqual(['j1-03']);
    expect(e2.jugadores[1].mazo).toEqual(['j1-02']);
  });
});

describe('Buscar y ordenar cartas', () => {
  it('Computer Search: descarta 2 cartas elegidas y busca una carta del mazo', () => {
    // mano j0-02 Computer Search, j0-03 Rattata, j0-04 Diglett, j0-05 Diglett; mazo j0-06 Machop, j0-07 Potion
    const e = duelo(
      { activo: ID.machop, mano: [T.computerSearch, ID.rattata, ID.diglett, ID.diglett], mazo: [ID.machop, T.potion] },
      { activo: ID.rattata },
    );
    const e2 = jugar(e, 'j0-02');
    expect(e2.fase).toBe('decision');
    // Los dos Diglett son equivalentes: solo 2 combinaciones.
    expect(e2.decision?.validas).toEqual([
      ['j0-03', 'j0-04'],
      ['j0-04', 'j0-05'],
    ]);
    const e3 = decidir(e2, ['j0-04', 'j0-05']);
    expect(e3.decision?.validas).toEqual([['j0-06'], ['j0-07']]);
    const e4 = decidir(e3, ['j0-07']);
    expect(e4.fase).toBe('turno');
    expect(e4.jugadores[0].mano).toEqual(['j0-03', 'j0-07']);
    expect(e4.jugadores[0].descarte).toEqual(['j0-04', 'j0-05', 'j0-02']);
    expect(e4.jugadores[0].mazo).toEqual(['j0-06']);

    // Con solo una carta más en la mano no se puede jugar.
    expect(puedeJugar(duelo({ activo: ID.machop, mano: [T.computerSearch, ID.rattata], mazo: [ID.machop] }, { activo: ID.rattata }), 'j0-02')).toBe(false);
  });

  it('Item Finder: descarta 2 cartas y recupera un Entrenador del descarte', () => {
    const e = duelo(
      { activo: ID.machop, mano: [T.itemFinder, ID.rattata, ID.diglett], descarte: [T.potion] },
      { activo: ID.rattata },
    );
    const e2 = jugar(e, 'j0-02');
    expect(e2.fase).toBe('turno');
    expect(e2.jugadores[0].mano).toEqual(['j0-05']);
    expect(e2.jugadores[0].descarte).toEqual(['j0-03', 'j0-04', 'j0-02']);
    expect(puedeJugar(duelo({ activo: ID.machop, mano: [T.itemFinder, ID.rattata, ID.diglett] }, { activo: ID.rattata }), 'j0-02')).toBe(false);
  });

  it('Maintenance: baraja 2 cartas de la mano en el mazo y roba 1', () => {
    const e = duelo({ activo: ID.machop, mano: [T.maintenance, ID.rattata, ID.diglett], mazo: [ID.machop] }, { activo: ID.rattata });
    const e2 = jugar(e, 'j0-02');
    expect(e2.jugadores[0].mano).toHaveLength(1);
    expect(e2.jugadores[0].mazo).toHaveLength(2);
    expect([...e2.jugadores[0].mano, ...e2.jugadores[0].mazo].sort()).toEqual(['j0-03', 'j0-04', 'j0-05']);
  });

  it('Pokémon Trader: cambia un Pokémon de la mano por uno del mazo', () => {
    const e = duelo({ activo: ID.machop, mano: [T.trader, ID.machop], mazo: [ID.diglett, T.potion, ID.rattata] }, { activo: ID.rattata });
    const e2 = jugar(e, 'j0-02');
    // Solo hay un Pokémon en la mano; del mazo se elige entre Diglett y Rattata (no la Potion).
    expect(e2.decision?.validas).toEqual([['j0-04'], ['j0-06']]);
    const e3 = decidir(e2, ['j0-06']);
    expect(e3.jugadores[0].mano).toEqual(['j0-06']);
    expect(e3.jugadores[0].mazo.sort()).toEqual(['j0-03', 'j0-04', 'j0-05']);
  });

  it('Pokédex: ordena las 5 cartas de arriba del mazo eligiéndolas una a una', () => {
    const mazo = [ID.machop, ID.diglett, ID.rattata, ID.hitmonchan, ID.charmander, ID.pikachu];
    let e = jugar(duelo({ activo: ID.machop, mano: [T.pokedex], mazo }, { activo: ID.rattata }), 'j0-02');
    // mazo: j0-03..j0-08; se ordenan j0-03..j0-07 al revés; j0-08 no se toca.
    for (const uid of ['j0-07', 'j0-06', 'j0-05', 'j0-04']) {
      expect(e.fase).toBe('decision');
      e = decidir(e, [uid]);
    }
    expect(e.fase).toBe('turno');
    expect(e.jugadores[0].mazo).toEqual(['j0-07', 'j0-06', 'j0-05', 'j0-04', 'j0-03', 'j0-08']);
  });
});

describe('Pokémon en juego', () => {
  it('Pokémon Breeder pone una Fase 2 sobre su Básico, solo si ese Básico podría evolucionar', () => {
    const base = (turno: number, turnoEnJuego = 0) =>
      duelo({ activo: { id: ID.charmander, energias: ['Fuego'], dano: 10, turnoEnJuego }, mano: [T.breeder, ID.charizard] }, { activo: ID.rattata }, turno);
    const e = jugar(base(3), 'j0-02');
    expect(e.jugadores[0].activo).toMatchObject({ carta: 'j0-03', debajo: ['j0-01'], dano: 10, turnoEnJuego: 3 });
    expect(e.jugadores[0].mano).toEqual([]);
    expect(puedeJugar(base(2), 'j0-02')).toBe(false);
    expect(puedeJugar(base(3, 3), 'j0-02')).toBe(false);
  });

  it('Devolution Spray: descarta las fases elegidas y quita los estados', () => {
    const e = duelo(
      {
        activo: { id: ID.charizard, debajo: [ID.charmander, ID.charmeleon], dano: 20, estados: { rotacion: 'confundido' } },
        mano: [T.devolutionSpray],
      },
      { activo: ID.rattata },
    );
    // j0-01 Charmander, j0-02 Charmeleon, j0-03 Charizard, j0-04 Devolution Spray
    const e2 = jugar(e, 'j0-04');
    expect(e2.decision?.validas).toEqual([['j0-02'], ['j0-03']]);
    const e3 = decidir(e2, ['j0-03']);
    expect(e3.jugadores[0].activo).toMatchObject({ carta: 'j0-02', debajo: ['j0-01'], dano: 20 });
    expect(e3.jugadores[0].activo?.estados.rotacion).toBeNull();
    expect(e3.jugadores[0].descarte).toEqual(['j0-03', 'j0-04']);
  });

  it('Devolution Spray puede dejar fuera de combate al Pokémon: punto para el rival y nuevo Activo', () => {
    const e = duelo(
      { activo: { id: ID.charmeleon, debajo: [ID.charmander], dano: 60 }, banca: [ID.rattata], mano: [T.devolutionSpray] },
      { activo: ID.rattata },
    );
    const e2 = jugar(e, 'j0-04');
    expect(e2.fase).toBe('sustituirActivo');
    expect(e2.jugadores[1].puntos).toBe(1);
    const e3 = aplicarAccion(e2, { tipo: 'elegirActivo', jugador: 0, carta: 'j0-03' });
    // El turno sigue: sigue siendo del jugador 0.
    expect(e3.fase).toBe('turno');
    expect(e3.jugadorActual).toBe(0);
    expect(e3.turno).toBe(3);
  });

  it('Scoop Up devuelve el Básico a la mano y descarta lo demás; si era el Activo, se elige otro', () => {
    const e = duelo(
      {
        activo: { id: ID.charmeleon, debajo: [ID.charmander], energias: ['Fuego'], especiales: [T.dce], dano: 30 },
        banca: [ID.rattata],
        mano: [T.scoopUp],
      },
      { activo: ID.rattata },
    );
    // j0-01 Charmander, j0-02 Charmeleon, j0-03 DCE, j0-04 Rattata, j0-05 Scoop Up
    const e2 = jugar(e, 'j0-05');
    const e3 = decidir(e2, ['j0-02']);
    expect(e3.jugadores[0].mano).toEqual(['j0-01']);
    expect(e3.jugadores[0].descarte).toEqual(['j0-02', 'j0-03', 'j0-05']);
    expect(e3.fase).toBe('sustituirActivo');
    const e4 = aplicarAccion(e3, { tipo: 'elegirActivo', jugador: 0, carta: 'j0-04' });
    expect(e4.fase).toBe('turno');
    expect(e4.jugadores[1].puntos).toBe(0);
    // Con un solo Pokémon en juego no se puede jugar.
    expect(puedeJugar(duelo({ activo: ID.machop, mano: [T.scoopUp] }, { activo: ID.rattata }), 'j0-02')).toBe(false);
  });

  it('Revive pone un Básico del descarte en la Banca con la mitad de sus PS en daño', () => {
    const e = duelo({ activo: ID.machop, mano: [T.revive], descarte: [ID.hitmonchan] }, { activo: ID.rattata });
    const e2 = jugar(e, 'j0-02');
    expect(e2.jugadores[0].banca).toEqual([expect.objectContaining({ carta: 'j0-03', dano: 30, turnoEnJuego: 3 })]);
    const llena = duelo({ activo: ID.machop, banca: [ID.rattata, ID.rattata, ID.diglett], mano: [T.revive], descarte: [ID.machop] }, { activo: ID.rattata });
    expect(puedeJugar(llena, 'j0-05')).toBe(false);
  });

  it('Pokémon Flute pone un Básico del descarte rival en su Banca', () => {
    const e = duelo({ activo: ID.machop, mano: [T.flute] }, { activo: ID.rattata, descarte: [ID.charmeleon, ID.diglett] });
    const e2 = jugar(e, 'j0-02');
    expect(e2.jugadores[1].banca.map((p) => p.carta)).toEqual(['j1-03']);
    expect(e2.jugadores[1].descarte).toEqual(['j1-02']);
  });

  it('Gust of Wind cambia el Activo rival; el anterior pierde sus estados', () => {
    const e = duelo(
      { activo: ID.machop, mano: [T.gust] },
      { activo: { id: ID.rattata, estados: { veneno: 10 } }, banca: [ID.diglett, ID.machop] },
    );
    const e2 = decidir(jugar(e, 'j0-02'), ['j1-03']);
    expect(e2.jugadores[1].activo?.carta).toBe('j1-03');
    expect(e2.jugadores[1].banca[1]).toMatchObject({ carta: 'j1-01', estados: { veneno: null } });
    expect(e2.jugadores[0].partidarioJugado).toBe(true);
  });

  it('Switch cambia el Activo propio sin gastar la retirada del turno', () => {
    const e = duelo({ activo: { id: ID.machop, estados: { rotacion: 'paralizado' } }, banca: [ID.diglett], mano: [T.switch] }, { activo: ID.rattata });
    const e2 = jugar(e, 'j0-03');
    expect(e2.jugadores[0].activo?.carta).toBe('j0-02');
    expect(e2.jugadores[0].banca[0]?.estados.rotacion).toBeNull();
    expect(e2.jugadores[0].haRetirado).toBe(false);
  });
});

describe('Curar', () => {
  it('Potion cura 20 al Pokémon elegido', () => {
    const e = duelo({ activo: { id: ID.machop, dano: 10 }, banca: [{ id: ID.hitmonchan, dano: 40 }], mano: [T.potion] }, { activo: ID.rattata });
    const e2 = decidir(jugar(e, 'j0-03'), ['j0-02']);
    expect(e2.jugadores[0].banca[0]?.dano).toBe(20);
    expect(e2.jugadores[0].activo?.dano).toBe(10);
  });

  it('Super Potion descarta 1 Energía del Pokémon y le cura 40', () => {
    const e = duelo({ activo: { id: ID.hitmonchan, energias: ['Lucha', 'Agua'], dano: 60 }, mano: [T.superPotion] }, { activo: ID.rattata });
    const e2 = decidir(jugar(e, 'j0-02'), ['j0-01/e1']);
    expect(e2.jugadores[0].activo?.dano).toBe(20);
    expect(tipos(e2.jugadores[0].activo)).toEqual(['Lucha']);
  });

  it('Full Heal (adaptado) quita todos los estados del Activo, también Quemado', () => {
    const e = duelo(
      { activo: { id: ID.machop, estados: { veneno: 20, quemado: true, rotacion: 'dormido' } }, mano: [T.fullHeal] },
      { activo: ID.rattata },
    );
    const e2 = jugar(e, 'j0-02');
    expect(e2.jugadores[0].activo?.estados).toEqual({ veneno: null, quemado: false, rotacion: null });
  });

  it('Pokémon Center cura todo el daño de los Pokémon dañados y descarta sus Energías', () => {
    const e = duelo(
      {
        activo: { id: ID.hitmonchan, energias: ['Lucha'], especiales: [T.dce], dano: 50 },
        banca: [{ id: ID.machop, energias: ['Lucha'] }],
        mano: [T.pokemonCenter],
      },
      { activo: ID.rattata },
    );
    // j0-01 Hitmonchan, j0-02 DCE, j0-03 Machop, j0-04 Pokémon Center
    const e2 = jugar(e, 'j0-04');
    expect(e2.jugadores[0].activo).toMatchObject({ dano: 0, energias: [] });
    // El Machop no estaba dañado: conserva su Energía.
    expect(tipos(e2.jugadores[0].banca[0])).toEqual(['Lucha']);
    expect(e2.jugadores[0].descarte).toEqual(['j0-02', 'j0-04']);
  });
});

describe('Quitar Energía', () => {
  it('Energy Removal (Partidario): descarta la Energía elegida de un Pokémon rival; la especial va a su descarte', () => {
    const e = duelo({ activo: ID.machop, mano: [T.energyRemoval] }, { activo: { id: NEUTRO, energias: ['Agua'], especiales: [T.dce] } });
    // j1-01 Dragonair, j1-02 DCE
    const e2 = jugar(e, 'j0-02');
    expect(e2.decision?.validas).toEqual([['j1-01/e0'], ['j1-02']]);
    const e3 = decidir(e2, ['j1-02']);
    expect(tipos(e3.jugadores[1].activo)).toEqual(['Agua']);
    expect(e3.jugadores[1].descarte).toEqual(['j1-02']);
    expect(e3.jugadores[0].partidarioJugado).toBe(true);
  });

  it('Super Energy Removal: descarta 1 Energía propia y hasta 2 de un Pokémon rival', () => {
    const e = duelo(
      { activo: { id: ID.machop, energias: ['Lucha'] }, mano: [T.superEnergyRemoval] },
      { activo: { id: NEUTRO, energias: ['Agua', 'Agua', 'Fuego'] } },
    );
    const e2 = jugar(e, 'j0-02');
    expect(e2.jugadores[0].activo?.energias).toEqual([]);
    expect(e2.decision?.validas).toEqual([[], ['j1-01/e0'], ['j1-01/e2'], ['j1-01/e0', 'j1-01/e1'], ['j1-01/e0', 'j1-01/e2']]);
    const e3 = decidir(e2, ['j1-01/e0', 'j1-01/e2']);
    expect(tipos(e3.jugadores[1].activo)).toEqual(['Agua']);
    expect(puedeJugar(duelo({ activo: ID.machop, mano: [T.superEnergyRemoval] }, { activo: { id: NEUTRO, energias: ['Agua'] } }), 'j0-02')).toBe(false);
    // «Hasta 2»: con una sola Energía en el rival también pregunta, y se puede no elegir ninguna.
    const una = jugar(duelo({ activo: { id: ID.machop, energias: ['Lucha'] }, mano: [T.superEnergyRemoval] }, { activo: { id: NEUTRO, energias: ['Agua'] } }), 'j0-02');
    expect(una.decision?.validas).toEqual([[], ['j1-01/e0']]);
    expect(tipos(decidir(una, []).jugadores[1].activo)).toEqual(['Agua']);
  });

  it('una elección obligada (mínimo igual al máximo) con una sola opción se aplica sin preguntar', () => {
    // Potion: un solo Pokémon dañado.
    const e = jugar(duelo({ activo: { id: ID.machop, dano: 30 }, mano: [T.potion] }, { activo: NEUTRO }), 'j0-02');
    expect(e.decision).toBeNull();
    expect(e.jugadores[0].activo?.dano).toBe(10);
  });
});

describe('Objetos con efecto temporal', () => {
  it('PlusPower: +10 al daño del ataque (después de la Debilidad) y se descarta al final del turno', () => {
    const e = duelo({ activo: { id: ID.machop, energias: ['Lucha'] }, mano: [T.plusPower] }, { activo: ID.rattata, banca: [ID.diglett] });
    const e2 = jugar(e, 'j0-02');
    expect(e2.jugadores[0].activo?.temporales).toEqual([{ carta: 'j0-02', efecto: 'masDano', cantidad: 10, turno: 3 }]);
    const e3 = aplicarAccion(e2, { tipo: 'atacar', jugador: 0, ataque: 0 });
    // Low Kick 20 + Debilidad 20 + PlusPower 10 contra Rattata (PS 30).
    expect(e3.registro).toContainEqual({ tipo: 'dano', carta: 'j1-01', dano: 50, debilidad: true, origen: 'ataque' });
    // El turno termina cuando el rival elige su nuevo Activo.
    const e4 = aplicarAccion(e3, { tipo: 'elegirActivo', jugador: 1, carta: 'j1-02' });
    expect(e4.jugadores[0].activo?.temporales).toEqual([]);
    expect(e4.jugadores[0].descarte).toEqual(['j0-02']);
  });

  it('Defender: −20 al daño de ataques que recibe hasta el final del siguiente turno del rival', () => {
    const e = duelo({ activo: ID.hitmonchan, mano: [T.defender] }, { activo: { id: ID.machop, energias: ['Lucha'] } });
    const e2 = aplicarAccion(jugar(e, 'j0-02'), { tipo: 'pasar', jugador: 0 });
    expect(e2.jugadores[0].activo?.temporales).toEqual([{ carta: 'j0-02', efecto: 'menosDano', cantidad: 20, turno: 4 }]);
    const e3 = aplicarAccion(e2, { tipo: 'atacar', jugador: 1, ataque: 0 });
    expect(e3.jugadores[0].activo?.dano).toBe(0);
    expect(e3.registro).toContainEqual({ tipo: 'danoReducido', carta: 'j0-01', cantidad: 20 });
    // Al final del turno del rival se descarta.
    expect(e3.jugadores[0].activo?.temporales).toEqual([]);
    expect(e3.jugadores[0].descarte).toEqual(['j0-02']);
  });

  it('un Pokémon fuera de combate descarta sus objetos y Energías especiales', () => {
    const e = duelo(
      { activo: { id: ID.machop, energias: ['Lucha'] } },
      { activo: { id: ID.rattata, especiales: [T.dce] }, banca: [ID.diglett] },
    );
    // j1-01 Rattata, j1-02 DCE
    const e2 = aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 0 });
    expect(e2.jugadores[1].descarte).toEqual(['j1-01', 'j1-02']);
  });
});

describe('Double Colorless Energy', () => {
  it('se une desde la mano sin gastar la Zona, 1 por turno, y aporta 2 Energías Incoloras', () => {
    // Pidgey: Whirlwind [Incoloro, Incoloro] 10
    const e = duelo(
      { activo: 'base1-57', banca: [ID.rattata], mano: [T.dce, T.dce], energiaDisponible: 'Lucha' },
      { activo: NEUTRO },
    );
    expect(legal(e, { tipo: 'atacar', jugador: 0, ataque: 0 })).toBe(false);
    const e2 = decidir(jugar(e, 'j0-03'), ['j0-01']);
    expect(e2.jugadores[0].activo?.energias).toEqual([
      { tipo: 'Incoloro', carta: 'j0-03' },
      { tipo: 'Incoloro', carta: 'j0-03' },
    ]);
    expect(e2.jugadores[0].energiaDisponible).toBe('Lucha');
    expect(e2.jugadores[0].energiaEspecialJugada).toBe(true);
    expect(() => jugar(e2, 'j0-04')).toThrow(/una Energía especial/);
    expect(legal(e2, { tipo: 'atacar', jugador: 0, ataque: 0 })).toBe(true);
  });

  it('cuenta como una carta: para retirarse con coste 2 basta descartarla', () => {
    const e = duelo({ activo: { id: ID.hitmonchan, energias: ['Lucha'], especiales: [T.dce] }, banca: [ID.rattata] }, { activo: ID.rattata });
    const e2 = aplicarAccion(e, { tipo: 'retirar', jugador: 0, nuevoActivo: 'j0-03' });
    expect(e2.fase).toBe('turno');
    expect(tipos(e2.jugadores[0].banca[0])).toEqual(['Lucha']);
    expect(e2.jugadores[0].descarte).toEqual(['j0-02']);
  });
});

describe('Ataques con elección', () => {
  it('Fire Spin de Charizard: el jugador elige qué 2 Energías descarta', () => {
    // Contra Chansey (PS 120) para que no quede fuera de combate.
    const e = duelo({ activo: { id: ID.charizard, energias: ['Fuego', 'Fuego', 'Fuego', 'Fuego', 'Agua'] } }, { activo: 'base1-3' });
    const e2 = aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 0 });
    expect(e2.decision?.validas).toEqual([
      ['j0-01/e0', 'j0-01/e1'],
      ['j0-01/e0', 'j0-01/e4'],
    ]);
    const e3 = decidir(e2, ['j0-01/e0', 'j0-01/e4']);
    expect(tipos(e3.jugadores[0].activo)).toEqual(['Fuego', 'Fuego', 'Fuego']);
    expect(e3.jugadores[1].activo?.dano).toBe(100);
  });

  it('Lure de Ninetales: el atacante elige el Pokémon de la Banca rival que pasa a ser Activo', () => {
    const e = duelo({ activo: { id: 'base1-12', energias: ['Fuego', 'Fuego'] } }, { activo: NEUTRO, banca: [ID.rattata, ID.diglett] });
    const e2 = aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 0 });
    expect(e2.decision).toMatchObject({ jugador: 0, validas: [['j1-02'], ['j1-03']] });
    const e3 = decidir(e2, ['j1-03']);
    expect(e3.jugadores[1].activo?.carta).toBe('j1-03');
    expect(e3.jugadorActual).toBe(1);
    // Sin Banca rival no pasa nada.
    const sinBanca = aplicarAccion(duelo({ activo: { id: 'base1-12', energias: ['Fuego', 'Fuego'] } }, { activo: NEUTRO }), {
      tipo: 'atacar',
      jugador: 0,
      ataque: 0,
    });
    expect(sinBanca.jugadores[1].activo?.carta).toBe('j1-01');
    expect(sinBanca.jugadorActual).toBe(1);
  });

  it('Whirlwind de Pidgey: hace el daño y después el rival elige el cambio', () => {
    const e = duelo({ activo: { id: 'base1-57', energias: ['Lucha', 'Lucha'] } }, { activo: NEUTRO, banca: [ID.rattata, ID.diglett] });
    const e2 = aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 0 });
    expect(e2.decision).toMatchObject({ jugador: 1, validas: [['j1-02'], ['j1-03']] });
    expect(() => decidir(e2, ['j1-02'], 0)).toThrow(/jugador 1/);
    const e3 = decidir(e2, ['j1-02'], 1);
    expect(e3.jugadores[1].activo?.carta).toBe('j1-02');
    expect(e3.jugadores[1].banca[0]).toMatchObject({ carta: 'j1-01', dano: 10 });
  });

  it('un Pokémon protegido de todo (Agility) evita el cambio de Whirlwind', () => {
    const e = duelo({ activo: { id: 'base1-57', energias: ['Lucha', 'Lucha'] } }, { activo: NEUTRO, banca: [ID.rattata] });
    e.jugadores[1].activo!.efectos.proteccion = { tipo: 'todo', turno: 3 };
    const e2 = aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 0 });
    expect(e2.jugadores[1].activo?.carta).toBe('j1-01');
    expect(e2.registro).toContainEqual({ tipo: 'efectoEvitado', carta: 'j1-01' });
  });

  it('Amnesia de Poliwhirl: el ataque elegido no se puede usar en el siguiente turno del rival', () => {
    const e = duelo(
      { activo: { id: 'base1-38', energias: ['Agua', 'Agua'] } },
      { activo: { id: ID.hitmonchan, energias: ['Lucha', 'Lucha', 'Lucha'] } },
    );
    const e2 = aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 0 });
    expect(e2.decision?.validas).toEqual([['0'], ['1']]);
    const e3 = decidir(e2, ['1']);
    expect(e3.jugadorActual).toBe(1);
    expect(legal(e3, { tipo: 'atacar', jugador: 1, ataque: 1 })).toBe(false);
    expect(legal(e3, { tipo: 'atacar', jugador: 1, ataque: 0 })).toBe(true);
    expect(() => aplicarAccion(e3, { tipo: 'atacar', jugador: 1, ataque: 1 })).toThrow(/no puede usar/);
    // Dos turnos después vuelve a poder usarlo.
    const e4 = aplicarAccion(aplicarAccion(e3, { tipo: 'pasar', jugador: 1 }), { tipo: 'pasar', jugador: 0 });
    expect(legal(e4, { tipo: 'atacar', jugador: 1, ataque: 1 })).toBe(true);
  });
});

describe('Límite de la mano', () => {
  it('una carta que iría a la mano llena (10) va al descarte, como al robar', () => {
    const llena = [T.scoopUp, ...Array.from({ length: 10 }, () => ID.rattata)];
    const e = duelo({ activo: ID.machop, banca: [ID.diglett], mano: llena }, { activo: ID.rattata });
    // j0-01 Machop, j0-02 Diglett, j0-03 Scoop Up; tras jugarla quedan 10 cartas en la mano.
    const e2 = decidir(jugar(e, 'j0-03'), ['j0-02']);
    expect(e2.jugadores[0].mano).toHaveLength(10);
    expect(e2.jugadores[0].descarte).toEqual(['j0-02', 'j0-03']);
  });
});
