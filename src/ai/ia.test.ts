// IA heurística: juega solo con la vista y las acciones legales, gana al azar y es determinista.
import { describe, expect, it } from 'vitest';
import { crearIA, elegirAccion, EQUILIBRADA, MEMORIA_INICIAL, type MemoriaIA } from '.';
import type { Accion } from '../engine/acciones';
import { claveAccion, esLegal, jugarPartida, type Participante } from '../engine/controlador';
import { aplicarAccion, crearDuelo } from '../engine/duelo';
import { ID, estadoDePrueba, type JugadorDePrueba } from '../engine/pruebas/ayudas';
import type { EstadoDuelo, IdJugador } from '../engine/tipos';
import { accionesLegalesDe, quienActua, vistaJugador } from '../engine/vista';
import { configPartida, crearAlAzar } from './pruebas';
import { itLargo } from '../testsLargos';

const duelo = (j0: JugadorDePrueba, j1: JugadorDePrueba, jugadorActual: IdJugador = 0) =>
  estadoDePrueba({ jugadores: [j0, j1], jugadorActual });

/** Lo que haría la IA en este estado (con la vista del jugador que debe actuar). */
function decide(estado: EstadoDuelo, jugador: IdJugador = quienActua(estado)[0]!, memoria: MemoriaIA = MEMORIA_INICIAL) {
  const legales = accionesLegalesDe(estado, jugador);
  const resultado = elegirAccion(vistaJugador(estado, jugador), legales, EQUILIBRADA, memoria);
  expect(esLegal(resultado.accion, legales)).toBe(true);
  return resultado;
}

describe('IA contra la política al azar', () => {
  itLargo('gana más del 80 % de 100 partidas y nunca intenta una acción ilegal', () => {
    let ganadas = 0;
    let decisionesEnTurnoRival = 0;
    let accionesIA = 0;
    for (let n = 0; n < 100; n++) {
      const { config } = configPartida(n);
      const asiento = (n % 2) as IdJugador;
      const ia = crearIA();
      const participantes: [Participante, Participante] = asiento === 0 ? [ia, crearAlAzar(n)] : [crearAlAzar(n), ia];
      let anterior = crearDuelo(config);
      // jugarPartida rechaza cualquier acción que no esté entre las legales.
      const { estado } = jugarPartida(anterior, participantes, {
        alAplicar: (paso) => {
          if (paso.jugador === asiento) {
            accionesIA++;
            if (anterior.fase !== 'preparacion' && anterior.jugadorActual !== asiento) decisionesEnTurnoRival++;
          }
          anterior = paso.estado;
        },
      });
      if (estado.resultado?.tipo === 'victoria' && estado.resultado.ganador === asiento) ganadas++;
    }
    expect(ganadas).toBeGreaterThan(80);
    expect(accionesIA).toBeGreaterThan(1000);
    // También responde en el turno rival (nuevo Activo tras un KO, Whirlwind...).
    expect(decisionesEnTurnoRival).toBeGreaterThan(0);
  }, 20_000);
});

describe('IA contra IA', () => {
  itLargo('con la misma semilla la partida es siempre idéntica', () => {
    for (const n of [0, 1, 2, 3]) {
      const jugar = () => {
        const acciones: string[] = [];
        const { estado } = jugarPartida(crearDuelo(configPartida(n).config), [crearIA(), crearIA()], {
          alAplicar: (paso) => acciones.push(claveAccion(paso.accion)),
        });
        return { acciones, estado };
      };
      const a = jugar();
      const b = jugar();
      expect(a.estado.fase).toBe('terminado');
      expect(b.acciones).toEqual(a.acciones);
      expect(b.estado).toEqual(a.estado);
    }
  });
});

