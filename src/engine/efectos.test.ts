// Bloques de efectos de ataque, probados con cartas reales de base1.
import { describe, expect, it } from 'vitest';
import { aplicarAccion } from './duelo';
import { accionesLegales } from './legales';
import { CARA, CRUZ, estadoDePrueba, semillaPara, tipos, type JugadorDePrueba } from './pruebas/ayudas';
import type { EstadoDuelo } from './tipos';

/** Defensor neutro: Dragonair, PS 80, sin Debilidad. */
const NEUTRO = 'base1-18';

const duelo = (j0: JugadorDePrueba, j1: JugadorDePrueba, semilla = 1): EstadoDuelo =>
  estadoDePrueba({ jugadores: [j0, j1], semilla });
const atacar = (e: EstadoDuelo, ataque: number, jugador: 0 | 1 = 0) => aplicarAccion(e, { tipo: 'atacar', jugador, ataque });
const danoDefensor = (e: EstadoDuelo) => e.jugadores[1].activo?.dano;

describe('Monedas y estados', () => {
  it('moneda → estado: Psyshock de Abra paraliza con cara', () => {
    const abra = { id: 'base1-43', energias: ['Psíquico' as const] };
    const cara = atacar(duelo({ activo: abra }, { activo: NEUTRO }, semillaPara(CARA)), 0);
    expect(danoDefensor(cara)).toBe(10);
    expect(cara.jugadores[1].activo?.estados.rotacion).toBe('paralizado');
    const cruz = atacar(duelo({ activo: abra }, { activo: NEUTRO }, semillaPara(CRUZ)), 0);
    expect(cruz.jugadores[1].activo?.estados.rotacion).toBeNull();
  });

  it('moneda con dos ramas: Foul Gas de Koffing envenena con cara y confunde con cruz', () => {
    const koffing = { id: 'base1-51', energias: ['Planta' as const, 'Planta' as const] };
    const cara = atacar(duelo({ activo: koffing }, { activo: NEUTRO }, semillaPara(CARA)), 0);
    expect(cara.jugadores[1].activo?.estados).toMatchObject({ veneno: 10, rotacion: null });
    const cruz = atacar(duelo({ activo: koffing }, { activo: NEUTRO }, semillaPara(CRUZ)), 0);
    expect(cruz.jugadores[1].activo?.estados).toMatchObject({ veneno: null, rotacion: 'confundido' });
  });

  it('Toxic de Nidoking envenena con 20 de daño por revisión', () => {
    const e = atacar(
      duelo({ activo: { id: 'base1-11', energias: ['Planta', 'Planta', 'Planta'] } }, { activo: NEUTRO }),
      1,
    );
    // 20 del ataque + 20 de veneno en la revisión.
    expect(danoDefensor(e)).toBe(40);
    expect(e.jugadores[1].activo?.estados.veneno).toBe(20);
  });
});

