import { describe, expect, it } from 'vitest';
import type { Accion } from './acciones';
import { esBasico, otro } from './duelo';
import { AccionInvalida, AtaqueNoSoportado } from './errores';
import { accionesLegales } from './legales';
import { ID, carta, estadoDePrueba, tipos, aplicarAccion, type EstadoPrueba, crearDuelo } from './pruebas/ayudas';
import { LIMITE_TURNOS } from './reglas';
import type { IdJugador } from './tipos';

const mazoSimple = () =>
  ['base1-7', 'base1-26', 'base1-28', 'base1-41', 'base1-47', 'base1-52', 'base1-60', 'base1-61', 'base1-65', 'base1-67'].flatMap(
    (id) => [carta(id), carta(id)],
  );

/** 1 Básico y 19 Pokémon de Fase 1. */
const mazoUnBasico = () => [carta(ID.rattata), ...Array.from({ length: 19 }, () => carta(ID.charmeleon))];

function duelo(semilla: number): EstadoPrueba {
  return crearDuelo({ mazos: [mazoSimple(), mazoSimple()], tiposEnergia: [['Lucha'], ['Agua']], semilla });
}

/** Coloca para cada jugador el primer Básico de su mano como Activo, sin Banca. */
function prepararAmbos(estado: EstadoPrueba): EstadoPrueba {
  let e = estado;
  for (const jugador of [0, 1] as IdJugador[]) {
    const activo = e.jugadores[jugador].mano.find((uid) => esBasico(e, uid))!;
    e = aplicarAccion(e, { tipo: 'colocarInicial', jugador, activo, banca: [] });
  }
  return e;
}

describe('crearDuelo', () => {
  it('aplica los modificadores iniciales: mano de 4 y puntos de partida', () => {
    const e = crearDuelo({
      mazos: [mazoSimple(), mazoSimple()],
      tiposEnergia: [['Lucha'], ['Agua']],
      semilla: 3,
      modificadores: [{ puntosIniciales: 1 }, { manoInicial: 4 }],
    });
    expect(e.jugadores[0].mano).toHaveLength(5);
    expect(e.jugadores[0].puntos).toBe(1);
    expect(e.jugadores[1].mano).toHaveLength(4);
    expect(e.jugadores[1].mazo).toHaveLength(16);
    expect(e.jugadores[1].mano.some((uid) => esBasico(e, uid))).toBe(true);
    expect(e.jugadores[1].puntos).toBe(0);
  });

  it('rechaza una mano inicial fuera de rango', () => {
    expect(() =>
      crearDuelo({ mazos: [mazoSimple(), mazoSimple()], tiposEnergia: [['Lucha'], ['Agua']], semilla: 3, modificadores: [{ manoInicial: 0 }, {}] }),
    ).toThrow(/mano inicial no válida/);
  });

  it('reparte 5 cartas a cada jugador y deja 15 en el mazo', () => {
    const e = duelo(1);
    for (const j of e.jugadores) {
      expect(j.mano).toHaveLength(5);
      expect(j.mazo).toHaveLength(15);
    }
    expect(e.fase).toBe('preparacion');
  });

  it('es reproducible con la misma semilla', () => {
    expect(duelo(7)).toEqual(duelo(7));
    expect(duelo(7)).not.toEqual(duelo(8));
  });

  it('la moneda decide quién empieza', () => {
    const primeros = new Set(Array.from({ length: 20 }, (_, s) => duelo(s).primerJugador));
    expect(primeros).toEqual(new Set([0, 1]));
  });

  it('la mano inicial siempre tiene un Básico, aunque el mazo solo tenga uno', () => {
    for (let semilla = 0; semilla < 50; semilla++) {
      const e = crearDuelo({
        mazos: [mazoUnBasico(), mazoUnBasico()],
        tiposEnergia: [['Fuego'], ['Fuego']],
        semilla,
      });
      for (const j of e.jugadores) {
        expect(j.mano.some((uid) => e.instancias[uid] === ID.rattata)).toBe(true);
      }
    }
  });

  it('rechaza mazos sin Básicos, cartas que no son Pokémon y Zonas de Energía no válidas', () => {
    const sinBasicos = Array.from({ length: 20 }, () => carta(ID.charmeleon));
    expect(() =>
      crearDuelo({ mazos: [sinBasicos, mazoSimple()], tiposEnergia: [['Fuego'], ['Agua']], semilla: 1 }),
    ).toThrow(/Básico/);
    expect(() =>
      crearDuelo({
        mazos: [[...mazoSimple().slice(1), carta('base1-81')], mazoSimple()],
        tiposEnergia: [['Fuego'], ['Agua']],
        semilla: 1,
      }),
    ).toThrow(/no implementada/);
    expect(() => crearDuelo({ mazos: [mazoSimple(), mazoSimple()], tiposEnergia: [['Incoloro'], ['Agua']], semilla: 1 })).toThrow(/Incolora/);
    expect(() => crearDuelo({ mazos: [mazoSimple(), mazoSimple()], tiposEnergia: [[], ['Agua']], semilla: 1 })).toThrow(/de 1 a 3 tipos/);
  });
});

