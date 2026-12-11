import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearIA } from '../../ai';
import { accionesLegalesDe, aplicarAccion, crearDuelo, quienActua, vistaJugador, type EstadoDuelo, type Resultado } from '../../engine';
import { escenaActual } from '../../run';
import { MAZOS_RUN_A, cartasDe } from '../../story/mazos';
import { RUN_A } from '../../story/runs';
import { App } from '../App';
import { AVISO_RUN_GUARDADA } from '../BotonMenu';
import { leTocaALaIA, useDuelo } from '../duelo/almacen';
import { HUMANO } from '../duelo/textos';
import { CLAVE_PROGRESO, useProgreso } from '../progreso/almacen';
import { useRun } from './almacen';
import { CLAVE_RUN, VERSION_RUN, hayRunGuardada, leerRunGuardada } from './guardado';

const def = RUN_A;
const boton = (nombre: string | RegExp) => screen.getByRole('button', { name: nombre });
const VICTORIA: Resultado = { tipo: 'victoria', ganador: 0, motivo: 'puntos' };
const DERROTA: Resultado = { tipo: 'victoria', ganador: 1, motivo: 'puntos' };

const leerGuardado = () => JSON.parse(localStorage.getItem(CLAVE_RUN)!) as { version: number; run: unknown; linea: number; duelo: { estado: EstadoDuelo } | null };

/** Avanza la run del almacén por narraciones, diálogos, decisión, editor y botín hasta la escena `tipo`. */
function avanzarHasta(tipo: 'duelo') {
  for (let i = 0; i < 200; i++) {
    const { run } = useRun.getState();
    const escena = run && escenaActual(run, def);
    if (!run || !escena) throw new Error('La run ha terminado.');
    if (escena.tipo === tipo) return;
    act(() => {
      if (escena.tipo === 'decision') useRun.getState().decidir('credenciales');
      else if (escena.tipo === 'mazo') useRun.getState().guardarMazo(run.mazo, run.tiposEnergia);
      else if (escena.tipo === 'botin' && (run.botinEnCurso?.pendientes ?? 0) > 0) useRun.getState().elegirBotin(run.botinEnCurso!.opciones[0]!);
      else useRun.getState().continuar();
    });
  }
  throw new Error('No se ha llegado.');
}

/** Juega acciones del duelo de la run (las dos partes con la IA) hasta que `parar` se cumpla. */
function jugar(parar: (estado: EstadoDuelo) => boolean) {
  const humano = crearIA();
  for (let i = 0; i < 3000 && !parar(useDuelo.getState().estado); i++) {
    act(() => {
      const d = useDuelo.getState();
      if (leTocaALaIA(d.estado)) d.pasoIA();
      else d.enviar(humano.elegir(d.vista, d.legales));
    });
  }
  if (!parar(useDuelo.getState().estado)) throw new Error('El duelo no ha llegado a donde se esperaba.');
}

/** Simula cerrar y abrir la página: vacía los almacenes en memoria (localStorage se queda). */
function recargarPagina() {
  act(() => {
    useRun.getState().salir();
    useDuelo.getState().iniciar({ semilla: 1 });
    useProgreso.getState().recargar();
  });
}

beforeEach(() => {
  useRun.getState().salir();
  localStorage.clear();
  useProgreso.getState().recargar();
});
afterEach(() => {
  vi.restoreAllMocks();
  useRun.getState().salir();
});

describe('Estado del duelo serializable', () => {
  it('un duelo pasado por JSON a mitad de partida sigue igual que el original', () => {
    const ias = [crearIA(), crearIA()] as const;
    let estado = crearDuelo({
      mazos: [cartasDe(MAZOS_RUN_A.inicial.lista), cartasDe(MAZOS_RUN_A.recluta.lista)],
      tiposEnergia: [MAZOS_RUN_A.inicial.tiposEnergia, MAZOS_RUN_A.recluta.tiposEnergia],
      semilla: 11,
    });
    const paso = (e: EstadoDuelo, jugadores: readonly [ReturnType<typeof crearIA>, ReturnType<typeof crearIA>]) => {
      const j = quienActua(e)[0]!;
      return aplicarAccion(e, jugadores[j].elegir(vistaJugador(e, j), accionesLegalesDe(e, j))).estado;
    };
    while (estado.turno < 6) estado = paso(estado, ias);
    const copia = JSON.parse(JSON.stringify(estado)) as EstadoDuelo;
    expect(copia).toEqual(estado);
    // Las dos ramas siguen con IA nuevas y terminan igual.
    let a = estado;
    let b = copia;
    const iasA = [crearIA(), crearIA()] as const;
    const iasB = [crearIA(), crearIA()] as const;
    while (a.fase !== 'terminado') a = paso(a, iasA);
    while (b.fase !== 'terminado') b = paso(b, iasB);
    expect(b).toEqual(a);
  });
});