describe('Daño variable', () => {
  it('por caras: Fury Attack de Doduo hace 10 × caras', () => {
    const doduo = { id: 'base1-48', energias: ['Agua' as const] };
    expect(danoDefensor(atacar(duelo({ activo: doduo }, { activo: NEUTRO }, semillaPara(CARA, CARA)), 0))).toBe(20);
    expect(danoDefensor(atacar(duelo({ activo: doduo }, { activo: NEUTRO }, semillaPara(CARA, CRUZ)), 0))).toBe(10);
    const nada = atacar(duelo({ activo: doduo }, { activo: NEUTRO }, semillaPara(CRUZ, CRUZ)), 0);
    expect(danoDefensor(nada)).toBe(0);
    expect(nada.registro.some((ev) => ev.tipo === 'dano')).toBe(false);
  });

  it('+10 por Energía extra del tipo, con máximo: Water Gun de Poliwag', () => {
    const poliwag = (energias: ('Agua' | 'Fuego')[]) => ({ activo: { id: 'base1-59', energias } });
    expect(danoDefensor(atacar(duelo(poliwag(['Agua']), { activo: NEUTRO }), 0))).toBe(10);
    expect(danoDefensor(atacar(duelo(poliwag(['Agua', 'Agua', 'Fuego']), { activo: NEUTRO }), 0))).toBe(20);
    expect(danoDefensor(atacar(duelo(poliwag(['Agua', 'Agua', 'Agua', 'Agua']), { activo: NEUTRO }), 0))).toBe(30);
  });

  it('+10 por Energía del defensor, y después la Debilidad: Psychic de Mewtwo contra Machop', () => {
    const e = duelo(
      { activo: { id: 'base1-10', energias: ['Psíquico', 'Psíquico'] } },
      { activo: { id: 'base1-52', energias: ['Lucha', 'Lucha', 'Lucha'] } },
    );
    // 10 + 3×10 = 40, +20 de Debilidad a Psíquico = 60 ≥ 50 PS: KO.
    const tras = atacar(e, 0);
    expect(tras.registro).toContainEqual({ tipo: 'dano', carta: 'j1-01', dano: 60, debilidad: true, origen: 'ataque' });
  });

  it('+10 por contador del defensor: Meditate de Jynx', () => {
    const e = duelo(
      { activo: { id: 'base1-31', energias: ['Psíquico', 'Psíquico', 'Psíquico'] } },
      { activo: { id: NEUTRO, dano: 20 } },
    );
    expect(danoDefensor(atacar(e, 1))).toBe(20 + 40);
  });

  it('−10 por contador propio: Karate Chop de Machoke', () => {
    const e = duelo(
      { activo: { id: 'base1-34', energias: ['Lucha', 'Lucha', 'Lucha'], dano: 30 } },
      { activo: NEUTRO },
    );
    expect(danoDefensor(atacar(e, 0))).toBe(20);
    const muyHerido = duelo(
      { activo: { id: 'base1-34', energias: ['Lucha', 'Lucha', 'Lucha'], dano: 70 } },
      { activo: NEUTRO },
    );
    expect(danoDefensor(atacar(muyHerido, 0))).toBe(0);
  });

  it('× contadores propios: Flail de Magikarp', () => {
    const e = duelo({ activo: { id: 'base1-35', energias: ['Agua'], dano: 20 } }, { activo: NEUTRO });
    expect(danoDefensor(atacar(e, 1))).toBe(20);
  });

  it('mitad de los PS restantes, redondeada a la decena superior: Super Fang de Raticate', () => {
    const e = duelo(
      { activo: { id: 'base1-40', energias: ['Agua', 'Agua', 'Agua'] } },
      { activo: { id: NEUTRO, dano: 10 } },
    );
    // Quedan 70 PS → 35 → 40.
    expect(danoDefensor(atacar(e, 1))).toBe(10 + 40);
  });

  it('sumar daño con cara y daño a sí mismo con cruz: Thunderpunch de Electabuzz', () => {
    const electabuzz = { id: 'base1-20', energias: ['Rayo' as const, 'Rayo' as const] };
    const cara = atacar(duelo({ activo: electabuzz }, { activo: NEUTRO }, semillaPara(CARA)), 1);
    expect(danoDefensor(cara)).toBe(40);
    expect(cara.jugadores[0].activo?.dano).toBe(0);
    const cruz = atacar(duelo({ activo: electabuzz }, { activo: NEUTRO }, semillaPara(CRUZ)), 1);
    expect(danoDefensor(cruz)).toBe(30);
    expect(cruz.jugadores[0].activo?.dano).toBe(10);
  });

  it('anular con cruz: Horn Hazard de Nidoran ♂', () => {
    const nidoran = { id: 'base1-55', energias: ['Planta' as const] };
    expect(danoDefensor(atacar(duelo({ activo: nidoran }, { activo: NEUTRO }, semillaPara(CARA)), 0))).toBe(30);
    const cruz = atacar(duelo({ activo: nidoran }, { activo: NEUTRO }, semillaPara(CRUZ)), 0);
    expect(danoDefensor(cruz)).toBe(0);
    expect(cruz.registro.some((ev) => ev.tipo === 'ataqueAnulado')).toBe(true);
    expect(cruz.jugadorActual).toBe(1);
  });
});

