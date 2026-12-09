// Estado de la run en curso para la interfaz (Zustand). Envuelve las funciones puras de
// src/run, arranca los duelos en el almacén del duelo y guarda la run en localStorage tras
// cada cambio (también durante el duelo), para poder seguirla después. Al terminar la run,
// suma lo conseguido al progreso y borra la run guardada.

import { create } from 'zustand';
import type { TipoEnergia } from '../../cards/catalogo';
import type { Resultado } from '../../engine';
import type { Reputacion } from '../../progreso';
import {
  avanzar,
  crearRun,
  decidir,
  elegirBotin,
  escenaActual,
  conNombre,
  guardarMazo,
  lineasVisibles,
  prepararDuelo,
  PROTAGONISTA,
  terminarDuelo,
  type DefinicionRun,
  type DueloPreparado,
  type EfectoDecision,
  type Escena,
  type EstadoObjetivo,
  type EstadoRun,
  type OpcionesRun,
} from '../../run';
import { useDuelo, type DueloDeRun } from '../duelo/almacen';
import { useProgreso } from '../progreso/almacen';
import { borrarRunGuardada, guardarRun, leerRunGuardada } from './guardado';

export interface AlmacenRun {
  def: DefinicionRun | null;
  run: EstadoRun | null;
  /** Línea del diálogo actual. */
  linea: number;
  /** true mientras se juega el duelo de la escena actual. */
  enDuelo: boolean;
  /** Errores del último intento de guardar el mazo. */
  errores: string[];
  /** Reputación ganada al terminar la run (para la pantalla final). */
  recompensa: Reputacion | null;

  /** Empieza la run con el nombre del protagonista (ya validado con `validarNombre`). */
  empezar(def: DefinicionRun, nombre: string, opciones?: OpcionesRun, semilla?: number): void;
  /** Sigue la run guardada en localStorage. Devuelve false si no hay ninguna válida. */
  reanudar(): boolean;
  /** Siguiente línea de diálogo o, al final, siguiente escena. */
  continuar(): void;
  /** «Saltar escena»: termina la narración o el diálogo actual y pasa a la siguiente escena. */
  saltar(): void;
  decidir(efecto: EfectoDecision): void;
  empezarDuelo(): void;
  terminarDuelo(resultado: Resultado, estados: readonly EstadoObjetivo[]): void;
  elegirBotin(id: string): void;
  guardarMazo(mazo: readonly string[], tipos: readonly TipoEnergia[]): void;
  /** Sale a la pantalla de inicio (una run a medias sigue guardada). */
  salir(): void;
}

const VACIO = { def: null, run: null, linea: 0, enDuelo: false, errores: [], recompensa: null };

/** Datos del duelo preparado para el almacén del duelo. */
function dueloDeRun(
  run: EstadoRun,
  def: DefinicionRun,
  preparado: DueloPreparado,
  alTerminar: DueloDeRun['alTerminar'],
): DueloDeRun {
  return {
    config: preparado.config,
    nombres: {
      jugador: conNombre(def.personajes[PROTAGONISTA]?.nombre ?? run.nombre, run.nombre),
      rival: def.personajes[preparado.quien]?.nombre ?? preparado.rival.nombre,
    },
    objetivos: preparado.objetivos,
    textosResultado: def.resultadoDuelo,
    lugar: def.escenas[run.escena]?.lugar ?? 'casino',
    alTerminar,
  };
}