describe('preparación', () => {
  it('coloca Activo y Banca desde la mano', () => {
    const e0 = duelo(3);
    const basicos = e0.jugadores[0].mano.slice(0, 3);
    const e1 = aplicarAccion(e0, { tipo: 'colocarInicial', jugador: 0, activo: basicos[0]!, banca: basicos.slice(1) });
    expect(e1.jugadores[0].activo?.carta).toBe(basicos[0]);
    expect(e1.jugadores[0].banca.map((p) => p.carta)).toEqual(basicos.slice(1));
    expect(e1.jugadores[0].mano).toHaveLength(2);
    expect(e1.fase).toBe('preparacion');
  });

  it('rechaza cartas que no están en la mano, que no son Básicas o una Banca de más de 3', () => {
    const e = crearDuelo({ mazos: [mazoUnBasico(), mazoSimple()], tiposEnergia: [['Fuego'], ['Agua']], semilla: 2 });
    const mano = e.jugadores[0].mano;
    const rattata = mano.find((uid) => e.instancias[uid] === ID.rattata)!;
    const charmeleon = mano.find((uid) => e.instancias[uid] === ID.charmeleon)!;
    const ajena = e.jugadores[1].mano[0]!;
    expect(() => aplicarAccion(e, { tipo: 'colocarInicial', jugador: 0, activo: charmeleon, banca: [] })).toThrow(AccionInvalida);
    expect(() => aplicarAccion(e, { tipo: 'colocarInicial', jugador: 0, activo: ajena, banca: [] })).toThrow(AccionInvalida);
    expect(() => aplicarAccion(e, { tipo: 'colocarInicial', jugador: 0, activo: rattata, banca: [rattata] })).toThrow(AccionInvalida);

    const e2 = duelo(4);
    const [a, ...resto] = e2.jugadores[0].mano;
    expect(() => aplicarAccion(e2, { tipo: 'colocarInicial', jugador: 0, activo: a!, banca: resto })).toThrow(/como mucho 3/);
  });

  it('cuando los dos están preparados empieza el turno 1: el que empieza no roba ni recibe Energía', () => {
    const e = prepararAmbos(duelo(5));
    const primero = e.jugadores[e.primerJugador];
    expect(e.fase).toBe('turno');
    expect(e.turno).toBe(1);
    expect(e.jugadorActual).toBe(e.primerJugador);
    expect(primero.mano).toHaveLength(4);
    expect(primero.mazo).toHaveLength(15);
    expect(primero.energiaDisponible).toBeNull();
  });

  it('el segundo jugador sí roba y recibe Energía en su primer turno', () => {
    const e1 = prepararAmbos(duelo(5));
    const segundo = e1.primerJugador === 0 ? 1 : 0;
    const e2 = aplicarAccion(e1, { tipo: 'pasar', jugador: e1.primerJugador });
    expect(e2.turno).toBe(2);
    expect(e2.jugadorActual).toBe(segundo);
    expect(e2.jugadores[segundo].mano).toHaveLength(5);
    expect(e2.jugadores[segundo].mazo).toHaveLength(14);
    expect(e2.jugadores[segundo].energiaDisponible).toBe(segundo === 0 ? 'Lucha' : 'Agua');
  });
});