describe('Energía', () => {
  it('descarta Energía propia del tipo pedido como coste: Ember de Charmander', () => {
    const e = duelo({ activo: { id: 'base1-46', energias: ['Fuego', 'Agua', 'Fuego'] } }, { activo: NEUTRO });
    const tras = atacar(e, 1);
    // Las dos Energías Fuego son equivalentes: no hace falta elegir.
    expect(tras.fase).toBe('turno');
    expect(tipos(tras.jugadores[0].activo)).toEqual(['Agua', 'Fuego']);
    expect(danoDefensor(tras)).toBe(30);
  });

  it('descarta todas las Energías: Thunderbolt de Zapdos', () => {
    const e = duelo({ activo: { id: 'base1-16', energias: ['Rayo', 'Rayo', 'Rayo', 'Rayo'] } }, { activo: 'base1-16' });
    const tras = atacar(e, 1);
    expect(tras.jugadores[0].activo?.energias).toEqual([]);
    expect(tras.registro).toContainEqual({ tipo: 'dano', carta: 'j1-01', dano: 100, debilidad: false, origen: 'ataque' });
  });

  it('descarta Energía del defensor: Hyper Beam de Dragonair', () => {
    const e = duelo(
      { activo: { id: 'base1-18', energias: ['Agua', 'Agua', 'Agua', 'Agua'] } },
      { activo: { id: NEUTRO, energias: ['Lucha', 'Agua'] } },
    );
    // El atacante elige cuál de las dos Energías del defensor se descarta.
    const pendiente = atacar(e, 1);
    expect(pendiente.fase).toBe('decision');
    expect(pendiente.decision).toMatchObject({ jugador: 0, validas: [['j1-01/e0'], ['j1-01/e1']] });
    expect(accionesLegales(pendiente)).toEqual([
      { tipo: 'decidir', jugador: 0, eleccion: ['j1-01/e0'] },
      { tipo: 'decidir', jugador: 0, eleccion: ['j1-01/e1'] },
    ]);
    const tras = aplicarAccion(pendiente, { tipo: 'decidir', jugador: 0, eleccion: ['j1-01/e1'] });
    expect(tipos(tras.jugadores[1].activo)).toEqual(['Lucha']);
    expect(tras.jugadorActual).toBe(1);
  });
});

describe('Daño a la Banca y a sí mismo', () => {
  it('Earthquake de Dugtrio daña la Banca propia', () => {
    const e = duelo(
      { activo: { id: 'base1-19', energias: ['Lucha', 'Lucha', 'Lucha', 'Lucha'] }, banca: ['base1-52', 'base1-61'] },
      { activo: NEUTRO, banca: ['base1-52'] },
    );
    const tras = atacar(e, 1);
    expect(tras.jugadores[0].banca.map((p) => p.dano)).toEqual([10, 10]);
    expect(tras.jugadores[1].banca[0]?.dano).toBe(0);
    expect(danoDefensor(tras)).toBe(70);
  });

  it('Selfdestruct de Magnemite: Banca de los dos sin Debilidad, 40 a sí mismo y KO propio', () => {
    const e = duelo(
      { activo: { id: 'base1-53', energias: ['Rayo', 'Rayo'] }, banca: ['base1-63'] },
      { activo: NEUTRO, banca: ['base1-63'] },
    );
    const tras = atacar(e, 1);
    // Squirtle tiene Debilidad a Rayo, pero en la Banca no se aplica.
    expect(tras.jugadores[0].banca[0]?.dano).toBe(10);
    expect(tras.jugadores[1].banca[0]?.dano).toBe(10);
    expect(danoDefensor(tras)).toBe(40);
    // Magnemite (40 PS) queda fuera de combate: el rival gana 1 punto y el atacante sustituye.
    expect(tras.jugadores[1].puntos).toBe(1);
    expect(tras.fase).toBe('sustituirActivo');
    expect(tras.pendientesSustituir).toEqual([0]);
  });

  it('KO en la Banca: da punto y no obliga a sustituir', () => {
    const e = duelo(
      { activo: { id: 'base1-19', energias: ['Lucha', 'Lucha', 'Lucha', 'Lucha'] }, banca: [{ id: 'base1-61', dano: 20 }] },
      { activo: NEUTRO },
    );
    const tras = atacar(e, 1);
    expect(tras.jugadores[0].banca).toEqual([]);
    expect(tras.jugadores[0].descarte).toEqual(['j0-02']);
    expect(tras.jugadores[1].puntos).toBe(1);
    expect(tras.fase).toBe('turno');
    expect(tras.jugadorActual).toBe(1);
  });

  it('KO de los dos Activos a la vez: los dos sustituyen, primero el rival', () => {
    const e = duelo(
      { activo: { id: 'base1-53', energias: ['Rayo', 'Rayo'] }, banca: ['base1-52'] },
      { activo: 'base1-61', banca: ['base1-52'] },
    );
    const tras = atacar(e, 1);
    expect(tras.pendientesSustituir).toEqual([1, 0]);
    expect(accionesLegales(tras)).toEqual([
      { tipo: 'elegirActivo', jugador: 1, carta: 'j1-02' },
      { tipo: 'elegirActivo', jugador: 0, carta: 'j0-02' },
    ]);
    const a = aplicarAccion(tras, { tipo: 'elegirActivo', jugador: 1, carta: 'j1-02' });
    expect(a.fase).toBe('sustituirActivo');
    const b = aplicarAccion(a, { tipo: 'elegirActivo', jugador: 0, carta: 'j0-02' });
    expect(b.fase).toBe('turno');
    expect(b.jugadorActual).toBe(1);
  });

  it('victoria simultánea por quedarse los dos sin Pokémon: empate', () => {
    const e = duelo({ activo: { id: 'base1-53', energias: ['Rayo', 'Rayo'] } }, { activo: 'base1-61' });
    expect(atacar(e, 1).resultado).toEqual({ tipo: 'empate', motivo: 'victoriaSimultanea' });
  });

  it('victoria simultánea por llegar los dos a 3 puntos: empate', () => {
    const e = duelo(
      { activo: { id: 'base1-53', energias: ['Rayo', 'Rayo'] }, banca: ['base1-52'], puntos: 2 },
      { activo: 'base1-61', banca: ['base1-52'], puntos: 2 },
    );
    expect(atacar(e, 1).resultado).toEqual({ tipo: 'empate', motivo: 'victoriaSimultanea' });
  });
});