describe('decisiones de la IA', () => {
  it('responde a Whirlwind en el turno rival eligiendo su mejor Pokémon de la Banca', () => {
    // j1-01 Pidgey ataca a j0-01 Dragonair; j0 elige entre Rattata (j0-02) y Chansey (j0-03).
    const e = duelo(
      { activo: 'base1-18', banca: [ID.rattata, 'base1-3'] },
      { activo: { id: 'base1-57', energias: ['Agua', 'Agua'] } },
      1,
    );
    const tras = aplicarAccion(e, { tipo: 'atacar', jugador: 1, ataque: 0 }).estado;
    expect(tras.decision?.jugador).toBe(0);
    expect(quienActua(tras)).toEqual([0]);
    expect(decide(tras).accion).toEqual({ tipo: 'decidir', jugador: 0, eleccion: ['j0-03'] });
  });

  it('con «hasta» no se queda con la elección vacía: Nightly Garbage Run recupera el Pokémon', () => {
    // mano: j0-02 Nightly Garbage Run; descarte: j0-03 Machop.
    const e = aplicarAccion(duelo({ activo: ID.machop, mano: ['base5-77'], descarte: [ID.machop] }, { activo: 'base1-18' }), {
      tipo: 'jugarCarta',
      jugador: 0,
      carta: 'j0-02',
    }).estado;
    expect(e.decision?.validas).toEqual([[], ['j0-03']]);
    expect(decide(e).accion).toEqual({ tipo: 'decidir', jugador: 0, eleccion: ['j0-03'] });
  });

  it('Third Eye: roba tantas cartas como quepan en la mano', () => {
    const mazo = Array.from({ length: 6 }, () => ID.rattata);
    const golduck = (mano: number) =>
      aplicarAccion(duelo({ activo: { id: 'base5-37', energias: ['Psíquico'] }, mano: Array.from({ length: mano }, () => ID.rattata), mazo }, { activo: 'base1-18' }), {
        tipo: 'atacar',
        jugador: 0,
        ataque: 0,
      }).estado;
    const eleccion = (mano: number) => (decide(golduck(mano)).accion as Extract<Accion, { tipo: 'decidir' }>).eleccion;
    expect(eleccion(2)).toEqual(['3']);
    expect(eleccion(8)).toEqual(['2']);
    expect(eleccion(10)).toEqual(['0']);
  });

  it('tras un doble KO, cada jugador elige su nuevo Activo', () => {
    // Double-edge de Chansey (80, y 80 a sí misma) deja KO a los dos Activos.
    const e = duelo(
      { activo: { id: 'base1-3', energias: ['Agua', 'Agua', 'Agua', 'Agua'], dano: 40 }, banca: [ID.rattata, ID.hitmonchan] },
      { activo: ID.machop, banca: [ID.diglett, 'base1-18'] },
    );
    let tras = aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 1 }).estado;
    expect(tras.fase).toBe('sustituirActivo');
    expect([...quienActua(tras)].sort()).toEqual([0, 1]);
    const eleccion0 = decide(tras, 0).accion;
    const eleccion1 = decide(tras, 1).accion;
    expect(eleccion0).toEqual({ tipo: 'elegirActivo', jugador: 0, carta: 'j0-03' });
    expect(eleccion1).toEqual({ tipo: 'elegirActivo', jugador: 1, carta: 'j1-03' });
    tras = aplicarAccion(aplicarAccion(tras, eleccion0).estado, eleccion1).estado;
    expect(tras.fase).toBe('turno');
  });

  it('limita los usos de un poder repetible por turno (Energy Trans)', () => {
    // Venusaur Activo (Solarbeam: 4 Planta) y Bulbasaur en la Banca con 4 Planta.
    let e: EstadoDuelo = duelo(
      { activo: 'base1-15', banca: [{ id: 'base1-44', energias: ['Planta', 'Planta', 'Planta', 'Planta'] }] },
      { activo: 'base1-18' },
    );
    let memoria = MEMORIA_INICIAL;
    let usos = 0;
    const turno = e.turno;
    while (e.turno === turno && e.fase !== 'terminado') {
      const r = decide(e, 0, memoria);
      memoria = r.memoria;
      if (r.accion.tipo === 'usarPoder') usos++;
      e = aplicarAccion(e, r.accion).estado;
    }
    expect(usos).toBe(EQUILIBRADA.usosPoderRepetible);
  });
});

describe('prioridades de la IA', () => {
  it('ataca con el ataque que deja KO', () => {
    // Hitmonchan contra Dragonair con 40 PS restantes: Jab (20) no lo deja KO; Special Punch (40) sí.
    const e = duelo({ activo: { id: ID.hitmonchan, energias: ['Lucha', 'Lucha', 'Lucha'] } }, { activo: { id: NEUTRO_80, dano: 40 } });
    expect(decide(e).accion).toEqual({ tipo: 'atacar', jugador: 0, ataque: 1 });
  });

  it('evoluciona y une Energía antes de atacar', () => {
    // Charmander Activo (2 Fuego) con Charmeleon en la mano y Energía Fuego disponible:
    // con la tercera Energía, Charmeleon ya puede atacar.
    let e: EstadoDuelo = estadoDePrueba({
      jugadores: [
        { activo: { id: ID.charmander, energias: ['Fuego', 'Fuego'] }, mano: [ID.charmeleon], energiaDisponible: 'Fuego', tiposEnergia: ['Fuego'] },
        { activo: 'base1-18' },
      ],
    });
    const tipos: Accion['tipo'][] = [];
    while (e.jugadorActual === 0 && e.fase === 'turno') {
      const accion = decide(e).accion;
      tipos.push(accion.tipo);
      e = aplicarAccion(e, accion).estado;
    }
    expect(tipos).toEqual(['evolucionar', 'unirEnergia', 'atacar']);
  });

  it('se retira si el Activo va a caer y hay un Pokémon mejor en la Banca', () => {
    // Rattata (20 PS restantes, débil a Lucha) contra Hitmonchan; Chansey en la Banca.
    const e = duelo({ activo: { id: ID.rattata, dano: 10 }, banca: ['base1-3'] }, { activo: { id: ID.hitmonchan, energias: ['Lucha'] } });
    expect(decide(e).accion).toEqual({ tipo: 'retirar', jugador: 0, nuevoActivo: 'j0-02' });
  });
});

