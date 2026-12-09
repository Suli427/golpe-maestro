import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Resultado } from '../../engine';
import { escenaActual } from '../../run';
import { RUN_A } from '../../story/runs';
import { App } from '../App';
import { textoDe } from '../catalogo';
import { useProgreso } from '../progreso/almacen';
import { useDuelo } from '../duelo/almacen';
import { useRun } from './almacen';

const boton = (nombre: string | RegExp) => screen.getByRole('button', { name: nombre });
const NOMBRE = 'Ladrona';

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

/** Toca el panel de la narración o del diálogo para pasar a lo siguiente. */
const tocar = () => fireEvent.click(boton(/Toca para continuar/));

/** Toca el panel o pulsa «Continuar» hasta que `hecho` se cumpla. */
function continuarHasta(hecho: () => boolean) {
  for (let i = 0; i < 40 && !hecho(); i++) {
    const siguiente = screen.queryByRole('button', { name: /Toca para continuar/ }) ?? screen.queryByRole('button', { name: 'Continuar' });
    if (!siguiente) throw new Error('No hay botón para avanzar.');
    fireEvent.click(siguiente);
  }
  if (!hecho()) throw new Error('No se ha llegado.');
}

const hay = (texto: string | RegExp) => () => screen.queryByText(texto) !== null;
const hayBoton = (nombre: string | RegExp) => () => screen.queryByRole('button', { name: nombre }) !== null;

/** Desde el inicio hasta escribir el nombre y empezar la run. */
function empezarRun() {
  render(<App />);
  fireEvent.click(boton(/^Nueva run/));
  fireEvent.click(boton('Infiltrarse'));
  fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: NOMBRE } });
  fireEvent.click(boton('Empezar'));
}

/** Desde el inicio hasta la pantalla previa al primer duelo. */
function hastaElPrimerDuelo(opcion: RegExp) {
  empezarRun();
  continuarHasta(hayBoton(opcion));
  fireEvent.click(boton(opcion));
  continuarHasta(hayBoton('Guardar y seguir'));
  fireEvent.click(boton('Guardar y seguir'));
  continuarHasta(hayBoton('Empezar duelo'));
}

