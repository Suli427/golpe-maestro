// Pokémon y Entrenadores de los equipos (ex4) y los bloques nuevos de la fase B2c: condiciones
// (antes del daño o tras una elección), cálculos de daño, contadores, Power Saver, los Poké-Powers
// que mueven o unen Energía, Call for Help, Schemer, Ball y Conspirator.
import { describe, expect, it } from 'vitest';
import { elegirAccion } from '../ai/ia';
import { EQUILIBRADA } from '../ai/pesos';
import datosEx from '../../data/era-ex.json';
import type { Catalogo } from '../cards/catalogo';
import { cartaJugable } from '../cards/registro';
import { motivoAtaque } from '../ui/duelo/guia';
import { accionesLegales } from './legales';
import { CARA, CRUZ, ID, aplicarAccion, estadoDePrueba, semillaPara, type JugadorDePrueba } from './pruebas/ayudas';
import type { Accion } from './acciones';
import { vistaJugador } from './vista';
import { crearIA } from '../ai';
import { crearAlAzar } from '../ai/pruebas';
import { jugarPartida } from './controlador';
import { crearDuelo } from './duelo';
import { validarMazo } from './mazo';
import { MAZO_TEAM_AQUA, MAZO_TEAM_MAGMA } from './pruebas/mazos';
import { itLargo } from '../testsLargos';

const KYOGRE = 'ex4-3'; // Team Aqua's Kyogre: Power Saver; Aqua Trip [Agua, Incoloro]; Aqua Smash [Agua, Agua, Incoloro] 50+
const MANECTRIC = 'ex4-4'; // Team Aqua's Manectric: Power Shift; Thunderspark [Rayo, Incoloro, Incoloro] 50
const SHARPEDO = 'ex4-5'; // Team Aqua's Sharpedo: Aqua Slash [Agua, Agua, Incoloro] 60
const CORPHISH = 'ex4-26'; // Team Aqua's Corphish: Dark Poison [Oscuro, Incoloro] 20
const CACTURNE = 'ex4-1'; // Team Aqua's Cacturne: Dark Bind [Oscuro] 10
const SPHEAL = 'ex4-56'; // Team Aqua's Spheal (Básico)
const POOCHYENA_AQUA = 'ex4-54'; // Team Aqua's Poochyena (Básico)
const MIGHTYENA_AQUA = 'ex4-15'; // Team Aqua's Mightyena (Fase 1)
const CLAYDOL = 'ex4-8'; // Team Magma's Claydol: Magma Switch; Dark Hand [Psíquico, Incoloro, Incoloro] 40+
const CAMERUPT = 'ex4-19'; // Team Magma's Camerupt: Overheat; 80 PS
const MIGHTYENA_MAGMA = 'ex4-37'; // Team Magma's Mightyena: Call for Help
const ZANGOOSE = 'ex4-23'; // Team Magma's Zangoose: Call for Family [Incoloro]; Team Play [Incoloro ×3] 10×
const BALTOY = 'ex4-32'; // Team Magma's Baltoy: Pain Amplifier [Psíquico, Incoloro]
const LAIRON = 'ex4-36'; // Team Magma's Lairon: Land Sonic [Lucha, Lucha, Incoloro] 40
const TORKOAL = 'ex4-12'; // Team Magma's Torkoal: Magma Burn [Fuego] 10
const POOCHYENA_MAGMA = 'ex4-65'; // Team Magma's Poochyena: Snarl [Incoloro]
const ARON = 'ex4-58'; // Team Magma's Aron (Básico)
const SCHEMER_AQUA = 'ex4-69';
const BALL_MAGMA = 'ex4-80';
const CONSPIRATOR_AQUA = 'ex4-77';
const NEUTRO = 'base1-18'; // Dragonair, 80 PS, sin Debilidad

const atacar = (ataque: number, jugador: 0 | 1 = 0): Accion => ({ tipo: 'atacar', jugador, ataque });
const decidir = (eleccion: string[], jugador: 0 | 1 = 0): Accion => ({ tipo: 'decidir', jugador, eleccion });
const poder = (pokemon: string, jugador: 0 | 1 = 0): Accion => ({ tipo: 'usarPoder', jugador, pokemon, poder: 0 });
const estado = (j0: JugadorDePrueba, j1: JugadorDePrueba, semilla?: number) =>
  estadoDePrueba(semilla === undefined ? { jugadores: [j0, j1] } : { jugadores: [j0, j1], semilla });