describe('Guardado de la run en curso', () => {
  it('se guarda tras cada escena con número de versión', () => {
    useRun.getState().empezar(def, 'Ladrona', {}, 5);
    expect(leerGuardado()).toMatchObject({ version: VERSION_RUN, linea: 0, duelo: null });
    act(() => useRun.getState().continuar());
    expect((leerGuardado().run as { escena: number }).escena).toBe(1);
    act(() => useRun.getState().continuar());
    expect(leerGuardado().linea).toBe(1);
  });

  it('guarda a mitad de duelo y lo reanuda tal cual desde «Continuar run», hasta terminarlo', () => {
    useRun.getState().empezar(def, 'Ladrona', {}, 5);
    avanzarHasta('duelo');
    act(() => useRun.getState().empezarDuelo());
    jugar((e) => e.turno >= 5 && !leTocaALaIA(e));
    const enMemoria = useDuelo.getState();
    const guardado = leerGuardado();
    expect(guardado.duelo?.estado).toEqual(JSON.parse(JSON.stringify(enMemoria.estado)));
    const estadoAntes = JSON.parse(JSON.stringify(enMemoria.estado)) as EstadoDuelo;
    const historialAntes = enMemoria.historial.map((l) => l.texto);
    const objetivosAntes = enMemoria.estadosObjetivos;
    const runAntes = useRun.getState().run;

    recargarPagina();
    expect(useRun.getState().run).toBeNull();
    render(<App />);
    fireEvent.click(boton('Continuar run'));

    expect(useRun.getState().enDuelo).toBe(true);
    expect(useRun.getState().run).toEqual(runAntes);
    const restaurado = useDuelo.getState();
    expect(restaurado.estado).toEqual(estadoAntes);
    expect(restaurado.historial.map((l) => l.texto)).toEqual(historialAntes);
    expect(restaurado.estadosObjetivos).toEqual(objetivosAntes);
    expect(restaurado.run?.nombres.jugador).toBe('Ladrona');
    expect(restaurado.vista).toEqual(vistaJugador(restaurado.estado, HUMANO));

    // Se sigue jugando hasta el final y la run continúa.
    jugar((e) => e.fase === 'terminado');
    const resultado = useDuelo.getState().estado.resultado!;
    act(() => useDuelo.getState().continuar());
    expect(useRun.getState().enDuelo).toBe(false);
    const run = useRun.getState().run!;
    if (resultado.tipo === 'victoria' && resultado.ganador === 0) expect(run.duelos).toHaveLength(1);
    else expect(run.reintentos).toBe(1);
    expect(leerGuardado().duelo).toBeNull();
  });

  it('el botón de menú sale al inicio en el turno de la IA y, al continuar, la partida sigue igual y la IA juega', async () => {
    useRun.getState().empezar(def, 'Ladrona', {}, 5);
    avanzarHasta('duelo');
    act(() => useRun.getState().empezarDuelo());
    jugar((e) => e.turno >= 4 && leTocaALaIA(e));
    render(<App />);
    const estadoAntes = JSON.parse(JSON.stringify(useDuelo.getState().estado)) as EstadoDuelo;
    const historialAntes = useDuelo.getState().historial.map((l) => l.texto);

    fireEvent.click(boton('Volver al inicio'));
    // Sin confirmación: al inicio, con el aviso y la run guardada.
    expect(useRun.getState().run).toBeNull();
    expect(screen.getByText(AVISO_RUN_GUARDADA)).toBeInTheDocument();
    expect(boton('Continuar run')).toBeInTheDocument();

    recargarPagina();
    fireEvent.click(boton('Continuar run'));
    expect(useRun.getState().enDuelo).toBe(true);
    expect(useDuelo.getState().estado).toEqual(estadoAntes);
    expect(useDuelo.getState().historial.map((l) => l.texto)).toEqual(historialAntes);
    // La IA sigue con su turno tras la pausa.
    await waitFor(() => expect(useDuelo.getState().estado).not.toEqual(estadoAntes), { timeout: 3000 });
  });

  it('el botón de menú está en las escenas y vuelve a la misma escena al continuar', () => {
    useRun.getState().empezar(def, 'Ladrona', {}, 5);
    act(() => useRun.getState().continuar());
    const escena = useRun.getState().run!.escena;
    render(<App />);
    fireEvent.click(boton('Volver al inicio'));
    expect(screen.getByText(AVISO_RUN_GUARDADA)).toBeInTheDocument();
    fireEvent.click(boton('Continuar run'));
    expect(useRun.getState().run?.escena).toBe(escena);
    expect(boton('Volver al inicio')).toBeInTheDocument();
  });

  it('reanuda una run guardada fuera del duelo en la misma escena y línea', () => {
    useRun.getState().empezar(def, 'Ladrona', {}, 5);
    act(() => useRun.getState().continuar());
    act(() => useRun.getState().continuar());
    const { run, linea } = useRun.getState();
    recargarPagina();
    expect(useRun.getState().reanudar()).toBe(true);
    expect(useRun.getState().run).toEqual(run);
    expect(useRun.getState().linea).toBe(linea);
    expect(useRun.getState().enDuelo).toBe(false);
  });

  it('al terminar la run se suma la reputación una sola vez y se borra la run guardada', () => {
    useRun.getState().empezar(def, 'Ladrona', {}, 5);
    avanzarHasta('duelo');
    act(() => useRun.getState().empezarDuelo());
    act(() => useRun.getState().terminarDuelo(VICTORIA, ['cumplido', 'cumplido', 'cumplido']));
    avanzarHasta('duelo');
    // Tres derrotas: se gastan los 2 reintentos y la run fracasa.
    for (let i = 0; i < 3; i++) {
      act(() => useRun.getState().empezarDuelo());
      act(() => useRun.getState().terminarDuelo(DERROTA, ['fallido', 'fallido', 'fallido']));
      if (!useRun.getState().run?.resultado) avanzarHasta('duelo');
    }
    expect(useRun.getState().run?.resultado).toBe('fracaso');
    // Fracaso: solo cuenta el duelo ganado.
    expect(useRun.getState().recompensa?.total).toBe(10);
    expect(useProgreso.getState().progreso.reputacion).toBe(10);
    expect(JSON.parse(localStorage.getItem(CLAVE_PROGRESO)!).reputacion).toBe(10);
    expect(localStorage.getItem(CLAVE_RUN)).toBeNull();
    // Volver al inicio no suma otra vez.
    act(() => useRun.getState().salir());
    expect(useProgreso.getState().progreso.reputacion).toBe(10);
    expect(hayRunGuardada()).toBe(false);
  });

  it('la pantalla final muestra la reputación ganada', () => {
    useRun.getState().empezar(def, 'Ladrona', { reintentos: 0 }, 5);
    avanzarHasta('duelo');
    act(() => useRun.getState().empezarDuelo());
    act(() => useRun.getState().terminarDuelo(DERROTA, ['fallido', 'fallido', 'fallido']));
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Golpe fallido' })).toBeInTheDocument();
    expect(screen.getByText('+0 de reputación')).toBeInTheDocument();
    expect(screen.getByText('Si la run fracasa, solo cuentan los duelos ganados.')).toBeInTheDocument();
    expect(screen.getByText('0 de 0')).toBeInTheDocument(); // reintentos usados
  });

  it('la tarjeta «Run en curso» enseña la organización, el duelo, el rival y los reintentos', () => {
    useRun.getState().empezar(def, 'Ladrona', {}, 5);
    avanzarHasta('duelo');
    act(() => useRun.getState().empezarDuelo());
    act(() => useRun.getState().terminarDuelo(VICTORIA, ['cumplido', 'cumplido', 'cumplido']));
    recargarPagina();
    render(<App />);
    const tarjeta = screen.getByRole('region', { name: 'Run en curso' });
    expect(tarjeta).toHaveTextContent('Team Rocket · Ciudad Azulona');
    expect(tarjeta).toHaveTextContent('Duelo 2 de 3: Comandante César');
    expect(tarjeta).toHaveTextContent('2 reintentos');
    expect(screen.getByRole('img', { name: 'Progreso: 1 de 3 duelos' })).toBeInTheDocument();
  });

  it('el inicio resume la última run terminada', () => {
    useRun.getState().empezar(def, 'Ladrona', { reintentos: 0 }, 5);
    avanzarHasta('duelo');
    act(() => useRun.getState().empezarDuelo());
    act(() => useRun.getState().terminarDuelo(DERROTA, ['fallido', 'fallido', 'fallido']));
    act(() => useRun.getState().salir());
    const { container } = render(<App />);
    expect(container.querySelector('.ultima-run')).toHaveTextContent('Última run (Team Rocket): Golpe fallido · 0 de 6 objetivos · 0 de 3 secretos');
  });

  it('«Nueva run» con una guardada pide confirmación para abandonarla', () => {
    useRun.getState().empezar(def, 'Ladrona', {}, 5);
    act(() => useRun.getState().continuar());
    recargarPagina();
    render(<App />);
    fireEvent.click(boton(/^Nueva run/));
    expect(screen.getByRole('alertdialog')).toHaveTextContent(/run a medias/);
    fireEvent.click(boton('Cancelar'));
    expect(hayRunGuardada()).toBe(true);
    fireEvent.click(boton(/^Nueva run/));
    fireEvent.click(boton('Abandonarla y empezar otra'));
    expect(hayRunGuardada()).toBe(false);
    expect(screen.getByRole('heading', { name: 'Elige un golpe' })).toBeInTheDocument();
  });

  it('sin run guardada no aparece «Continuar run»', () => {
    render(<App />);
    expect(screen.queryByRole('button', { name: 'Continuar run' })).not.toBeInTheDocument();
  });
});

