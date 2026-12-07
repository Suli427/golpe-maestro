import { describe, expect, it } from 'vitest';
import { aplicarAccion } from './duelo';
import { accionesLegales } from './legales';
import { ID, estadoDePrueba } from './pruebas/ayudas';

// j0-01: Charmander Activo; j0-02: Rattata en Banca; mano: j0-03 Charmeleon, j0-04 Charizard, j0-05 Charmander.
const base = (turno = 3) =>
  estadoDePrueba({
    turno,
    jugadores: [
      {
        activo: { id: ID.charmander, energias: ['Fuego', 'Agua'], dano: 20, estados: { veneno: 10, rotacion: 'confundido' } },
        banca: [ID.rattata],
        mano: [ID.charmeleon, ID.charizard, ID.charmander],
      },
      { activo: ID.machop },
    ],
  });

describe('Evolución', () => {
  it('evoluciona sobre su Pokémon previo: conserva Energías y daño y quita los estados', () => {
    const e = aplicarAccion(base(), { tipo: 'evolucionar', jugador: 0, carta: 'j0-03', objetivo: 'j0-01' });
    const activo = e.jugadores[0].activo!;
    expect(activo.carta).toBe('j0-03');
    expect(activo.debajo).toEqual(['j0-01']);
    expect(activo.energias.map((u) => u.tipo)).toEqual(['Fuego', 'Agua']);
    expect(activo.dano).toBe(20);
    expect(activo.estados).toEqual({ veneno: null, quemado: false, rotacion: null });
    expect(e.jugadores[0].mano).toEqual(['j0-04', 'j0-05']);
  });

  it('no se puede en el primer turno de cada jugador', () => {
    for (const turno of [1, 2]) {
      expect(() => aplicarAccion(base(turno), { tipo: 'evolucionar', jugador: 0, carta: 'j0-03', objetivo: 'j0-01' })).toThrow(
        /primer turno/,
      );
    }
  });

  it('no se puede sobre un Pokémon que entró en juego este turno', () => {
    const e = aplicarAccion(base(), { tipo: 'jugarBasico', jugador: 0, carta: 'j0-05' });
    expect(() => aplicarAccion(e, { tipo: 'evolucionar', jugador: 0, carta: 'j0-03', objetivo: 'j0-05' })).toThrow(/este turno/);
  });

  it('solo una vez por Pokémon y turno: la Fase 2 tiene que esperar al turno siguiente', () => {
    const e = aplicarAccion(base(), { tipo: 'evolucionar', jugador: 0, carta: 'j0-03', objetivo: 'j0-01' });
    // Tras evolucionar, el Pokémon se identifica por su carta de arriba.
    expect(() => aplicarAccion(e, { tipo: 'evolucionar', jugador: 0, carta: 'j0-04', objetivo: 'j0-03' })).toThrow(/este turno/);

    const siguiente = aplicarAccion(aplicarAccion(e, { tipo: 'pasar', jugador: 0 }), { tipo: 'pasar', jugador: 1 });
    const fase2 = aplicarAccion(siguiente, { tipo: 'evolucionar', jugador: 0, carta: 'j0-04', objetivo: 'j0-03' });
    expect(fase2.jugadores[0].activo?.debajo).toEqual(['j0-01', 'j0-03']);
  });

  it('solo sobre el Pokémon del que evoluciona', () => {
    expect(() => aplicarAccion(base(), { tipo: 'evolucionar', jugador: 0, carta: 'j0-03', objetivo: 'j0-02' })).toThrow(
      /no evoluciona de Rattata/,
    );
    expect(() => aplicarAccion(base(), { tipo: 'evolucionar', jugador: 0, carta: 'j0-04', objetivo: 'j0-01' })).toThrow(
      /no evoluciona de Charmander/,
    );
  });

  it('también en la Banca, y accionesLegales ofrece las evoluciones posibles', () => {
    const e = estadoDePrueba({
      jugadores: [{ activo: ID.rattata, banca: [ID.charmander], mano: [ID.charmeleon] }, { activo: ID.machop }],
    });
    expect(accionesLegales(e).filter((a) => a.tipo === 'evolucionar')).toEqual([
      { tipo: 'evolucionar', jugador: 0, carta: 'j0-03', objetivo: 'j0-02' },
    ]);
    const tras = aplicarAccion(e, { tipo: 'evolucionar', jugador: 0, carta: 'j0-03', objetivo: 'j0-02' });
    expect(tras.jugadores[0].banca[0]?.carta).toBe('j0-03');
  });

  it('al quedar fuera de combate, la evolución y las cartas de debajo van al descarte', () => {
    const e = estadoDePrueba({
      jugadores: [
        { activo: { id: ID.hitmonchan, energias: ['Lucha', 'Lucha', 'Lucha'] } },
        { activo: { id: ID.charmander, dano: 30 }, banca: [ID.rattata], mano: [ID.charmeleon] },
      ],
    });
    // Monta a mano un Charmeleon sobre Charmander.
    const defensor = e.jugadores[1].activo!;
    defensor.debajo = [defensor.carta];
    defensor.carta = 'j1-03';
    e.jugadores[1].mano = [];
    const tras = aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 1 });
    // Charmeleon (80 PS) con 30 de daño + 40 = 70: no cae.
    expect(tras.jugadores[1].activo?.dano).toBe(70);
    const segundo = { ...tras, turno: 5, jugadorActual: 0 as const, fase: 'turno' as const };
    const ko = aplicarAccion(segundo, { tipo: 'atacar', jugador: 0, ataque: 1 });
    expect(ko.jugadores[1].descarte).toEqual(['j1-01', 'j1-03']);
  });
});
