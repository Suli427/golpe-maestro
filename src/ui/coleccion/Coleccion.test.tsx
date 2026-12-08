import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { CARTAS_ROBABLES, CLAVE_COLECCION, VERSION_COLECCION, escribirColeccion, leerColeccion, useColeccion } from './almacen';

const guardar = (datos: unknown) => localStorage.setItem(CLAVE_COLECCION, JSON.stringify(datos));

describe('Colección: guardado', () => {
  beforeEach(() => {
    localStorage.clear();
    useColeccion.getState().recargar();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('incluye las cartas de los mazos rivales y la carta estrella', () => {
    expect(CARTAS_ROBABLES).toContain('base5-4'); // Dark Charizard
    expect(CARTAS_ROBABLES).toContain('base5-36'); // Dark Gloom
    expect(new Set(CARTAS_ROBABLES).size).toBe(CARTAS_ROBABLES.length);
  });

  it('guarda con número de versión y lo vuelve a leer', () => {
    useColeccion.getState().marcar(['base5-4', 'base5-36', 'base5-4']);
    expect(JSON.parse(localStorage.getItem(CLAVE_COLECCION)!)).toEqual({ version: VERSION_COLECCION, robadas: ['base5-4', 'base5-36'] });
    expect(leerColeccion()).toEqual(['base5-4', 'base5-36']);
  });

  it('ignora las cartas que no se pueden robar', () => {
    // Rattata (base1-61) solo está en el mazo inicial: no se roba.
    expect(CARTAS_ROBABLES).not.toContain('base1-61');
    useColeccion.getState().marcar(['base1-61', 'base5-36']);
    expect(useColeccion.getState().robadas).toEqual(['base5-36']);
    useColeccion.getState().marcar(['no-existe']);
    expect(useColeccion.getState().robadas).not.toContain('no-existe');
  });

  it('descarta datos rotos, de otra versión o con ids desconocidos', () => {
    localStorage.setItem(CLAVE_COLECCION, '{no es json');
    expect(leerColeccion()).toEqual([]);
    guardar({ version: VERSION_COLECCION + 1, robadas: ['base5-4'] });
    expect(leerColeccion()).toEqual([]);
    guardar({ version: VERSION_COLECCION, robadas: 'base5-4' });
    expect(leerColeccion()).toEqual([]);
    guardar(null);
    expect(leerColeccion()).toEqual([]);
    guardar({ version: VERSION_COLECCION, robadas: ['base5-4', 'inventada', 7] });
    expect(leerColeccion()).toEqual(['base5-4']);
  });

  it('si localStorage falla al leer o al escribir, sigue funcionando en memoria', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('cuota llena');
    });
    expect(leerColeccion()).toEqual([]);
    expect(escribirColeccion(['base5-4'])).toBe(false);
    expect(() => useColeccion.getState().marcar(['base5-4'])).not.toThrow();
    expect(useColeccion.getState().robadas).toEqual(['base5-4']);
  });
});

describe('Colección: pantalla de inicio', () => {
  beforeEach(() => {
    localStorage.clear();
    useColeccion.getState().recargar();
  });

  it('cuenta las robadas, muestra siluetas «???» y abre el detalle de las robadas', () => {
    useColeccion.getState().marcar(['base5-4']);
    render(<App />);
    const coleccion = screen.getByRole('region', { name: 'Colección' });
    expect(within(coleccion).getByText(`1 de ${CARTAS_ROBABLES.length} robadas`)).toBeInTheDocument();
    expect(within(coleccion).getAllByRole('img', { name: 'Carta sin robar' })).toHaveLength(CARTAS_ROBABLES.length - 1);
    expect(within(coleccion).queryByText('Dark Gloom')).not.toBeInTheDocument();
    fireEvent.click(within(coleccion).getByRole('button', { name: 'Ver Dark Charizard' }));
    expect(screen.getByRole('dialog', { name: 'Dark Charizard' })).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('empieza vacía sin datos guardados', () => {
    render(<App />);
    expect(screen.getByText(`0 de ${CARTAS_ROBABLES.length} robadas`)).toBeInTheDocument();
  });
});
