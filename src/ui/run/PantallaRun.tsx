// Pantallas de la run: selección, escenas (narración, diálogo, decisión), previa del duelo,
// botín, editor del mazo y final. Los textos de la historia vienen del JSON de la run.

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { TipoEnergia } from '../../cards/catalogo';
import { MAX_COPIAS, TAMANO_MAZO } from '../../engine/mazo';
import {
  MAX_NOMBRE,
  conNombre,
  lineasVisibles,
  parrafos,
  resumenObjetivos,
  validarMazoRun,
  validarNombre,
  type DefinicionRun,
  type Escena,
  type EstadoRun,
  type Personaje,
} from '../../run';
import { cartasParaBolsillo, mazosDisponibles, opcionesDeRun, type EleccionInicio } from '../../progreso';
import datosGuarida from '../../story/guarida.json';
import { RUNS } from '../../story/runs';
import { cartaDeCatalogo, textoDe } from '../catalogo';
import { CartaVisible, ImagenCarta, PuntoEnergia, usePulsacion } from '../duelo/Cartas';
import { DetalleCarta, ListaObjetivos } from '../duelo/Paneles';
import { useProgreso } from '../progreso/almacen';
import { useRun } from './almacen';
import './run.css';

const TIPOS_ZONA: TipoEnergia[] = ['Planta', 'Fuego', 'Agua', 'Rayo', 'Psíquico', 'Lucha'];

/** Tras mostrar las cartas de botín nuevas, no se pueden elegir durante este tiempo (evita el doble toque). */
export const BLOQUEO_BOTIN_MS = 450;

/** Abre el detalle de una carta (id de catálogo). */
type VerDetalle = (id: string) => void;

/** Carta de botín: un toque la elige; doble toque, pulsación larga, «i» o clic derecho abren su detalle. */
function CartaBotin({ id, bloqueado, alElegir, verDetalle }: { id: string; bloqueado: boolean; alElegir: () => void; verDetalle: VerDetalle }) {
  const pulsacion = usePulsacion(alElegir, () => verDetalle(id));
  const nombre = textoDe(id).nombre;
  return (
    <button type="button" className="carta-botin" disabled={bloqueado} aria-label={`Llevarte ${nombre}`} {...pulsacion}>
      <ImagenCarta id={id} />
      <span>{nombre}</span>
    </button>
  );
}

/**
 * Las cartas de una elección. Se monta de nuevo en cada elección (con `key`): entra con una
 * animación y queda bloqueada un momento, y tras elegir no admite otra elección.
 */
function OpcionesBotin({ opciones, verDetalle }: { opciones: string[]; verDetalle: VerDetalle }) {
  const elegir = useRun((s) => s.elegirBotin);
  const [bloqueado, setBloqueado] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setBloqueado(false), BLOQUEO_BOTIN_MS);
    return () => clearTimeout(t);
  }, []);
  return (
    <ul className="opciones-botin" aria-busy={bloqueado}>
      {opciones.map((id) => (
        <li key={id}>
          <CartaBotin
            id={id}
            bloqueado={bloqueado}
            verDetalle={verDetalle}
            alElegir={() => {
              setBloqueado(true);
              elegir(id);
            }}
          />
        </li>
      ))}
    </ul>
  );
}

/** Personaje con {nombre} ya sustituido (el protagonista se llama como el jugador). */
function personajeDe(def: DefinicionRun, run: EstadoRun, quien: string): Personaje {
  const p = def.personajes[quien] ?? { nombre: quien, color: '#444' };
  return { ...p, nombre: conNombre(p.nombre, run.nombre) };
}

/** Retrato provisional: iniciales en un círculo del color del personaje. */
export function Retrato({ personaje }: { personaje: Personaje }) {
  const palabras = personaje.nombre.split(/\s+/).filter((p) => p.length > 0);
  const mayusculas = palabras.filter((p) => /^\p{Lu}/u.test(p));
  const iniciales = (mayusculas.length > 0 ? mayusculas : palabras)
    .slice(0, 2)
    .map((p) => [...p][0] ?? '')
    .join('')
    .toLocaleUpperCase('es');
  return (
    <span className="retrato" style={{ background: personaje.color }} aria-hidden="true">
      {iniciales}
    </span>
  );
}

/**
 * Elige la run y después el nombre del protagonista. `alSalir` se llama al volver y al
 * empezar (al terminar la run se vuelve al inicio).
 */