describe('Power Saver (Team Aqua’s Kyogre, Team Magma’s Groudon)', () => {
  const kyogre = (banca: string[], rival: string[] = []) =>
    estado({ activo: { id: KYOGRE, energias: ['Agua', 'Agua', 'Agua'] }, banca }, { activo: NEUTRO, banca: rival });

  it('no ataca con menos de 3 Pokémon del Team Aqua en juego, contando los dos lados y al propio Kyogre', () => {
    const solo = kyogre([SPHEAL]);
    expect(accionesLegales(solo).some((a) => a.tipo === 'atacar')).toBe(false);
    expect(motivoAtaque(vistaJugador(solo, 0), 0)).toBe('Falta 1 Pokémon del Team Aqua en juego (de los dos lados) para atacar.');
    expect(() => aplicarAccion(solo, atacar(1))).toThrow('Faltan 1 Pokémon del Team Aqua');
    // Con un Team Aqua del rival ya son 3.
    const conRival = kyogre([SPHEAL], [POOCHYENA_AQUA]);
    expect(accionesLegales(conRival)).toContainEqual(atacar(1));
    expect(motivoAtaque(vistaJugador(conRival, 0), 1)).toBeNull();
  });
});

describe('Condiciones y cálculos de daño', () => {
  it('Aqua Smash: +20 si el defensor tiene un estado especial', () => {
    const base = (estados = {}) =>
      estado({ activo: { id: KYOGRE, energias: ['Agua', 'Agua', 'Agua'] }, banca: [SPHEAL, POOCHYENA_AQUA] }, { activo: { id: NEUTRO, estados } });
    expect(aplicarAccion(base(), atacar(1)).jugadores[1].activo?.dano).toBe(50);
    // Dormido: no hace daño en la revisión.
    expect(aplicarAccion(base({ rotacion: 'dormido' }), atacar(1)).jugadores[1].activo?.dano).toBe(70);
  });

  it('Land Sonic: Confundido solo si el defensor ya tenía contadores antes del ataque', () => {
    const lairon = (dano: number) => estado({ activo: { id: LAIRON, energias: ['Lucha', 'Lucha', 'Lucha'] } }, { activo: { id: NEUTRO, dano } });
    expect(aplicarAccion(lairon(0), atacar(1)).jugadores[1].activo?.estados.rotacion).toBeNull();
    expect(aplicarAccion(lairon(10), atacar(1)).jugadores[1].activo?.estados.rotacion).toBe('confundido');
  });

  it('Dark Hand: +20 con más cartas en la mano que el rival', () => {
    const claydol = (mano: string[]) =>
      estado({ activo: { id: CLAYDOL, energias: ['Psíquico', 'Psíquico', 'Psíquico'] }, mano }, { activo: NEUTRO, mano: [ID.rattata] });
    expect(aplicarAccion(claydol([ID.rattata]), atacar(0)).jugadores[1].activo?.dano).toBe(40);
    expect(aplicarAccion(claydol([ID.rattata, ID.rattata]), atacar(0)).jugadores[1].activo?.dano).toBe(60);
  });

  it('Team Play: 10 × Pokémon del Team Magma en juego, de los dos lados', () => {
    const e = estado({ activo: { id: ZANGOOSE, energias: ['Lucha', 'Lucha', 'Lucha'] }, banca: [ARON] }, { activo: NEUTRO, banca: [ARON] });
    expect(aplicarAccion(e, atacar(1)).jugadores[1].activo?.dano).toBe(30);
  });

  it('Snarl: con cara hace 10 de daño; con cruz, Paralizado y sin daño', () => {
    const snarl = (semilla: number) => aplicarAccion(estado({ activo: { id: POOCHYENA_MAGMA, energias: ['Lucha'] } }, { activo: NEUTRO }, semilla), atacar(0));
    const cara = snarl(semillaPara(CARA));
    expect(cara.jugadores[1].activo?.dano).toBe(10);
    expect(cara.jugadores[1].activo?.estados.rotacion).toBeNull();
    const cruz = snarl(semillaPara(CRUZ));
    expect(cruz.jugadores[1].activo?.dano).toBe(0);
    expect(cruz.jugadores[1].activo?.estados.rotacion).toBe('paralizado');
  });
});

