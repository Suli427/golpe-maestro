// Poderes Pokémon de base1 y los ataques que necesitan mecánicas propias
// (Metronome, Mirror Move, Destiny Bond, Conversion 1 y 2, Leek Slap).
import { describe, expect, it } from 'vitest';
import type { Accion } from './acciones';
import { aplicarAccion } from './duelo';
import { accionesLegales } from './legales';
import { ID, estadoDePrueba, tipos, type JugadorDePrueba } from './pruebas/ayudas';
import type { EstadoDuelo, IdJugador } from './tipos';

const P = {
  alakazam: 'base1-1',
  blastoise: 'base1-2',
  machamp: 'base1-8',
  venusaur: 'base1-15',
  electrode: 'base1-21',
  pidgeotto: 'base1-22',
  farfetchd: 'base1-27',
  porygon: 'base1-39',
  gastly: 'base1-50',
  voltorb: 'base1-67',
  squirtle: 'base1-63',
  bulbasaur: 'base1-44',
} as const;
const DCE = 'base1-96';
/** Defensor neutro: Dragonair, PS 80, sin Debilidad. */
const NEUTRO = 'base1-18';

const duelo = (j0: JugadorDePrueba, j1: JugadorDePrueba, opciones: { turno?: number; jugadorActual?: IdJugador } = {}) =>
  estadoDePrueba({ jugadores: [j0, j1], turno: opciones.turno ?? 3, jugadorActual: opciones.jugadorActual ?? 0 });
const poder = (e: EstadoDuelo, pokemon: string, jugador: IdJugador = 0) =>
  aplicarAccion(e, { tipo: 'usarPoder', jugador, pokemon, poder: 0 });
const decidir = (e: EstadoDuelo, eleccion: string[], jugador: IdJugador = 0) => aplicarAccion(e, { tipo: 'decidir', jugador, eleccion });
const atacar = (e: EstadoDuelo, ataque: number, jugador: IdJugador = 0) => aplicarAccion(e, { tipo: 'atacar', jugador, ataque });
const pasar = (e: EstadoDuelo) => aplicarAccion(e, { tipo: 'pasar', jugador: e.jugadorActual });
const legal = (e: EstadoDuelo, accion: Accion) => accionesLegales(e).some((a) => JSON.stringify(a) === JSON.stringify(accion));
const puedeUsar = (e: EstadoDuelo, pokemon: string, jugador: IdJugador = 0) =>
  legal(e, { tipo: 'usarPoder', jugador, pokemon, poder: 0 });

