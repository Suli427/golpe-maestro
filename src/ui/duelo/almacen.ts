// Estado de la pantalla de duelo (Zustand). Hace de controlador: guarda el estado completo
// del motor, pero los componentes solo leen la vista del humano, sus acciones legales y
// los eventos que él puede ver.

import { create } from 'zustand';
import { crearIA } from '../../ai';
import {
  accionesLegalesDe,
  aplicarAccion,
  crearDuelo,
  esLegal,
  eventosVisibles,
  quienActua,
  vistaJugador,
  type Accion,
  type ConfigDuelo,
  type EstadoDuelo,
  type IdJugador,
  type Jugador,
  type Participante,
  type Resultado,
  type VistaJugador,
} from '../../engine';
import { crearRng } from '../../engine/rng';
import {
  SEGUIMIENTO_INICIAL,
  cartasPropias,
  evaluarObjetivos,
  seguirEventos,
  type EstadoObjetivo,
  type Lugar,
  type Objetivo,
  type SeguimientoObjetivos,
} from '../../run';
import { efectosDeEventos, type EfectoVisual } from './efectos';
import { JUGADOR, RIVAL, TEXTOS_RESULTADO } from './mazos';
import { HUMANO, IA, crearNombres, describirEvento } from './textos';

/** Pausa entre las acciones de la IA, para que se puedan seguir. */
export const PAUSA_IA_MS = 600;

/** Lo que el humano tiene seleccionado antes de completar una acción. */
export type Seleccion =
  | { tipo: 'mano'; carta: string }
  | { tipo: 'zona' }
  | { tipo: 'retirada' };

export interface LineaHistorial {
  id: number;
  texto: string;
  /** true si empieza un turno (se resalta en el historial). */
  inicioTurno: boolean;
}

/** Duelo que forma parte de una run: configuración, objetivos y a quién avisar al terminar. */
export interface DueloDeRun {
  config: ConfigDuelo;
  nombres: { jugador: string; rival: string };
  objetivos: Objetivo[];
  textosResultado: Record<'victoria' | 'derrota' | 'empate', string>;
  /** Lugar de la escena del duelo: su dibujo es el fondo de la pantalla. */
  lugar: Lugar;
  /** Se llama con «Continuar» en el panel final. */
  alTerminar(resultado: Resultado, estados: readonly EstadoObjetivo[]): void;
}

/** Lo que hace falta para seguir un duelo guardado (ver src/ui/run/guardado.ts). */
export interface DueloRestaurable {
  estado: EstadoDuelo;
  conocidas: Record<string, string>;
  historial: { texto: string; inicioTurno: boolean }[];
  ultima: string[];
  seguimiento: SeguimientoObjetivos;
  estadosObjetivos: EstadoObjetivo[];
}

export interface AlmacenDuelo {
  /** Estado completo del motor: solo lo usa el almacén. */
  estado: EstadoDuelo;
  vista: VistaJugador;
  legales: Accion[];
  /** Id de catálogo de cada carta que el humano ha llegado a ver. */
  conocidas: Record<string, string>;
  historial: LineaHistorial[];
  /** Textos de la última acción, para la franja. */
  ultima: string[];
  seleccion: Seleccion | null;
  /** Carta (id de catálogo) cuyo detalle está abierto. */
  detalle: string | null;
  /** Carta (id de catálogo) bajo el ratón o con el foco: el panel de detalle de escritorio. */
  senalada: string | null;
  historialAbierto: boolean;
  /** Jugador cuya pila de descartes está abierta (información pública). */
  descarteAbierto: IdJugador | null;
  ia: Participante;
  nombres: { jugador: string; rival: string };
  textosResultado: Record<'victoria' | 'derrota' | 'empate', string>;
  /** Duelo de una run en curso; null en el duelo de prueba. */
  run: DueloDeRun | null;
  /** Objetivos de atraco y su estado, a partir de los eventos que ve el humano. */
  objetivos: Objetivo[];
  estadosObjetivos: EstadoObjetivo[];
  seguimiento: SeguimientoObjetivos;
  /** Efectos visuales de la última acción (daño, KO, monedas, Energía, cartas a la mano). */
  efectos: EfectoVisual[];