describe('Efectos de ataque nuevos', () => {
  it('Dark Poison: descarta 1 Energía básica y envenena; sin ella, el ataque no hace nada', () => {
    const tras = aplicarAccion(estado({ activo: { id: CORPHISH, energias: ['Oscuro', 'Agua'] } }, { activo: NEUTRO }), atacar(1));
    const decidido = tras.decision ? aplicarAccion(tras, decidir([tras.decision.validas[0]![0]!])) : tras;
    expect(decidido.jugadores[0].activo?.energias).toHaveLength(1);
    // 20 del ataque y 10 del veneno en la revisión.
    expect(decidido.jugadores[1].activo?.dano).toBe(30);
    expect(decidido.jugadores[1].activo?.estados.veneno).toBe(10);
  });

  it('Dark Bind: puedes descartar la Energía Oscura para paralizar, o no descartarla', () => {
    const e = aplicarAccion(estado({ activo: { id: CACTURNE, energias: ['Oscuro'] } }, { activo: NEUTRO }), atacar(0));
    expect(e.decision?.validas).toEqual([[], ['j0-01/e0']]);
    const si = aplicarAccion(e, decidir(['j0-01/e0']));
    expect(si.jugadores[1].activo?.estados.rotacion).toBe('paralizado');
    expect(si.jugadores[0].activo?.energias).toEqual([]);
    const no = aplicarAccion(e, decidir([]));
    expect(no.jugadores[1].activo?.estados.rotacion).toBeNull();
    expect(no.jugadores[0].activo?.energias).toHaveLength(1);
  });

  it('Aqua Slash: no puede atacar en tu siguiente turno, pero sí en el de después', () => {
    let e = estado(
      { activo: { id: SHARPEDO, energias: ['Agua', 'Agua', 'Agua'] }, mazo: [ID.rattata, ID.rattata, ID.rattata] },
      { activo: { id: 'base1-21' }, mazo: [ID.rattata, ID.rattata, ID.rattata] }, // Electabuzz, 70 PS
    );
    e = aplicarAccion(e, atacar(1));
    e = aplicarAccion(e, { tipo: 'pasar', jugador: 1 });
    expect(accionesLegales(e).some((a) => a.tipo === 'atacar')).toBe(false);
    expect(motivoAtaque(vistaJugador(e, 0), 1)).toBe("Team Aqua's Sharpedo no puede atacar este turno.");
    e = aplicarAccion(e, { tipo: 'pasar', jugador: 0 });
    e = aplicarAccion(e, { tipo: 'pasar', jugador: 1 });
    expect(accionesLegales(e)).toContainEqual(atacar(1));
  });

  it('Thunderspark: 10 a cada Pokémon de las dos Bancas con Energía unida', () => {
    const e = estado(
      { activo: { id: MANECTRIC, energias: ['Rayo', 'Rayo', 'Rayo'] }, banca: [{ id: SPHEAL, energias: ['Agua'] }, POOCHYENA_AQUA] },
      { activo: NEUTRO, banca: [{ id: ID.machop, energias: ['Lucha'] }, ID.rattata] },
    );
    const tras = aplicarAccion(e, atacar(0));
    expect(tras.jugadores[0].banca.map((p) => p.dano)).toEqual([10, 0]);
    expect(tras.jugadores[1].banca.map((p) => p.dano)).toEqual([10, 0]);
  });

  it('Pain Amplifier: 1 contador a cada Pokémon rival que ya tenía daño', () => {
    const e = estado({ activo: { id: BALTOY, energias: ['Psíquico', 'Psíquico'] } }, { activo: { id: NEUTRO, dano: 10 }, banca: [ID.machop, { id: ID.rattata, dano: 10 }] });
    const tras = aplicarAccion(e, atacar(1));
    expect(tras.jugadores[1].activo?.dano).toBe(20);
    expect(tras.jugadores[1].banca.map((p) => p.dano)).toEqual([0, 20]);
  });

  it('Magma Burn: descarta la carta de arriba del mazo rival', () => {
    const e = estado({ activo: { id: TORKOAL, energias: ['Fuego'] } }, { activo: NEUTRO, mazo: [ID.machop, ID.rattata] }, semillaPara(CARA));
    const tras = aplicarAccion(e, atacar(0));
    expect(tras.jugadores[1].descarte).toEqual(['j1-02']);
  });

  it('Call for Family: un Básico de tipo Incoloro o del Team Magma del mazo a la Banca', () => {
    const e = estado({ activo: { id: ZANGOOSE, energias: ['Lucha'] }, mazo: [ID.machop, ARON, ID.rattata] }, { activo: NEUTRO });
    const tras = aplicarAccion(e, atacar(0));
    // Machop (Lucha, sin equipo) no vale; Aron (Team Magma) y Rattata (Incoloro), sí.
    expect(tras.decision?.validas.flat().sort()).toEqual(['j0-03', 'j0-04']);
  });
});