describe('Poderes Pokémon', () => {
  it('Damage Swap mueve 1 contador sin dejar fuera de combate al que lo recibe; se puede repetir', () => {
    // j0-01 Alakazam (80), j0-02 Machop (50), j0-03 Rattata (30)
    const e = duelo({ activo: { id: P.alakazam, dano: 20 }, banca: [{ id: ID.machop, dano: 30 }, ID.rattata] }, { activo: NEUTRO });
    const e2 = poder(e, 'j0-01');
    expect(e2.registro).toContainEqual({ tipo: 'poder', jugador: 0, pokemon: 'j0-01', poder: 'Damage Swap' });
    expect(e2.decision?.validas).toEqual([['j0-01'], ['j0-02']]);
    const e3 = decidir(e2, ['j0-01']);
    expect(e3.decision?.validas).toEqual([['j0-02'], ['j0-03']]);
    const e4 = decidir(e3, ['j0-02']);
    expect(e4.jugadores[0].activo?.dano).toBe(10);
    expect(e4.jugadores[0].banca[0]?.dano).toBe(40);
    // Machop ya no puede recibir otro contador (quedaría con 50 de 50): el destino es Rattata, sin preguntar.
    const e5 = decidir(poder(e4, 'j0-01'), ['j0-01']);
    expect(e5.jugadores[0].activo?.dano).toBe(0);
    expect(e5.jugadores[0].banca[1]?.dano).toBe(10);
    expect(decidir(poder(e5, 'j0-01'), ['j0-02']).decision?.validas).toEqual([['j0-01'], ['j0-03']]);
  });

  it('un Poder no funciona si su Pokémon está Dormido, Confundido o Paralizado; en la Banca sí', () => {
    for (const rotacion of ['dormido', 'confundido', 'paralizado'] as const) {
      const e = duelo({ activo: { id: P.alakazam, dano: 20, estados: { rotacion } }, banca: [ID.machop] }, { activo: NEUTRO });
      expect(puedeUsar(e, 'j0-01')).toBe(false);
      expect(() => poder(e, 'j0-01')).toThrow(new RegExp(rotacion));
    }
    const banca = duelo({ activo: { id: ID.machop, dano: 20, estados: { rotacion: 'dormido' } }, banca: [P.alakazam] }, { activo: NEUTRO });
    expect(puedeUsar(banca, 'j0-02')).toBe(true);
  });

  it('Rain Dance (convertido): une 1 Energía Agua extra a un Pokémon de Agua, una vez por turno y por jugador', () => {
    // j0-01 Blastoise, j0-02 Blastoise, j0-03 Squirtle, j0-04 Machop
    const e = duelo(
      { activo: P.blastoise, banca: [P.blastoise, P.squirtle, ID.machop], energiaDisponible: 'Lucha' },
      { activo: NEUTRO },
    );
    const e2 = poder(e, 'j0-01');
    // Machop no es de Agua.
    expect(e2.decision?.validas).toEqual([['j0-01'], ['j0-02'], ['j0-03']]);
    const e3 = decidir(e2, ['j0-03']);
    expect(e3.jugadores[0].banca[1]?.energias).toEqual([{ tipo: 'Agua', carta: null }]);
    expect(e3.jugadores[0].energiaDisponible).toBe('Lucha');
    // El otro Blastoise tampoco puede: el límite es por jugador.
    expect(puedeUsar(e3, 'j0-01')).toBe(false);
    expect(puedeUsar(e3, 'j0-02')).toBe(false);
    expect(() => poder(e3, 'j0-02')).toThrow(/ya se usó/);
    const siguiente = pasar(pasar(e3));
    expect(puedeUsar(siguiente, 'j0-02')).toBe(true);
  });

  it('Energy Burn: todas las Energías de Charizard cuentan como Fuego hasta el final del turno', () => {
    // Fire Spin: [Fuego ×4]. Charizard tiene 2 Agua y una Doble Incolora.
    const e = duelo({ activo: { id: ID.charizard, energias: ['Agua', 'Agua'], especiales: [DCE] } }, { activo: 'base1-3' });
    expect(legal(e, { tipo: 'atacar', jugador: 0, ataque: 0 })).toBe(false);
    const e2 = poder(e, 'j0-01');
    expect(e2.registro).toContainEqual({ tipo: 'energiaComo', carta: 'j0-01', energia: 'Fuego' });
    expect(puedeUsar(e2, 'j0-01')).toBe(false);
    expect(legal(e2, { tipo: 'atacar', jugador: 0, ataque: 0 })).toBe(true);
    // Fire Spin descarta 2 cartas: la DCE cuenta como una.
    const e3 = decidir(atacar(e2, 0), ['j0-01/e0', 'j0-01/e1']);
    expect(e3.jugadores[1].activo?.dano).toBe(100);
    expect(tipos(e3.jugadores[0].activo)).toEqual(['Incoloro', 'Incoloro']);
    // En el turno siguiente vuelven a ser las de antes.
    const despues = pasar(pasar(poder(e, 'j0-01')));
    expect(legal(despues, { tipo: 'atacar', jugador: 0, ataque: 0 })).toBe(false);
  });

  it('Strikes Back: si un ataque rival le hace daño, hace 10 al atacante, aunque Machamp quede fuera de combate', () => {
    const e = duelo(
      { activo: { id: ID.machop, energias: ['Lucha'] } },
      { activo: { id: P.machamp, dano: 90 }, banca: [ID.rattata] },
    );
    const e2 = atacar(e, 0);
    expect(e2.registro).toContainEqual({ tipo: 'poder', jugador: 1, pokemon: 'j1-01', poder: 'Strikes Back' });
    expect(e2.registro).toContainEqual({ tipo: 'dano', carta: 'j0-01', dano: 10, debilidad: false, origen: 'poder' });
    expect(e2.jugadores[0].activo?.dano).toBe(10);
    expect(e2.jugadores[0].puntos).toBe(1);
    // Dormido no funciona.
    const dormido = duelo({ activo: { id: ID.machop, energias: ['Lucha'] } }, { activo: { id: P.machamp, estados: { rotacion: 'dormido' } } });
    expect(atacar(dormido, 0).jugadores[0].activo?.dano).toBe(0);
  });

  it('Energy Trans pasa 1 Energía Planta de un Pokémon propio a otro', () => {
    const e = duelo({ activo: { id: P.venusaur, energias: ['Planta', 'Agua', 'Planta'] }, banca: [P.bulbasaur] }, { activo: NEUTRO });
    // Origen, Energía (las dos Planta son equivalentes) y destino tienen una sola opción.
    const e2 = poder(e, 'j0-01');
    expect(e2.fase).toBe('turno');
    expect(tipos(e2.jugadores[0].activo)).toEqual(['Agua', 'Planta']);
    expect(tipos(e2.jugadores[0].banca[0])).toEqual(['Planta']);
    expect(puedeUsar(e2, 'j0-01')).toBe(true);
    // Sin Energía Planta en juego no se puede usar.
    expect(puedeUsar(duelo({ activo: { id: P.venusaur, energias: ['Agua'] }, banca: [P.bulbasaur] }, { activo: NEUTRO }), 'j0-01')).toBe(false);
  });

  it('Buzzap (convertido): Electrode queda fuera de combate y pasa a ser una Energía de 2 unidades del tipo elegido', () => {
    // j0-01 Voltorb, j0-02 Electrode, j0-03 Machop
    const e = duelo({ activo: { id: P.electrode, debajo: [P.voltorb] }, banca: [ID.machop] }, { activo: NEUTRO });
    const e2 = poder(e, 'j0-02');
    expect(e2.decision?.validas).toEqual([['Planta'], ['Fuego'], ['Agua'], ['Rayo'], ['Psíquico'], ['Lucha']]);
    const e3 = decidir(e2, ['Lucha']);
    expect(e3.jugadores[1].puntos).toBe(1);
    expect(e3.jugadores[0].descarte).toEqual(['j0-01']);
    expect(e3.jugadores[0].banca[0]?.energias).toEqual([
      { tipo: 'Lucha', carta: 'j0-02' },
      { tipo: 'Lucha', carta: 'j0-02' },
    ]);
    // Era el Activo: se elige otro y el turno sigue.
    expect(e3.fase).toBe('sustituirActivo');
    const e4 = aplicarAccion(e3, { tipo: 'elegirActivo', jugador: 0, carta: 'j0-03' });
    expect(e4.fase).toBe('turno');
    expect(legal(e4, { tipo: 'atacar', jugador: 0, ataque: 0 })).toBe(true);
    // Necesita otro Pokémon en juego; el punto puede dar la victoria al rival.
    expect(puedeUsar(duelo({ activo: P.electrode }, { activo: NEUTRO }), 'j0-01')).toBe(false);
    const victoria = decidir(poder(duelo({ activo: P.electrode, banca: [ID.machop] }, { activo: NEUTRO, puntos: 2 }), 'j0-01'), ['Rayo']);
    expect(victoria.resultado).toEqual({ tipo: 'victoria', ganador: 1, motivo: 'puntos' });
  });
});

