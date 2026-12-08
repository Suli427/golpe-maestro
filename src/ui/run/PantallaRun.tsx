// Pantallas de la run: selección, nombre, preparativos, editor del mazo y el reparto de la
// escena actual (las escenas con ambiente están en Escenas.tsx, el botín en Botin.tsx y el
// final en FinRun.tsx). Los textos de la historia vienen del JSON de la run.

import { useCallback, useState, type FormEvent } from 'react';
import type { TipoEnergia } from '../../cards/catalogo';
import { MAX_COPIAS, TAMANO_MAZO } from '../../engine/mazo';
import {
  MAX_NOMBRE,
  validarMazoRun,
  validarNombre,
  type DefinicionRun,
  type Escena,
  type EstadoRun,
} from '../../run';
import { cartasParaBolsillo, mazosDisponibles, opcionesDeRun, type EleccionInicio } from '../../progreso';
import datosGuarida from '../../story/guarida.json';
import { RUNS } from '../../story/runs';
import { cartaDeCatalogo, textoDe } from '../catalogo';
import { CartaVisible, PuntoEnergia } from '../duelo/Cartas';
import { DetalleCarta } from '../duelo/Paneles';
import { useProgreso } from '../progreso/almacen';
import { useRun } from './almacen';
import { Botin } from './Botin';
import { Decision, Dialogo, Narracion, PrevioDuelo } from './Escenas';
import { FinRun } from './FinRun';
import './run.css';

const TIPOS_ZONA: TipoEnergia[] = ['Planta', 'Fuego', 'Agua', 'Rayo', 'Psíquico', 'Lucha'];

/**
 * Elige la run y después el nombre del protagonista. `alSalir` se llama al volver y al
 * empezar (al terminar la run se vuelve al inicio).
 */
export function SeleccionRun({ alSalir }: { alSalir: () => void }) {
  const [elegida, setElegida] = useState<DefinicionRun | null>(null);
  const completadas = useProgreso((s) => s.progreso.runsCompletadas);
  if (elegida) return <NombreProtagonista def={elegida} alVolver={() => setElegida(null)} alEmpezar={alSalir} />;
  return (
    <main className="run transicion">
      <h1>Elige un golpe</h1>
      <ul className="lista-runs">
        {RUNS.map(({ definicion, descripcion }) => {
          const completada = completadas.includes(definicion.id);
          return (
            <li key={definicion.id} className={`tarjeta-run${completada ? ' run-completada' : ''}`}>
              <h2>
                {definicion.nombre}
                {completada && <span className="sello-completada">Completada</span>}
              </h2>
              <p>{descripcion}</p>
              <button type="button" className="boton-run" onClick={() => setElegida(definicion)}>
                {completada ? 'Volver a infiltrarse' : 'Infiltrarse'}
              </button>
            </li>
          );
        })}
      </ul>
      {completadas.length > 0 && <p className="nota aviso-runs">{datosGuarida.avisoRuns}</p>}
      <button type="button" className="boton-run-secundario" onClick={alSalir}>
        Volver
      </button>
    </main>
  );
}

/**
 * Pantalla para escribir el nombre del protagonista (1 a 16 caracteres, sin vacíos). Con las
 * mejoras Contactos o Bolsillo secreto, después se eligen el mazo y la carta del bolsillo.
 */
function NombreProtagonista({ def, alVolver, alEmpezar }: { def: DefinicionRun; alVolver: () => void; alEmpezar: () => void }) {
  const empezar = useRun((s) => s.empezar);
  const progreso = useProgreso((s) => s.progreso);
  const [nombre, setNombre] = useState('');
  const [tocado, setTocado] = useState(false);
  const [preparando, setPreparando] = useState<string | null>(null);
  const valido = validarNombre(nombre);
  const hayPreparativos = mazosDisponibles(progreso, def).length > 1 || cartasParaBolsillo(progreso, def).length > 0;
  const lanzar = (n: string, eleccion: EleccionInicio) => {
    empezar(def, n, opcionesDeRun(progreso, def, eleccion));
    alEmpezar();
  };
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    setTocado(true);
    if (!valido) return;
    if (hayPreparativos) setPreparando(valido);
    else lanzar(valido, {});
  };
  if (preparando) {
    return <Preparativos def={def} alVolver={() => setPreparando(null)} alEmpezar={(eleccion) => lanzar(preparando, eleccion)} />;
  }
  return (
    <main className="run escena-nombre transicion">
      <h1>¿Cómo te llamas?</h1>
      <p className="nota">Así te llamarán en el {def.nombre}. Puedes usar entre 1 y {MAX_NOMBRE} caracteres.</p>
      <form className="formulario-nombre" onSubmit={enviar} noValidate>
        <label htmlFor="nombre-protagonista">Nombre</label>
        <input
          id="nombre-protagonista"
          className="campo-nombre"
          value={nombre}
          maxLength={MAX_NOMBRE}
          autoComplete="off"
          autoFocus
          aria-invalid={tocado && !valido}
          aria-describedby="error-nombre"
          onChange={(e) => setNombre(e.target.value)}
        />
        <p id="error-nombre" className="error-nombre" role="alert">
          {tocado && !valido ? 'Escribe un nombre de 1 a 16 caracteres.' : ''}
        </p>
        <button type="submit" className="boton-run" disabled={!valido}>
          Empezar
        </button>
      </form>
      <button type="button" className="boton-run-secundario" onClick={alVolver}>
        Volver
      </button>
    </main>
  );
}