describe('Poké-Powers de los equipos', () => {
  it('Power Shift: mueve Energías básicas de un Pokémon del Team Aqua a otro, una vez por turno', () => {
    let e = estado({ activo: { id: KYOGRE, energias: ['Agua'] }, banca: [{ id: MANECTRIC, energias: ['Agua', 'Rayo'] }] }, { activo: NEUTRO });
    e = aplicarAccion(e, poder('j0-02'));
    // Origen: Kyogre o Manectric (los dos del Team Aqua con Energía); el destino, el otro.
    e = aplicarAccion(e, decidir(['j0-02']));
    e = aplicarAccion(e, decidir(['j0-02/e0', 'j0-02/e1']));
    expect(e.jugadores[0].activo?.energias.map((x) => x.tipo)).toEqual(['Agua', 'Agua', 'Rayo']);
    expect(e.jugadores[0].banca[0]?.energias).toEqual([]);
    expect(accionesLegales(e)).not.toContainEqual(poder('j0-02'));
  });

  it('Poké-Power: no funciona con un estado especial, tampoco Envenenado', () => {
    const e = estado({ activo: { id: CLAYDOL, energias: ['Psíquico'], estados: { veneno: 10 } }, banca: [ARON] }, { activo: NEUTRO });
    expect(accionesLegales(e)).not.toContainEqual(poder('j0-01'));
  });

  it('Magma Switch: mueve 1 Energía de un Pokémon del Team Magma a otro Pokémon propio', () => {
    let e = estado({ activo: { id: ID.machop }, banca: [{ id: CLAYDOL, energias: ['Psíquico', 'Lucha'] }] }, { activo: NEUTRO });
    e = aplicarAccion(e, poder('j0-02'));
    e = aplicarAccion(e, decidir(['j0-02/e1']));
    expect(e.jugadores[0].activo?.energias.map((x) => x.tipo)).toEqual(['Lucha']);
  });

  it('Overheat: 1 Energía de un tipo de tu Zona y 2 contadores a Camerupt', () => {
    let e = estado({ activo: { id: CAMERUPT }, tiposEnergia: ['Fuego', 'Lucha'] }, { activo: NEUTRO });
    e = aplicarAccion(e, poder('j0-01'));
    expect(e.decision?.validas).toEqual([['Fuego'], ['Lucha']]);
    e = aplicarAccion(e, decidir(['Fuego']));
    expect(e.jugadores[0].activo?.energias).toEqual([{ tipo: 'Fuego', carta: null }]);
    expect(e.jugadores[0].activo?.dano).toBe(20);
  });

  it('Call for Help: solo desde el puesto de Activo; busca un Pokémon del Team Magma', () => {
    const enBanca = estado({ activo: ID.machop, banca: [MIGHTYENA_MAGMA], mazo: [ARON] }, { activo: NEUTRO });
    expect(accionesLegales(enBanca)).not.toContainEqual(poder('j0-02'));
    let e = estado({ activo: MIGHTYENA_MAGMA, mazo: [ID.machop, ARON] }, { activo: NEUTRO });
    e = aplicarAccion(e, poder('j0-01'));
    expect(e.jugadores[0].mano).toEqual(['j0-03']);
  });

  it('la IA usa Call for Help si queda un Pokémon del Team Magma en el mazo', () => {
    const e = estado({ activo: MIGHTYENA_MAGMA, mazo: [ARON] }, { activo: NEUTRO });
    expect(elegirAccion(vistaJugador(e, 0), accionesLegales(e), EQUILIBRADA).accion).toEqual(poder('j0-01'));
  });
});

