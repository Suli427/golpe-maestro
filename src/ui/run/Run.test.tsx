import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Resultado } from '../../engine';
import { App } from '../App';
import { useDuelo } from '../duelo/almacen';
import { useRun } from './almacen';

const boton = (nombre: string | RegExp) => screen.getByRole('button', { name: nombre });

/** Termina el duelo en curso con el resultado dado (sin jugarlo). */
function terminarDuelo(resultado: Resultado) {
  act(() => {
    useDuelo.setState((s) => ({
      estado: { ...s.estado, fase: 'terminado', resultado },
      vista: { ...s.vista, fase: 'terminado', resultado },
      legales: [],
    }));
  });
}

/** Desde el inicio hasta la pantalla previa al primer duelo. */
function hastaElPrimerDuelo(opcion: RegExp) {
  render(<App />);
  fireEvent.click(boton('Empezar una run'));
  fireEvent.click(boton('Infiltrarse'));
  fireEvent.click(boton('Continuar'));
  fireEvent.click(boton(opcion));
  fireEvent.click(boton('Guardar y seguir'));
  fireEvent.click(boton('Siguiente'));
  fireEvent.click(boton('Siguiente'));
  fireEvent.click(boton('Continuar'));
}

describe('Run en la interfaz', () => {
  beforeEach(() => {
    useRun.getState().salir();
  });

  it('la decisión de reclutamiento explica el coste de cada opción', () => {
    render(<App />);
    fireEvent.click(boton('Empezar una run'));
    fireEvent.click(boton('Infiltrarse'));
    expect(screen.getByText(/caja fuerte/)).toBeInTheDocument();
    fireEvent.click(boton('Continuar'));
    expect(boton(/Presentar credenciales falsas/)).toHaveTextContent(/el rival empieza con 4 cartas/);
    expect(boton(/Sobornar/)).toHaveTextContent(/1 punto.*una carta menos de botín/);
    expect(boton(/Ganarte el puesto/)).toHaveTextContent(/una carta más de botín/);
    expect(screen.getByRole('contentinfo')).toHaveTextContent(/proyecto de fans no oficial/i);
  });

  it('recorre recluta: diálogo, objetivos, duelo con indicador, botín y editor', async () => {
    hastaElPrimerDuelo(/Ganarte el puesto/);

    // Previa del duelo: rival, objetivos, decisión y reintentos.
    expect(screen.getByRole('heading', { name: /Duelo contra Recluta/ })).toBeInTheDocument();
    expect(screen.getByText('Gana antes de tu turno 8')).toBeInTheDocument();
    expect(screen.getByText('Deja fuera de combate a Dark Gloom')).toBeInTheDocument();
    expect(screen.getByText(/Reintentos: 2 de 2/)).toBeInTheDocument();
    fireEvent.click(boton('Empezar duelo'));

    // Duelo: indicador pequeño de objetivos que se despliega.
    const indicador = boton(/Objetivos de atraco: 0 de 2 cumplidos/);
    fireEvent.click(indicador);
    expect(within(screen.getByRole('list', { name: 'Objetivos de atraco' })).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();

    terminarDuelo({ tipo: 'victoria', ganador: 0, motivo: 'puntos' });
    fireEvent.click(boton('Continuar'));

    // Diálogo de victoria (2 líneas) y botín: Ganarte el puesto da 2 elecciones.
    fireEvent.click(boton('Siguiente'));
    fireEvent.click(boton('Continuar'));
    expect(screen.getByRole('heading', { name: 'Botín' })).toBeInTheDocument();
    expect(screen.getByText(/Te quedan 2 elecciones/)).toBeInTheDocument();
    const opciones = screen.getAllByRole('button', { name: /^Llevarte/ });
    expect(opciones).toHaveLength(3);
    // Las cartas entran bloqueadas un momento.
    expect(opciones[0]).toBeDisabled();
    await waitFor(() => expect(opciones[0]).toBeEnabled());
    // Clic derecho: abre el detalle sin elegir.
    fireEvent.contextMenu(opciones[1]!);
    const detalle = screen.getByRole('dialog');
    fireEvent.click(within(detalle).getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(useRun.getState().run?.botin).toHaveLength(0);
    fireEvent.click(opciones[0]!);
    expect(screen.getByText(/última elección/)).toBeInTheDocument();
    // Un segundo toque justo después no elige otra carta: las nuevas están bloqueadas.
    const nuevas = screen.getAllByRole('button', { name: /^Llevarte/ });
    fireEvent.click(nuevas[0]!);
    expect(useRun.getState().run?.botin).toHaveLength(1);
    await waitFor(() => expect(nuevas[0]).toBeEnabled());
    fireEvent.click(nuevas[0]!);
    expect(screen.getByRole('heading', { name: 'Te llevas' })).toBeInTheDocument();
    expect(useRun.getState().run?.botin).toHaveLength(2);
    fireEvent.click(boton('Continuar'));

    // Editor: quitar una carta deja el mazo en 19 y no deja guardar; volver a ponerla, sí.
    expect(screen.getByRole('heading', { name: 'Tu mazo' })).toBeInTheDocument();
    // Detalle de carta en el editor: con «i» y con clic derecho.
    fireEvent.keyDown(boton('Ver Abra'), { key: 'i' });
    expect(screen.getByRole('dialog', { name: 'Abra' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.contextMenu(boton('Ver Kadabra'));
    expect(screen.getByRole('dialog', { name: 'Kadabra' })).toHaveTextContent(/PS/);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cerrar' }));
    fireEvent.click(boton('Quitar Abra'));
    expect(screen.getByText('19 / 20 cartas')).toBeInTheDocument();
    expect(boton('Guardar y seguir')).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent(/20/);
    fireEvent.click(boton('Añadir Abra'));
    // Dos tipos como máximo: con Psíquico y Agua marcados, Fuego no se añade.
    fireEvent.click(boton(/Agua/));
    fireEvent.click(boton(/Fuego/));
    expect(boton(/Fuego/)).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(boton('Guardar y seguir'));
    expect(useRun.getState().run?.tiposEnergia).toEqual(['Psíquico', 'Agua']);
    expect(screen.getByText(/Un recluta nuevo/)).toBeInTheDocument();
  });

  it('una derrota gasta un reintento y vuelve al mismo duelo', () => {
    hastaElPrimerDuelo(/Presentar credenciales falsas/);
    fireEvent.click(boton('Empezar duelo'));
    expect(useDuelo.getState().estado.jugadores[1].mano).toHaveLength(4);
    terminarDuelo({ tipo: 'victoria', ganador: 1, motivo: 'puntos' });
    expect(screen.getByRole('dialog', { name: 'Derrota' })).toBeInTheDocument();
    fireEvent.click(boton('Continuar'));
    fireEvent.click(boton('Siguiente'));
    fireEvent.click(boton('Continuar'));
    expect(screen.getByText(/Reintentos: 1 de 2/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Duelo contra Recluta/ })).toBeInTheDocument();
  });

  it('la pantalla final resume la run y vuelve al inicio', () => {
    hastaElPrimerDuelo(/Sobornar/);
    act(() => {
      useRun.setState((s) => ({ run: { ...s.run!, resultado: 'fracaso', reintentos: 0 } }));
    });
    expect(screen.getByRole('heading', { name: 'Golpe fallido' })).toBeInTheDocument();
    expect(screen.getByText('Reintentos usados').nextElementSibling).toHaveTextContent('2 de 2');
    expect(screen.getByText(/manos vacías/)).toBeInTheDocument();
    fireEvent.click(boton('Volver al inicio'));
    expect(screen.getByRole('heading', { level: 1, name: 'Golpe Maestro' })).toBeInTheDocument();
  });
});