describe('la IA solo usa la vista', () => {
  it('ningún archivo de src/ai usa el estado completo del duelo', () => {
    const fuentes = import.meta.glob<string>(['./*.ts', '!./*.test.ts', '!./pruebas.ts'], { query: '?raw', import: 'default', eager: true });
    expect(Object.keys(fuentes).length).toBeGreaterThanOrEqual(4);
    const permitidos = ['../engine/vista', '../engine/controlador', '../engine/tipos', '../engine/acciones', '../engine/reglas'];
    for (const [archivo, codigo] of Object.entries(fuentes)) {
      expect(codigo, archivo).not.toMatch(/EstadoDuelo/);
      for (const [, origen] of codigo.matchAll(/from '([^']+)'/g)) {
        if (origen!.startsWith('../engine')) expect(permitidos, `${archivo}: ${origen}`).toContain(origen);
      }
    }
  });
});

/** Dragonair: PS 80, sin Debilidad. */
const NEUTRO_80 = 'base1-18';

describe('IA con las cartas de base5', () => {
  it('Summon Minions: pone en la Banca todos los Básicos que caben', () => {
    // j0-01 Dratini, j0-02 Dark Dragonair; mano: j0-03 Dark Dragonite; mazo: j0-04 Machop, j0-05 Rattata, j0-06 Charmeleon
    const e = duelo(
      { activo: { id: 'base5-33', debajo: ['base5-53'] }, mano: ['base5-5'], mazo: [ID.machop, ID.rattata, ID.charmeleon] },
      { activo: ID.machop },
    );
    const evolucion = aplicarAccion(e, { tipo: 'evolucionar', jugador: 0, carta: 'j0-03', objetivo: 'j0-02' }).estado;
    expect(decide(evolucion).accion).toEqual({ tipo: 'decidir', jugador: 0, eleccion: expect.arrayContaining(['j0-04', 'j0-05']) });
  });

  // Abra base1-43, Dark Kadabra base5-39, Dark Alakazam base5-18, The Boss's Way base5-73,
  // Imposter Oak's Revenge base5-76, Potion base1-94.
  const jugaBoss = (j0: JugadorDePrueba) => {
    const e = duelo({ energiaDisponible: null, ...j0 }, { activo: ID.machop });
    const boss = Object.entries(e.instancias).find(([uid, id]) => id === 'base5-73' && e.jugadores[0].mano.includes(uid))![0];
    const { accion } = decide(e);
    return accion.tipo === 'jugarCarta' && accion.carta === boss;
  };

  it("The Boss's Way: solo si queda en el mazo una evolución Dark utilizable que no está en la mano", () => {
    // Abra en juego y Dark Kadabra en el mazo: la busca.
    expect(jugaBoss({ activo: 'base1-43', mano: ['base5-73'], mazo: [ID.machop, 'base5-39'] })).toBe(true);
    // Sin evoluciones Dark en el mazo (el mazo de Lucha), no gasta el Partidario.
    expect(jugaBoss({ activo: ID.machop, mano: ['base5-73'], mazo: [ID.machop, ID.rattata] })).toBe(false);
    // Dark Alakazam en el mazo, pero sin Dark Kadabra en juego ni en la mano: no la puede usar pronto.
    expect(jugaBoss({ activo: 'base1-43', mano: ['base5-73'], mazo: ['base5-18'] })).toBe(false);
    // Con Dark Kadabra en juego, Dark Alakazam sí es utilizable pronto.
    expect(jugaBoss({ activo: { id: 'base5-39', debajo: ['base1-43'] }, mano: ['base5-73'], mazo: ['base5-18'] })).toBe(true);
    // La única Dark Kadabra del mazo ya tiene una copia en la mano: no la busca.
    expect(jugaBoss({ activo: ID.machop, banca: [ID.machop], mano: ['base5-73', 'base5-39', 'base1-43'], mazo: ['base5-39'] })).toBe(false);
  });

  it("Imposter Oak's Revenge: solo con el rival a 7 cartas o más", () => {
    const jugaImposter = (cartasRival: number) => {
      const e = duelo(
        { activo: ID.machop, energiaDisponible: null, mano: ['base5-76', 'base1-94'], mazo: [ID.rattata] },
        { activo: ID.machop, mano: Array.from({ length: cartasRival }, () => ID.rattata) },
      );
      const { accion } = decide(e);
      return accion.tipo === 'jugarCarta' && e.instancias[accion.carta] === 'base5-76';
    };
    expect(jugaImposter(6)).toBe(false);
    expect(jugaImposter(7)).toBe(true);
    expect(jugaImposter(9)).toBe(true);
  });

  it('Pollen Stench: lo usa si su Activo no va a atacar, y no si puede atacar', () => {
    // j0-01 Machop Activo, j0-02 Dark Gloom en Banca
    const sinEnergia = duelo({ activo: ID.machop, banca: ['base5-36'], energiaDisponible: null }, { activo: ID.machop });
    expect(decide(sinEnergia).accion).toEqual({ tipo: 'usarPoder', jugador: 0, pokemon: 'j0-02', poder: 0 });
    const puedeAtacar = duelo({ activo: { id: ID.machop, energias: ['Lucha'] }, banca: ['base5-36'] }, { activo: ID.machop });
    expect(decide(puedeAtacar).accion.tipo).not.toBe('usarPoder');
  });
});
