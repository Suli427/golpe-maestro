import { describe, expect, it } from 'vitest';
import { avanzar, crearRun, elegirBotin, guardarMazo, type EstadoRun, type RegistroDuelo } from '../run';
import { RUN_A } from '../story/runs';
import {
  MEJORAS,
  PROGRESO_VACIO,
  aplicarFinDeRun,
  cartasParaBolsillo,
  comprarMejora,
  mazosDisponibles,
  medallasDe,
  opcionesDeRun,
  reputacionDe,
  sanearProgreso,
  type IdMejora,
  type Progreso,
} from './progreso';

const def = RUN_A;
const NOMBRE = 'Ladrona';

/** Run terminada con los duelos dados (rival, objetivos normales y secretos cumplidos). */
function terminada(resultado: 'exito' | 'fracaso', duelos: [string, number, number][], botin: string[] = []): EstadoRun {
  const run = crearRun(def, 1, NOMBRE);
  const registros: RegistroDuelo[] = duelos.map(([rival, cumplidos, cumplidosSecretos]) => ({ rival, cumplidos, cumplidosSecretos, derrotas: 0 }));
  return { ...run, duelos: registros, botin, resultado };
}

const conMejoras = (...mejoras: IdMejora[]): Progreso => ({ ...PROGRESO_VACIO, mejoras });

describe('Reputación', () => {
  it('éxito: 10 por duelo, 5 por objetivo, 10 por secreto y 20 por completar', () => {
    const run = terminada('exito', [
      ['recluta', 2, 1],
      ['comandante', 1, 0],
      ['giovanni', 2, 1],
    ]);
    expect(reputacionDe(run, def)).toEqual({ duelos: 30, objetivos: 25, secretos: 20, completar: 20, total: 95 });
  });

  it('todo cumplido: 30 + 30 + 30 + 20 = 110', () => {
    const run = terminada('exito', [
      ['recluta', 2, 1],
      ['comandante', 2, 1],
      ['giovanni', 2, 1],
    ]);
    expect(reputacionDe(run, def).total).toBe(110);
  });

  it('fracaso: solo cuentan los duelos ganados', () => {
    const run = terminada('fracaso', [
      ['recluta', 2, 1],
      ['comandante', 1, 1],
    ]);
    expect(reputacionDe(run, def)).toEqual({ duelos: 20, objetivos: 0, secretos: 0, completar: 0, total: 20 });
    expect(reputacionDe(terminada('fracaso', []), def).total).toBe(0);
  });
});

describe('Medallas', () => {
  it('completada, todos los objetivos y todos los secretos', () => {
    const todo = terminada('exito', [
      ['recluta', 2, 1],
      ['comandante', 2, 1],
      ['giovanni', 2, 1],
    ]);
    expect(medallasDe(todo, def)).toEqual({ completada: true, objetivos: true, secretos: true });
    const parcial = terminada('exito', [
      ['recluta', 2, 0],
      ['comandante', 2, 1],
      ['giovanni', 1, 1],
    ]);
    expect(medallasDe(parcial, def)).toEqual({ completada: true, objetivos: false, secretos: false });
  });

  it('una run fracasada no da medallas', () => {
    const run = terminada('fracaso', [
      ['recluta', 2, 1],
      ['comandante', 2, 1],
    ]);
    expect(medallasDe(run, def)).toEqual({ completada: false, objetivos: false, secretos: false });
  });

  it('se guardan las mejores: una run peor no quita las conseguidas', () => {
    const todo = terminada('exito', [
      ['recluta', 2, 1],
      ['comandante', 2, 1],
      ['giovanni', 2, 1],
    ]);
    const primero = aplicarFinDeRun(PROGRESO_VACIO, todo, def).progreso;
    const despues = aplicarFinDeRun(primero, terminada('exito', [['recluta', 0, 0], ['comandante', 0, 0], ['giovanni', 0, 0]]), def).progreso;
    expect(despues.medallas[def.id]).toEqual({ completada: true, objetivos: true, secretos: true });
  });
});