describe('Entrenadores de los equipos', () => {
  it('Schemer: descarta 1 Pokémon y roba 4 si era del equipo, 3 si no', () => {
    const mazo = Array.from({ length: 6 }, () => ID.rattata);
    const jugar = (pokemon: string) => {
      let e = estado({ activo: ID.machop, mano: [SCHEMER_AQUA, pokemon], mazo }, { activo: NEUTRO });
      e = aplicarAccion(e, { tipo: 'jugarCarta', jugador: 0, carta: 'j0-02' });
      return e.jugadores[0].mano.length;
    };
    expect(jugar(SPHEAL)).toBe(4);
    expect(jugar(ID.machop)).toBe(3);
  });

  it('Ball: con cara, cualquier Pokémon del equipo; con cruz, solo un Básico', () => {
    const ball = (semilla: number) => {
      const e = estado({ activo: ID.machop, mano: [BALL_MAGMA], mazo: [CLAYDOL, ARON, ID.rattata] }, { activo: NEUTRO }, semilla);
      return aplicarAccion(e, { tipo: 'jugarCarta', jugador: 0, carta: 'j0-02' }).decision?.validas;
    };
    expect(ball(semillaPara(CARA))?.flat().sort()).toEqual(['j0-03', 'j0-04']);
    expect(ball(semillaPara(CRUZ))).toBeUndefined(); // Solo Aron: se aplica sin preguntar.
  });

  it('Conspirator: hasta 2 Básicos del equipo, sin las Energías', () => {
    const e = estado({ activo: ID.machop, mano: [CONSPIRATOR_AQUA], mazo: [SPHEAL, POOCHYENA_AQUA, MIGHTYENA_AQUA, ID.rattata] }, { activo: NEUTRO });
    const tras = aplicarAccion(e, { tipo: 'jugarCarta', jugador: 0, carta: 'j0-02' });
    expect(tras.decision?.minimo).toBe(0);
    expect(tras.decision?.maximo).toBe(2);
    expect(tras.decision?.validas.map((v) => [...v].sort())).toContainEqual(['j0-03', 'j0-04']);
    expect(tras.decision?.validas.flat()).not.toContain('j0-05');
    expect(tras.jugadores[0].partidarioJugado).toBe(true);
  });
});

describe('Cartas de los equipos jugables', () => {
  it('quedan jugables los Pokémon y Entrenadores previstos y pendientes los que necesitan mecánicas nuevas', () => {
    const equipos = (datosEx as Catalogo).cartas.filter((c) => /^Team (Aqua|Magma)/.test(c.nombre) && c.serie === 'ex4');
    const pendientes = equipos.filter((c) => !cartaJugable(c)).map((c) => c.id);
    expect(pendientes.sort()).toEqual(
      ['ex4-2', 'ex4-6', 'ex4-7', 'ex4-10', 'ex4-16', 'ex4-18', 'ex4-25', 'ex4-28', 'ex4-51', 'ex4-53', 'ex4-57', 'ex4-76', 'ex4-79', 'ex4-81', 'ex4-84'].sort(),
    );
  });
});

describe('Partidas con los mazos de los equipos', () => {
  it('los dos mazos de prueba son legales', () => {
    expect(validarMazo(MAZO_TEAM_AQUA)).toEqual([]);
    expect(validarMazo(MAZO_TEAM_MAGMA)).toEqual([]);
  });

  itLargo('terminan sin errores, IA contra IA y contra un jugador al azar', () => {
    for (let n = 0; n < 40; n++) {
      const invertir = n % 2 === 1;
      const inicial = crearDuelo({
        mazos: invertir ? [MAZO_TEAM_MAGMA, MAZO_TEAM_AQUA] : [MAZO_TEAM_AQUA, MAZO_TEAM_MAGMA],
        tiposEnergia: invertir ? [['Lucha', 'Psíquico', 'Fuego'], ['Agua', 'Rayo', 'Oscuro']] : [['Agua', 'Rayo', 'Oscuro'], ['Lucha', 'Psíquico', 'Fuego']],
        semilla: 500 + n,
      });
      const otro = n % 4 < 2 ? crearIA() : crearAlAzar(n);
      const { estado: final } = jugarPartida(inicial, [crearIA(), otro]);
      expect(final.fase, `partida ${n}`).toBe('terminado');
    }
  });
});

