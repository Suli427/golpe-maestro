import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROGRESO_VACIO, type Progreso } from '../../progreso';
import { App } from '../App';
import { CLAVE_RUN } from '../run/guardado';
import { CARTAS_ROBABLES, CLAVE_COLECCION_ANTIGUA, CLAVE_PROGRESO, VERSION_PROGRESO, escribirProgreso, leerProgreso, useProgreso } from './almacen';

const guardar = (datos: unknown) => localStorage.setItem(CLAVE_PROGRESO, JSON.stringify(datos));
const guardado = () => JSON.parse(localStorage.getItem(CLAVE_PROGRESO)!) as Progreso & { version: number };
const boton = (nombre: string | RegExp) => screen.getByRole('button', { name: nombre });

function conProgreso(parcial: Partial<Progreso>) {
  guardar({ version: VERSION_PROGRESO, ...PROGRESO_VACIO, ...parcial });
  useProgreso.getState().recargar();
}

beforeEach(() => {
  localStorage.clear();
  useProgreso.getState().recargar();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('Progreso: guardado', () => {
  it('incluye en la colección las cartas de los mazos rivales y la carta estrella', () => {
    expect(CARTAS_ROBABLES).toContain('base5-4'); // Dark Charizard
    expect(CARTAS_ROBABLES).toContain('base5-36'); // Dark Gloom
    expect(new Set(CARTAS_ROBABLES).size).toBe(CARTAS_ROBABLES.length);
  });

  it('guarda todo en una sola clave con número de versión y lo vuelve a leer', () => {
    useProgreso.getState().marcarRobadas(['base5-4', 'base5-36', 'base5-4']);
    expect(guardado()).toEqual({ version: VERSION_PROGRESO, ...PROGRESO_VACIO, coleccion: ['base5-4', 'base5-36'] });
    expect(leerProgreso().coleccion).toEqual(['base5-4', 'base5-36']);
  });

  it('ignora en la colección las cartas que no se pueden robar', () => {
    // Rattata (base1-61) solo está en los mazos iniciales: no se roba.
    expect(CARTAS_ROBABLES).not.toContain('base1-61');
    useProgreso.getState().marcarRobadas(['base1-61', 'base5-36', 'no-existe']);
    expect(useProgreso.getState().progreso.coleccion).toEqual(['base5-36']);
  });

  it('descarta datos rotos o de otra versión', () => {
    localStorage.setItem(CLAVE_PROGRESO, '{no es json');
    expect(leerProgreso()).toEqual(PROGRESO_VACIO);
    guardar({ version: VERSION_PROGRESO + 1, ...PROGRESO_VACIO, reputacion: 300 });
    expect(leerProgreso()).toEqual(PROGRESO_VACIO);
    guardar({ ...PROGRESO_VACIO, reputacion: 300 });
    expect(leerProgreso()).toEqual(PROGRESO_VACIO);
    guardar(null);
    expect(leerProgreso()).toEqual(PROGRESO_VACIO);
    guardar({ version: VERSION_PROGRESO, reputacion: 30, mejoras: 'plan-b', coleccion: ['base5-4', 'inventada', 7] });
    expect(leerProgreso()).toEqual({ ...PROGRESO_VACIO, reputacion: 30, coleccion: ['base5-4'] });
  });

  it('migra la colección de la fase 5c y borra su clave', () => {
    localStorage.setItem(CLAVE_COLECCION_ANTIGUA, JSON.stringify({ version: 1, robadas: ['base5-4', 'inventada'] }));
    conProgreso({ reputacion: 10, coleccion: ['base5-36'] });
    expect(useProgreso.getState().progreso).toEqual({ ...PROGRESO_VACIO, reputacion: 10, coleccion: ['base5-36', 'base5-4'] });
    expect(localStorage.getItem(CLAVE_COLECCION_ANTIGUA)).toBeNull();
    expect(guardado().coleccion).toEqual(['base5-36', 'base5-4']);
  });

  it('si localStorage falla al leer o al escribir, sigue funcionando en memoria', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('cuota llena');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    expect(leerProgreso()).toEqual(PROGRESO_VACIO);
    expect(escribirProgreso(PROGRESO_VACIO)).toBe(false);
    expect(() => useProgreso.getState().marcarRobadas(['base5-4'])).not.toThrow();
    expect(useProgreso.getState().progreso.coleccion).toEqual(['base5-4']);
    expect(() => useProgreso.getState().borrarTodo()).not.toThrow();
  });
});

describe('Pantalla de inicio', () => {
  it('cuenta las robadas, muestra siluetas «???» y abre el detalle de las robadas', () => {
    useProgreso.getState().marcarRobadas(['base5-4']);
    render(<App />);
    const coleccion = screen.getByRole('region', { name: 'Colección' });
    expect(within(coleccion).getByText(`1 de ${CARTAS_ROBABLES.length} robadas`)).toBeInTheDocument();
    // Plegada al principio: solo el resumen con miniaturas; al abrirla, la rejilla.
    const acceso = within(coleccion).getByRole('button', { name: /Ver toda la colección/ });
    expect(acceso).toHaveAttribute('aria-expanded', 'false');
    expect(within(coleccion).queryByRole('img', { name: 'Carta sin robar' })).not.toBeInTheDocument();
    fireEvent.click(acceso);
    expect(acceso).toHaveAttribute('aria-expanded', 'true');
    expect(within(coleccion).getAllByRole('img', { name: 'Carta sin robar' })).toHaveLength(CARTAS_ROBABLES.length - 1);
    expect(within(coleccion).queryByText('Dark Gloom')).not.toBeInTheDocument();
    fireEvent.click(within(coleccion).getByRole('button', { name: 'Ver Dark Charizard' }));
    expect(screen.getByRole('dialog', { name: 'Dark Charizard' })).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('empieza vacía y con 0 de reputación sin datos guardados', () => {
    render(<App />);
    expect(screen.getByText(`0 de ${CARTAS_ROBABLES.length} robadas`)).toBeInTheDocument();
    expect(screen.getByText('0')).toHaveClass('cifra-reputacion-inicio');
  });

  it('muestra la reputación', () => {
    conProgreso({ reputacion: 135 });
    render(<App />);
    expect(screen.getByText('135')).toHaveClass('cifra-reputacion-inicio');
  });

  it('el duelo de prueba solo aparece en desarrollo', () => {
    vi.stubEnv('DEV', true);
    const { unmount } = render(<App />);
    expect(boton('Duelo de prueba')).toBeInTheDocument();
    unmount();
    vi.stubEnv('DEV', false);
    render(<App />);
    expect(screen.queryByRole('button', { name: 'Duelo de prueba' })).not.toBeInTheDocument();
  });
});

describe('Guarida', () => {
  function abrirGuarida() {
    render(<App />);
    fireEvent.click(boton(/^Guarida/));
  }

  it('compra una mejora con reputación y la marca como comprada', () => {
    conProgreso({ reputacion: 70 });
    abrirGuarida();
    expect(boton('Comprar Plan B por 80 de reputación')).toBeDisabled();
    expect(boton('Comprar Plan B por 80 de reputación')).toHaveTextContent('80 · faltan 10');
    expect(boton('Comprar Ojo de experto por 60 de reputación')).toHaveTextContent('Comprar · 60');
    fireEvent.click(boton('Comprar Ojo de experto por 60 de reputación'));
    expect(useProgreso.getState().progreso).toMatchObject({ reputacion: 10, mejoras: ['ojo-experto'] });
    expect(guardado()).toMatchObject({ reputacion: 10, mejoras: ['ojo-experto'] });
    const mejora = screen.getByRole('heading', { name: 'Ojo de experto' }).closest('li')!;
    expect(within(mejora).getByText('✓ Comprada')).toBeInTheDocument();
    expect(within(mejora).queryByRole('button')).not.toBeInTheDocument();
    expect(boton('Comprar Contactos por 50 de reputación')).toBeDisabled();
  });

  it('Bolsillo secreto: una sola ficha con el nivel actual y el siguiente con su precio', () => {
    conProgreso({ reputacion: 500 });
    abrirGuarida();
    const ficha = () => screen.getByRole('heading', { name: 'Bolsillo secreto' }).closest('li')!;
    expect(screen.getAllByRole('heading', { name: 'Bolsillo secreto' })).toHaveLength(1);
    expect(within(ficha()).getByRole('button')).toHaveTextContent('Comprar · 120');
    fireEvent.click(boton(/^Comprar Bolsillo secreto al nivel I/));
    expect(ficha()).toHaveTextContent('Nivel 1 de 3');
    expect(within(ficha()).getByRole('button')).toHaveTextContent('Mejorar · 180');
    fireEvent.click(boton(/^Mejorar Bolsillo secreto al nivel II \(2 cartas\) por 180/));
    expect(ficha()).toHaveTextContent('Nivel 2 de 3');
    // 500 − 120 − 180 = 200: no llega al nivel III.
    expect(within(ficha()).getByRole('button')).toHaveTextContent('250 · faltan 50');
    expect(within(ficha()).getByRole('button')).toBeDisabled();
    expect(guardado()).toMatchObject({ reputacion: 200, nivelBolsillo: 2, mejoras: ['bolsillo-secreto'] });
  });

  it('Bolsillo secreto al nivel III: al máximo, sin botón', () => {
    conProgreso({ reputacion: 999, mejoras: ['bolsillo-secreto'], nivelBolsillo: 3 });
    abrirGuarida();
    const ficha = screen.getByRole('heading', { name: 'Bolsillo secreto' }).closest('li')!;
    expect(ficha).toHaveTextContent('Nivel 3 de 3');
    expect(within(ficha).getByText('✓ Al máximo')).toBeInTheDocument();
    expect(within(ficha).queryByRole('button')).not.toBeInTheDocument();
  });

  it('migración: un progreso guardado con el Bolsillo comprado (sin nivel) queda en el nivel I', () => {
    guardar({ version: VERSION_PROGRESO, reputacion: 0, mejoras: ['bolsillo-secreto'], coleccion: [] });
    useProgreso.getState().recargar();
    expect(useProgreso.getState().progreso.nivelBolsillo).toBe(1);
    abrirGuarida();
    expect(screen.getByRole('heading', { name: 'Bolsillo secreto' }).closest('li')).toHaveTextContent('Nivel 1 de 3');
  });

  it('vitrina: carta estrella y medallas conseguidas; las demás, silueta y apagadas', () => {
    conProgreso({ estrellas: ['base5-4'], medallas: { 'run-a': { completada: true, objetivos: false, secretos: true } } });
    abrirGuarida();
    const vitrina = screen.getByRole('region', { name: 'Vitrina de trofeos' });
    expect(within(vitrina).getByRole('button', { name: 'Ver Dark Charizard' })).toBeInTheDocument();
    const medallas = within(vitrina).getAllByRole('listitem').filter((li) => li.classList.contains('medalla-item'));
    expect(medallas.map((m) => m.classList.contains('conseguida'))).toEqual([true, false, true]);
    expect(within(vitrina).getByRole('heading', { name: 'Team Rocket · Ciudad Azulona' })).toBeInTheDocument();
    // Hueco para las organizaciones que llegarán más adelante.
    expect(within(vitrina).getByText(/Próximas organizaciones/)).toBeInTheDocument();
  });

  it('sin trofeos, la carta estrella es una silueta', () => {
    abrirGuarida();
    const vitrina = screen.getByRole('region', { name: 'Vitrina de trofeos' });
    expect(within(vitrina).getByRole('img', { name: 'Carta estrella sin conseguir' })).toBeInTheDocument();
  });

  it('«Ver tutorial otra vez» vuelve a activar el tutorial del primer duelo', () => {
    conProgreso({ tutorialVisto: true });
    abrirGuarida();
    fireEvent.click(boton('Ver tutorial otra vez'));
    expect(useProgreso.getState().progreso.tutorialVisto).toBe(false);
    expect(guardado().tutorialVisto).toBe(false);
    expect(screen.getByText('El tutorial saldrá en tu próximo duelo.')).toBeInTheDocument();
    expect(boton('Ver tutorial otra vez')).toBeDisabled();
  });

  it('borrar el progreso pide confirmación y borra también la run guardada', () => {
    conProgreso({ reputacion: 200, mejoras: ['plan-b'], coleccion: ['base5-4'] });
    localStorage.setItem(CLAVE_RUN, '{}');
    abrirGuarida();
    fireEvent.click(boton('Borrar todo el progreso'));
    expect(screen.getByRole('alertdialog')).toHaveTextContent(/No se puede deshacer/);
    fireEvent.click(boton('Cancelar'));
    expect(useProgreso.getState().progreso.reputacion).toBe(200);
    fireEvent.click(boton('Borrar todo el progreso'));
    fireEvent.click(boton('Sí, borrar todo'));
    expect(useProgreso.getState().progreso).toEqual(PROGRESO_VACIO);
    expect(localStorage.getItem(CLAVE_PROGRESO)).toBeNull();
    expect(localStorage.getItem(CLAVE_RUN)).toBeNull();
    expect(screen.getByText('Progreso borrado.')).toBeInTheDocument();
    fireEvent.click(boton('Volver al inicio'));
    expect(screen.getByText(`0 de ${CARTAS_ROBABLES.length} robadas`)).toBeInTheDocument();
  });
});

describe('Fondos de ambiente', () => {
  const fondos = () => [...document.querySelectorAll('.fondo-pantalla [data-lugar]')].map((e) => e.getAttribute('data-lugar'));

  it('inicio en el casino (y la colección en el escondite), guarida en el escondite y selección de run en la calle', () => {
    render(<App />);
    expect(fondos()).toEqual(['casino', 'escondite']);
    expect(document.querySelector('.fondo-pantalla')).toHaveAttribute('aria-hidden', 'true');
    fireEvent.click(boton(/^Guarida/));
    expect(fondos()).toEqual(['escondite']);
    fireEvent.click(boton('Volver al inicio'));
    fireEvent.click(boton(/^Nueva run/));
    expect(fondos()).toEqual(['calle']);
    fireEvent.click(boton('Infiltrarse'));
    expect(fondos()).toEqual(['calle']);
  });
});

describe('Selección de run', () => {
  it('marca la run A como completada y avisa de que llegarán más organizaciones', () => {
    conProgreso({ runsCompletadas: ['run-a'] });
    render(<App />);
    fireEvent.click(boton(/^Nueva run/));
    expect(screen.getByText('Completada')).toBeInTheDocument();
    expect(screen.getByText('Las demás organizaciones llegarán más adelante.')).toBeInTheDocument();
    expect(boton('Volver a infiltrarse')).toBeInTheDocument();
    const tarjeta = screen.getByRole('heading', { name: 'Team Rocket' }).closest('li')!;
    expect(within(tarjeta).getByText('Era original')).toBeInTheDocument();
    expect(within(tarjeta).getByRole('list', { name: 'Medallas' })).toBeInTheDocument();
  });

  it('el resto de organizaciones salen como «Próximamente», sin botón', () => {
    render(<App />);
    fireEvent.click(boton(/^Nueva run/));
    const proximas = screen.getAllByText('Próximamente').map((e) => e.closest('li')!);
    expect(proximas).toHaveLength(7);
    expect(proximas.map((li) => within(li).getByRole('heading').textContent)).toContain('Team Plasma');
    for (const li of proximas) expect(within(li).queryByRole('button')).not.toBeInTheDocument();
    fireEvent.click(boton('Volver al inicio'));
    expect(screen.getByRole('heading', { level: 1, name: 'Golpe Maestro' })).toBeInTheDocument();
  });

  it('sin completar no hay sello ni aviso', () => {
    render(<App />);
    fireEvent.click(boton(/^Nueva run/));
    expect(screen.queryByText('Completada')).not.toBeInTheDocument();
    expect(screen.getByText('Nueva')).toBeInTheDocument();
    expect(boton('Infiltrarse')).toBeInTheDocument();
  });

  it('con Contactos y Bolsillo secreto se eligen el mazo y la carta antes de empezar', async () => {
    const { useRun } = await import('../run/almacen');
    useRun.getState().salir();
    conProgreso({ mejoras: ['contactos', 'bolsillo-secreto'], coleccion: ['base5-4', 'base5-36'] });
    render(<App />);
    fireEvent.click(boton(/^Nueva run/));
    fireEvent.click(boton('Infiltrarse'));
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Ladrona' } });
    fireEvent.click(boton('Empezar'));
    expect(screen.getByRole('heading', { name: 'Preparativos' })).toBeInTheDocument();
    // Cada mazo dice qué lleva.
    expect(screen.getByLabelText(/Mazo inicial de Lucha/).closest('label')).toHaveTextContent(/\d+ Pokémon · \d+ Entrenadores/);
    fireEvent.click(screen.getByLabelText(/Mazo inicial de Lucha/));
    // La carta estrella de Giovanni no se ofrece.
    expect(screen.queryByRole('button', { name: 'Elegir Dark Charizard' })).not.toBeInTheDocument();
    expect(screen.getByText('0 de 1 carta')).toBeInTheDocument();
    fireEvent.click(boton('Elegir Dark Gloom'));
    expect(boton('Elegir Dark Gloom')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(boton('Empezar'));
    const run = useRun.getState().run!;
    expect(run.mazoInicial).toBe('inicialLucha');
    expect(run.bolsillo).toEqual(['base5-36']);
    expect(run.coleccion).toContain('base5-36');
    useRun.getState().salir();
  });

  it('con el Bolsillo al nivel III se eligen hasta 3 cartas; la cuarta queda bloqueada', async () => {
    const { useRun } = await import('../run/almacen');
    useRun.getState().salir();
    // Dark Gloom, Ekans, Dark Kadabra y The Boss's Way.
    conProgreso({ mejoras: ['bolsillo-secreto'], nivelBolsillo: 3, coleccion: ['base5-36', 'base5-56', 'base5-39', 'base5-73'] });
    render(<App />);
    fireEvent.click(boton(/^Nueva run/));
    fireEvent.click(boton('Infiltrarse'));
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Ladrona' } });
    fireEvent.click(boton('Empezar'));
    expect(screen.getByText(/Elige hasta 3 cartas de tu colección, con nombres distintos/)).toBeInTheDocument();
    for (const nombre of ['Dark Gloom', 'Ekans', 'Dark Kadabra']) fireEvent.click(boton(`Elegir ${nombre}`));
    expect(screen.getByText('3 de 3 cartas')).toBeInTheDocument();
    // La cuarta no se puede elegir: el toque abre su detalle.
    const cuarta = boton("Ver The Boss's Way");
    expect(cuarta).toHaveTextContent('Ya llevas 3');
    // Quitar una deja elegir otra.
    fireEvent.click(boton('Elegir Ekans'));
    fireEvent.click(boton("Elegir The Boss's Way"));
    fireEvent.click(boton('Empezar'));
    const run = useRun.getState().run!;
    expect(run.bolsillo).toEqual(['base5-36', 'base5-39', 'base5-73']);
    expect(run.coleccion.filter((id) => run.bolsillo.includes(id))).toHaveLength(3);
    useRun.getState().salir();
  });
});