describe('Fin de run en el progreso', () => {
  it('suma reputación, la carta estrella, la colección y la run completada', () => {
    const run = terminada('exito', [['recluta', 0, 0], ['comandante', 0, 0], ['giovanni', 0, 0]], ['base5-36', 'base5-4', 'base5-36']);
    const { progreso, reputacion } = aplicarFinDeRun({ ...PROGRESO_VACIO, reputacion: 7 }, run, def);
    expect(reputacion.total).toBe(50);
    expect(progreso.reputacion).toBe(57);
    expect(progreso.estrellas).toEqual(['base5-4']);
    expect(progreso.coleccion).toEqual(['base5-36', 'base5-4']);
    expect(progreso.runsCompletadas).toEqual([def.id]);
    expect(progreso.ultimaRun).toEqual({ run: def.id, resultado: 'exito', objetivos: 0, totalObjetivos: 6, secretos: 0, totalSecretos: 3 });
  });

  it('una run fracasada no se marca como completada ni da estrella', () => {
    const run = terminada('fracaso', [['recluta', 1, 1]], ['base5-36']);
    const { progreso } = aplicarFinDeRun(PROGRESO_VACIO, run, def);
    expect(progreso.reputacion).toBe(10);
    expect(progreso.runsCompletadas).toEqual([]);
    expect(progreso.estrellas).toEqual([]);
    expect(progreso.coleccion).toEqual(['base5-36']);
    expect(progreso.ultimaRun).toMatchObject({ resultado: 'fracaso', objetivos: 1, secretos: 1 });
  });

  it('rechaza una run sin terminar', () => {
    expect(() => aplicarFinDeRun(PROGRESO_VACIO, crearRun(def, 1, NOMBRE), def)).toThrow('La run no ha terminado.');
  });
});