const GROUDON = 'ex4-9'; // Team Magma's Groudon: Power Saver; Linear Attack [Lucha, Incoloro]; Pulverize [Lucha ×2, Incoloro] 50+
const MIGHTYENA_OVERRUN = 'ex4-21'; // Team Magma's Mightyena: Overrun [Lucha] 10
const ARON_DIG = 'ex4-59'; // Team Magma's Aron: Dig Under [Lucha]
const AQUA_ENERGY = 'ex4-86';
const MAGMA_ENERGY = 'ex4-87';
const DOUBLE_RAINBOW = 'ex4-88';

describe('Daño al Pokémon elegido (fase B3a)', () => {
  const groudon = () =>
    estado(
      { activo: { id: GROUDON, energias: ['Lucha', 'Lucha'] }, banca: [ARON, ARON] },
      { activo: ID.rattata, banca: [ID.machop] }, // Rattata: Debilidad Lucha
    );

  it('Linear Attack: 20 al Pokémon de la Banca elegido, sin Debilidad', () => {
    const e = aplicarAccion(groudon(), atacar(0));
    expect(e.decision?.validas.flat().sort()).toEqual(['j1-01', 'j1-02']);
    const tras = aplicarAccion(e, decidir(['j1-02']));
    expect(tras.jugadores[1].banca[0]?.dano).toBe(20);
    expect(tras.jugadores[1].activo?.dano).toBe(0);
  });

  it('Linear Attack al Activo: con Debilidad (20 + 20)', () => {
    const tras = aplicarAccion(aplicarAccion(groudon(), atacar(0)), decidir(['j1-01']));
    // Rattata (30 PS) queda fuera de combate con 40.
    expect(tras.jugadores[1].descarte).toContain('j1-01');
    expect(tras.jugadores[0].puntos).toBe(1);
  });

  it('Dig Under: sin Debilidad tampoco en el Activo', () => {
    const e = estado({ activo: { id: ARON_DIG, energias: ['Lucha'] } }, { activo: ID.rattata });
    // Sin Banca rival solo se puede elegir al Activo: se aplica sin preguntar.
    const tras = aplicarAccion(e, atacar(0));
    expect(tras.jugadores[1].activo?.dano).toBe(10);
  });

  it('Overrun: 10 al defensor y 10 al Pokémon de la Banca elegido; sin Banca, solo al defensor', () => {
    const conBanca = aplicarAccion(estado({ activo: { id: MIGHTYENA_OVERRUN, energias: ['Lucha'] } }, { activo: NEUTRO, banca: [ID.machop] }), atacar(0));
    expect(conBanca.jugadores[1].activo?.dano).toBe(10);
    expect(conBanca.jugadores[1].banca[0]?.dano).toBe(10);
    const sinBanca = aplicarAccion(estado({ activo: { id: MIGHTYENA_OVERRUN, energias: ['Lucha'] } }, { activo: NEUTRO }), atacar(0));
    expect(sinBanca.decision).toBeNull();
    expect(sinBanca.jugadores[1].activo?.dano).toBe(10);
  });
});