  /** Empieza un duelo nuevo con los mazos fijos (o con el estado dado, en los tests). */
  iniciar(opciones?: { semilla?: number; estado?: EstadoDuelo; ia?: Participante; run?: DueloDeRun }): void;
  /**
   * Sigue un duelo de run guardado: estado del motor y lo que el humano había visto. La IA
   * empieza con la memoria vacía. Lanza si el estado guardado no se puede usar.
   */
  restaurar(guardado: DueloRestaurable, run: DueloDeRun): void;
  /** Panel final de un duelo de run: avisa a la run del resultado. */
  continuar(): void;
  /** Aplica una acción del humano. Ignora las que no son legales. */
  enviar(accion: Accion): void;
  /** Juega una carta que pide un Pokémon de destino y responde la decisión con él. */
  jugarConDestino(carta: string, destino: string): void;
  /** Aplica una acción de la IA si le toca actuar. Devuelve si actuó. */
  pasoIA(): boolean;
  seleccionar(seleccion: Seleccion | null): void;
  verDetalle(carta: string | null): void;
  senalar(carta: string | null): void;
  abrirHistorial(abierto: boolean): void;
  abrirDescarte(jugador: IdJugador | null): void;
}

let contadorLineas = 0;

function derivar(estado: EstadoDuelo) {
  return { estado, vista: vistaJugador(estado, HUMANO), legales: accionesLegalesDe(estado, HUMANO) };
}

/**
 * Estado vacío antes del primer duelo. El almacén se crea al importarse, antes de que se cargue
 * ninguna época del catálogo, así que no monta el duelo de prueba hasta `iniciar` (el duelo solo
 * se pinta después de `iniciar` o `restaurar`).
 */
function sinDuelo(): EstadoDuelo {
  const jugador = (): Jugador => ({
    mazo: [],
    mano: [],
    descarte: [],
    activo: null,
    banca: [],
    tiposEnergia: ['Lucha'],
    energiaDisponible: null,
    energiaSiguiente: 'Lucha',
    puntos: 0,
    preparado: false,
    haRetirado: false,
    partidarioJugado: false,
    energiaEspecialJugada: false,
    poderesUsados: [],
  });
  return {
    definiciones: {},
    instancias: {},
    jugadores: [jugador(), jugador()],
    primerJugador: 0,
    jugadorActual: 0,
    turno: 0,
    fase: 'preparacion',
    pendientesSustituir: [],
    trasSustituir: null,
    cola: [],
    contexto: null,
    decision: null,
    resultado: null,
    rng: crearRng(1),
  };
}

/** ¿Debe actuar la IA? */
export function leTocaALaIA(estado: EstadoDuelo): boolean {
  return estado.fase !== 'terminado' && quienActua(estado).includes(IA);
}