describe('Mejoras', () => {
  it('cuestan 50, 60, 80 y 120', () => {
    expect(MEJORAS.map((m) => [m.id, m.coste])).toEqual([
      ['contactos', 50],
      ['ojo-experto', 60],
      ['plan-b', 80],
      ['bolsillo-secreto', 120],
    ]);
  });

  it('se compran con reputación, una sola vez', () => {
    const rico: Progreso = { ...PROGRESO_VACIO, reputacion: 100 };
    const compra = comprarMejora(rico, 'ojo-experto');
    expect(compra.error).toBeNull();
    expect(compra.progreso.reputacion).toBe(40);
    expect(compra.progreso.mejoras).toEqual(['ojo-experto']);
    const repetida = comprarMejora({ ...compra.progreso, reputacion: 500 }, 'ojo-experto');
    expect(repetida.error).toMatch(/Ya tienes/);
    expect(repetida.progreso.reputacion).toBe(500);
  });

  it('sin reputación suficiente no se compra', () => {
    const pobre: Progreso = { ...PROGRESO_VACIO, reputacion: 79 };
    const compra = comprarMejora(pobre, 'plan-b');
    expect(compra.error).toBe('Te faltan 1 de reputación.');
    expect(compra.progreso).toBe(pobre);
  });

  it('sin mejoras: mazo de siempre, 3 cartas de botín, 2 reintentos y sin bolsillo', () => {
    const progreso: Progreso = { ...PROGRESO_VACIO, coleccion: ['base5-4'] };
    expect(opcionesDeRun(progreso, def, { mazoInicial: 'inicialLucha', bolsillo: 'base5-4' })).toEqual({
      mazoInicial: 'inicial',
      opcionesBotin: 3,
      reintentos: 2,
      bolsillo: null,
    });
    expect(mazosDisponibles(progreso, def)).toEqual(['inicial']);
    expect(cartasParaBolsillo(progreso, def)).toEqual([]);
  });

  it('Contactos: se puede elegir el mazo inicial de Lucha', () => {
    const progreso = conMejoras('contactos');
    expect(mazosDisponibles(progreso, def)).toEqual(['inicial', 'inicialLucha']);
    const opciones = opcionesDeRun(progreso, def, { mazoInicial: 'inicialLucha' });
    const run = crearRun(def, 1, NOMBRE, opciones);
    expect(run.mazoInicial).toBe('inicialLucha');
    expect(run.tiposEnergia).toEqual(['Lucha']);
    expect(run.mazo).toHaveLength(20);
    expect(run.mazo).toContain('base1-52'); // Machop
    // Un mazo que no existe se ignora.
    expect(opcionesDeRun(progreso, def, { mazoInicial: 'inventado' }).mazoInicial).toBe('inicial');
  });

  it('Ojo de experto: el botín ofrece 4 cartas', () => {
    const opciones = opcionesDeRun(conMejoras('ojo-experto'), def);
    expect(opciones.opcionesBotin).toBe(4);
    let run = crearRun(def, 3, NOMBRE, opciones);
    expect(run.opcionesBotin).toBe(4);
    // Primer botín: tras ganar a Toni.
    run = { ...run, escena: def.escenas.findIndex((e) => e.tipo === 'duelo'), decision: 'ganarte-puesto' };
    run = { ...run, duelos: [{ rival: 'recluta', cumplidos: 0, cumplidosSecretos: 0, derrotas: 0 }] };
    const indiceBotin = def.escenas.findIndex((e) => e.tipo === 'botin');
    const conBotin = avanzarA(run, indiceBotin);
    expect(conBotin.botinEnCurso?.opciones).toHaveLength(4);
    expect(new Set(conBotin.botinEnCurso?.opciones).size).toBe(4);
    const tras = elegirBotin(conBotin, def, conBotin.botinEnCurso!.opciones[0]!);
    expect(tras.botinEnCurso?.opciones).toHaveLength(4);
  });

  it('Plan B: 3 reintentos', () => {
    const run = crearRun(def, 1, NOMBRE, opcionesDeRun(conMejoras('plan-b'), def));
    expect(run.reintentos).toBe(3);
    expect(run.reintentosIniciales).toBe(3);
  });

  it('Bolsillo secreto: una carta de tu colección de la época entra en la colección de la run', () => {
    const progreso: Progreso = { ...conMejoras('bolsillo-secreto'), coleccion: ['base5-36', 'base5-56'] };
    expect(cartasParaBolsillo(progreso, def)).toEqual(['base5-36', 'base5-56']);
    const run = crearRun(def, 1, NOMBRE, opcionesDeRun(progreso, def, { bolsillo: 'base5-36' }));
    expect(run.bolsillo).toBe('base5-36');
    expect(run.coleccion).toContain('base5-36');
    expect(run.coleccion).toHaveLength(21);
    expect(run.mazo).not.toContain('base5-36');
    // Una carta que no está en tu colección se ignora.
    expect(opcionesDeRun(progreso, def, { bolsillo: 'base1-4' }).bolsillo).toBeNull();
    // crearRun rechaza cartas de otra época.
    expect(() => crearRun(def, 1, NOMBRE, { bolsillo: 'no-existe' })).toThrow(/época/);
  });

  it('Bolsillo secreto: las cartas estrella de los jefes no se pueden llevar', () => {
    // Dark Charizard (base5-4) es la carta estrella de Giovanni.
    const progreso: Progreso = { ...conMejoras('bolsillo-secreto'), coleccion: ['base5-4', 'base5-36'] };
    expect(cartasParaBolsillo(progreso, def)).toEqual(['base5-36']);
    expect(opcionesDeRun(progreso, def, { bolsillo: 'base5-4' }).bolsillo).toBeNull();
    expect(() => crearRun(def, 1, NOMBRE, { bolsillo: 'base5-4' })).toThrow(/carta estrella/);
    // Solo con cartas estrella en la colección, no hay nada que elegir.
    expect(cartasParaBolsillo({ ...progreso, coleccion: ['base5-4'] }, def)).toEqual([]);
  });

  it('la carta del bolsillo se puede poner en el mazo con el editor', () => {
    const progreso: Progreso = { ...conMejoras('bolsillo-secreto'), coleccion: ['base5-36'] };
    let run = crearRun(def, 1, NOMBRE, opcionesDeRun(progreso, def, { bolsillo: 'base5-36' }));
    run = avanzarA(run, def.escenas.findIndex((e) => e.tipo === 'mazo'));
    const mazo = [...run.mazo.slice(1), 'base5-36'];
    const guardado = guardarMazo(run, def, mazo, run.tiposEnergia);
    expect(guardado.errores).toEqual([]);
  });
});