describe('turno', () => {
  const base = () =>
    estadoDePrueba({
      jugadores: [
        { activo: ID.machop, banca: [ID.rattata], mano: [ID.diglett, ID.charmeleon], mazo: [ID.hitmonchan], energiaDisponible: 'Lucha' },
        { activo: ID.rattata, mazo: [ID.diglett, ID.machop] },
      ],
    });

  it('no modifica el estado que recibe', () => {
    const e = base();
    const copia = structuredClone(e);
    aplicarAccion(e, { tipo: 'unirEnergia', jugador: 0, destino: 'j0-01' });
    expect(e).toEqual(copia);
  });

  it('rechaza acciones del jugador que no tiene el turno', () => {
    expect(() => aplicarAccion(base(), { tipo: 'pasar', jugador: 1 })).toThrow(/No es el turno/);
  });

  it('une 1 Energía por turno, al Activo o a la Banca', () => {
    const e = aplicarAccion(base(), { tipo: 'unirEnergia', jugador: 0, destino: 'j0-02' });
    expect(e.jugadores[0].banca[0]?.energias).toEqual([{ tipo: 'Lucha', carta: null }]);
    expect(e.jugadores[0].energiaDisponible).toBeNull();
    expect(() => aplicarAccion(e, { tipo: 'unirEnergia', jugador: 0, destino: 'j0-01' })).toThrow(/No hay Energía/);
  });

  it('no se puede unir Energía a un Pokémon del rival', () => {
    expect(() => aplicarAccion(base(), { tipo: 'unirEnergia', jugador: 0, destino: 'j1-01' })).toThrow(AccionInvalida);
  });

  it('la Energía no unida se pierde al final del turno', () => {
    const e = aplicarAccion(base(), { tipo: 'pasar', jugador: 0 });
    expect(e.jugadores[0].energiaDisponible).toBeNull();
    expect(e.registro).toContainEqual({ tipo: 'energiaPerdida', jugador: 0, energia: 'Lucha' });
  });

  it('la Zona elige al azar, con el RNG, entre los tipos del mazo', () => {
    const vistos = new Set<string>();
    let e = estadoDePrueba({
      jugadores: [
        { activo: ID.machop, tiposEnergia: ['Lucha', 'Agua', 'Fuego'] },
        { activo: ID.rattata },
      ],
    });
    for (let i = 0; i < 20; i++) {
      e = aplicarAccion(e, { tipo: 'pasar', jugador: e.jugadorActual });
      if (e.jugadorActual === 0) vistos.add(e.jugadores[0].energiaDisponible!);
    }
    expect(vistos).toEqual(new Set(['Lucha', 'Agua', 'Fuego']));
  });

  it('juega Básicos a la Banca, hasta 3', () => {
    const e = aplicarAccion(base(), { tipo: 'jugarBasico', jugador: 0, carta: 'j0-03' });
    expect(e.jugadores[0].banca.map((p) => p.carta)).toEqual(['j0-02', 'j0-03']);
    expect(e.jugadores[0].mano).toEqual(['j0-04']);
    expect(() => aplicarAccion(base(), { tipo: 'jugarBasico', jugador: 0, carta: 'j0-04' })).toThrow(/no es un Pokémon Básico/);

    const llena = estadoDePrueba({
      jugadores: [
        { activo: ID.machop, banca: [ID.rattata, ID.rattata, ID.rattata], mano: [ID.diglett] },
        { activo: ID.rattata },
      ],
    });
    expect(() => aplicarAccion(llena, { tipo: 'jugarBasico', jugador: 0, carta: 'j0-05' })).toThrow(/llena/);
  });

  it('roba al empezar el turno; con el mazo vacío no roba y no pierde', () => {
    const e = aplicarAccion(base(), { tipo: 'pasar', jugador: 0 });
    expect(e.jugadores[1].mano).toEqual(['j1-02']);
    const e2 = aplicarAccion(aplicarAccion(e, { tipo: 'pasar', jugador: 1 }), { tipo: 'pasar', jugador: 0 });
    const e3 = aplicarAccion(aplicarAccion(e2, { tipo: 'pasar', jugador: 1 }), { tipo: 'pasar', jugador: 0 });
    expect(e3.jugadores[1].mazo).toEqual([]);
    expect(e3.registro.at(-2)).toEqual({ tipo: 'sinRobar', jugador: 1, motivo: 'mazoVacio' });
    expect(e3.fase).toBe('turno');
  });

  it('con 10 cartas en la mano roba igualmente y la carta va al descarte', () => {
    const e = estadoDePrueba({
      jugadores: [
        { activo: ID.machop },
        { activo: ID.rattata, mano: Array.from({ length: 10 }, () => ID.diglett), mazo: [ID.machop] },
      ],
    });
    const e2 = aplicarAccion(e, { tipo: 'pasar', jugador: 0 });
    expect(e2.jugadores[1].mano).toHaveLength(10);
    expect(e2.jugadores[1].mazo).toEqual([]);
    expect(e2.jugadores[1].descarte).toEqual(['j1-12']);
    expect(e2.registro).toContainEqual({ tipo: 'robarDescartada', jugador: 1, carta: 'j1-12' });
  });
});

