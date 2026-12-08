import { describe, expect, it } from 'vitest';
import { crearIA } from '../ai';
import { crearDuelo, eventosVisibles, jugarPartida, vistaJugador, type Participante, type Resultado } from '../engine';
import { cartaPorId } from '../story/mazos';
import { RUN_A } from '../story/runs';
import { SEGUIMIENTO_INICIAL, cartasPropias, cumplidosPorClase, evaluarObjetivos, objetivoVisible, seguirEventos } from './objetivos';
import {
  JUGADOR_RUN,
  avanzar,
  cartaUtil,
  cartasRobables,
  conNombre,
  crearRun,
  decidir,
  eleccionesDeBotin,
  elegirBotin,
  escenaActual,
  guardarMazo,
  idsDe,
  lineasVisibles,
  parrafos,
  prepararDuelo,
  resumenObjetivos,
  sacarOpciones,
  terminarDuelo,
  validarMazoRun,
  validarNombre,
} from './run';
import type { EfectoDecision, EstadoObjetivo, EstadoRun, Objetivo, TipoEscena } from './tipos';

const def = RUN_A;
const NOMBRE = 'Ladrona';

/** Run nueva con el nombre de prueba. */
const nueva = (semilla: number) => crearRun(def, semilla, NOMBRE);

/** Avanza narraciones y diálogos (y la decisión, con `efecto`) hasta llegar a una escena de tipo `tipo`. */
function hasta(run: EstadoRun, tipo: TipoEscena, efecto: EfectoDecision = 'credenciales'): EstadoRun {
  let r = run;
  for (let i = 0; i < 40; i++) {
    const escena = escenaActual(r, def)!;
    if (escena.tipo === tipo) return r;
    if (escena.tipo === 'decision') r = decidir(r, def, efecto);
    else if (escena.tipo === 'mazo') r = guardarMazo(r, def, r.mazo, r.tiposEnergia).run;
    else if (escena.tipo === 'botin' && (r.botinEnCurso?.pendientes ?? 0) > 0) r = elegirBotin(r, def, r.botinEnCurso!.opciones[0]!);
    else r = avanzar(r, def);
  }
  throw new Error(`No se llega a una escena ${tipo}.`);
}

/** Estados de los objetivos del duelo actual: los `n` primeros cumplidos y el resto fallidos. */
function estadosDuelo(run: EstadoRun, n: number): EstadoObjetivo[] {
  const escena = escenaActual(run, def);
  if (escena?.tipo !== 'duelo') throw new Error('No es un duelo.');
  return escena.objetivos.map((_, i) => (i < n ? 'cumplido' : 'fallido'));
}

/** Participante que nunca ataca: siempre pasa (o hace lo primero que pueda si no puede pasar). */
const pasivo: Participante = {
  elegir: (_vista, legales) => legales.find((a) => a.tipo === 'pasar') ?? legales[0]!,
};

/** Juega el duelo de la escena actual y devuelve el resultado y los objetivos cumplidos. */
function jugarDuelo(run: EstadoRun, jugador: Participante): { run: EstadoRun; resultado: Resultado; estados: EstadoObjetivo[] } {
  const preparado = prepararDuelo(run, def);
  let seguimiento = SEGUIMIENTO_INICIAL;
  const final = jugarPartida(crearDuelo(preparado.config), [jugador, crearIA()], {
    alAplicar: (paso) => {
      const visibles = eventosVisibles(paso.estado, paso.eventos, JUGADOR_RUN);
      const propias = cartasPropias(vistaJugador(paso.estado, JUGADOR_RUN));
      seguimiento = seguirEventos(seguimiento, visibles.eventos, visibles.cartas, JUGADOR_RUN, propias);
    },
  });
  const resultado = final.estado.resultado!;
  const estados = evaluarObjetivos(preparado.objetivos, seguimiento, resultado, JUGADOR_RUN);
  return { run: preparado.run, resultado, estados };
}