describe('Run guardada no válida', () => {
  function guardadoValido() {
    useRun.getState().empezar(def, 'Ladrona', {}, 5);
    const datos = leerGuardado();
    useRun.getState().salir();
    return datos as unknown as Record<string, unknown> & { run: Record<string, unknown> };
  }

  it('descarta datos rotos, de otra versión o con un formato inesperado, y los borra', () => {
    const valido = guardadoValido();
    const casos: unknown[] = [
      '{no es json',
      { ...valido, version: VERSION_RUN + 1 },
      { ...valido, version: undefined },
      { ...valido, run: { ...valido.run, run: 'run-z' } },
      { ...valido, run: { ...valido.run, mazo: ['inventada'] } },
      { ...valido, run: { ...valido.run, escena: 999 } },
      { ...valido, run: { ...valido.run, reintentos: 'dos' } },
      { ...valido, run: { ...valido.run, mazoInicial: 'otro' } },
      { ...valido, run: { ...valido.run, resultado: 'exito' } },
      { ...valido, linea: -1 },
      { ...valido, duelo: { estado: {} } },
      { ...valido, run: { ...valido.run, bolsillo: ['inventada'] } },
      null,
    ];
    for (const caso of casos) {
      localStorage.setItem(CLAVE_RUN, typeof caso === 'string' ? caso : JSON.stringify(caso));
      expect(leerRunGuardada(), JSON.stringify(caso)).toBeNull();
      expect(localStorage.getItem(CLAVE_RUN)).toBeNull();
    }
    localStorage.setItem(CLAVE_RUN, JSON.stringify(valido));
    expect(leerRunGuardada()?.run.nombre).toBe('Ladrona');
  });

  it('una run guardada antes de los niveles del Bolsillo (una carta o null) se lee como lista', () => {
    const valido = guardadoValido();
    localStorage.setItem(CLAVE_RUN, JSON.stringify({ ...valido, run: { ...valido.run, bolsillo: null } }));
    expect(leerRunGuardada()?.run.bolsillo).toEqual([]);
    localStorage.setItem(CLAVE_RUN, JSON.stringify({ ...valido, run: { ...valido.run, bolsillo: 'base5-36' } }));
    expect(leerRunGuardada()?.run.bolsillo).toEqual(['base5-36']);
  });

  it('un duelo guardado que no se puede seguir descarta la run al reanudar', () => {
    useRun.getState().empezar(def, 'Ladrona', {}, 5);
    avanzarHasta('duelo');
    act(() => useRun.getState().empezarDuelo());
    const datos = leerGuardado();
    useRun.getState().salir();
    // Un estado con la forma básica pero roto por dentro.
    const roto = { ...datos, duelo: { ...datos.duelo, estado: { ...datos.duelo!.estado, jugadores: [] } } };
    localStorage.setItem(CLAVE_RUN, JSON.stringify(roto));
    expect(useRun.getState().reanudar()).toBe(false);
    expect(useRun.getState().run).toBeNull();
    expect(localStorage.getItem(CLAVE_RUN)).toBeNull();
  });

  it('si localStorage falla, la run sigue en memoria', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('cuota llena');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    expect(() => useRun.getState().empezar(def, 'Ladrona', {}, 5)).not.toThrow();
    expect(() => act(() => useRun.getState().continuar())).not.toThrow();
    expect(useRun.getState().run?.escena).toBe(1);
    expect(hayRunGuardada()).toBe(false);
  });
});