describe('retirada', () => {
  it('el jugador elige qué Energías descarta para pagar el coste y cambia el Activo', () => {
    const e = estadoDePrueba({
      jugadores: [
        { activo: { id: ID.hitmonchan, energias: ['Agua', 'Lucha', 'Fuego'], dano: 30 }, banca: [ID.rattata] },
        { activo: ID.rattata },
      ],
    });
    const pendiente = aplicarAccion(e, { tipo: 'retirar', jugador: 0, nuevoActivo: 'j0-02' });
    expect(pendiente.fase).toBe('decision');
    expect(pendiente.decision?.validas).toEqual([
      ['j0-01/e0', 'j0-01/e1'],
      ['j0-01/e0', 'j0-01/e2'],
      ['j0-01/e1', 'j0-01/e2'],
    ]);
    // Mientras hay una decisión pendiente no se puede hacer otra cosa.
    expect(() => aplicarAccion(pendiente, { tipo: 'pasar', jugador: 0 })).toThrow(AccionInvalida);
    expect(() => aplicarAccion(pendiente, { tipo: 'decidir', jugador: 0, eleccion: ['j0-01/e0'] })).toThrow(/no válida/);
    expect(() => aplicarAccion(pendiente, { tipo: 'decidir', jugador: 1, eleccion: ['j0-01/e0', 'j0-01/e2'] })).toThrow(
      /jugador 0/,
    );

    // El orden de la elección no importa.
    const e2 = aplicarAccion(pendiente, { tipo: 'decidir', jugador: 0, eleccion: ['j0-01/e2', 'j0-01/e0'] });
    expect(e2.fase).toBe('turno');
    expect(e2.jugadores[0].activo?.carta).toBe('j0-02');
    expect(e2.jugadores[0].banca[0]).toMatchObject({ carta: 'j0-01', dano: 30, turnoEnJuego: 0 });
    expect(tipos(e2.jugadores[0].banca[0])).toEqual(['Lucha']);
    expect(e2.registro.at(-1)).toEqual({ tipo: 'retirar', jugador: 0, anterior: 'j0-01', nuevo: 'j0-02', descartadas: ['Agua', 'Fuego'] });
    expect(e2.jugadorActual).toBe(0);
  });

  it('si solo hay una forma de pagar la retirada, no pregunta', () => {
    const e = estadoDePrueba({
      jugadores: [{ activo: { id: ID.hitmonchan, energias: ['Lucha', 'Lucha', 'Lucha'] }, banca: [ID.rattata] }, { activo: ID.rattata }],
    });
    const e2 = aplicarAccion(e, { tipo: 'retirar', jugador: 0, nuevoActivo: 'j0-02' });
    expect(e2.fase).toBe('turno');
    expect(tipos(e2.jugadores[0].banca[0])).toEqual(['Lucha']);
  });

  it('solo una vez por turno, con Energía suficiente y con Banca', () => {
    const e = estadoDePrueba({
      jugadores: [{ activo: ID.rattata, banca: [ID.diglett] }, { activo: ID.rattata }],
    });
    const e2 = aplicarAccion(e, { tipo: 'retirar', jugador: 0, nuevoActivo: 'j0-02' });
    expect(() => aplicarAccion(e2, { tipo: 'retirar', jugador: 0, nuevoActivo: 'j0-01' })).toThrow(/una vez/);

    const sinEnergia = estadoDePrueba({
      jugadores: [{ activo: ID.machop, banca: [ID.rattata] }, { activo: ID.rattata }],
    });
    expect(() => aplicarAccion(sinEnergia, { tipo: 'retirar', jugador: 0, nuevoActivo: 'j0-02' })).toThrow(/cuesta 1/);

    const sinBanca = estadoDePrueba({ jugadores: [{ activo: ID.rattata }, { activo: ID.rattata }] });
    expect(accionesLegales(sinBanca).some((a) => a.tipo === 'retirar')).toBe(false);
  });
});

