// Estado de la run en curso para la interfaz (Zustand). Envuelve las funciones puras de
// src/run y arranca los duelos en el almacén del duelo. La run vive en memoria: el guardado
// entre sesiones llega en la fase 6.

import { create } from 'zustand';
import type { TipoEnergia } from '../../cards/catalogo';
import type { Resultado } from '../../engine';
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
  type EfectoDecision,
  type Escena,
  type EstadoObjetivo,
  type EstadoRun,
} from '../../run';
import { useColeccion } from '../coleccion/almacen';
import { useDuelo } from '../duelo/almacen';

export interface AlmacenRun {
  def: DefinicionRun | null;
  run: EstadoRun | null;
  /** Línea del diálogo actual. */
  linea: number;
  /** true mientras se juega el duelo de la escena actual. */
  enDuelo: boolean;
  /** Errores del último intento de guardar el mazo. */
  errores: string[];

  /** Empieza la run con el nombre del protagonista (ya validado con `validarNombre`). */
  empezar(def: DefinicionRun, nombre: string, semilla?: number): void;
  /** Siguiente línea de diálogo o, al final, siguiente escena. */
  continuar(): void;
  decidir(efecto: EfectoDecision): void;
  empezarDuelo(): void;
  terminarDuelo(resultado: Resultado, estados: readonly EstadoObjetivo[]): void;
  elegirBotin(id: string): void;
  guardarMazo(mazo: readonly string[], tipos: readonly TipoEnergia[]): void;
  salir(): void;
}

export const useRun = create<AlmacenRun>()((set, get) => {
  /** Aplica una transición pura de la run y reinicia lo que depende de la escena. */
  const cambiar = (f: (run: EstadoRun, def: DefinicionRun) => EstadoRun) => {
    const { run, def } = get();
    if (!run || !def) return;
    const nuevo = f(run, def);
    // Lo que entra en el botín pasa a la colección en el acto, aunque la run fracase después.
    if (nuevo.botin.length > run.botin.length) useColeccion.getState().marcar(nuevo.botin.slice(run.botin.length));
    set({ run: nuevo, linea: 0, errores: [] });
  };

  return {
    def: null,
    run: null,
    linea: 0,
    enDuelo: false,
    errores: [],

    empezar(def, nombre, semilla = Math.floor(Math.random() * 2 ** 31)) {
      set({ def, run: crearRun(def, semilla, nombre), linea: 0, enDuelo: false, errores: [] });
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

    decidir(efecto) {
      cambiar((run, def) => decidir(run, def, efecto));
    },

    empezarDuelo() {
      const { run, def } = get();
      if (!run || !def) return;
      const preparado = prepararDuelo(run, def);
      set({ run: preparado.run, enDuelo: true });
      useDuelo.getState().iniciar({
        run: {
          config: preparado.config,
          nombres: {
            jugador: conNombre(def.personajes[PROTAGONISTA]?.nombre ?? run.nombre, run.nombre),
            rival: def.personajes[preparado.quien]?.nombre ?? preparado.rival.nombre,
          },
          objetivos: preparado.objetivos,
          textosResultado: def.resultadoDuelo,
          alTerminar: (resultado, estados) => get().terminarDuelo(resultado, estados),
        },
      });
    },

    terminarDuelo(resultado, estados) {
      cambiar((run, def) => terminarDuelo(run, def, resultado, estados));
      set({ enDuelo: false });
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
      set({ def: null, run: null, linea: 0, enDuelo: false, errores: [] });
    },
  };
});

/** Escena actual de la run (null si no hay run o ha terminado). */
export function escenaDe(estado: Pick<AlmacenRun, 'run' | 'def'>): Escena | null {
  return estado.run && estado.def ? escenaActual(estado.run, estado.def) : null;
}