export const useRun = create<AlmacenRun>()((set, get) => {
  /** Aplica una transición pura de la run y reinicia lo que depende de la escena. */
  const cambiar = (f: (run: EstadoRun, def: DefinicionRun) => EstadoRun) => {
    const { run, def } = get();
    if (!run || !def) return;
    const nuevo = f(run, def);
    // Lo que entra en el botín pasa a la colección en el acto, aunque la run fracase después.
    if (nuevo.botin.length > run.botin.length) useProgreso.getState().marcarRobadas(nuevo.botin.slice(run.botin.length));
    // Al terminar la run se suma lo conseguido (una sola vez) y deja de estar guardada.
    let recompensa = get().recompensa;
    if (nuevo.resultado && !run.resultado) {
      recompensa = useProgreso.getState().terminarRun(nuevo, def);
      borrarRunGuardada();
    }
    set({ run: nuevo, linea: 0, errores: [], recompensa });
  };

  const alTerminar: DueloDeRun['alTerminar'] = (resultado, estados) => get().terminarDuelo(resultado, estados);

  return {
    ...VACIO,

    empezar(def, nombre, opciones = {}, semilla = Math.floor(Math.random() * 2 ** 31)) {
      const run = crearRun(def, semilla, nombre, opciones);
      set({ ...VACIO, def, run });
    },

    reanudar() {
      const guardada = leerRunGuardada();
      if (!guardada) return false;
      const { def, run, linea, duelo } = guardada;
      try {
        // La configuración solo sirve para crear un duelo nuevo; al restaurar no se usa.
        if (duelo) useDuelo.getState().restaurar(duelo, dueloDeRun(run, def, prepararDuelo(run, def), alTerminar));
        set({ ...VACIO, def, run, linea, enDuelo: duelo !== null });
        return true;
      } catch {
        // El duelo guardado no se puede seguir: se descarta la run.
        borrarRunGuardada();
        set({ ...VACIO });
        return false;
      }
    },

    continuar() {
      const { run, def, linea } = get();
      if (!run || !def) return;
      const escena = escenaActual(run, def);
      if (escena?.tipo === 'dialogo' && linea < lineasVisibles(escena.lineas, run.decision).length - 1) {
        set({ linea: linea + 1 });
        return;
      }
      cambiar(avanzar);
    },

    saltar() {
      const { run, def } = get();
      if (!run || !def) return;
      const tipo = escenaActual(run, def)?.tipo;
      // Solo narraciones y diálogos: nunca se salta una decisión, un duelo o un botín.
      if (tipo === 'narracion' || tipo === 'dialogo') cambiar(avanzar);
    },

    decidir(efecto) {
      cambiar((run, def) => decidir(run, def, efecto));
    },

    empezarDuelo() {
      const { run, def } = get();
      if (!run || !def) return;
      const preparado = prepararDuelo(run, def);
      // Primero el duelo y después la run: así el guardado nunca junta la run con el duelo anterior.
      useDuelo.getState().iniciar({ run: dueloDeRun(run, def, preparado, alTerminar) });
      set({ run: preparado.run, enDuelo: true });
    },

    terminarDuelo(resultado, estados) {
      set({ enDuelo: false });
      cambiar((run, def) => terminarDuelo(run, def, resultado, estados));
    },

    elegirBotin(id) {
      cambiar((run, def) => elegirBotin(run, def, id));
    },

    guardarMazo(mazo, tipos) {
      const { run, def } = get();
      if (!run || !def) return;
      const guardado = guardarMazo(run, def, mazo, tipos);
      set(guardado.errores.length > 0 ? { errores: guardado.errores } : { run: guardado.run, linea: 0, errores: [] });
    },

    salir() {
      set({ ...VACIO });
    },
  };
});

/** Guarda la run en curso (y su duelo, si se está jugando). Una run terminada no se guarda. */
export function persistirRun(): void {
  const { run, linea, enDuelo } = useRun.getState();
  if (!run || run.resultado) return;
  const d = useDuelo.getState();
  guardarRun({
    run,
    linea,
    duelo:
      enDuelo && d.run
        ? {
            estado: d.estado,
            conocidas: d.conocidas,
            historial: d.historial.map((l) => ({ texto: l.texto, inicioTurno: l.inicioTurno })),
            ultima: d.ultima,
            seguimiento: d.seguimiento,
            estadosObjetivos: d.estadosObjetivos,
          }
        : null,
  });
}

// Se guarda tras cada cambio de la run y tras cada acción del duelo de la run.
useRun.subscribe((s, antes) => {
  if (s.run !== antes.run || s.linea !== antes.linea || s.enDuelo !== antes.enDuelo) persistirRun();
});
useDuelo.subscribe((s, antes) => {
  if (s.run && s.estado !== antes.estado && useRun.getState().enDuelo) persistirRun();
});

/** Escena actual de la run (null si no hay run o ha terminado). */
export function escenaDe(estado: Pick<AlmacenRun, 'run' | 'def'>): Escena | null {
  return estado.run && estado.def ? escenaActual(estado.run, estado.def) : null;
}