describe('ataque', () => {
  it('hace el daño impreso y termina el turno', () => {
    const e = estadoDePrueba({
      jugadores: [{ activo: { id: ID.hitmonchan, energias: ['Lucha'] } }, { activo: ID.machop, mazo: [ID.diglett] }],
    });
    const e2 = aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 0 });
    expect(e2.jugadores[1].activo?.dano).toBe(20);
    expect(e2.jugadorActual).toBe(1);
    expect(e2.turno).toBe(4);
  });

  it('se puede atacar en el primer turno si hay Energía', () => {
    const e = estadoDePrueba({
      turno: 1,
      jugadores: [{ activo: { id: ID.machop, energias: ['Lucha'] } }, { activo: ID.machop }],
    });
    expect(aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 0 }).jugadores[1].activo?.dano).toBe(20);
  });

  it('las Incoloras se pagan con cualquier tipo; sin Energía suficiente no se ataca', () => {
    const e = estadoDePrueba({
      jugadores: [{ activo: { id: ID.rattata, energias: ['Agua'] } }, { activo: ID.machop }],
    });
    expect(aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 0 }).jugadores[1].activo?.dano).toBe(20);

    const sin = estadoDePrueba({
      jugadores: [{ activo: { id: ID.hitmonchan, energias: ['Lucha', 'Agua'] } }, { activo: ID.machop }],
    });
    expect(() => aplicarAccion(sin, { tipo: 'atacar', jugador: 0, ataque: 1 })).toThrow(/Energía suficiente/);
  });

  it('aplica Debilidad +20', () => {
    const e = estadoDePrueba({
      jugadores: [{ activo: { id: ID.diglett, energias: ['Lucha'] } }, { activo: ID.machop, banca: [ID.machop] }],
    });
    // Diglett (Lucha) contra Machop (debilidad Psíquico): sin Debilidad.
    expect(aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 0 }).jugadores[1].activo?.dano).toBe(10);

    const debil = estadoDePrueba({
      jugadores: [{ activo: { id: ID.diglett, energias: ['Lucha'] } }, { activo: ID.pikachu }],
    });
    // Pikachu tiene debilidad Lucha: 10 + 20.
    const e3 = aplicarAccion(debil, { tipo: 'atacar', jugador: 0, ataque: 0 });
    expect(e3.jugadores[1].activo?.dano).toBe(30);
    expect(e3.registro).toContainEqual({ tipo: 'dano', carta: 'j1-01', dano: 30, debilidad: true, origen: 'ataque' });
  });

  it('rechaza con un error claro los ataques con texto o daño variable, y no los ofrece', () => {
    // Persian de Jungla (aún sin registro): Scratch es simple; Pounce tiene texto.
    const e = estadoDePrueba({
      jugadores: [{ activo: { id: 'base2-42', energias: ['Agua', 'Agua', 'Agua'] } }, { activo: ID.machop }],
    });
    expect(() => aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 1 })).toThrow(AtaqueNoSoportado);
    expect(() => aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 1 })).toThrow(
      'Ataque no soportado todavía: Pounce de Persian (base2-42).',
    );
    const ataques = accionesLegales(e).filter((a) => a.tipo === 'atacar');
    expect(ataques).toEqual([{ tipo: 'atacar', jugador: 0, ataque: 0 }]);
  });
});

