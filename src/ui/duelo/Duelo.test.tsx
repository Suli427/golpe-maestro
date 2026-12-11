// Pantalla de duelo: se pinta, los botones aplican acciones, las decisiones se resuelven
// desde el panel y la IA juega su turno paso a paso.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cartaJugable } from '../../cards/registro';
import { crearIA } from '../../ai';
import { quienActua, validarMazo } from '../../engine';
import { ID, estadoDePrueba, type JugadorDePrueba } from '../../engine/pruebas/ayudas';
import { App } from '../App';
import type { ConfigDuelo } from '../../engine';
import { PROGRESO_VACIO } from '../../progreso';
import { useProgreso } from '../progreso/almacen';
import { PAUSA_IA_MS, useDuelo, type DueloDeRun } from './almacen';
import { Duelo } from './Duelo';
import { JUGADOR, RIVAL } from './mazos';
import { disposicionPara } from './disposicion';
import { describeLargo } from '../../testsLargos';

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

  it('cada Pokémon es su carta completa con marcadores: PS, daño, Energías, estado y efecto temporal', () => {
    montar(
      { activo: { id: ID.hitmonchan, energias: ['Lucha', 'Lucha'], dano: 30, estados: { rotacion: 'dormido' } }, banca: [ID.machop], mano: [ID.rattata] },
      { activo: NEUTRO },
    );
    const activo = screen.getByRole('button', { name: /^Hitmonchan, 40 de 70 PS, Dormido, 2 Energías/ });
    // La imagen grande, entera (sin recorte), para el Activo; la pequeña para la Banca.
    const imagen = activo.querySelector('img.carta-imagen')!;
    expect(imagen.getAttribute('src')).toMatch(/_hires.png$/);
    expect(screen.getByRole('button', { name: /^Machop/ }).querySelector('img')!.getAttribute('src')).not.toMatch(/_hires/);
    const marcadores = activo.querySelector('.marcadores')!;
    expect(marcadores).toHaveAttribute('aria-hidden', 'true');
    expect(marcadores.querySelector('.marcador-ps')).toHaveTextContent('40/70 PS');
    expect(marcadores.querySelector('.marcador-dano')).toHaveTextContent('−30');
    expect(marcadores.querySelector('.marcador-estado')).toHaveTextContent('Dormido');
    expect(marcadores.querySelectorAll('.punto-energia')).toHaveLength(2);
    // Sin daño no hay marcador de daño.
    expect(screen.getByRole('button', { name: /^Machop/ }).querySelector('.marcador-dano')).toBeNull();
  });

  it('desde la página de inicio se entra al duelo y el aviso de fans sigue visible', async () => {
    render(<App />);
    // El botón carga antes la época del catálogo (aquí ya cargada): el duelo llega tras esperarla.
    // (Con temporizadores falsos, basta con dejar pasar las promesas pendientes.)
    fireEvent.click(screen.getByRole('button', { name: 'Duelo de prueba' }));
    await act(async () => {});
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

  it('una decisión con «hasta» se puede confirmar sin elegir nada (Nightly Garbage Run)', () => {
    // mano: j0-02 Nightly Garbage Run; descarte: j0-03 Machop.
    montar({ activo: ID.machop, mano: ['base5-77'], descarte: [ID.machop] }, { activo: NEUTRO });
    fireEvent.click(screen.getByRole('button', { name: /^Nightly Garbage Run/ }));
    const panel = screen.getByRole('region', { name: /^Decisión/ });
    expect(panel).toHaveTextContent('Elige hasta 1; puedes no elegir ninguna');
    expect(within(panel).getByRole('radio')).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(within(panel).getByRole('button', { name: 'Confirmar' }));
    const estado = useDuelo.getState().estado;
    expect(estado.decision).toBeNull();
    expect(estado.jugadores[0].descarte).toContain('j0-03');
  });

  it('Third Eye pregunta cuántas cartas robar', () => {
    montar({ activo: { id: 'base5-37', energias: ['Psíquico'] }, mazo: [ID.rattata, ID.rattata, ID.rattata] }, { activo: NEUTRO });
    fireEvent.click(screen.getByRole('button', { name: /^Atacar con Third Eye/ }));
    const panel = screen.getByRole('region', { name: /^Decisión/ });
    expect(within(panel).getAllByRole('radio').map((b) => b.textContent)).toEqual(['0 cartas', '1 carta', '2 cartas', '3 cartas']);
    fireEvent.click(within(panel).getByRole('radio', { name: '2 cartas' }));
    fireEvent.click(within(panel).getByRole('button', { name: 'Confirmar' }));
    expect(useDuelo.getState().estado.jugadores[0].mano).toHaveLength(2);
  });

  it('un Estadio jugado desde la mano queda en el tablero, compartido, y abre su carta', () => {
    montar({ activo: ID.machop, mano: ['ex4-78'] }, { activo: NEUTRO });
    expect(screen.queryByRole('button', { name: /^Estadio en juego/ })).toBeNull();
    const carta = screen.getByRole('button', { name: /^Team Aqua Hideout \(Estadio\)/ });
    act(() => {
      fireEvent.click(carta, { detail: 0 });
    });
    const estadio = screen.getByRole('button', { name: 'Estadio en juego: Team Aqua Hideout, tuyo. Ver la carta' });
    fireEvent.click(estadio);
    expect(useDuelo.getState().detalle).toBe('ex4-78');
  });

  it('el contador de descartes abre la pila, de la más reciente a la más antigua, con su detalle', () => {
    // Tu descarte: j0-02 Machop, j0-03 Bill (la más reciente). El del rival: j1-02 Diglett.
    montar({ activo: ID.hitmonchan, descarte: [ID.machop, 'base1-91'] }, { activo: NEUTRO, descarte: [ID.diglett] });
    fireEvent.click(screen.getByRole('button', { name: 'Descarte 2. Ver tu descarte' }));
    const panel = screen.getByRole('dialog', { name: 'Tu descarte (2)' });
    expect(within(panel).getAllByRole('button', { name: /^Ver / }).map((b) => b.getAttribute('aria-label'))).toEqual(['Ver Bill', 'Ver Machop']);
    fireEvent.click(within(panel).getByRole('button', { name: 'Ver Machop' }));
    expect(useDuelo.getState().detalle).toBe(ID.machop);
    // Escape cierra primero el detalle y deja la pila abierta.
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useDuelo.getState().detalle).toBeNull();
    expect(useDuelo.getState().descarteAbierto).toBe(0);
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Tu descarte (2)' })).getByRole('button', { name: 'Cerrar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Descarte 1. Ver el descarte del rival' }));
    expect(within(screen.getByRole('dialog', { name: `Descarte de ${RIVAL.nombre} (1)` })).getByRole('button', { name: 'Ver Diglett' })).toBeInTheDocument();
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

describe('Duelo guiado', () => {
  it('la banda dice qué hacer y marca los pasos del turno', () => {
    montar({ activo: ID.machop, banca: [ID.diglett], mano: [ID.rattata], tiposEnergia: ['Lucha'], energiaDisponible: 'Lucha' }, { activo: NEUTRO });
    const banda = screen.getByRole('status');
    expect(banda).toHaveTextContent('Tu turno · Une una Energía a un Pokémon');
    const pasos = within(screen.getByRole('list', { name: 'Pasos del turno' })).getAllByRole('listitem');
    expect(pasos.map((p) => p.className)).toEqual(['paso-turno paso-actual', 'paso-turno paso-pendiente', 'paso-turno paso-listo']);
    fireEvent.click(screen.getByRole('button', { name: /^Zona de Energía/ }));
    // Con la Zona elegida, lo que no es destino se atenúa.
    expect(screen.getByRole('button', { name: /^Diglett/ })).not.toHaveClass('atenuado');
    expect(screen.getByRole('button', { name: /^Dragonair/ })).not.toHaveClass('atenuado');
    fireEvent.click(screen.getByRole('button', { name: /^Machop/ }));
    expect(screen.getByRole('status')).toHaveTextContent('Tu turno · Juega cartas de tu mano');
    expect(within(screen.getByRole('list', { name: 'Pasos del turno' })).getAllByRole('listitem')[0]).toHaveClass('paso-listo');
  });

  it('bajo un ataque no disponible se explica por qué', () => {
    montar({ activo: { id: ID.hitmonchan, energias: ['Lucha'] }, tiposEnergia: ['Lucha'], energiaDisponible: 'Lucha' }, { activo: NEUTRO });
    const golpe = screen.getByRole('button', { name: /^Atacar con Golpe Especial/ });
    expect(golpe).toBeDisabled();
    expect(golpe).toHaveAccessibleDescription(/^Faltan 2 Energías: 1 Lucha y 1 de cualquier tipo\./);
    expect(screen.getByRole('button', { name: /^Atacar con Puñetazo/ })).not.toHaveAccessibleDescription();
  });

  it('«Terminar turno» pide confirmación si aún puedes atacar y es dorado sin nada útil', () => {
    montar({ activo: { id: ID.hitmonchan, energias: ['Lucha'] } }, { activo: NEUTRO });
    const terminar = screen.getByRole('button', { name: 'Terminar turno' });
    expect(terminar).toHaveClass('boton-terminar-pendiente');
    fireEvent.click(terminar);
    const dialogo = screen.getByRole('alertdialog');
    expect(dialogo).toHaveTextContent('Aún puedes atacar');
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Seguir jugando' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(useDuelo.getState().estado.jugadorActual).toBe(0);
    fireEvent.click(terminar);
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Terminar turno' }));
    expect(useDuelo.getState().estado.jugadorActual).toBe(1);
  });

  it('sin nada útil, «Terminar turno» es dorado y pasa sin preguntar', () => {
    montar({ activo: ID.hitmonchan }, { activo: NEUTRO });
    const terminar = screen.getByRole('button', { name: 'Terminar turno' });
    expect(terminar).toHaveClass('boton-principal');
    fireEvent.click(terminar);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(useDuelo.getState().estado.jugadorActual).toBe(1);
  });

  it('el daño de un ataque se ve flotando sobre el Pokémon', () => {
    montar({ activo: { id: ID.hitmonchan, energias: ['Lucha'] } }, { activo: NEUTRO });
    fireEvent.click(screen.getByRole('button', { name: /^Atacar con Puñetazo/ }));
    expect(document.querySelector('.flotante-dano')).toHaveTextContent('−20');
  });
});

describe('Tutorial del primer duelo', () => {
  const run: DueloDeRun = {
    config: {} as ConfigDuelo,
    nombres: { jugador: 'Tú', rival: 'Recluta' },
    objetivos: [],
    textosResultado: { victoria: 'Ganas', derrota: 'Pierdes', empate: 'Empate' },
    lugar: 'almacén',
    alTerminar: () => {},
  };
  const consejo = () => screen.queryByRole('region', { name: /^Primer duelo · Consejo/ });

  function montarRun(enRun = true) {
    useDuelo.getState().iniciar({
      estado: estadoDePrueba({
        jugadores: [{ activo: ID.machop, banca: [ID.diglett], mano: [ID.rattata], tiposEnergia: ['Lucha'], energiaDisponible: 'Lucha' }, { activo: NEUTRO }],
      }),
      ...(enRun ? { run } : {}),
    });
    return render(<Duelo />);
  }

  beforeEach(() => {
    localStorage.clear();
    useProgreso.getState().recargar();
  });

  it('avanza solo con la Energía, después con «Entendido», y al acabar queda visto', () => {
    montarRun();
    expect(consejo()).toHaveAccessibleName('Primer duelo · Consejo 1 de 5');
    fireEvent.click(screen.getByRole('button', { name: /^Zona de Energía/ }));
    expect(consejo()).toHaveAccessibleName('Primer duelo · Consejo 2 de 5');
    expect(within(consejo()!).queryByRole('button', { name: 'Entendido' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Machop/ }));
    expect(consejo()).toHaveAccessibleName('Primer duelo · Consejo 3 de 5');
    for (const n of [4, 5]) {
      fireEvent.click(screen.getByRole('button', { name: 'Entendido' }));
      expect(consejo()).toHaveAccessibleName(`Primer duelo · Consejo ${n} de 5`);
    }
    expect(useProgreso.getState().progreso.tutorialVisto).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Entendido' }));
    expect(consejo()).not.toBeInTheDocument();
    expect(useProgreso.getState().progreso.tutorialVisto).toBe(true);
  });

  it('si empiezas tú, en tu primer turno sin Energía sale antes un consejo previo', () => {
    useDuelo.getState().iniciar({
      estado: estadoDePrueba({ turno: 1, jugadores: [{ activo: ID.machop, mano: [ID.diglett], tiposEnergia: ['Lucha'] }, { activo: NEUTRO }] }),
      run,
    });
    render(<Duelo />);
    expect(consejo()).toBeNull();
    const previo = screen.getByRole('region', { name: 'Primer duelo · Tu primer turno' });
    expect(previo).toHaveTextContent('Empiezas tú: este turno no hay Energía.');
    fireEvent.click(within(previo).getByRole('button', { name: 'Entendido' }));
    expect(screen.queryByRole('region', { name: /^Primer duelo/ })).not.toBeInTheDocument();
    // No cuenta como visto: los 5 consejos salen cuando haya Energía.
    expect(useProgreso.getState().progreso.tutorialVisto).toBe(false);
  });

  it('«Saltar tutorial» lo marca como visto', () => {
    montarRun();
    fireEvent.click(screen.getByRole('button', { name: 'Saltar tutorial' }));
    expect(consejo()).not.toBeInTheDocument();
    expect(useProgreso.getState().progreso.tutorialVisto).toBe(true);
  });

  it('el fondo es el lugar del duelo de la run; el duelo de prueba, el casino', () => {
    const lugar = () => document.querySelector('.fondo-pantalla [data-lugar]')?.getAttribute('data-lugar');
    const { unmount } = montarRun();
    expect(lugar()).toBe('almacén');
    unmount();
    montarRun(false);
    expect(lugar()).toBe('casino');
  });

  it('no sale si ya se vio ni fuera de una run', () => {
    useProgreso.setState({ progreso: { ...PROGRESO_VACIO, tutorialVisto: true } });
    const { unmount } = montarRun();
    expect(consejo()).not.toBeInTheDocument();
    unmount();
    useProgreso.setState({ progreso: PROGRESO_VACIO });
    montarRun(false);
    expect(consejo()).not.toBeInTheDocument();
  });
});

describeLargo('Partidas completas', () => {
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

/** Simula una pantalla de `ancho` px para las consultas de matchMedia. */
function simularAncho(ancho: number) {
  window.matchMedia = ((consulta: string) => ({
    matches: ancho >= Number(/min-width: (\d+)px/.exec(consulta)?.[1] ?? Infinity),
    media: consulta,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

describe('Disposición según el ancho', () => {
  afterEach(() => {
    // jsdom no trae matchMedia: sin él, la disposición de móvil.
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  it('móvil por debajo de 768 px, tableta hasta 1199 y escritorio desde 1200', () => {
    expect([390, 767, 768, 1024, 1199, 1200, 1920].map(disposicionPara)).toEqual([
      'movil',
      'movil',
      'tableta',
      'tableta',
      'tableta',
      'escritorio',
      'escritorio',
    ]);
  });

  it('en escritorio: tres columnas, historial siempre visible y panel de detalle de la carta señalada', () => {
    simularAncho(1920);
    const { container } = montar(
      { activo: { id: ID.hitmonchan, energias: ['Lucha'] }, banca: [ID.machop], mano: [ID.rattata], tiposEnergia: ['Lucha'], energiaDisponible: 'Lucha' },
      { activo: NEUTRO },
    );
    expect(container.querySelector('.duelo-escritorio')).not.toBeNull();
    const info = screen.getByRole('complementary', { name: 'Información de la partida' });
    const acciones = screen.getByRole('complementary', { name: 'Tus acciones' });
    expect(within(info).getByRole('region', { name: 'Historial' })).toBeInTheDocument();
    expect(within(info).getByText(RIVAL.nombre)).toBeInTheDocument();
    // Los ataques, a la derecha; «Retirar» y «Terminar turno», en el centro debajo de la mano.
    expect(within(acciones).getByRole('button', { name: /^Atacar con Puñetazo/ })).toBeEnabled();
    expect(within(acciones).queryByRole('button', { name: 'Terminar turno' })).not.toBeInTheDocument();
    const terminar = screen.getByRole('button', { name: 'Terminar turno' });
    const barra = terminar.closest('.barra-acciones')!;
    expect(barra.parentElement).toHaveClass('columna-tablero');
    expect(barra.previousElementSibling).toHaveClass('mano');
    expect(within(barra as HTMLElement).getByRole('button', { name: /^Retirar/ })).toBeInTheDocument();
    // La confirmación de «Terminar turno» se abre ahí mismo.
    fireEvent.click(terminar);
    expect(within(barra as HTMLElement).getByRole('alertdialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Seguir jugando' }));
    const detalle = within(acciones).getByRole('region', { name: 'Detalle de la carta' });
    // Sin nada señalado, tu Activo.
    expect(within(detalle).getByRole('heading', { name: 'Hitmonchan' })).toBeInTheDocument();
    // Con el ratón encima de una carta, esa carta; al salir, vuelve.
    const dragonair = screen.getByRole('button', { name: /^Dragonair/ });
    fireEvent.pointerOver(dragonair);
    expect(within(detalle).getByRole('heading', { name: 'Dragonair' })).toBeInTheDocument();
    fireEvent.pointerLeave(dragonair.closest('.columna-tablero')!);
    expect(within(detalle).getByRole('heading', { name: 'Hitmonchan' })).toBeInTheDocument();
    // Con el clic derecho, el detalle va al panel, sin modal.
    fireEvent.contextMenu(screen.getByRole('button', { name: /^Machop/ }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(detalle).getByRole('heading', { name: 'Machop' })).toBeInTheDocument();
    // La mano, en abanico.
    expect(screen.getByLabelText('Tu mano')).toHaveClass('mano-abanico');
  });

  it('en tableta, la disposición de móvil (sin columnas)', () => {
    simularAncho(1024);
    const { container } = montar({ activo: ID.hitmonchan, mano: [ID.rattata] }, { activo: NEUTRO });
    expect(container.querySelector('.duelo-tableta')).not.toBeNull();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    // Los botones, en la barra (fija abajo por CSS).
    expect(screen.getByRole('button', { name: 'Terminar turno' }).closest('.barra-acciones')).not.toBeNull();
  });

  it('las burbujas del tutorial quedan junto a lo que explican en móvil y en escritorio', () => {
    const run: DueloDeRun = {
      config: {} as ConfigDuelo,
      nombres: { jugador: 'Tú', rival: 'Recluta' },
      objetivos: [],
      textosResultado: { victoria: 'Ganas', derrota: 'Pierdes', empate: 'Empate' },
      lugar: 'almacén',
      alTerminar: () => {},
    };
    localStorage.clear();
    useProgreso.getState().recargar();
    const consejo = () => screen.getByRole('region', { name: /^Primer duelo · Consejo/ });
    // Recorre los consejos y devuelve, de cada uno, su columna y sus vecinos.
    const recorrer = () => {
      const iniciar = () =>
        useDuelo.getState().iniciar({
          estado: estadoDePrueba({
            jugadores: [{ activo: ID.machop, banca: [ID.diglett], mano: [ID.rattata], tiposEnergia: ['Lucha'], energiaDisponible: 'Lucha' }, { activo: NEUTRO }],
          }),
          run,
        });
      iniciar();
      const vista = render(<Duelo />);
      const posiciones: string[] = [];
      const anotar = () => {
        const b = consejo();
        const columna = b.closest('.columna-tablero') ? 'tablero' : b.closest('.columna-accion') ? 'accion' : 'unica';
        const vecino = (b.classList.contains('burbuja-arriba') ? b.nextElementSibling : b.previousElementSibling)?.className ?? '';
        posiciones.push(`${columna}:${b.classList.contains('burbuja-arriba') ? 'antes de' : 'tras'} ${vecino.split(' ')[0]}`);
      };
      anotar();
      fireEvent.click(screen.getByRole('button', { name: /^Zona de Energía/ }));
      anotar();
      fireEvent.click(screen.getByRole('button', { name: /^Machop/ }));
      for (let i = 0; i < 3; i++) {
        anotar();
        fireEvent.click(screen.getByRole('button', { name: 'Entendido' }));
      }
      vista.unmount();
      return posiciones;
    };
    expect(recorrer()).toEqual(['unica:tras fila-zona', 'unica:tras zona-propia', 'unica:tras mano', 'unica:tras fila-activo-propio', 'unica:antes de fila-acciones']);
    localStorage.clear();
    useProgreso.getState().recargar();
    simularAncho(1920);
    expect(recorrer()).toEqual([
      'tablero:tras fila-zona',
      'tablero:tras zona-propia',
      'tablero:antes de mano',
      'accion:tras ataques',
      'tablero:antes de fila-acciones',
    ]);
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