export const useDuelo = create<AlmacenDuelo>()((set, get) => {
  const aplicar = (accion: Accion) => {
    const { estado, conocidas, historial, objetivos } = get();
    const resultado = aplicarAccion(estado, accion);
    const visibles = eventosVisibles(resultado.estado, resultado.eventos, HUMANO);
    const nuevasConocidas = { ...conocidas, ...visibles.cartas, ...vistaJugador(resultado.estado, HUMANO).cartas };
    const nombres = crearNombres(nuevasConocidas);
    const lineas: LineaHistorial[] = [];
    for (const evento of visibles.eventos) {
      const texto = describirEvento(evento, nombres);
      if (texto) lineas.push({ id: ++contadorLineas, texto, inicioTurno: evento.tipo === 'inicioTurno' });
    }
    const vistaNueva = vistaJugador(resultado.estado, HUMANO);
    const seguimiento = seguirEventos(get().seguimiento, visibles.eventos, nuevasConocidas, HUMANO, cartasPropias(vistaNueva));
    set({
      ...derivar(resultado.estado),
      seguimiento,
      estadosObjetivos: evaluarObjetivos(objetivos, seguimiento, resultado.estado.resultado ?? null, HUMANO),
      conocidas: nuevasConocidas,
      historial: [...historial, ...lineas],
      ultima: lineas.length > 0 ? lineas.map((l) => l.texto) : get().ultima,
      seleccion: null,
      efectos: efectosDeEventos(visibles.eventos, HUMANO),
    });
  };

  const inicial = sinDuelo();

  return {
    ...derivar(inicial),
    conocidas: { ...vistaJugador(inicial, HUMANO).cartas },
    historial: [],
    ultima: ['Coloca tu Activo y tu Banca'],
    seleccion: null,
    detalle: null,
    senalada: null,
    historialAbierto: false,
    descarteAbierto: null,
    ia: crearIA(),
    nombres: { jugador: JUGADOR.nombre, rival: RIVAL.nombre },
    textosResultado: TEXTOS_RESULTADO,
    run: null,
    objetivos: [],
    estadosObjetivos: [],
    seguimiento: SEGUIMIENTO_INICIAL,
    efectos: [],

    iniciar(opciones = {}) {
      const run = opciones.run ?? null;
      const estado =
        opciones.estado ??
        crearDuelo(
          run?.config ?? {
            mazos: [JUGADOR.mazo, RIVAL.mazo],
            tiposEnergia: [JUGADOR.tiposEnergia, RIVAL.tiposEnergia],
            semilla: opciones.semilla ?? Math.floor(Math.random() * 2 ** 31),
          },
        );
      const objetivos = run?.objetivos ?? [];
      set({
        run,
        nombres: run?.nombres ?? { jugador: JUGADOR.nombre, rival: RIVAL.nombre },
        textosResultado: run?.textosResultado ?? TEXTOS_RESULTADO,
        objetivos,
        seguimiento: SEGUIMIENTO_INICIAL,
        estadosObjetivos: evaluarObjetivos(objetivos, SEGUIMIENTO_INICIAL, null, HUMANO),
        ...derivar(estado),
        conocidas: { ...vistaJugador(estado, HUMANO).cartas },
        historial: [],
        ultima: [estado.fase === 'preparacion' ? 'Coloca tu Activo y tu Banca' : `Turno ${estado.turno}`],
        seleccion: null,
        detalle: null,
        senalada: null,
        historialAbierto: false,
        descarteAbierto: null,
        efectos: [],
        ia: opciones.ia ?? crearIA(),
      });
    },

    restaurar(guardado, run) {
      const derivado = derivar(guardado.estado);
      if (guardado.estadosObjetivos.length !== run.objetivos.length) throw new Error('Los objetivos guardados no son los del duelo.');
      set({
        run,
        nombres: run.nombres,
        textosResultado: run.textosResultado,
        objetivos: run.objetivos,
        seguimiento: { ...SEGUIMIENTO_INICIAL, ...guardado.seguimiento },
        estadosObjetivos: guardado.estadosObjetivos,
        ...derivado,
        conocidas: { ...guardado.conocidas, ...derivado.vista.cartas },
        historial: guardado.historial.map((l) => ({ id: ++contadorLineas, texto: l.texto, inicioTurno: l.inicioTurno })),
        ultima: guardado.ultima,
        seleccion: null,
        detalle: null,
        senalada: null,
        historialAbierto: false,
        descarteAbierto: null,
        efectos: [],
        ia: crearIA(),
      });
    },

    continuar() {
      const { run, estado, estadosObjetivos } = get();
      if (!run || !estado.resultado) return;
      run.alTerminar(estado.resultado, estadosObjetivos);
    },

    enviar(accion) {
      if (accion.jugador !== HUMANO || !esLegal(accion, get().legales)) return;
      aplicar(accion);
    },

    jugarConDestino(carta, destino) {
      get().enviar({ tipo: 'jugarCarta', jugador: HUMANO, carta });
      const decision = get().estado.decision;
      if (decision?.jugador === HUMANO && decision.validas.some((v) => v.length === 1 && v[0] === destino)) {
        get().enviar({ tipo: 'decidir', jugador: HUMANO, eleccion: [destino] });
      }
    },

    pasoIA() {
      const { estado, ia } = get();
      if (!leTocaALaIA(estado)) return false;
      const accion = ia.elegir(vistaJugador(estado, IA), accionesLegalesDe(estado, IA));
      if (!esLegal(accion, accionesLegalesDe(estado, IA))) throw new Error('La IA ha elegido una acción ilegal.');
      aplicar(accion);
      return true;
    },

    seleccionar(seleccion) {
      set({ seleccion });
    },

    senalar(senalada) {
      if (get().senalada !== senalada) set({ senalada });
    },
    verDetalle(detalle) {
      set({ detalle });
    },

    abrirHistorial(historialAbierto) {
      set({ historialAbierto });
    },

    abrirDescarte(descarteAbierto) {
      set({ descarteAbierto });
    },
  };
});