describe('KO, puntos y victoria', () => {
  it('KO: el atacante suma 1 punto, el Pokémon va al descarte y el rival elige nuevo Activo', () => {
    const e = estadoDePrueba({
      jugadores: [
        { activo: { id: ID.machop, energias: ['Lucha'] } },
        { activo: ID.rattata, banca: [ID.diglett, ID.machop], mazo: [ID.hitmonchan] },
      ],
    });
    const e2 = aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 0 });
    expect(e2.jugadores[0].puntos).toBe(1);
    expect(e2.jugadores[1].descarte).toEqual(['j1-01']);
    expect(e2.jugadores[1].activo).toBeNull();
    expect(e2.fase).toBe('sustituirActivo');
    expect(e2.pendientesSustituir).toEqual([1]);
    expect(accionesLegales(e2)).toEqual([
      { tipo: 'elegirActivo', jugador: 1, carta: 'j1-02' },
      { tipo: 'elegirActivo', jugador: 1, carta: 'j1-03' },
    ]);
    expect(() => aplicarAccion(e2, { tipo: 'pasar', jugador: 0 })).toThrow(AccionInvalida);

    const e3 = aplicarAccion(e2, { tipo: 'elegirActivo', jugador: 1, carta: 'j1-03' });
    expect(e3.jugadores[1].activo?.carta).toBe('j1-03');
    expect(e3.jugadores[1].banca.map((p) => p.carta)).toEqual(['j1-02']);
    expect(e3.fase).toBe('turno');
    expect(e3.jugadorActual).toBe(1);
    expect(e3.jugadores[1].mano).toEqual(['j1-04']);
  });

  it('gana quien llega a 3 puntos', () => {
    const e = estadoDePrueba({
      jugadores: [{ activo: { id: ID.machop, energias: ['Lucha'] }, puntos: 2 }, { activo: ID.rattata, banca: [ID.diglett] }],
    });
    const e2 = aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 0 });
    expect(e2.fase).toBe('terminado');
    expect(e2.resultado).toEqual({ tipo: 'victoria', ganador: 0, motivo: 'puntos' });
    expect(accionesLegales(e2)).toEqual([]);
    expect(() => aplicarAccion(e2, { tipo: 'pasar', jugador: 1 })).toThrow(/terminado/);
  });

  it('gana quien deja al rival sin Pokémon en juego', () => {
    const e = estadoDePrueba({
      jugadores: [{ activo: { id: ID.machop, energias: ['Lucha'] } }, { activo: ID.rattata }],
    });
    expect(aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 0 }).resultado).toEqual({
      tipo: 'victoria',
      ganador: 0,
      motivo: 'sinPokemon',
    });
  });

  it(`al terminar el turno ${LIMITE_TURNOS} sin ganador, el duelo es empate`, () => {
    let e = estadoDePrueba({ turno: LIMITE_TURNOS - 1, jugadores: [{ activo: ID.machop }, { activo: ID.machop }] });
    e = aplicarAccion(e, { tipo: 'pasar', jugador: 0 });
    expect(e.turno).toBe(LIMITE_TURNOS);
    expect(e.fase).toBe('turno');
    e = aplicarAccion(e, { tipo: 'pasar', jugador: 1 });
    expect(e.fase).toBe('terminado');
    expect(e.resultado).toEqual({ tipo: 'empate', motivo: 'limiteTurnos' });
  });

  it('un KO en el último turno decide antes que el límite', () => {
    const e = estadoDePrueba({
      turno: LIMITE_TURNOS,
      jugadores: [{ activo: { id: ID.machop, energias: ['Lucha'] }, puntos: 2 }, { activo: ID.rattata, banca: [ID.machop] }],
    });
    expect(aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 0 }).resultado?.tipo).toBe('victoria');
  });
});

