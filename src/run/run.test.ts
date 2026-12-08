import { describe, expect, it } from 'vitest';
import { crearIA } from '../ai';
import { crearDuelo, eventosVisibles, jugarPartida, type Participante, type Resultado } from '../engine';
import { cartaPorId } from '../story/mazos';
import { RUN_A } from '../story/runs';
import { SEGUIMIENTO_INICIAL, contarCumplidos, evaluarObjetivos, seguirEventos } from './objetivos';
import {
  JUGADOR_RUN,
  avanzar,
  cartaUtil,
  crearRun,
  decidir,
  eleccionesDeBotin,
  elegirBotin,
  escenaActual,
  guardarMazo,
  idsDe,
  prepararDuelo,
  sacarOpciones,
  terminarDuelo,
  validarMazoRun,
} from './run';
import type { EfectoDecision, EstadoRun, Objetivo } from './tipos';

const def = RUN_A;

/** Participante que nunca ataca: siempre pasa (o hace lo primero que pueda si no puede pasar). */
const pasivo: Participante = {
  elegir: (_vista, legales) => legales.find((a) => a.tipo === 'pasar') ?? legales[0]!,
};

/** Juega el duelo de la escena actual y devuelve el resultado y los objetivos cumplidos. */
function jugarDuelo(run: EstadoRun, jugador: Participante): { run: EstadoRun; resultado: Resultado; cumplidos: number } {
  const preparado = prepararDuelo(run, def);
  let seguimiento = SEGUIMIENTO_INICIAL;
  const final = jugarPartida(crearDuelo(preparado.config), [jugador, crearIA()], {
    alAplicar: (paso) => {
      const visibles = eventosVisibles(paso.estado, paso.eventos, JUGADOR_RUN);
      seguimiento = seguirEventos(seguimiento, visibles.eventos, visibles.cartas, JUGADOR_RUN);
    },
  });
  const resultado = final.estado.resultado!;
  const cumplidos = contarCumplidos(evaluarObjetivos(preparado.objetivos, seguimiento, resultado, JUGADOR_RUN));
  return { run: preparado.run, resultado, cumplidos };
}

/** Recorre la run entera con el jugador dado; en el botín elige la primera opción y conserva el mazo. */
function jugarRun(semilla: number, decision: EfectoDecision, jugador: () => Participante): EstadoRun {
  let run = crearRun(def, semilla);
  for (let pasos = 0; !run.resultado; pasos++) {
    if (pasos > 200) throw new Error('La run no termina.');
    const escena = escenaActual(run, def)!;
    switch (escena.tipo) {
      case 'narracion':
      case 'dialogo':
        run = avanzar(run, def);
        break;
      case 'decision':
        run = decidir(run, def, decision);
        break;
      case 'mazo': {
        const guardado = guardarMazo(run, def, run.mazo, run.tiposEnergia);
        expect(guardado.errores).toEqual([]);
        run = guardado.run;
        break;
      }
      case 'duelo': {
        const jugado = jugarDuelo(run, jugador());
        run = terminarDuelo(jugado.run, def, jugado.resultado, jugado.cumplidos);
        break;
      }
      case 'botin':
        while ((run.botinEnCurso?.pendientes ?? 0) > 0) run = elegirBotin(run, def, run.botinEnCurso!.opciones[0]!);
        run = avanzar(run, def);
        break;
    }
  }
  return run;
}

