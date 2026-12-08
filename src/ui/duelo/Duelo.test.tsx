// Pantalla de duelo: se pinta, los botones aplican acciones, las decisiones se resuelven
// desde el panel y la IA juega su turno paso a paso.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cartaJugable } from '../../cards/registro';
import { crearIA } from '../../ai';
import { quienActua, validarMazo } from '../../engine';
import { ID, estadoDePrueba, type JugadorDePrueba } from '../../engine/pruebas/ayudas';
import { App } from '../App';
import { PAUSA_IA_MS, useDuelo } from './almacen';
import { Duelo } from './Duelo';
import { JUGADOR, RIVAL } from './mazos';

const NEUTRO = 'base1-18'; // Dragonair, 80 PS, sin Debilidad
const DCE = 'base1-96';

function montar(j0: JugadorDePrueba, j1: JugadorDePrueba) {
  useDuelo.getState().iniciar({ estado: estadoDePrueba({ jugadores: [j0, j1] }) });
  return render(<Duelo />);
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Pantalla de duelo', () => {
  it('se pinta con el rival, tu campo, la Zona de Energía, la mano y los botones', () => {
    montar(
      { activo: { id: ID.hitmonchan, energias: ['Lucha'] }, banca: [ID.machop], mano: [ID.rattata, 'base1-91'], tiposEnergia: ['Lucha'], energiaDisponible: 'Lucha' },
      { activo: NEUTRO, banca: [ID.diglett] },
    );
    expect(screen.getByText(RIVAL.nombre)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Dragonair, 80 de 80 PS/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Hitmonchan, 70 de 70 PS/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Zona de Energía: ahora Lucha, siguiente Lucha/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /^Atacar con Puñetazo/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /^Atacar con Golpe Especial/ })).toBeDisabled();
    const mano = screen.getByLabelText('Tu mano');
    expect(within(mano).getAllByRole('button')).toHaveLength(2);
    expect(screen.getByText('Partidario disponible', { exact: false })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Terminar turno' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Retirar (2)' })).toBeDisabled();
  });

  it('desde la página de inicio se entra al duelo y el aviso de fans sigue visible', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Duelo de prueba' }));
    expect(screen.getByText(RIVAL.nombre)).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toHaveTextContent(/proyecto de fans no oficial/i);
    expect(screen.getByRole('region', { name: 'Prepara tu equipo' })).toBeInTheDocument();
  });

  it('un ataque desde su botón cambia el estado', () => {
    montar({ activo: { id: ID.hitmonchan, energias: ['Lucha'] } }, { activo: NEUTRO });
    fireEvent.click(screen.getByRole('button', { name: /^Atacar con Puñetazo/ }));
    expect(useDuelo.getState().estado.jugadores[1].activo?.dano).toBe(20);
    expect(screen.getByRole('button', { name: /^Dragonair, 60 de 80 PS/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Último evento/ })).toHaveTextContent(/Turno 4|Dragonair recibe 20/);
  });

  it('una decisión se resuelve desde el panel (Fire Spin: 2 Energías, también equivalentes)', () => {
    montar({ activo: { id: ID.charizard, energias: ['Fuego', 'Fuego', 'Fuego', 'Fuego'], especiales: [DCE] } }, { activo: 'base1-3' });
    fireEvent.click(screen.getByRole('button', { name: /^Atacar con Fire Spin/ }));
    const panel = screen.getByRole('region', { name: /^Decisión/ });
    expect(within(panel).getByText('Decides tú')).toBeInTheDocument();
    const confirmar = within(panel).getByRole('button', { name: 'Confirmar' });
    const opciones = within(panel).getAllByRole('checkbox');
    expect(opciones).toHaveLength(3);
    // La segunda Energía Fuego es equivalente a la primera: el panel envía la combinación válida.
    fireEvent.click(opciones[1]!);
    expect(confirmar).toBeDisabled();
    fireEvent.click(opciones[2]!);
    expect(confirmar).toBeEnabled();
    fireEvent.click(confirmar);
    expect(screen.queryByRole('region', { name: /^Decisión/ })).not.toBeInTheDocument();
    const estado = useDuelo.getState().estado;
    expect(estado.jugadores[1].activo?.dano).toBe(100);
    expect(estado.jugadores[0].activo?.energias.map((e) => e.tipo)).toEqual(['Fuego', 'Fuego', 'Fuego']);
  });

  it('tocar la Zona y después un Pokémon une la Energía', () => {
    montar({ activo: ID.machop, banca: [ID.diglett], tiposEnergia: ['Lucha'], energiaDisponible: 'Lucha' }, { activo: NEUTRO });
    fireEvent.click(screen.getByRole('button', { name: /^Zona de Energía/ }));
    expect(screen.getByRole('status')).toHaveTextContent('Toca un Pokémon');
    fireEvent.click(screen.getByRole('button', { name: /^Diglett/ }));
    expect(useDuelo.getState().estado.jugadores[0].banca[0]?.energias).toEqual([{ tipo: 'Lucha', carta: null }]);
  });

  it('la IA juega su turno paso a paso, con una pausa entre acciones', () => {
    montar({ activo: ID.machop, tiposEnergia: ['Lucha'] }, { activo: { id: ID.hitmonchan, energias: ['Lucha'] }, tiposEnergia: ['Lucha'] });
    fireEvent.click(screen.getByRole('button', { name: 'Terminar turno' }));
    expect(useDuelo.getState().estado.jugadorActual).toBe(1);
    // Nada ocurre hasta la pausa; después, una acción cada vez.
    const antes = useDuelo.getState().historial.length;
    act(() => vi.advanceTimersByTime(PAUSA_IA_MS - 1));
    expect(useDuelo.getState().historial.length).toBe(antes);
    let pasos = 0;
    while (useDuelo.getState().estado.jugadorActual === 1 && pasos < 20) {
      act(() => vi.advanceTimersByTime(PAUSA_IA_MS));
      pasos++;
    }
    // Une la Energía de la Zona y ataca con Jab: dos acciones.
    expect(pasos).toBe(2);
    expect(useDuelo.getState().estado.jugadores[0].activo?.dano).toBe(20);
    expect(screen.getByRole('button', { name: 'Terminar turno' })).toBeEnabled();
  });

  it('el detalle de carta marca el texto en inglés y el historial se abre desde la franja', () => {
    montar({ activo: { id: ID.hitmonchan, energias: ['Lucha'] }, mano: ['base1-91', 'base1-71'] }, { activo: NEUTRO });
    // Computer Search sigue sin traducir: se marca. Bill ya está en español.
    fireEvent.keyDown(screen.getByRole('button', { name: /^Computer Search/ }), { key: 'i' });
    const detalle = screen.getByRole('dialog', { name: 'Computer Search' });
    expect(within(detalle).getByText(/Texto en inglés/)).toBeInTheDocument();
    fireEvent.click(within(detalle).getByRole('button', { name: 'Cerrar' }));
    fireEvent.keyDown(screen.getByRole('button', { name: /^Bill/ }), { key: 'i' });
    const bill = screen.getByRole('dialog', { name: 'Bill' });
    expect(within(bill).queryByText(/Texto en inglés/)).not.toBeInTheDocument();
    expect(within(bill).getByText(/Roba 2 cartas/)).toBeInTheDocument();
    fireEvent.click(within(bill).getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Clic derecho sobre una carta de la mano o un Pokémon en juego: detalle, sin menú del navegador.
    const menu = fireEvent.contextMenu(screen.getByRole('button', { name: /^Bill/ }));
    expect(menu).toBe(false); // preventDefault
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Bill' })).getByRole('button', { name: 'Cerrar' }));
    fireEvent.contextMenu(screen.getByRole('button', { name: /^Hitmonchan,/ }));
    expect(screen.getByRole('dialog', { name: 'Hitmonchan' })).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cerrar' }));

    fireEvent.click(screen.getByRole('button', { name: /^Atacar con Puñetazo/ }));
    fireEvent.click(screen.getByRole('button', { name: /Abrir el historial/ }));
    const historial = screen.getByRole('dialog', { name: 'Historial de la partida' });
    expect(within(historial).getByText('Hitmonchan usa Puñetazo')).toBeInTheDocument();
    expect(within(historial).getByText('Dragonair recibe 20 de daño')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('al terminar la partida muestra el resultado y permite jugar otra vez', () => {
    // Jab con Debilidad deja KO al último Pokémon del rival.
    montar({ activo: { id: ID.hitmonchan, energias: ['Lucha'] } }, { activo: ID.rattata });
    fireEvent.click(screen.getByRole('button', { name: /^Atacar con Puñetazo/ }));
    const fin = screen.getByRole('dialog', { name: 'Victoria' });
    fireEvent.click(within(fin).getByRole('button', { name: 'Jugar otra vez' }));
    expect(useDuelo.getState().estado.fase).toBe('preparacion');
    expect(screen.getByRole('region', { name: 'Prepara tu equipo' })).toBeInTheDocument();
  });
});

describe('Partidas completas', () => {
  it('la pantalla se pinta en todos los momentos de partidas completas con los mazos fijos', () => {
    for (const semilla of [11, 12, 13]) {
      useDuelo.getState().iniciar({ semilla });
      const { unmount } = render(<Duelo />);
      // El humano juega con la IA para recorrer preparaciones, decisiones, KO y el final.
      const humano = crearIA();
      for (let pasos = 0; useDuelo.getState().estado.fase !== 'terminado'; pasos++) {
        if (pasos > 600) throw new Error('La partida no termina');
        const { vista, legales, estado } = useDuelo.getState();
        if (legales.length > 0 && quienActua(estado).includes(0)) {
          act(() => useDuelo.getState().enviar(humano.elegir(vista, legales)));
        } else {
          act(() => vi.advanceTimersByTime(PAUSA_IA_MS));
        }
      }
      expect(screen.getByRole('dialog', { name: /Victoria|Derrota|Empate/ })).toBeInTheDocument();
      unmount();
    }
  });
});

describe('Mazos del duelo de prueba', () => {
  it('son legales y todas sus cartas están implementadas', () => {
    for (const lado of [JUGADOR, RIVAL]) {
      expect(lado.mazo).toHaveLength(20);
      expect(validarMazo(lado.mazo)).toEqual([]);
      expect(lado.mazo.every((c) => cartaJugable(c))).toBe(true);
    }
  });
});