describe('accionesLegales', () => {
  it('en la preparación ofrece cada Activo con cada Banca posible', () => {
    const e = crearDuelo({ mazos: [mazoUnBasico(), mazoUnBasico()], tiposEnergia: [['Fuego'], ['Fuego']], semilla: 1 });
    const acciones = accionesLegales(e);
    // Un solo Básico por mano: una acción por jugador.
    expect(acciones).toHaveLength(2);
    expect(acciones.every((a) => a.tipo === 'colocarInicial' && a.banca.length === 0)).toBe(true);
  });

  it('todas las acciones ofrecidas se pueden aplicar', () => {
    const e = estadoDePrueba({
      jugadores: [
        { activo: { id: ID.hitmonchan, energias: ['Lucha', 'Lucha', 'Agua'] }, banca: [ID.rattata], mano: [ID.diglett], energiaDisponible: 'Lucha' },
        { activo: ID.machop },
      ],
    });
    const acciones: Accion[] = accionesLegales(e);
    expect(acciones.map((a) => a.tipo)).toEqual([
      'unirEnergia',
      'unirEnergia',
      'jugarBasico',
      'retirar',
      'atacar',
      'atacar',
      'pasar',
    ]);
    for (const accion of acciones) expect(() => aplicarAccion(e, accion)).not.toThrow();
  });
});

describe('Energía siguiente', () => {
  it('la Zona genera la Energía anunciada y tira por adelantado la siguiente', () => {
    const nuevo = (n: number) => crearDuelo({ mazos: [mazoSimple(), mazoSimple()], tiposEnergia: [['Lucha', 'Agua', 'Fuego'], ['Agua']], semilla: n });
    for (let semilla = 1; semilla <= 5; semilla++) {
      let e = nuevo(semilla);
      e = aplicarAccion(e, accionesLegales(e).find((a) => a.jugador === 0)!);
      e = aplicarAccion(e, accionesLegales(e).find((a) => a.jugador === 1)!);
      for (let i = 0; i < 6 && e.fase === 'turno'; i++) {
        const jugador = e.jugadorActual;
        const siguienteDelOtro = e.jugadores[otro(jugador)].energiaSiguiente;
        e = aplicarAccion(e, { tipo: 'pasar', jugador });
        if (e.fase !== 'turno') break;
        // El otro jugador recibe justo la Energía que se anunciaba.
        expect(e.jugadores[e.jugadorActual].energiaDisponible).toBe(siguienteDelOtro);
        expect(['Lucha', 'Agua', 'Fuego']).toContain(e.jugadores[0].energiaSiguiente);
      }
    }
  });
});