describe('Run A', () => {
  it('sus escenas son coherentes: personajes, mazos y saltos existen', () => {
    const ids = new Set(def.escenas.flatMap((e) => (e.id ? [e.id] : [])));
    for (const escena of def.escenas) {
      if (escena.siguiente) expect(ids).toContain(escena.siguiente);
      if (escena.tipo === 'dialogo') for (const l of escena.lineas) expect(def.personajes).toHaveProperty(l.quien);
      if (escena.tipo === 'duelo') {
        expect(def.mazos).toHaveProperty(escena.rival);
        expect(def.personajes).toHaveProperty(escena.quien);
        if (escena.victoria) expect(ids).toContain(escena.victoria);
        if (escena.derrota) expect(ids).toContain(escena.derrota);
        expect(escena.objetivos.length).toBeGreaterThan(0);
        // Las cartas de los objetivos koCarta están en el mazo rival.
        const nombres = idsDe(def.mazos[escena.rival]!).map((id) => cartaPorId(id).nombre);
        for (const o of escena.objetivos) if (o.tipo === 'koCarta') expect(nombres).toContain(o.nombre);
      }
      if (escena.tipo === 'botin' && escena.estrella) expect(cartaPorId(escena.estrella).nombre).toBe('Dark Charizard');
    }
  });

  it('la IA juega la run completa de principio a fin y la termina con éxito', () => {
    const run = jugarRun(7, 'ganarte-puesto', crearIA);
    expect(run.resultado).toBe('exito');
    expect(run.duelos.map((d) => d.rival)).toEqual(['recluta', 'comandante', 'giovanni']);
    expect(run.botin).toContain('base5-4'); // Dark Charizard, la carta estrella
    // Ganarte el puesto: 2 elecciones base por duelo más los objetivos cumplidos, y la estrella.
    const elecciones = run.duelos.reduce((n, d) => n + 2 + d.cumplidos, 0);
    expect(run.botin).toHaveLength(elecciones + 1);
    expect(run.coleccion).toHaveLength(20 + run.botin.length);
    expect(run.reintentos + run.duelos.reduce((n, d) => n + d.derrotas, 0)).toBe(2);
  });

  it('si se agotan los reintentos, la run fracasa', () => {
    const run = jugarRun(1, 'credenciales', () => pasivo);
    expect(run.resultado).toBe('fracaso');
    expect(run.reintentos).toBe(0);
    expect(run.duelos).toEqual([]);
    expect(run.derrotasDueloActual).toBe(2);
  });

  it('una derrota gasta un reintento, pasa por la escena de derrota y repite el duelo con otra semilla', () => {
    let run = crearRun(def, 3);
    run = avanzar(run, def);
    run = decidir(run, def, 'credenciales');
    run = guardarMazo(run, def, run.mazo, run.tiposEnergia).run;
    run = avanzar(run, def);
    expect(escenaActual(run, def)?.tipo).toBe('duelo');
    const primero = prepararDuelo(run, def);
    const derrota: Resultado = { tipo: 'victoria', ganador: 1, motivo: 'puntos' };
    run = terminarDuelo(primero.run, def, derrota, 0);
    expect(run.reintentos).toBe(1);
    expect(escenaActual(run, def)?.id).toBe('recluta-derrota');
    run = avanzar(run, def);
    const segundo = prepararDuelo(run, def);
    expect(segundo.config.semilla).not.toBe(primero.config.semilla);
    // El empate también cuenta como derrota.
    run = terminarDuelo(segundo.run, def, { tipo: 'empate', motivo: 'limiteTurnos' }, 0);
    expect(run.reintentos).toBe(0);
  });

  it('la decisión de reclutamiento cambia el arranque del duelo', () => {
    const hastaDuelo = (efecto: EfectoDecision) => {
      let run = crearRun(def, 5);
      run = decidir(avanzar(run, def), def, efecto);
      run = avanzar(guardarMazo(run, def, run.mazo, run.tiposEnergia).run, def);
      return crearDuelo(prepararDuelo(run, def).config);
    };
    expect(hastaDuelo('credenciales').jugadores[1].mano).toHaveLength(4);
    expect(hastaDuelo('soborno').jugadores[0].puntos).toBe(1);
    const normal = hastaDuelo('ganarte-puesto');
    expect(normal.jugadores[0].puntos).toBe(0);
    expect(normal.jugadores[1].mano).toHaveLength(5);
  });
});