describe('Run en la interfaz', () => {
  beforeEach(() => {
    useRun.getState().salir();
    localStorage.clear();
    useProgreso.getState().recargar();
  });

  it('pide el nombre del protagonista (1 a 16 caracteres) y lo usa en los textos', () => {
    render(<App />);
    fireEvent.click(boton(/^Nueva run/));
    fireEvent.click(boton('Infiltrarse'));
    const campo = screen.getByLabelText('Nombre');
    expect(campo).toHaveAttribute('maxLength', '16');
    expect(boton('Empezar')).toBeDisabled();
    fireEvent.change(campo, { target: { value: '    ' } });
    expect(boton('Empezar')).toBeDisabled();
    fireEvent.submit(campo.closest('form')!);
    expect(screen.getByRole('alert')).toHaveTextContent(/1 a 16 caracteres/);
    fireEvent.change(campo, { target: { value: `  ${NOMBRE} ` } });
    fireEvent.click(boton('Empezar'));
    expect(useRun.getState().run?.nombre).toBe(NOMBRE);
    // Narración con {nombre} sustituido, en párrafos.
    expect(screen.getByText(`El Team Rocket busca reclutas. ${NOMBRE} busca una puerta.`)).toBeInTheDocument();
    expect(screen.queryByText(/\{nombre\}/)).not.toBeInTheDocument();
    // La escena enseña su lugar.
    expect(screen.getByText('Casino · Ciudad Azulona')).toBeInTheDocument();
    // En los diálogos, el nombre es la etiqueta del protagonista; quien habla sale con su cargo y su retrato.
    tocar();
    expect(screen.getByText('Recluta Toni')).toBeInTheDocument();
    expect(screen.getByText('Recluta del turno de noche')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Retrato de Recluta Toni' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /^Progreso de la escena: línea 1 de \d+$/ })).toBeInTheDocument();
    tocar();
    expect(screen.getByText(NOMBRE)).toBeInTheDocument();
    expect(screen.getByText('¿Qué anuncio?')).toBeInTheDocument();
  });

  it('«Saltar escena» pasa a la escena siguiente desde una narración o un diálogo, no en la decisión', () => {
    empezarRun();
    const escena = () => useRun.getState().run!.escena;
    expect(escena()).toBe(0);
    fireEvent.click(boton('Saltar escena'));
    expect(escena()).toBe(1);
    // A mitad de un diálogo salta todas las líneas que quedan.
    tocar();
    fireEvent.click(boton('Saltar escena'));
    expect(escena()).toBe(2);
    while (!screen.queryByRole('button', { name: /Credenciales falsas/ })) fireEvent.click(boton('Saltar escena'));
    expect(screen.queryByRole('button', { name: 'Saltar escena' })).not.toBeInTheDocument();
  });

  it('la decisión explica el coste de cada opción y Toni responde según la elegida', () => {
    empezarRun();
    continuarHasta(hayBoton(/Credenciales falsas/));
    expect(boton(/Credenciales falsas/)).toHaveTextContent(/placa de recluta.*4 cartas en mano/);
    expect(boton(/Soborno/)).toHaveTextContent(/1 punto.*una elección de botín menos/);
    expect(boton(/Ganarte el puesto/)).toHaveTextContent(/una elección de botín más/);
    expect(screen.getByRole('contentinfo')).toHaveTextContent(/proyecto de fans no oficial/i);
    fireEvent.click(boton(/Soborno/));
    expect(screen.getByText(/Yo no he visto nada/)).toBeInTheDocument();
    expect(screen.queryByText(/seguro que en esa foto/)).not.toBeInTheDocument();
  });

  it('recorre a Toni: objetivos con secreto, duelo con indicador, botín y editor', async () => {
    hastaElPrimerDuelo(/Ganarte el puesto/);

    // Previa del duelo: rival, objetivos (el secreto como «???»), decisión y reintentos.
    expect(screen.getByRole('heading', { name: 'Duelo contra Recluta Toni' })).toBeInTheDocument();
    const previa = screen.getByRole('list', { name: 'Objetivos de atraco' });
    expect(within(previa).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('Gana antes de tu turno 8'),
      expect.stringContaining('Deja fuera de combate a Dark Gloom'),
      expect.stringContaining('???'),
    ]);
    expect(previa).not.toHaveTextContent(/Envenenado/);
    expect(screen.getByText(/Reintentos: 2 de 2/)).toBeInTheDocument();
    fireEvent.click(boton('Empezar duelo'));
    // El fondo del duelo es el lugar de su escena: el almacén de Toni.
    expect(useDuelo.getState().run?.lugar).toBe('almacén');
    expect(document.querySelector('.fondo-pantalla [data-lugar]')).toHaveAttribute('data-lugar', 'almacén');

    // Duelo: indicador pequeño con los tres objetivos; el secreto sigue oculto.
    fireEvent.click(boton(/Objetivos de atraco: 0 de 3 cumplidos/));
    const lista = screen.getByRole('list', { name: 'Objetivos de atraco' });
    expect(within(lista).getAllByRole('listitem')).toHaveLength(3);
    expect(lista).toHaveTextContent('???');
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();

    terminarDuelo({ tipo: 'victoria', ganador: 0, motivo: 'puntos' });
    fireEvent.click(boton('Continuar'));

    // Diálogo de victoria y botín: Ganarte el puesto da 2 elecciones.
    continuarHasta(hay('Elige qué te llevas'));
    expect(screen.getByText('Elección 1 de 2')).toBeInTheDocument();
    expect(screen.getByText('+1 por ganarte el puesto')).toBeInTheDocument();
    const abanico = () => within(screen.getByRole('list', { name: 'Cartas que puedes robar' })).getAllByRole('button');
    const opciones = abanico();
    expect(opciones).toHaveLength(3);
    // Con la colección vacía, todas son nuevas; al menos una sirve para tu mazo.
    for (const o of opciones) expect(o.getAttribute('aria-label')).toMatch(/, nueva en tu colección/);
    expect(opciones.some((o) => o.getAttribute('aria-label')!.endsWith(', te sirve'))).toBe(true);
    expect(screen.getByText('Toca una carta para ver su detalle aquí.')).toBeInTheDocument();
    expect(boton('Elige una carta')).toBeDisabled();
    // Clic derecho: abre el detalle sin elegir.
    fireEvent.contextMenu(opciones[1]!);
    const detalle = screen.getByRole('dialog');
    fireEvent.click(within(detalle).getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // Un toque la elige y enseña su detalle debajo, pero no la roba.
    const nombre = (o: HTMLElement) => o.getAttribute('aria-label')!.split(',')[0]!;
    const primera = nombre(opciones[0]!);
    fireEvent.click(opciones[0]!);
    expect(opciones[0]).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('region', { name: `Detalle de ${primera}` })).toBeInTheDocument();
    expect(useRun.getState().run?.botin).toHaveLength(0);
    // Las cartas entran bloqueadas un momento.
    expect(boton(`Robar ${primera}`)).toBeDisabled();
    await waitFor(() => expect(boton(`Robar ${primera}`)).toBeEnabled());
    fireEvent.click(boton(`Robar ${primera}`));
    expect(screen.getByText('Elección 2 de 2')).toBeInTheDocument();
    // Lo elegido entra en la colección en el acto.
    expect(useProgreso.getState().progreso.coleccion).toEqual(useRun.getState().run?.botin);
    // Las nuevas empiezan sin elegir y bloqueadas: un doble toque no roba otra.
    const nuevas = abanico();
    expect(nuevas.every((o) => o.getAttribute('aria-pressed') === 'false')).toBe(true);
    fireEvent.click(nuevas[0]!);
    const segunda = nombre(nuevas[0]!);
    expect(boton(`Robar ${segunda}`)).toBeDisabled();
    expect(useRun.getState().run?.botin).toHaveLength(1);
    await waitFor(() => expect(boton(`Robar ${segunda}`)).toBeEnabled());
    fireEvent.click(boton(`Robar ${segunda}`));
    expect(screen.getByRole('heading', { level: 1, name: 'Te llevas' })).toBeInTheDocument();
    expect(useRun.getState().run?.botin).toHaveLength(2);

    // Narración del pase y editor.
    continuarHasta(hay('Tu mazo'));
    const enMazo = () => screen.getByRole('region', { name: 'En tu mazo' });
    const enColeccion = () => screen.getByRole('region', { name: 'En tu colección' });
    // Contador grande: el mazo inicial está completo y las cartas robadas esperan en la colección.
    expect(screen.getByRole('status', { name: '20 de 20 cartas' })).toHaveTextContent('Mazo completo');
    for (const id of useRun.getState().run!.botin) {
      expect(within(enColeccion()).getAllByRole('button', { name: `Ver ${textoDe(id).nombre}` }).length).toBeGreaterThan(0);
    }
    // Detalle de carta en el editor: con «i» y con clic derecho.
    fireEvent.keyDown(within(enMazo()).getByRole('button', { name: 'Ver Abra' }), { key: 'i' });
    expect(screen.getByRole('dialog', { name: 'Abra' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.contextMenu(within(enMazo()).getByRole('button', { name: 'Ver Kadabra' }));
    expect(screen.getByRole('dialog', { name: 'Kadabra' })).toHaveTextContent(/PS/);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cerrar' }));
    // Quitar una copia: falta una carta y la copia pasa a la colección.
    fireEvent.click(within(enMazo()).getByRole('button', { name: 'Quitar Abra' }));
    expect(screen.getByRole('status', { name: '19 de 20 cartas' })).toBeInTheDocument();
    expect(boton('Guardar y seguir')).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('Falta 1 carta.');
    fireEvent.click(within(enColeccion()).getByRole('button', { name: 'Añadir Abra' }));
    expect(within(enColeccion()).queryByRole('button', { name: 'Ver Abra' })).not.toBeInTheDocument();
    // Una de más: sobra una carta.
    const anadir = within(enColeccion())
      .getAllByRole('button', { name: /^Añadir / })
      .find((b) => !(b as HTMLButtonElement).disabled)!;
    const robada = anadir.getAttribute('aria-label')!.slice('Añadir '.length);
    fireEvent.click(anadir);
    expect(screen.getByRole('status', { name: '21 de 20 cartas' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Sobra 1 carta.');
    fireEvent.click(within(enMazo()).getByRole('button', { name: `Quitar ${robada}` }));
    // Filtros por tipo: con «Entrenadores y Energías» no se ven los Pokémon.
    const filtros = screen.getByRole('group', { name: 'Filtrar por tipo' });
    fireEvent.click(within(filtros).getByRole('button', { name: 'Entrenadores y Energías' }));
    expect(within(enMazo()).queryByRole('button', { name: 'Ver Abra' })).not.toBeInTheDocument();
    expect(within(enMazo()).getByRole('button', { name: 'Ver Bill' })).toBeInTheDocument();
    fireEvent.click(within(filtros).getByRole('button', { name: 'Psíquico' }));
    expect(within(enMazo()).getByRole('button', { name: 'Ver Abra' })).toBeInTheDocument();
    expect(within(enMazo()).queryByRole('button', { name: 'Ver Bill' })).not.toBeInTheDocument();
    fireEvent.click(within(filtros).getByRole('button', { name: 'Todas' }));
    const zona = within(screen.getByRole('region', { name: /Zona de Energía/ }));
    // Dos tipos como máximo: con Psíquico y Agua marcados, Fuego no se añade.
    fireEvent.click(zona.getByRole('button', { name: /Agua/ }));
    fireEvent.click(zona.getByRole('button', { name: /Fuego/ }));
    expect(zona.getByRole('button', { name: /Fuego/ })).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(boton('Guardar y seguir'));
    expect(useRun.getState().run?.tiposEnergia).toEqual(['Psíquico', 'Agua']);
    expect(screen.getByText('Planta B2 · Laboratorio')).toBeInTheDocument();
  });

  it('el secreto fallido sigue como «???» durante el duelo y se marca en el panel final; el cumplido se revela', () => {
    hastaElPrimerDuelo(/Credenciales falsas/);
    fireEvent.click(boton('Empezar duelo'));
    // Un Pokémon propio queda Envenenado: el secreto falla, pero no se nota.
    act(() => {
      useDuelo.setState((s) => ({ estadosObjetivos: ['pendiente', 'pendiente', 'fallido'], seguimiento: s.seguimiento }));
    });
    fireEvent.click(boton(/Objetivos de atraco/));
    const lista = screen.getByRole('list', { name: 'Objetivos de atraco' });
    const secreto = within(lista).getAllByRole('listitem')[2]!;
    expect(secreto).toHaveTextContent('???');
    expect(secreto).toHaveClass('objetivo-pendiente');

    act(() => {
      useDuelo.setState({ estadosObjetivos: ['cumplido', 'fallido', 'fallido'] });
    });
    terminarDuelo({ tipo: 'victoria', ganador: 0, motivo: 'puntos' });
    const fin = screen.getByRole('dialog', { name: 'Victoria' });
    const final = within(within(fin).getByRole('list', { name: 'Objetivos de atraco' })).getAllByRole('listitem');
    expect(final[2]).toHaveTextContent('???');
    expect(final[2]).toHaveClass('objetivo-fallido');
  });

  it('el secreto cumplido se revela en el indicador', () => {
    hastaElPrimerDuelo(/Credenciales falsas/);
    fireEvent.click(boton('Empezar duelo'));
    act(() => {
      useDuelo.setState({ estadosObjetivos: ['pendiente', 'pendiente', 'cumplido'] });
    });
    fireEvent.click(boton(/Objetivos de atraco: 1 de 3 cumplidos/));
    expect(screen.getByText(/Gana sin que ninguno de tus Pokémon quede Envenenado/)).toBeInTheDocument();
  });

  it('una derrota gasta un reintento y vuelve al mismo duelo', () => {
    hastaElPrimerDuelo(/Credenciales falsas/);
    fireEvent.click(boton('Empezar duelo'));
    expect(useDuelo.getState().estado.jugadores[1].mano).toHaveLength(4);
    terminarDuelo({ tipo: 'victoria', ganador: 1, motivo: 'puntos' });
    expect(screen.getByRole('dialog', { name: 'Derrota' })).toBeInTheDocument();
    fireEvent.click(boton('Continuar'));
    expect(screen.getByText('¡Ja! ¡A la calle!')).toBeInTheDocument();
    tocar();
    expect(screen.getByText(/saliendo/)).toBeInTheDocument();
    tocar();
    expect(screen.getByText(/Reintentos: 1 de 2/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Duelo contra Recluta Toni' })).toBeInTheDocument();
  });

  it('la pantalla final de fracaso resume la run y vuelve al inicio', () => {
    hastaElPrimerDuelo(/Soborno/);
    act(() => {
      useRun.setState((s) => ({ run: { ...s.run!, resultado: 'fracaso', reintentos: 0 } }));
    });
    expect(screen.getByRole('heading', { name: 'Golpe fallido' })).toBeInTheDocument();
    expect(screen.getByText(/los guardias ya te esperan/)).toBeInTheDocument();
    expect(screen.getByText('0 de 6 objetivos completados. 0 de 3 objetivos secretos completados.')).toBeInTheDocument();
    expect(screen.getByText('Reintentos usados').nextElementSibling).toHaveTextContent('2 de 2');
    expect(screen.getByText(/manos vacías/)).toBeInTheDocument();
    fireEvent.click(boton('Volver al inicio'));
    expect(screen.getByRole('heading', { level: 1, name: 'Golpe Maestro' })).toBeInTheDocument();
  });

  it('la pantalla final de éxito usa el texto del guion y cuenta normales y secretos', () => {
    hastaElPrimerDuelo(/Credenciales falsas/);
    act(() => {
      useRun.setState((s) => ({
        run: {
          ...s.run!,
          resultado: 'exito',
          duelos: [
            { rival: 'recluta', cumplidos: 2, cumplidosSecretos: 1, derrotas: 0 },
            { rival: 'comandante', cumplidos: 1, cumplidosSecretos: 0, derrotas: 0 },
            { rival: 'giovanni', cumplidos: 0, cumplidosSecretos: 1, derrotas: 0 },
          ],
        },
      }));
    });
    expect(screen.getByRole('heading', { name: 'Golpe completado' })).toBeInTheDocument();
    expect(screen.getByText(/tardará semanas en hacer inventario/)).toBeInTheDocument();
    expect(screen.getByText('3 de 6 objetivos completados. 2 de 3 objetivos secretos completados.')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Medallas' })).toBeInTheDocument();
    expect(boton('Volver a la guarida')).toBeInTheDocument();
  });
});

describe('Editor con la colección al máximo', () => {
  beforeEach(() => {
    useRun.getState().salir();
    localStorage.clear();
    useProgreso.getState().recargar();
  });

  it('si todas las cartas de la colección están al máximo de copias, se ve por qué no se puede añadir ninguna', () => {
    // Semilla 8 con «Ganarte el puesto»: las dos cartas robadas a Toni son Bill, y el mazo ya lleva 2.
    const def = RUN_A;
    useRun.getState().empezar(def, NOMBRE, {}, 8);
    for (let i = 0; i < 200; i++) {
      const { run } = useRun.getState();
      const escena = escenaActual(run!, def)!;
      if (escena.tipo === 'mazo' && run!.duelos.length > 0) break;
      act(() => {
        const almacen = useRun.getState();
        if (escena.tipo === 'decision') almacen.decidir('ganarte-puesto');
        else if (escena.tipo === 'mazo') almacen.guardarMazo(run!.mazo, run!.tiposEnergia);
        else if (escena.tipo === 'duelo') {
          almacen.empezarDuelo();
          useRun.getState().terminarDuelo({ tipo: 'victoria', ganador: 0, motivo: 'puntos' }, ['pendiente', 'pendiente', 'pendiente']);
        } else if (escena.tipo === 'botin' && (run!.botinEnCurso?.pendientes ?? 0) > 0) almacen.elegirBotin(run!.botinEnCurso!.opciones[0]!);
        else almacen.continuar();
      });
    }
    expect(useRun.getState().run!.botin.map((id) => textoDe(id).nombre)).toEqual(['Bill', 'Bill']);
    render(<App />);
    const enColeccion = screen.getByRole('region', { name: 'En tu colección' });
    const anadir = within(enColeccion).getAllByRole('button', { name: /^Añadir / });
    expect(anadir.length).toBeGreaterThan(0);
    // Cada carta dice por qué, también al lector de pantalla desde su botón.
    for (const b of anadir) {
      expect(b).toBeDisabled();
      expect(b).toHaveAccessibleDescription(/ya llevas 2 con este nombre/);
    }
    // Y una línea corta explica el límite y cómo cambiar una carta.
    expect(within(enColeccion).getByText(/Ya llevas 2 copias de Bill, el máximo por nombre/)).toHaveTextContent(
      'quita antes una con el mismo nombre de tu mazo',
    );
    // Al quitar un Bill del mazo, la línea desaparece y ya se puede añadir.
    fireEvent.click(within(screen.getByRole('region', { name: 'En tu mazo' })).getByRole('button', { name: 'Quitar Bill' }));
    expect(within(enColeccion).queryByText(/el máximo por nombre/)).not.toBeInTheDocument();
    expect(within(enColeccion).getByRole('button', { name: 'Añadir Bill' })).toBeEnabled();
  });
});