export function SeleccionRun({ alSalir }: { alSalir: () => void }) {
  const [elegida, setElegida] = useState<DefinicionRun | null>(null);
  const completadas = useProgreso((s) => s.progreso.runsCompletadas);
  if (elegida) return <NombreProtagonista def={elegida} alVolver={() => setElegida(null)} alEmpezar={alSalir} />;
  return (
    <main className="run">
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
    <main className="run escena-nombre">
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
    <main className="run preparativos">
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

function Narracion({ texto }: { texto: string }) {
  const continuar = useRun((s) => s.continuar);
  return (
    <main className="run escena-narracion">
      {parrafos(texto).map((p, i) => (
        <p key={i} className="texto-narracion">
          {p}
        </p>
      ))}
      <button type="button" className="boton-run" autoFocus onClick={continuar}>
        Continuar
      </button>
    </main>
  );
}

function Dialogo({ escena, def, run }: { escena: Extract<Escena, { tipo: 'dialogo' }>; def: DefinicionRun; run: EstadoRun }) {
  const linea = useRun((s) => s.linea);
  const continuar = useRun((s) => s.continuar);
  const lineas = lineasVisibles(escena.lineas, run.decision);
  const actual = lineas[linea];
  if (!actual) return null;
  const personaje = personajeDe(def, run, actual.quien);
  const ultima = linea === lineas.length - 1;
  return (
    <main className="run escena-dialogo">
      <div className="linea-dialogo" aria-live="polite">
        <Retrato personaje={personaje} />
        <div>
          <p className="quien">
            {personaje.nombre}
            {actual.acotacion && <span className="acotacion"> ({conNombre(actual.acotacion, run.nombre)})</span>}
          </p>
          <p className="texto-dialogo">{conNombre(actual.texto, run.nombre)}</p>
        </div>
      </div>
      <button type="button" className="boton-run" autoFocus onClick={continuar}>
        {ultima ? 'Continuar' : 'Siguiente'}
      </button>
    </main>
  );
}

function Decision({ escena, run }: { escena: Extract<Escena, { tipo: 'decision' }>; run: EstadoRun }) {
  const decidir = useRun((s) => s.decidir);
  return (
    <main className="run escena-decision">
      <h1>{conNombre(escena.texto, run.nombre)}</h1>
      <ul className="opciones-decision">
        {escena.opciones.map((o) => (
          <li key={o.efecto}>
            <button type="button" className="opcion-decision" onClick={() => decidir(o.efecto)}>
              <span className="opcion-titulo">{o.texto}</span>
              <span className="opcion-descripcion">{conNombre(o.descripcion, run.nombre)}</span>
              <span className="opcion-coste">{o.coste}</span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}

/** Opción elegida en la decisión de reclutamiento, para recordarla antes de cada duelo. */
function opcionElegida(def: DefinicionRun, run: EstadoRun) {
  for (const escena of def.escenas) {
    if (escena.tipo === 'decision') {
      const opcion = escena.opciones.find((o) => o.efecto === run.decision);
      if (opcion) return opcion;
    }
  }
  return null;
}

function PrevioDuelo({ escena, def, run }: { escena: Extract<Escena, { tipo: 'duelo' }>; def: DefinicionRun; run: EstadoRun }) {
  const empezarDuelo = useRun((s) => s.empezarDuelo);
  const rival = personajeDe(def, run, escena.quien);
  const decision = opcionElegida(def, run);
  return (
    <main className="run escena-previo">
      <div className="cabecera-rival">
        <Retrato personaje={rival} />
        <h1>Duelo contra {rival.nombre}</h1>
      </div>
      <section aria-label="Objetivos de atraco">
        <h2>Objetivos de atraco</h2>
        <p className="nota">Cada objetivo cumplido al ganar te da una carta más de botín. Los secretos (???) se revelan al cumplirlos.</p>
        <ListaObjetivos objetivos={escena.objetivos} estados={escena.objetivos.map(() => 'pendiente' as const)} />
      </section>
      {decision && (
        <p className="nota">
          <strong>{decision.texto}:</strong> {decision.coste}
        </p>
      )}
      <p className="nota">
        Reintentos: {run.reintentos} de {run.reintentosIniciales}
      </p>
      <button type="button" className="boton-run" autoFocus onClick={empezarDuelo}>
        Empezar duelo
      </button>
    </main>
  );
}

function Botin({ escena, run, verDetalle }: { escena: Extract<Escena, { tipo: 'botin' }>; run: EstadoRun; verDetalle: VerDetalle }) {
  const continuar = useRun((s) => s.continuar);
  const botin = run.botinEnCurso;
  if (!botin) return null;
  return (
    <main className="run escena-botin">
      <h1>Botín</h1>
      <p>{conNombre(escena.texto, run.nombre)}</p>
      {botin.pendientes > 0 ? (
        <>
          <p className="nota" aria-live="polite">
            Elige 1 carta. {botin.pendientes === 1 ? 'Es tu última elección.' : `Te quedan ${botin.pendientes} elecciones.`}
          </p>
          <OpcionesBotin key={botin.pendientes} opciones={botin.opciones} verDetalle={verDetalle} />
          <p className="nota">Doble toque, pulsación larga o clic derecho: ver la carta.</p>
        </>
      ) : (
        <>
          {botin.obtenidas.length === 0 ? (
            <p className="nota">Esta vez no te llevas nada.</p>
          ) : (
            <>
              <h2>Te llevas</h2>
              <ul className="obtenidas">
                {botin.obtenidas.map((id, i) => (
                  <li key={`${id}-${i}`}>
                    <CartaVisible id={id} clase="carta-obtenida" verDetalle={verDetalle}>
                      <span>{textoDe(id).nombre}</span>
                    </CartaVisible>
                  </li>
                ))}
              </ul>
            </>
          )}
          <button type="button" className="boton-run" autoFocus onClick={continuar}>
            Continuar
          </button>
        </>
      )}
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
    <main className="run escena-mazo">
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

/** «Título. Resto» → [título sin el punto, resto]; si no hay punto, título genérico y texto entero. */
function separarTitulo(texto: string): [string, string] {
  const fin = texto.indexOf('. ');
  return fin < 0 ? ['Golpe completado', texto] : [texto.slice(0, fin), texto.slice(fin + 2)];
}

function FinRun({ def, run, verDetalle }: { def: DefinicionRun; run: EstadoRun; verDetalle: VerDetalle }) {
  const salir = useRun((s) => s.salir);
  const recompensa = useRun((s) => s.recompensa);
  const exito = run.resultado === 'exito';
  const resumen = resumenObjetivos(run, def);
  // El texto de éxito empieza por su título («Golpe completado. …»): la primera frase va de título.
  const [titulo, texto] = exito ? separarTitulo(conNombre(def.fin.exito, run.nombre)) : ['Golpe fallido', conNombre(def.fin.fracaso, run.nombre)];
  return (
    <main className={`run fin-run ${exito ? 'fin-exito' : 'fin-fracaso'}`}>
      <h1>{titulo}</h1>
      {parrafos(texto).map((p, i) => (
        <p key={i}>{p}</p>
      ))}
      <ul className="resumen-objetivos">
        <li>
          {resumen.normales} de {resumen.totalNormales} objetivos completados
        </li>
        <li>
          {resumen.secretos} de {resumen.totalSecretos} objetivos secretos completados
        </li>
      </ul>
      {recompensa && <p className="recompensa">+{recompensa.total} de reputación</p>}
      <dl className="resumen-run">
        <dt>Duelos ganados</dt>
        <dd>
          {run.duelos.length} de {def.escenas.filter((e) => e.tipo === 'duelo').length}
        </dd>
        <dt>Reintentos usados</dt>
        <dd>
          {run.reintentosIniciales - run.reintentos} de {run.reintentosIniciales}
        </dd>
      </dl>
      <h2>Botín</h2>
      {run.botin.length === 0 ? (
        <p className="nota">Te vas con las manos vacías.</p>
      ) : (
        <ul className="obtenidas">
          {run.botin.map((id, i) => (
            <li key={`${id}-${i}`}>
              <CartaVisible id={id} clase="carta-obtenida" verDetalle={verDetalle}>
                <span>{textoDe(id).nombre}</span>
              </CartaVisible>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="boton-run" autoFocus onClick={salir}>
        Volver al inicio
      </button>
    </main>
  );
}

/** Pantalla de la escena actual de la run (el duelo se dibuja aparte, en App) y el detalle de carta abierto. */
export function PantallaRun() {
  const [detalle, setDetalle] = useState<string | null>(null);
  const cerrarDetalle = useCallback(() => setDetalle(null), []);
  return (
    <>
      <Escenario verDetalle={setDetalle} />
      {detalle && <DetalleCarta id={detalle} alCerrar={cerrarDetalle} />}
    </>
  );
}

function Escenario({ verDetalle }: { verDetalle: VerDetalle }) {
  const def = useRun((s) => s.def);
  const run = useRun((s) => s.run);
  if (!def || !run) return null;
  if (run.resultado) return <FinRun def={def} run={run} verDetalle={verDetalle} />;
  const escena = def.escenas[run.escena];
  if (!escena) return null;
  switch (escena.tipo) {
    case 'narracion':
      return <Narracion key={run.escena} texto={conNombre(escena.texto, run.nombre)} />;
    case 'dialogo':
      return <Dialogo key={run.escena} escena={escena} def={def} run={run} />;
    case 'decision':
      return <Decision escena={escena} run={run} />;
    case 'duelo':
      return <PrevioDuelo escena={escena} def={def} run={run} />;
    case 'botin':
      return <Botin escena={escena} run={run} verDetalle={verDetalle} />;
    case 'mazo':
      return <EditorMazo key={run.escena} escena={escena} run={run} verDetalle={verDetalle} />;
  }
}
