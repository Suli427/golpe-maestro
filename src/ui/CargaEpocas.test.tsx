// Carga del catálogo por época: la interfaz espera a las cartas de una época sin cargar y una
// run guardada no se descarta mientras su época no ha llegado.
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import eraOriginal from '../../data/era-original.json';
import type { Catalogo } from '../cards/catalogo';
import { basicoDeFase2, cargarEpoca, cartaPorId, descargarEpoca, epocaCargada, epocaDeId, registrarEpoca } from '../cards/datos';
import { RUN_A } from '../story/runs';
import { App } from './App';
import { ConEpocas } from './ConEpocas';
import { useProgreso } from './progreso/almacen';
import { useRun } from './run/almacen';
import { CLAVE_RUN, epocasRunGuardada, leerRunGuardada } from './run/guardado';

beforeEach(() => {
  useRun.getState().salir();
  localStorage.clear();
  useProgreso.getState().recargar();
});
afterEach(() => {
  registrarEpoca(eraOriginal as Catalogo);
  useRun.getState().salir();
});

describe('Catálogo por época', () => {
  it('cada carta sabe su época y las evoluciones van por época', () => {
    expect(epocaDeId('base5-4')).toBe('original');
    expect(epocaDeId('ex4-6')).toBe('ex');
    expect(basicoDeFase2('Charizard', 'original')).toBe('Charmander');
    expect(basicoDeFase2("Team Aqua's Walrein", 'ex')).toBe("Team Aqua's Spheal");
    expect(basicoDeFase2("Team Aqua's Walrein", 'original')).toBeNull();
    expect(() => cartaPorId('ex4-999')).toThrow(/No existe la carta ex4-999/);
  });

  it('pedir una carta de una época sin cargar lo dice; cargarEpoca la trae', async () => {
    descargarEpoca('original');
    expect(epocaCargada('original')).toBe(false);
    expect(() => cartaPorId('base1-4')).toThrow(/no está cargada/);
    await cargarEpoca('original');
    expect(cartaPorId('base1-4').nombre).toBe('Charizard');
  });

  it('ConEpocas avisa mientras carga y después enseña el contenido', async () => {
    descargarEpoca('original');
    // El contenido es un componente: solo lee la carta cuando se pinta.
    const Nombre = () => <p>{cartaPorId('base1-4').nombre}</p>;
    render(
      <ConEpocas epocas={['original']}>
        <Nombre />
      </ConEpocas>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Cargando cartas…');
    expect(await screen.findByText('Charizard')).toBeInTheDocument();
  });

  it('una run guardada no se borra mientras su época no está cargada, y el inicio la ofrece al cargarla', async () => {
    useRun.getState().empezar(RUN_A, 'Ladrona', {}, 5);
    act(() => useRun.getState().salir());
    const guardada = localStorage.getItem(CLAVE_RUN);
    expect(guardada).not.toBeNull();
    descargarEpoca('original');
    expect(epocasRunGuardada()).toEqual(['original']);
    expect(leerRunGuardada()).toBeNull();
    expect(localStorage.getItem(CLAVE_RUN)).toBe(guardada);
    render(<App />);
    // Mientras se comprueba, no se puede empezar otra run (no se avisaría de que se pierde esta).
    expect(screen.getByRole('button', { name: /Nueva run/ })).toBeDisabled();
    expect(await screen.findByRole('region', { name: 'Run en curso' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Nueva run/ })).toBeEnabled();
  });
});