/** Elección del mazo inicial (Contactos) y de la carta del Bolsillo secreto antes de empezar. */
function Preparativos({ def, alVolver, alEmpezar }: { def: DefinicionRun; alVolver: () => void; alEmpezar: (eleccion: EleccionInicio) => void }) {
  const progreso = useProgreso((s) => s.progreso);
  const mazos = mazosDisponibles(progreso, def);
  const candidatas = cartasParaBolsillo(progreso, def);
  const [mazo, setMazo] = useState(mazos[0] ?? '');
  const [bolsillo, setBolsillo] = useState<string | null>(null);
  const [detalle, setDetalle] = useState<string | null>(null);
  const cerrar = useCallback(() => setDetalle(null), []);
  return (
    <main className="run preparativos transicion">
      <h1>Preparativos</h1>
      {mazos.length > 1 && (
        <fieldset className="elegir-mazo">
          <legend>Mazo inicial</legend>
          {mazos.map((clave) => {
            const m = def.mazos[clave];
            if (!m) return null;
            return (
              <label key={clave} className={`opcion-mazo${mazo === clave ? ' elegida' : ''}`}>
                <input type="radio" name="mazo-inicial" value={clave} checked={mazo === clave} onChange={() => setMazo(clave)} />
                <span className="nombre-mazo">{m.nombre}</span>
                <span className="tipos-mazo">
                  {m.tiposEnergia.map((t) => (
                    <PuntoEnergia key={t} tipo={t} />
                  ))}
                  {m.tiposEnergia.join(', ')}
                </span>
              </label>
            );
          })}
        </fieldset>
      )}
      {candidatas.length > 0 && (
        <fieldset className="elegir-bolsillo">
          <legend>Bolsillo secreto</legend>
          <p className="nota">Elige 1 carta de tu colección: entra en tu colección de la run y podrás ponerla en el mazo con el editor.</p>
          <ul className="cartas-bolsillo">
            <li>
              <button type="button" className={`sin-bolsillo${bolsillo === null ? ' elegida' : ''}`} aria-pressed={bolsillo === null} onClick={() => setBolsillo(null)}>
                Ninguna
              </button>
            </li>
            {candidatas.map((id) => (
              <li key={id}>
                <CartaVisible id={id} clase={`carta-bolsillo${bolsillo === id ? ' elegida' : ''}`} verDetalle={setDetalle} alPulsar={() => setBolsillo(id)} pulsada={bolsillo === id}>
                  <span>{textoDe(id).nombre}</span>
                </CartaVisible>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      <button type="button" className="boton-run" onClick={() => alEmpezar({ mazoInicial: mazo, bolsillo })}>
        Empezar
      </button>
      <button type="button" className="boton-run-secundario" onClick={alVolver}>
        Volver
      </button>
      {detalle && <DetalleCarta id={detalle} alCerrar={cerrar} />}
    </main>
  );
}

/** Orden del editor: Pokémon por tipo y nombre, después Entrenadores y Energías. */
function ordenEditor(a: string, b: string): number {
  const ca = cartaDeCatalogo(a);
  const cb = cartaDeCatalogo(b);
  const grupo = (c: typeof ca) => (c.categoria === 'Pokémon' ? 0 : c.categoria === 'Entrenador' ? 1 : 2);
  const tipo = (c: typeof ca) => (c.categoria === 'Pokémon' ? [...TIPOS_ZONA, 'Incoloro'].indexOf(c.tipos[0] ?? 'Incoloro') : 0);
  return grupo(ca) - grupo(cb) || tipo(ca) - tipo(cb) || textoDe(a).nombre.localeCompare(textoDe(b).nombre, 'es');
}

function contar(ids: readonly string[]): Record<string, number> {
  const mapa: Record<string, number> = {};
  for (const id of ids) mapa[id] = (mapa[id] ?? 0) + 1;
  return mapa;
}

function EditorMazo({ escena, run, verDetalle }: { escena: Extract<Escena, { tipo: 'mazo' }>; run: EstadoRun; verDetalle: VerDetalle }) {
  const guardar = useRun((s) => s.guardarMazo);
  const erroresGuardado = useRun((s) => s.errores);
  const [enMazo, setEnMazo] = useState(() => contar(run.mazo));
  const [tipos, setTipos] = useState<TipoEnergia[]>(run.tiposEnergia);
  const tengo = contar(run.coleccion);
  const ids = Object.keys(tengo).sort(ordenEditor);
  const mazo = ids.flatMap((id) => Array.from({ length: enMazo[id] ?? 0 }, () => id));
  const errores = validarMazoRun(run.coleccion, mazo, tipos);
  // Copias por nombre: el límite de 2 es por nombre, no por id.
  const porNombre = contar(mazo.map((id) => cartaDeCatalogo(id).nombre));

  const cambiar = (id: string, delta: number) => setEnMazo((m) => ({ ...m, [id]: Math.max(0, (m[id] ?? 0) + delta) }));
  const alternarTipo = (t: TipoEnergia) =>
    setTipos((ts) => (ts.includes(t) ? ts.filter((x) => x !== t) : ts.length < 2 ? [...ts, t] : ts));

  return (
    <main className="run escena-mazo transicion">
      <h1>Tu mazo</h1>
      <p>{escena.texto}</p>
      <section aria-label="Zona de Energía">
        <h2>Zona de Energía (1 o 2 tipos)</h2>
        <div className="tipos-zona">
          {TIPOS_ZONA.map((t) => (
            <button key={t} type="button" className="boton-tipo" aria-pressed={tipos.includes(t)} onClick={() => alternarTipo(t)}>
              <PuntoEnergia tipo={t} tamano={14} /> {t}
            </button>
          ))}
        </div>
      </section>
      <p className="contador-mazo" aria-live="polite">
        {mazo.length} / {TAMANO_MAZO} cartas
      </p>
      <ul className="lista-editor" aria-label="Tu colección">
        {ids.map((id) => {
          const n = enMazo[id] ?? 0;
          const nombre = textoDe(id).nombre;
          const llenoPorNombre = (porNombre[cartaDeCatalogo(id).nombre] ?? 0) >= MAX_COPIAS;
          return (
            <li key={id} className={n > 0 ? 'fila-editor en-mazo' : 'fila-editor'}>
              <CartaVisible id={id} clase="carta-editor" verDetalle={verDetalle}>
                <span className="nombre-editor">{nombre}</span>
              </CartaVisible>
              <span className="copias-editor" aria-label={`${n} en el mazo de ${tengo[id]} que tienes`}>
                {n}/{tengo[id]}
              </span>
              <button type="button" className="boton-copia" aria-label={`Quitar ${nombre}`} disabled={n === 0} onClick={() => cambiar(id, -1)}>
                −
              </button>
              <button
                type="button"
                className="boton-copia"
                aria-label={`Añadir ${nombre}`}
                disabled={n >= (tengo[id] ?? 0) || llenoPorNombre}
                onClick={() => cambiar(id, 1)}
              >
                +
              </button>
            </li>
          );
        })}
      </ul>
      {(errores.length > 0 || erroresGuardado.length > 0) && (
        <ul className="errores-mazo" role="alert">
          {(errores.length > 0 ? errores : erroresGuardado).map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <button type="button" className="boton-run boton-fijo" disabled={errores.length > 0} onClick={() => guardar(mazo, tipos)}>
        Guardar y seguir
      </button>
    </main>
  );
}

/** Abre el detalle de una carta (id de catálogo). */
type VerDetalle = (id: string) => void;

/** Pantalla de la escena actual de la run (el duelo se dibuja aparte, en App) y el detalle de carta abierto. */
export function PantallaRun({ alIrAGuarida }: { alIrAGuarida: () => void }) {
  const [detalle, setDetalle] = useState<string | null>(null);
  const cerrarDetalle = useCallback(() => setDetalle(null), []);
  return (
    <>
      <EscenaActual verDetalle={setDetalle} alIrAGuarida={alIrAGuarida} />
      {detalle && <DetalleCarta id={detalle} alCerrar={cerrarDetalle} />}
    </>
  );
}

function EscenaActual({ verDetalle, alIrAGuarida }: { verDetalle: VerDetalle; alIrAGuarida: () => void }) {
  const def = useRun((s) => s.def);
  const run = useRun((s) => s.run);
  if (!def || !run) return null;
  if (run.resultado) return <FinRun def={def} run={run} verDetalle={verDetalle} alIrAGuarida={alIrAGuarida} />;
  const escena = def.escenas[run.escena];
  if (!escena) return null;
  switch (escena.tipo) {
    case 'narracion':
      return <Narracion key={run.escena} escena={escena} def={def} run={run} />;
    case 'dialogo':
      return <Dialogo key={run.escena} escena={escena} def={def} run={run} />;
    case 'decision':
      return <Decision escena={escena} def={def} run={run} />;
    case 'duelo':
      return <PrevioDuelo escena={escena} def={def} run={run} />;
    case 'botin':
      return <Botin key={run.escena} escena={escena} def={def} run={run} verDetalle={verDetalle} />;
    case 'mazo':
      return <EditorMazo key={run.escena} escena={escena} run={run} verDetalle={verDetalle} />;
  }
}