describe('Datos guardados', () => {
  const robables = new Set(['base5-4', 'base5-36']);
  const estrellas = new Set(['base5-4']);
  const runs = new Set([def.id]);
  const sanear = (datos: unknown) => sanearProgreso(datos, robables, estrellas, runs);

  it('conserva lo válido y descarta lo demás', () => {
    expect(
      sanear({
        reputacion: 42.7,
        mejoras: ['plan-b', 'inventada', 'plan-b', 3],
        coleccion: ['base5-4', 'base1-1', null, 'base5-4'],
        estrellas: ['base5-4', 'base5-36'],
        medallas: { [def.id]: { completada: true, objetivos: 'sí' }, otra: { completada: true } },
        runsCompletadas: [def.id, 'otra'],
      }),
    ).toEqual({
      reputacion: 42,
      mejoras: ['plan-b'],
      coleccion: ['base5-4'],
      estrellas: ['base5-4'],
      medallas: { [def.id]: { completada: true, objetivos: false, secretos: false } },
      runsCompletadas: [def.id],
      ultimaRun: null,
      tutorialVisto: false,
    });
  });

  it('el tutorial: solo cuenta como visto con true', () => {
    expect(sanear({ tutorialVisto: true }).tutorialVisto).toBe(true);
    expect(sanear({ tutorialVisto: 'sí' }).tutorialVisto).toBe(false);
    expect(sanear({}).tutorialVisto).toBe(false);
  });

  it('la última run: se conserva si es válida y se descarta si no', () => {
    const ultima = { run: def.id, resultado: 'exito', objetivos: 5, totalObjetivos: 6, secretos: 2, totalSecretos: 3 };
    expect(sanear({ ultimaRun: ultima }).ultimaRun).toEqual(ultima);
    expect(sanear({ ultimaRun: { ...ultima, run: 'otra' } }).ultimaRun).toBeNull();
    expect(sanear({ ultimaRun: { ...ultima, resultado: 'empate' } }).ultimaRun).toBeNull();
    expect(sanear({ ultimaRun: { ...ultima, objetivos: 7 } }).ultimaRun).toBeNull();
    expect(sanear({ ultimaRun: { ...ultima, secretos: -1 } }).ultimaRun).toBeNull();
    expect(sanear({ ultimaRun: 'exito' }).ultimaRun).toBeNull();
  });

  it('con datos que no son un objeto, o con números raros, empieza de cero', () => {
    expect(sanear(null)).toEqual(PROGRESO_VACIO);
    expect(sanear('texto')).toEqual(PROGRESO_VACIO);
    expect(sanear({ reputacion: -5 }).reputacion).toBe(0);
    expect(sanear({ reputacion: Number.NaN }).reputacion).toBe(0);
    expect(sanear({ reputacion: '100' }).reputacion).toBe(0);
  });
});

/**
 * Lleva la run a la escena `indice`. Si es un botín, entra desde la escena anterior (el
 * diálogo de victoria) con `avanzar`, que es lo que prepara las opciones.
 */
function avanzarA(run: EstadoRun, indice: number): EstadoRun {
  if (def.escenas[indice]?.tipo !== 'botin') return { ...run, escena: indice };
  return avanzar({ ...run, escena: indice - 1 }, def);
}