describe('Botín', () => {
  it('elecciones: 1 más los objetivos cumplidos; Soborno quita una y Ganarte el puesto añade una', () => {
    expect(eleccionesDeBotin('credenciales', 0)).toBe(1);
    expect(eleccionesDeBotin('credenciales', 2)).toBe(3);
    expect(eleccionesDeBotin('soborno', 0)).toBe(0);
    expect(eleccionesDeBotin('soborno', 1)).toBe(1);
    expect(eleccionesDeBotin('ganarte-puesto', 1)).toBe(3);
  });

  it('ofrece 3 cartas distintas del mazo rival y al menos una útil para tu Zona', () => {
    const recluta = idsDe(def.mazos.recluta!);
    for (let semilla = 0; semilla < 200; semilla++) {
      // Con Zona de Agua no sirve ningún Pokémon de la recluta (Planta): tiene que salir un Entrenador.
      const { opciones } = sacarOpciones(semilla, recluta, ['Agua']);
      expect(new Set(opciones).size).toBe(3);
      for (const id of opciones) expect(recluta).toContain(id);
      expect(opciones.some((id) => cartaUtil(cartaPorId(id), ['Agua']))).toBe(true);
    }
  });

  it('cambia una carta si ninguna de las 3 sirve', () => {
    // Mazo de 3 Pokémon de Planta y un Entrenador: con Zona de Fuego solo sirve el Entrenador.
    const mazo = ['base5-56', 'base5-58', 'base5-57', 'base1-91'];
    for (let semilla = 0; semilla < 50; semilla++) {
      expect(sacarOpciones(semilla, mazo, ['Fuego']).opciones).toContain('base1-91');
    }
  });

  it('una carta útil: Entrenador, Energía especial o Pokémon de un tipo de tu Zona', () => {
    expect(cartaUtil(cartaPorId('base1-91'), ['Agua'])).toBe(true); // Bill
    expect(cartaUtil(cartaPorId('base1-96'), ['Agua'])).toBe(true); // Energía Incolora Doble
    expect(cartaUtil(cartaPorId('base5-4'), ['Fuego'])).toBe(true); // Dark Charizard
    expect(cartaUtil(cartaPorId('base5-4'), ['Agua'])).toBe(false);
  });

  it('tras ganar al jefe se añade su carta estrella; con Soborno y sin objetivos no hay más botín', () => {
    const iGiovanni = def.escenas.findIndex((e) => e.id === 'duelo-giovanni');
    const base = crearRun(def, 2);
    const run: EstadoRun = { ...base, escena: iGiovanni, decision: 'soborno' };
    const tras = terminarDuelo(run, def, { tipo: 'victoria', ganador: 0, motivo: 'puntos' }, 0);
    const enBotin = avanzar(tras, def);
    expect(escenaActual(enBotin, def)?.tipo).toBe('botin');
    expect(enBotin.botinEnCurso).toMatchObject({ pendientes: 0, opciones: [], obtenidas: ['base5-4'] });
    expect(enBotin.coleccion).toContain('base5-4');
    expect(() => elegirBotin(enBotin, def, 'base5-5')).toThrow(/como botín/);
  });

  it('cada elección saca 3 cartas nuevas y quita la elegida de las restantes', () => {
    const iRecluta = def.escenas.findIndex((e) => e.id === 'duelo-recluta');
    let run: EstadoRun = { ...crearRun(def, 4), escena: iRecluta, decision: 'ganarte-puesto' };
    run = avanzar(terminarDuelo(run, def, { tipo: 'victoria', ganador: 0, motivo: 'puntos' }, 2), def);
    expect(run.botinEnCurso?.pendientes).toBe(4);
    const restantes = run.botinEnCurso!.restantes.length;
    const elegida = run.botinEnCurso!.opciones[0]!;
    run = elegirBotin(run, def, elegida);
    expect(run.botinEnCurso?.pendientes).toBe(3);
    expect(run.botinEnCurso?.restantes).toHaveLength(restantes - 1);
    expect(run.botin).toEqual([elegida]);
    expect(() => avanzar(run, def)).toThrow(/quedan cartas de botín/);
  });
});