describe('Curar', () => {
  it('Recover de Kadabra descarta 1 Energía Psíquica y quita todo el daño', () => {
    const e = duelo({ activo: { id: 'base1-32', energias: ['Psíquico', 'Psíquico', 'Agua'], dano: 40 } }, { activo: NEUTRO });
    const tras = atacar(e, 0);
    expect(tras.jugadores[0].activo?.dano).toBe(0);
    expect(tipos(tras.jugadores[0].activo)).toEqual(['Psíquico', 'Agua']);
    expect(danoDefensor(tras)).toBe(0);
  });

  it('Leech Seed de Bulbasaur cura 10 solo si hizo daño', () => {
    const bulbasaur = { id: 'base1-44', energias: ['Planta' as const, 'Planta' as const], dano: 20 };
    expect(atacar(duelo({ activo: bulbasaur }, { activo: NEUTRO }), 0).jugadores[0].activo?.dano).toBe(10);

    const protegido = duelo({ activo: bulbasaur }, { activo: NEUTRO });
    protegido.jugadores[1].activo!.efectos.proteccion = { tipo: 'dano', turno: 3 };
    expect(atacar(protegido, 0).jugadores[0].activo?.dano).toBe(20);
  });
});

describe('Efectos hasta el siguiente turno del rival', () => {
  it('Withdraw de Squirtle con cara protege del daño durante el siguiente turno del rival', () => {
    const squirtle = { id: 'base1-63', energias: ['Agua' as const, 'Agua' as const] };
    const tras = atacar(duelo({ activo: squirtle }, { activo: NEUTRO }, semillaPara(CARA)), 1);
    expect(tras.jugadores[0].activo?.efectos.proteccion).toEqual({ tipo: 'dano', turno: 4 });
    const cruz = atacar(duelo({ activo: squirtle }, { activo: NEUTRO }, semillaPara(CRUZ)), 1);
    expect(cruz.jugadores[0].activo?.efectos.proteccion).toBeNull();
  });

  it('protección de daño: evita el daño pero no los estados', () => {
    const e = estadoDePrueba({
      turno: 4,
      jugadorActual: 1,
      semilla: semillaPara(CARA),
      jugadores: [{ activo: NEUTRO }, { activo: { id: 'base1-43', energias: ['Psíquico'] } }],
    });
    e.jugadores[0].activo!.efectos.proteccion = { tipo: 'dano', turno: 4 };
    const tras = atacar(e, 0, 1);
    expect(tras.jugadores[0].activo?.dano).toBe(0);
    expect(tras.jugadores[0].activo?.estados.rotacion).toBe('paralizado');
    expect(tras.registro).toContainEqual({ tipo: 'danoEvitado', carta: 'j0-01', dano: 10 });
  });

  it('protección total (Agility, Barrier): evita daño y efectos', () => {
    const e = estadoDePrueba({
      turno: 4,
      jugadorActual: 1,
      semilla: semillaPara(CARA),
      jugadores: [{ activo: NEUTRO }, { activo: { id: 'base1-43', energias: ['Psíquico'] } }],
    });
    e.jugadores[0].activo!.efectos.proteccion = { tipo: 'todo', turno: 4 };
    const tras = atacar(e, 0, 1);
    expect(tras.jugadores[0].activo?.dano).toBe(0);
    expect(tras.jugadores[0].activo?.estados.rotacion).toBeNull();
  });

  it('Harden de Onix evita daños de 30 o menos, no los mayores', () => {
    const onix = atacar(duelo({ activo: { id: 'base1-56', energias: ['Lucha', 'Lucha'] } }, { activo: NEUTRO }), 1);
    expect(onix.jugadores[0].activo?.efectos.proteccion).toEqual({ tipo: 'danoHasta30', turno: 4 });

    const contra = (energias: ('Lucha')[], ataque: number) => {
      const e = estadoDePrueba({
        turno: 4,
        jugadorActual: 1,
        jugadores: [{ activo: 'base1-56' }, { activo: { id: 'base1-7', energias } }],
      });
      e.jugadores[0].activo!.efectos.proteccion = { tipo: 'danoHasta30', turno: 4 };
      return atacar(e, ataque, 1).jugadores[0].activo?.dano;
    };
    expect(contra(['Lucha'], 0)).toBe(0); // Jab: 20
    expect(contra(['Lucha', 'Lucha', 'Lucha'], 1)).toBe(40); // Special Punch: 40
  });

  it('la protección caduca al terminar el siguiente turno del rival', () => {
    const e = estadoDePrueba({
      turno: 6,
      jugadorActual: 1,
      jugadores: [{ activo: NEUTRO }, { activo: { id: 'base1-7', energias: ['Lucha'] } }],
    });
    e.jugadores[0].activo!.efectos.proteccion = { tipo: 'dano', turno: 4 };
    expect(atacar(e, 0, 1).jugadores[0].activo?.dano).toBe(20);
  });

  it('Sand-attack de Sandshrew: si el defensor ataca en su siguiente turno, con cruz no hace nada', () => {
    const tras = atacar(duelo({ activo: { id: 'base1-62', energias: ['Lucha'] } }, { activo: NEUTRO }), 0);
    expect(tras.jugadores[1].activo?.efectos.monedaAlAtacar).toEqual({ turno: 4 });

    const ataca = (semilla: number) => {
      const e = estadoDePrueba({
        turno: 4,
        jugadorActual: 1,
        semilla,
        jugadores: [{ activo: NEUTRO }, { activo: { id: 'base1-7', energias: ['Lucha'] } }],
      });
      e.jugadores[1].activo!.efectos.monedaAlAtacar = { turno: 4 };
      return atacar(e, 0, 1);
    };
    const cruz = ataca(semillaPara(CRUZ));
    expect(cruz.jugadores[0].activo?.dano).toBe(0);
    expect(cruz.registro.some((ev) => ev.tipo === 'ataqueFallido' && ev.motivo === 'monedaAlAtacar')).toBe(true);
    expect(cruz.jugadorActual).toBe(0);
    expect(ataca(semillaPara(CARA)).jugadores[0].activo?.dano).toBe(20);
  });
});

describe('Requisitos', () => {
  it('Dream Eater de Haunter solo si el defensor está Dormido', () => {
    const haunter = { id: 'base1-29', energias: ['Psíquico' as const, 'Psíquico' as const] };
    const despierto = duelo({ activo: haunter }, { activo: NEUTRO });
    expect(() => atacar(despierto, 1)).toThrow(/Dormido/);
    expect(accionesLegales(despierto).filter((a) => a.tipo === 'atacar')).toEqual([{ tipo: 'atacar', jugador: 0, ataque: 0 }]);

    const dormido = duelo({ activo: haunter }, { activo: { id: NEUTRO, estados: { rotacion: 'dormido' } } });
    expect(danoDefensor(atacar(dormido, 1))).toBe(50);
  });

  it('Hypnosis de Haunter duerme sin moneda y no hace daño', () => {
    const tras = atacar(duelo({ activo: { id: 'base1-29', energias: ['Psíquico'] } }, { activo: NEUTRO }), 0);
    expect(tras.registro.find((ev) => ev.tipo === 'estado')).toEqual({ tipo: 'estado', carta: 'j1-01', estado: 'dormido' });
    expect(danoDefensor(tras)).toBe(0);
  });
});