describe('Ataques con mecánicas propias', () => {
  it('Metronome copia un ataque del defensor sin su coste ni sus requisitos', () => {
    const clefairy = { id: ID.clefairy, energias: ['Agua' as const, 'Agua' as const, 'Agua' as const] };
    // Hydro Pump de Blastoise: sin coste, las 3 Agua son extra (máx. 2): 40 + 20.
    const contraBlastoise = atacar(duelo({ activo: clefairy }, { activo: P.blastoise }), 1);
    expect(contraBlastoise.registro).toContainEqual({ tipo: 'ataqueCopiado', carta: 'j1-01', ataque: 'Hydro Pump' });
    expect(contraBlastoise.jugadores[1].activo?.dano).toBe(60);
    // Fire Spin de Charizard: 100 sin descartar Energía.
    const contraCharizard = atacar(duelo({ activo: clefairy }, { activo: ID.charizard }), 1);
    expect(contraCharizard.jugadores[1].activo?.dano).toBe(100);
    expect(contraCharizard.jugadores[0].activo?.energias).toHaveLength(3);
    // No copia otro Metronome: contra Clefairy solo queda Sing (sin preguntar).
    const contraClefairy = atacar(duelo({ activo: clefairy }, { activo: ID.clefairy }), 1);
    expect(contraClefairy.registro).toContainEqual({ tipo: 'ataqueCopiado', carta: 'j1-01', ataque: 'Sing' });
  });

  it('Metronome pregunta qué ataque copiar si el defensor tiene varios', () => {
    const e = atacar(duelo({ activo: { id: ID.clefairy, energias: ['Agua', 'Agua', 'Agua'] } }, { activo: ID.hitmonchan }), 1);
    expect(e.decision?.validas).toEqual([['0'], ['1']]);
    // Special Punch: 40.
    expect(decidir(e, ['1']).jugadores[1].activo?.dano).toBe(40);
  });

  it('Mirror Move devuelve el resultado final del ataque recibido en el turno anterior', () => {
    // Turno 3: el jugador 1 ataca a Pidgeotto con Machop (Low Kick 20). Turno 4: Mirror Move.
    const e = duelo(
      { activo: { id: P.pidgeotto, energias: ['Agua', 'Agua', 'Agua'] } },
      { activo: { id: ID.machop, energias: ['Lucha'] } },
      { jugadorActual: 1 },
    );
    const e2 = atacar(e, 0, 1);
    expect(e2.jugadores[0].activo?.dano).toBe(20);
    const e3 = atacar(e2, 1, 0);
    expect(e3.registro).toContainEqual({ tipo: 'dano', carta: 'j1-01', dano: 20, debilidad: false, origen: 'ataque' });
    // Si no le atacaron el turno anterior, no hace nada.
    const sinAtaque = atacar(duelo({ activo: { id: P.pidgeotto, energias: ['Agua', 'Agua', 'Agua'] } }, { activo: NEUTRO }), 1);
    expect(sinAtaque.jugadores[1].activo?.dano).toBe(0);
  });

  it('Mirror Move copia también los estados especiales', () => {
    const e = duelo({ activo: { id: P.pidgeotto, energias: ['Agua', 'Agua', 'Agua'] } }, { activo: NEUTRO });
    e.jugadores[0].activo!.efectos.ataqueRecibido = { turno: 2, dano: 10, estados: [{ estado: 'envenenado', danoVeneno: 20 }] };
    const e2 = atacar(e, 1);
    expect(e2.registro).toContainEqual({ tipo: 'estado', carta: 'j1-01', estado: 'envenenado' });
    // 10 del ataque y 20 de Toxic en la revisión.
    expect(e2.jugadores[1].activo?.dano).toBe(30);
  });

  it('Destiny Bond: si un ataque deja KO a Gastly en el siguiente turno rival, el atacante también queda KO', () => {
    const e = duelo(
      { activo: { id: P.gastly, energias: ['Psíquico', 'Psíquico'], dano: 10 }, banca: [ID.rattata] },
      { activo: { id: ID.machop, energias: ['Lucha'] }, banca: [ID.diglett] },
    );
    const e2 = atacar(e, 1);
    expect(tipos(e2.jugadores[0].activo)).toEqual(['Psíquico']);
    const e3 = atacar(e2, 0, 1);
    expect(e3.registro).toContainEqual({ tipo: 'destinoCompartido', carta: 'j0-01', atacante: 'j1-01' });
    expect(e3.jugadores[0].puntos).toBe(1);
    expect(e3.jugadores[1].puntos).toBe(1);
    expect(e3.pendientesSustituir).toEqual([0, 1]);
  });

  it('Destiny Bond no se activa si Gastly cae por veneno en la revisión', () => {
    const e = duelo(
      { activo: { id: P.gastly, energias: ['Psíquico', 'Psíquico'], dano: 20, estados: { veneno: 10 } }, banca: [ID.rattata] },
      { activo: ID.machop, banca: [ID.diglett] },
    );
    // Turno 3: Destiny Bond; la revisión pone a Gastly en 30 (KO), en el turno del propio Gastly.
    const e2 = atacar(e, 1);
    expect(e2.jugadores[1].puntos).toBe(1);
    expect(e2.registro.some((ev) => ev.tipo === 'destinoCompartido')).toBe(false);
    expect(e2.jugadores[1].activo?.carta).toBe('j1-01');
  });

  it('Conversion 1 cambia la Debilidad del defensor al tipo elegido; sin Debilidad no pregunta', () => {
    // j0-01 Porygon, j0-02 Diglett. Machop (Debilidad Psíquico) pasa a tener Debilidad Lucha.
    const e = duelo(
      { activo: { id: P.porygon, energias: ['Agua', 'Agua'] }, banca: [{ id: ID.diglett, energias: ['Lucha'] }] },
      { activo: { id: ID.machop, dano: 0 } },
    );
    const e2 = decidir(atacar(e, 0), ['Lucha']);
    expect(e2.jugadores[1].activo?.efectos.debilidad).toBe('Lucha');
    expect(e2.registro).toContainEqual({ tipo: 'debilidadCambiada', carta: 'j1-01', debilidad: 'Lucha' });
    // Turno 5: Diglett sale y usa Dig (10) contra Machop: +20 por la nueva Debilidad.
    const e3 = aplicarAccion(pasar(e2), { tipo: 'retirar', jugador: 0, nuevoActivo: 'j0-02' });
    expect(atacar(e3, 0).jugadores[1].activo?.dano).toBe(30);
    // Sin Debilidad no hay nada que elegir.
    const neutro = atacar(duelo({ activo: { id: P.porygon, energias: ['Agua'] } }, { activo: NEUTRO }), 0);
    expect(neutro.fase).toBe('turno');
    expect(neutro.jugadores[1].activo?.efectos.debilidad).toBeNull();
  });

  it('Conversion 2 no hace nada (la Resistencia se ignora)', () => {
    const e = atacar(duelo({ activo: { id: P.porygon, energias: ['Agua', 'Agua'] } }, { activo: NEUTRO }), 1);
    expect(e.jugadorActual).toBe(1);
    expect(e.jugadores[1].activo?.dano).toBe(0);
  });

  it('Leek Slap no se puede volver a usar mientras Farfetch\'d siga en juego, aunque falle', () => {
    const e = duelo({ activo: { id: P.farfetchd, energias: ['Agua', 'Agua', 'Agua', 'Agua'] }, banca: [ID.rattata] }, { activo: NEUTRO });
    const e2 = atacar(e, 0);
    expect(e2.jugadores[0].activo?.ataquesAgotados).toEqual([0]);
    const e3 = pasar(e2);
    expect(legal(e3, { tipo: 'atacar', jugador: 0, ataque: 0 })).toBe(false);
    expect(() => atacar(e3, 0)).toThrow(/ya no puede volver a usar/);
    // Ni después de pasar por la Banca.
    const e4 = aplicarAccion(aplicarAccion(e3, { tipo: 'retirar', jugador: 0, nuevoActivo: 'j0-02' }), {
      tipo: 'pasar',
      jugador: 0,
    });
    const e5 = aplicarAccion(pasar(e4), { tipo: 'retirar', jugador: 0, nuevoActivo: 'j0-01' });
    expect(legal(e5, { tipo: 'atacar', jugador: 0, ataque: 0 })).toBe(false);
    expect(legal(e5, { tipo: 'atacar', jugador: 0, ataque: 1 })).toBe(true);
  });
});
