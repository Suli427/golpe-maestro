// Estados especiales con las reglas de Pocket y su revisión entre turnos.
import { describe, expect, it } from 'vitest';
import { aplicarAccion } from './duelo';
import { AccionInvalida } from './errores';
import { accionesLegales } from './legales';
import { CARA, CRUZ, ID, estadoDePrueba, semillaPara, type PokemonDePrueba } from './pruebas/ayudas';
import type { EstadoDuelo, Estados } from './tipos';

/** Jugador 0 en su turno 3; el jugador 1 tiene un Hitmonchan con los estados indicados. */
function conEstados(estados: Partial<Estados>, semilla = 1, extra: Partial<PokemonDePrueba> = {}): EstadoDuelo {
  return estadoDePrueba({
    semilla,
    jugadores: [
      { activo: ID.machop },
      { activo: { id: ID.hitmonchan, energias: ['Lucha', 'Lucha'], estados, ...extra }, banca: [ID.rattata] },
    ],
  });
}
const pasar = (e: EstadoDuelo) => aplicarAccion(e, { tipo: 'pasar', jugador: e.jugadorActual });
const activo1 = (e: EstadoDuelo) => e.jugadores[1].activo!;

describe('Envenenado', () => {
  it('recibe 10 de daño en cada revisión, tras el turno de cualquier jugador', () => {
    const e1 = pasar(conEstados({ veneno: 10 }));
    expect(activo1(e1).dano).toBe(10);
    const e2 = pasar(e1);
    expect(activo1(e2).dano).toBe(20);
    expect(e2.registro).toContainEqual({ tipo: 'dano', carta: 'j1-01', dano: 10, debilidad: false, origen: 'veneno' });
  });

  it('un KO por veneno da el punto al rival y obliga a sustituir antes del siguiente turno', () => {
    const e = pasar(conEstados({ veneno: 10 }, 1, { dano: 60 }));
    expect(e.jugadores[0].puntos).toBe(1);
    expect(e.fase).toBe('sustituirActivo');
    expect(e.pendientesSustituir).toEqual([1]);
    const e2 = aplicarAccion(e, { tipo: 'elegirActivo', jugador: 1, carta: 'j1-02' });
    expect(e2.fase).toBe('turno');
    expect(e2.jugadorActual).toBe(1);
    expect(e2.turno).toBe(4);
  });
});

describe('Quemado', () => {
  it('recibe 20 de daño y se cura con cara', () => {
    const cara = pasar(conEstados({ quemado: true }, semillaPara(CARA)));
    expect(activo1(cara).dano).toBe(20);
    expect(activo1(cara).estados.quemado).toBe(false);
    const cruz = pasar(conEstados({ quemado: true }, semillaPara(CRUZ)));
    expect(activo1(cruz).dano).toBe(20);
    expect(activo1(cruz).estados.quemado).toBe(true);
  });
});

describe('Dormido', () => {
  it('no puede atacar ni retirarse', () => {
    const e = estadoDePrueba({
      jugadores: [
        { activo: { id: ID.hitmonchan, energias: ['Lucha', 'Lucha', 'Lucha'], estados: { rotacion: 'dormido' } }, banca: [ID.rattata] },
        { activo: ID.machop },
      ],
    });
    expect(accionesLegales(e).filter((a) => a.tipo === 'atacar' || a.tipo === 'retirar')).toEqual([]);
    expect(() => aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 0 })).toThrow(/dormido/);
    expect(() => aplicarAccion(e, { tipo: 'retirar', jugador: 0, nuevoActivo: 'j0-02' })).toThrow(AccionInvalida);
  });

  it('despierta en la revisión con cara', () => {
    expect(activo1(pasar(conEstados({ rotacion: 'dormido' }, semillaPara(CARA)))).estados.rotacion).toBeNull();
    expect(activo1(pasar(conEstados({ rotacion: 'dormido' }, semillaPara(CRUZ)))).estados.rotacion).toBe('dormido');
  });
});

describe('Paralizado', () => {
  it('se cura en la revisión al final del siguiente turno de su dueño', () => {
    // Paralizado durante el turno 3 del jugador 0.
    const e3 = pasar(conEstados({ rotacion: 'paralizado' }));
    // Revisión tras el turno 3 (del rival): sigue Paralizado.
    expect(activo1(e3).estados.rotacion).toBe('paralizado');
    // Turno 4 (suyo): no puede atacar ni retirarse.
    expect(accionesLegales(e3).filter((a) => a.tipo === 'atacar' || a.tipo === 'retirar')).toEqual([]);
    // Revisión tras su turno 4: se cura.
    const e4 = pasar(e3);
    expect(activo1(e4).estados.rotacion).toBeNull();
    expect(e4.registro).toContainEqual({ tipo: 'estadoCurado', carta: 'j1-01', estado: 'paralizado' });
  });
});

describe('Confundido', () => {
  const confundido = (semilla: number) =>
    estadoDePrueba({
      semilla,
      jugadores: [
        { activo: { id: ID.hitmonchan, energias: ['Lucha', 'Lucha'], estados: { rotacion: 'confundido' } }, banca: [ID.rattata] },
        { activo: ID.machop },
      ],
    });

  it('al atacar lanza una moneda: con cruz el ataque no ocurre (sin daño a sí mismo) y termina el turno', () => {
    const cruz = aplicarAccion(confundido(semillaPara(CRUZ)), { tipo: 'atacar', jugador: 0, ataque: 0 });
    expect(cruz.jugadores[1].activo?.dano).toBe(0);
    expect(cruz.jugadores[0].activo?.dano).toBe(0);
    expect(cruz.registro.some((ev) => ev.tipo === 'ataqueFallido' && ev.motivo === 'confundido')).toBe(true);
    expect(cruz.jugadorActual).toBe(1);

    const cara = aplicarAccion(confundido(semillaPara(CARA)), { tipo: 'atacar', jugador: 0, ataque: 0 });
    expect(cara.jugadores[1].activo?.dano).toBe(20);
  });

  it('puede retirarse, y retirarse quita los estados', () => {
    const e = confundido(1);
    e.jugadores[0].activo!.estados.veneno = 10;
    const tras = aplicarAccion(e, { tipo: 'retirar', jugador: 0, nuevoActivo: 'j0-02' });
    expect(tras.jugadores[0].banca[0]?.estados).toEqual({ veneno: null, quemado: false, rotacion: null });
  });
});

describe('Combinaciones', () => {
  it('Dormido, Paralizado y Confundido se sustituyen; Envenenado y Quemado se acumulan', () => {
    // Sing de Clefairy (Dormido) sobre un Pokémon Paralizado y Envenenado.
    const e = estadoDePrueba({
      semilla: semillaPara(CARA),
      jugadores: [
        { activo: { id: ID.clefairy, energias: ['Agua'] } },
        { activo: { id: ID.hitmonchan, estados: { rotacion: 'paralizado', veneno: 10, quemado: true } } },
      ],
    });
    const tras = aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 0 });
    const estados = activo1(tras).estados;
    expect(estados.veneno).toBe(10);
    expect(estados.rotacion === 'dormido' || estados.rotacion === null).toBe(true);
    expect(tras.registro).toContainEqual({ tipo: 'estado', carta: 'j1-01', estado: 'dormido' });
  });

  it('la revisión solo afecta a los Activos', () => {
    const e = estadoDePrueba({
      jugadores: [{ activo: ID.machop, banca: [{ id: ID.rattata, estados: { veneno: 10 } }] }, { activo: ID.machop }],
    });
    expect(pasar(e).jugadores[0].banca[0]?.dano).toBe(0);
  });
});