describe('Energías comodín (fase B3a)', () => {
  const jugar = (uid: string): Accion => ({ tipo: 'jugarCarta', jugador: 0, carta: uid });

  it('Aqua Energy: 2 unidades de Agua u Oscuro, solo en Pokémon del Team Aqua, y se descarta al final del turno', () => {
    let e = estado(
      { activo: { id: KYOGRE, energias: ['Agua'] }, banca: [SPHEAL, ID.machop], mano: [AQUA_ENERGY], mazo: [ID.rattata, ID.rattata] },
      { activo: NEUTRO, banca: [POOCHYENA_AQUA], mazo: [ID.rattata, ID.rattata] },
    );
    expect(accionesLegales(e)).not.toContainEqual(atacar(1));
    e = aplicarAccion(e, jugar('j0-04'));
    // Machop no es del Team Aqua: no se le puede unir.
    expect(e.decision?.validas.flat().sort()).toEqual(['j0-01', 'j0-02']);
    e = aplicarAccion(e, decidir(['j0-01']));
    expect(accionesLegales(e)).toContainEqual(atacar(1));
    expect(motivoAtaque(vistaJugador(e, 0), 1)).toBeNull();
    e = aplicarAccion(e, { tipo: 'pasar', jugador: 0 });
    expect(e.jugadores[0].activo?.energias).toEqual([{ tipo: 'Agua', carta: null }]);
    expect(e.jugadores[0].descarte).toContain('j0-04');
  });

  it('Aqua Energy paga el Oscuro de Dark Poison y no se puede jugar sin Pokémon del Team Aqua', () => {
    const corphish = estado({ activo: { id: CORPHISH, especiales: [AQUA_ENERGY] } }, { activo: NEUTRO });
    expect(accionesLegales(corphish)).toContainEqual(atacar(1));
    const sinEquipo = estado({ activo: ID.machop, mano: [AQUA_ENERGY] }, { activo: NEUTRO });
    expect(accionesLegales(sinEquipo)).not.toContainEqual(jugar('j0-02'));
  });

  it('Magma Energy: paga Lucha u Oscuro, y el motivo del ataque la cuenta', () => {
    const e = estado({ activo: { id: LAIRON, energias: ['Fuego'], especiales: [MAGMA_ENERGY] } }, { activo: NEUTRO });
    expect(accionesLegales(e)).toContainEqual(atacar(1)); // Land Sonic [Lucha, Lucha, Incoloro]
    const corta = estado({ activo: { id: LAIRON, especiales: [MAGMA_ENERGY] } }, { activo: NEUTRO });
    expect(motivoAtaque(vistaJugador(corta, 0), 1)).toBe('Falta 1 Energía de cualquier tipo.');
  });

  it('Double Rainbow Energy: solo en evolucionados que no son ex, 2 de cualquier tipo y −10 al daño que hace', () => {
    let e = estado(
      { activo: { id: LAIRON, debajo: [ARON] }, banca: [ARON, KYOGRE], mano: [DOUBLE_RAINBOW] },
      { activo: NEUTRO },
    );
    e = aplicarAccion(e, jugar('j0-05'));
    // Solo Lairon está evolucionado: se une sin preguntar.
    expect(e.decision).toBeNull();
    expect(e.jugadores[0].activo?.energias).toHaveLength(2);
    // Gnaw [Incoloro] 20 − 10.
    e = aplicarAccion(e, atacar(0));
    expect(e.jugadores[1].activo?.dano).toBe(10);
  });

  it('Double Rainbow Energy se descarta si el Pokémon deja de estar evolucionado (Devolution Spray)', () => {
    let e = estado({ activo: { id: LAIRON, debajo: [ARON], especiales: [DOUBLE_RAINBOW] }, mano: ['base1-72'] }, { activo: NEUTRO });
    e = aplicarAccion(e, jugar('j0-04'));
    while (e.decision) e = aplicarAccion(e, decidir(e.decision.validas[0]!));
    expect(e.jugadores[0].activo?.energias).toEqual([]);
    expect(e.jugadores[0].descarte).toContain('j0-03');
  });

  it('la IA une Aqua Energy al Activo solo si así puede atacar este turno', () => {
    const conAtaque = estado({ activo: { id: KYOGRE, energias: ['Agua'] }, banca: [SPHEAL, POOCHYENA_AQUA], mano: [AQUA_ENERGY] }, { activo: NEUTRO });
    expect(elegirAccion(vistaJugador(conAtaque, 0), accionesLegales(conAtaque), EQUILIBRADA).accion).toEqual(jugar('j0-04'));
    const sinAtaque = estado({ activo: { id: KYOGRE, energias: ['Agua'] }, banca: [SPHEAL], mano: [AQUA_ENERGY] }, { activo: NEUTRO });
    expect(elegirAccion(vistaJugador(sinAtaque, 0), accionesLegales(sinAtaque), EQUILIBRADA).accion).not.toEqual(jugar('j0-03'));
  });
});