describe('Editor del mazo', () => {
  const inicial = idsDe(def.mazos.inicial!);

  it('acepta el mazo inicial con 1 o 2 tipos', () => {
    expect(validarMazoRun(inicial, inicial, ['Psíquico'])).toEqual([]);
    expect(validarMazoRun(inicial, inicial, ['Psíquico', 'Agua'])).toEqual([]);
  });

  it('rechaza tipos no válidos, cartas que no tienes y mazos ilegales', () => {
    expect(validarMazoRun(inicial, inicial, [])).not.toEqual([]);
    expect(validarMazoRun(inicial, inicial, ['Psíquico', 'Agua', 'Fuego'])).not.toEqual([]);
    expect(validarMazoRun(inicial, inicial, ['Incoloro'])).not.toEqual([]);
    expect(validarMazoRun(inicial, inicial, ['Agua', 'Agua'])).not.toEqual([]);
    const conCharizard = [...inicial.slice(1), 'base5-4'];
    expect(validarMazoRun(inicial, conCharizard, ['Psíquico']).join(' ')).toMatch(/solo tienes 0/);
    expect(validarMazoRun(inicial, inicial.slice(1), ['Psíquico']).join(' ')).toMatch(/20/);
  });

  it('guardarMazo no avanza si hay errores', () => {
    let run = crearRun(def, 1);
    run = decidir(avanzar(run, def), def, 'credenciales');
    const mal = guardarMazo(run, def, run.mazo.slice(1), run.tiposEnergia);
    expect(mal.errores).not.toEqual([]);
    expect(mal.run).toBe(run);
  });
});

describe('Objetivos de atraco', () => {
  const objetivos: Objetivo[] = [
    { tipo: 'ganarAntesDeTurno', turno: 3, texto: '' },
    { tipo: 'koCarta', nombre: 'Dark Gloom', texto: '' },
    { tipo: 'sinPerderPokemon', texto: '' },
  ];
  const victoria: Resultado = { tipo: 'victoria', ganador: 0, motivo: 'puntos' };
  const turno = (jugador: 0 | 1, n: number) => ({ tipo: 'inicioTurno' as const, turno: n, jugador });
  const ko = (jugador: 0 | 1, carta: string) => ({ tipo: 'ko' as const, jugador, carta, puntosPara: (1 - jugador) as 0 | 1, puntos: 1 });

  it('pendientes al empezar; cumplidos al ganar a tiempo, con el KO y sin perder Pokémon', () => {
    let s = seguirEventos(SEGUIMIENTO_INICIAL, [turno(0, 1), turno(1, 2)], {}, 0);
    expect(evaluarObjetivos(objetivos, s, null, 0)).toEqual(['pendiente', 'pendiente', 'pendiente']);
    s = seguirEventos(s, [ko(1, 'x1')], { x1: 'base5-36' }, 0);
    expect(evaluarObjetivos(objetivos, s, null, 0)).toEqual(['pendiente', 'cumplido', 'pendiente']);
    expect(evaluarObjetivos(objetivos, s, victoria, 0)).toEqual(['cumplido', 'cumplido', 'cumplido']);
  });

  it('fallan al llegar al turno límite o al perder un Pokémon, y todos fallan si no ganas', () => {
    let s = seguirEventos(SEGUIMIENTO_INICIAL, [turno(0, 1), turno(1, 2), turno(0, 3), ko(0, 'y')], {}, 0);
    expect(evaluarObjetivos(objetivos, s, null, 0)).toEqual(['pendiente', 'pendiente', 'fallido']);
    s = seguirEventos(s, [turno(1, 4), turno(0, 5)], {}, 0);
    expect(evaluarObjetivos(objetivos, s, null, 0)).toEqual(['fallido', 'pendiente', 'fallido']);
    expect(evaluarObjetivos(objetivos, s, victoria, 0)).toEqual(['fallido', 'fallido', 'fallido']);
    const conKo = seguirEventos(SEGUIMIENTO_INICIAL, [ko(1, 'x')], { x: 'base5-36' }, 0);
    expect(evaluarObjetivos(objetivos, conKo, { tipo: 'empate', motivo: 'limiteTurnos' }, 0)).toEqual(['fallido', 'fallido', 'fallido']);
  });

  it('un KO de otro Pokémon rival no cumple koCarta', () => {
    const s = seguirEventos(SEGUIMIENTO_INICIAL, [ko(1, 'x')], { x: 'base5-56' }, 0);
    expect(evaluarObjetivos(objetivos, s, null, 0)[1]).toBe('pendiente');
  });
});