/** Recorre la run entera con el jugador dado; en el botín elige la primera opción y conserva el mazo. */
function jugarRun(semilla: number, decision: EfectoDecision, jugador: () => Participante): EstadoRun {
  let run = nueva(semilla);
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
        run = terminarDuelo(jugado.run, def, jugado.resultado, jugado.estados);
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
    // Cada duelo tiene 2 objetivos normales y 1 secreto.
    for (const escena of def.escenas) {
      if (escena.tipo !== 'duelo') continue;
      expect(escena.objetivos.filter((o) => o.secreto)).toHaveLength(1);
      expect(escena.objetivos).toHaveLength(3);
    }
  });

  it('el guion no habla de cartas y todos los textos con {nombre} se sustituyen', () => {
    const textos = def.escenas.flatMap((e) => {
      if (e.tipo === 'narracion') return [e.texto];
      if (e.tipo === 'dialogo') return e.lineas.flatMap((l) => [l.texto, l.acotacion ?? '']);
      if (e.tipo === 'decision') return e.opciones.map((o) => o.descripcion);
      return [];
    });
    expect(textos.filter((t) => /\bcartas?\b/i.test(t))).toEqual([]);
    expect(textos.some((t) => t.includes('{nombre}'))).toBe(true);
    for (const t of textos) expect(conNombre(t, NOMBRE)).not.toContain('{nombre}');
    expect(parrafos(def.escenas[0]!.tipo === 'narracion' ? def.escenas[0]!.texto : '')).toHaveLength(3);
  });

  it('Toni responde según la decisión de reclutamiento', () => {
    const respuesta = def.escenas.find((e) => e.tipo === 'dialogo' && e.lineas.some((l) => l.decision));
    if (respuesta?.tipo !== 'dialogo') throw new Error('Falta la respuesta de Toni.');
    for (const efecto of ['credenciales', 'soborno', 'ganarte-puesto'] as const) {
      const lineas = lineasVisibles(respuesta.lineas, efecto);
      expect(lineas).toHaveLength(1);
      expect(lineas[0]).toMatchObject({ quien: 'toni', decision: efecto });
    }
    const conSoborno = hasta(nueva(1), 'mazo', 'soborno');
    expect(conSoborno.decision).toBe('soborno');
  });

  it('la IA juega la run completa de principio a fin y la termina con éxito', () => {
    const run = jugarRun(7, 'ganarte-puesto', crearIA);
    expect(run.resultado).toBe('exito');
    expect(run.nombre).toBe(NOMBRE);
    expect(run.duelos.map((d) => d.rival)).toEqual(['recluta', 'comandante', 'giovanni']);
    expect(run.botin).toContain('base5-4'); // Dark Charizard, la carta estrella
    // Ganarte el puesto: 2 elecciones base por duelo más los objetivos cumplidos (también los secretos), y la estrella.
    const elecciones = run.duelos.reduce((n, d) => n + 2 + d.cumplidos + d.cumplidosSecretos, 0);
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
    let run = hasta(nueva(3), 'duelo');
    const primero = prepararDuelo(run, def);
    const derrota: Resultado = { tipo: 'victoria', ganador: 1, motivo: 'puntos' };
    run = terminarDuelo(primero.run, def, derrota, []);
    expect(run.reintentos).toBe(1);
    expect(escenaActual(run, def)?.id).toBe('toni-derrota');
    run = avanzar(run, def);
    const segundo = prepararDuelo(run, def);
    expect(segundo.config.semilla).not.toBe(primero.config.semilla);
    // El empate también cuenta como derrota.
    run = terminarDuelo(segundo.run, def, { tipo: 'empate', motivo: 'limiteTurnos' }, []);
    expect(run.reintentos).toBe(0);
  });

  it('la decisión de reclutamiento cambia el arranque del duelo', () => {
    const hastaDuelo = (efecto: EfectoDecision) => {
      const run = hasta(nueva(5), 'duelo', efecto);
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
    const base = nueva(2);
    const run: EstadoRun = { ...base, escena: iGiovanni, decision: 'soborno' };
    const tras = terminarDuelo(run, def, { tipo: 'victoria', ganador: 0, motivo: 'puntos' }, estadosDuelo(run, 0));
    const enBotin = avanzar(tras, def);
    expect(escenaActual(enBotin, def)?.tipo).toBe('botin');
    expect(enBotin.botinEnCurso).toMatchObject({ pendientes: 0, opciones: [], obtenidas: ['base5-4'] });
    expect(enBotin.coleccion).toContain('base5-4');
    expect(() => elegirBotin(enBotin, def, 'base5-5')).toThrow(/como botín/);
  });

  it('cada elección saca 3 cartas nuevas y quita la elegida de las restantes', () => {
    const iToni = def.escenas.findIndex((e) => e.id === 'duelo-toni');
    let run: EstadoRun = { ...nueva(4), escena: iToni, decision: 'ganarte-puesto' };
    // 2 normales y el secreto: 1 + 3 + 1 (Ganarte el puesto) = 5 elecciones.
    run = avanzar(terminarDuelo(run, def, { tipo: 'victoria', ganador: 0, motivo: 'puntos' }, estadosDuelo(run, 3)), def);
    expect(run.duelos[0]).toMatchObject({ cumplidos: 2, cumplidosSecretos: 1 });
    expect(run.botinEnCurso?.pendientes).toBe(5);
    const restantes = run.botinEnCurso!.restantes.length;
    const elegida = run.botinEnCurso!.opciones[0]!;
    run = elegirBotin(run, def, elegida);
    expect(run.botinEnCurso?.pendientes).toBe(4);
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
    const run = hasta(nueva(1), 'mazo');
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
  const NINGUNA = new Set<string>();
  const turno = (jugador: 0 | 1, n: number) => ({ tipo: 'inicioTurno' as const, turno: n, jugador });
  const ko = (jugador: 0 | 1, carta: string) => ({ tipo: 'ko' as const, jugador, carta, puntosPara: (1 - jugador) as 0 | 1, puntos: 1 });

  it('pendientes al empezar; cumplidos al ganar a tiempo, con el KO y sin perder Pokémon', () => {
    let s = seguirEventos(SEGUIMIENTO_INICIAL, [turno(0, 1), turno(1, 2)], {}, 0, NINGUNA);
    expect(evaluarObjetivos(objetivos, s, null, 0)).toEqual(['pendiente', 'pendiente', 'pendiente']);
    s = seguirEventos(s, [ko(1, 'x1')], { x1: 'base5-36' }, 0, NINGUNA);
    expect(evaluarObjetivos(objetivos, s, null, 0)).toEqual(['pendiente', 'cumplido', 'pendiente']);
    expect(evaluarObjetivos(objetivos, s, victoria, 0)).toEqual(['cumplido', 'cumplido', 'cumplido']);
  });

  it('fallan al llegar al turno límite o al perder un Pokémon, y todos fallan si no ganas', () => {
    let s = seguirEventos(SEGUIMIENTO_INICIAL, [turno(0, 1), turno(1, 2), turno(0, 3), ko(0, 'y')], {}, 0, NINGUNA);
    expect(evaluarObjetivos(objetivos, s, null, 0)).toEqual(['pendiente', 'pendiente', 'fallido']);
    s = seguirEventos(s, [turno(1, 4), turno(0, 5)], {}, 0, NINGUNA);
    expect(evaluarObjetivos(objetivos, s, null, 0)).toEqual(['fallido', 'pendiente', 'fallido']);
    expect(evaluarObjetivos(objetivos, s, victoria, 0)).toEqual(['fallido', 'fallido', 'fallido']);
    const conKo = seguirEventos(SEGUIMIENTO_INICIAL, [ko(1, 'x')], { x: 'base5-36' }, 0, NINGUNA);
    expect(evaluarObjetivos(objetivos, conKo, { tipo: 'empate', motivo: 'limiteTurnos' }, 0)).toEqual(['fallido', 'fallido', 'fallido']);
  });

  it('un KO de otro Pokémon rival no cumple koCarta', () => {
    const s = seguirEventos(SEGUIMIENTO_INICIAL, [ko(1, 'x')], { x: 'base5-56' }, 0, NINGUNA);
    expect(evaluarObjetivos(objetivos, s, null, 0)[1]).toBe('pendiente');
  });
});

describe('Objetivos secretos', () => {
  const secretos: Objetivo[] = [
    { tipo: 'sinEstado', estado: 'envenenado', secreto: true, texto: 'Sin veneno' },
    { tipo: 'sinRetirar', secreto: true, texto: 'Sin retirar' },
    { tipo: 'sinPuntosRival', secreto: true, texto: 'Sin puntos rivales' },
  ];
  const victoria: Resultado = { tipo: 'victoria', ganador: 0, motivo: 'puntos' };
  const propias = new Set(['mio']);

  it('se cumplen al ganar si no ha pasado nada', () => {
    expect(evaluarObjetivos(secretos, SEGUIMIENTO_INICIAL, null, 0)).toEqual(['pendiente', 'pendiente', 'pendiente']);
    expect(evaluarObjetivos(secretos, SEGUIMIENTO_INICIAL, victoria, 0)).toEqual(['cumplido', 'cumplido', 'cumplido']);
  });

  it('sinEstado: falla si un Pokémon tuyo queda Envenenado; el del rival o otro estado no cuentan', () => {
    const otro = seguirEventos(
      SEGUIMIENTO_INICIAL,
      [
        { tipo: 'estado', carta: 'suyo', estado: 'envenenado' },
        { tipo: 'estado', carta: 'mio', estado: 'dormido' },
      ],
      {},
      0,
      propias,
    );
    expect(evaluarObjetivos(secretos, otro, victoria, 0)[0]).toBe('cumplido');
    const veneno = seguirEventos(SEGUIMIENTO_INICIAL, [{ tipo: 'estado', carta: 'mio', estado: 'envenenado' }], {}, 0, propias);
    expect(evaluarObjetivos(secretos, veneno, null, 0)[0]).toBe('fallido');
    expect(evaluarObjetivos(secretos, veneno, victoria, 0)[0]).toBe('fallido');
  });

  it('sinRetirar: falla al retirarte; la retirada del rival no cuenta', () => {
    const rival = seguirEventos(SEGUIMIENTO_INICIAL, [{ tipo: 'retirar', jugador: 1, anterior: 'a', nuevo: 'b', descartadas: [] }], {}, 0, propias);
    expect(evaluarObjetivos(secretos, rival, victoria, 0)[1]).toBe('cumplido');
    const yo = seguirEventos(SEGUIMIENTO_INICIAL, [{ tipo: 'retirar', jugador: 0, anterior: 'a', nuevo: 'b', descartadas: [] }], {}, 0, propias);
    expect(evaluarObjetivos(secretos, yo, victoria, 0)[1]).toBe('fallido');
    // Cambio (cambioActivo) no es retirarse.
    const cambio = seguirEventos(SEGUIMIENTO_INICIAL, [{ tipo: 'cambioActivo', jugador: 0, anterior: 'a', nuevo: 'b' }], {}, 0, propias);
    expect(evaluarObjetivos(secretos, cambio, victoria, 0)[1]).toBe('cumplido');
  });

  it('sinPuntosRival: falla en cuanto el rival suma un punto', () => {
    const punto = seguirEventos(SEGUIMIENTO_INICIAL, [{ tipo: 'ko', jugador: 0, carta: 'mio', puntosPara: 1, puntos: 1 }], {}, 0, propias);
    expect(evaluarObjetivos(secretos, punto, null, 0)[2]).toBe('fallido');
    const mio = seguirEventos(SEGUIMIENTO_INICIAL, [{ tipo: 'ko', jugador: 1, carta: 'x', puntosPara: 0, puntos: 1 }], { x: 'base5-56' }, 0, propias);
    expect(evaluarObjetivos(secretos, mio, victoria, 0)[2]).toBe('cumplido');
  });

  it('solo se ven al cumplirse y cuentan aparte en el resumen', () => {
    const [veneno] = secretos;
    expect(objetivoVisible(veneno!, 'pendiente')).toBe(false);
    expect(objetivoVisible(veneno!, 'fallido')).toBe(false);
    expect(objetivoVisible(veneno!, 'cumplido')).toBe(true);
    const mezcla: Objetivo[] = [{ tipo: 'sinPerderPokemon', texto: '' }, ...secretos];
    expect(cumplidosPorClase(mezcla, ['cumplido', 'cumplido', 'fallido', 'cumplido'])).toEqual({ normales: 1, secretos: 2 });
  });

  it('resumen de la run A: X de 6 objetivos y X de 3 secretos', () => {
    let run = nueva(6);
    expect(resumenObjetivos(run, def)).toEqual({ normales: 0, totalNormales: 6, secretos: 0, totalSecretos: 3 });
    run = hasta(run, 'duelo');
    // Toni: los 2 normales cumplidos y el secreto fallido.
    run = terminarDuelo(run, def, { tipo: 'victoria', ganador: 0, motivo: 'puntos' }, ['cumplido', 'cumplido', 'fallido']);
    run = hasta(run, 'duelo');
    // César: solo el secreto.
    run = terminarDuelo(run, def, { tipo: 'victoria', ganador: 0, motivo: 'puntos' }, ['fallido', 'fallido', 'cumplido']);
    expect(resumenObjetivos(run, def)).toEqual({ normales: 2, totalNormales: 6, secretos: 1, totalSecretos: 3 });
  });
});

describe('Nombre del protagonista', () => {
  it('admite de 1 a 16 caracteres y quita los espacios sobrantes', () => {
    expect(validarNombre('  Ana  ')).toBe('Ana');
    expect(validarNombre('La  Urraca')).toBe('La Urraca');
    expect(validarNombre('A')).toBe('A');
    expect(validarNombre('x'.repeat(16))).toBe('x'.repeat(16));
    expect(validarNombre('x'.repeat(17))).toBeNull();
    expect(validarNombre('')).toBeNull();
    expect(validarNombre('    ')).toBeNull();
  });

  it('crearRun lo guarda y rechaza los no válidos', () => {
    expect(crearRun(def, 1, ' Ana ').nombre).toBe('Ana');
    expect(() => crearRun(def, 1, '  ')).toThrow(/Nombre no válido/);
  });

  it('conNombre sustituye todas las apariciones', () => {
    expect(conNombre('{nombre} y {nombre}', 'Ana')).toBe('Ana y Ana');
  });
});

describe('Cartas robables', () => {
  it('son las de los mazos rivales más la estrella, sin repetir', () => {
    const ids = cartasRobables(def);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('base5-4');
    expect(ids).toContain('base5-36'); // Dark Gloom, de Toni
    const rivales = new Set([...idsDe(def.mazos.recluta!), ...idsDe(def.mazos.comandante!), ...idsDe(def.mazos.giovanni!)]);
    expect(ids).toHaveLength(rivales.size + (rivales.has('base5-4') ? 0 : 1));
  });
});

describe('Seguimiento en partidas reales', () => {
  it('cada evento de estado cae en un Pokémon que una de las dos vistas reconoce como propio', () => {
    let estados = 0;
    for (const semilla of [1, 2, 3, 4]) {
      const run = hasta(nueva(semilla), 'duelo');
      const preparado = prepararDuelo(run, def);
      jugarPartida(crearDuelo(preparado.config), [crearIA(), crearIA()], {
        alAplicar: (paso) => {
          const mias = cartasPropias(vistaJugador(paso.estado, 0));
          const suyas = cartasPropias(vistaJugador(paso.estado, 1));
          for (const evento of eventosVisibles(paso.estado, paso.eventos, 0).eventos) {
            if (evento.tipo !== 'estado') continue;
            estados++;
            expect(mias.has(evento.carta) !== suyas.has(evento.carta)).toBe(true);
          }
        },
      });
    }
    // Toni juega con veneno: en 4 partidas tiene que aparecer algún estado.
    expect(estados).toBeGreaterThan(0);
  });
});
