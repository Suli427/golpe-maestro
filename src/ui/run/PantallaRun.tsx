// Pantallas de la run: selección, nombre, preparativos, editor del mazo y el reparto de la
// escena actual (las escenas con ambiente están en Escenas.tsx, el botín en Botin.tsx y el
// final en FinRun.tsx). Los textos de la historia vienen del JSON de la run.

import { useCallback, useState, type FormEvent } from 'react';
import type { TipoEnergia } from '../../cards/catalogo';
import { TIPOS_ZONA } from '../../cards/datos';
import { MAX_COPIAS, TAMANO_MAZO } from '../../engine/mazo';
import {
  MAX_NOMBRE,
  epocasDeRun,
  validarMazoRun,
  validarNombre,
  type DefinicionRun,
  type Escena,
  type EstadoRun,
} from '../../run';
import { SIN_MEDALLAS, cartasDeBolsillo, cartasParaBolsillo, mazosDisponibles, opcionesDeRun, type EleccionInicio } from '../../progreso';
import datosGuarida from '../../story/guarida.json';
import type { MazoDefinido } from '../../story/mazos';
import datosOrganizaciones from '../../story/organizaciones.json';
import { RUNS } from '../../story/runs';
import { BotonVolver } from '../BotonVolver';
import { cartaDeCatalogo, textoDe } from '../catalogo';
import { BotonMenu } from '../BotonMenu';
import { ConEpocas } from '../ConEpocas';
import { CartaVisible, PuntoEnergia } from '../duelo/Cartas';
import { DetalleCarta } from '../duelo/Paneles';
import { ChipReputacion } from '../inicio/ChipReputacion';
import { useProgreso } from '../progreso/almacen';
import { FondoLugar, FondoPantalla } from './Ambiente';
import { useRun } from './almacen';
import { Botin } from './Botin';
import { erroresCortos } from './erroresMazo';
import { Decision, Dialogo, Narracion, PrevioDuelo } from './Escenas';
import { FilaMedallas, FinRun } from './FinRun';
import './run.css';

/** Orden de los tipos en el editor (todas las épocas; los filtros solo salen si hay cartas de ese tipo). */
const ORDEN_TIPOS: readonly TipoEnergia[] = TIPOS_ZONA.ex;

/** Franja con el fondo del primer lugar de la run y una etiqueta encima. */
function BannerLugar({ def, etiqueta }: { def: DefinicionRun; etiqueta?: string }) {
  const lugar = def.escenas[0]?.lugar ?? 'casino';
  return (
    <div className="banner-lugar">
      <FondoLugar lugar={lugar} />
      {etiqueta && <span className="etiqueta chip-banner">{etiqueta}</span>}
    </div>
  );
}

/**
 * Elige la run y después el nombre del protagonista. `alSalir` se llama al volver y al
 * empezar (al terminar la run se vuelve al inicio).
 */
export function SeleccionRun({ alSalir }: { alSalir: () => void }) {
  const [elegida, setElegida] = useState<DefinicionRun | null>(null);
  const progreso = useProgreso((s) => s.progreso);
  if (elegida)
    return (
      <ConEpocas epocas={epocasDeRun(elegida)}>
        <NombreProtagonista def={elegida} alVolver={() => setElegida(null)} alEmpezar={alSalir} />
      </ConEpocas>
    );
  const completadas = progreso.runsCompletadas;
  return (
    <>
      <FondoPantalla lugar="calle" />
    <main className="pantalla seleccion-run transicion">
      <div className="barra-superior">
        <BotonVolver etiqueta="Volver al inicio" alPulsar={alSalir} />
        <ChipReputacion reputacion={progreso.reputacion} />
      </div>
      <div className="columna-apretada">
        <h1>Elige un golpe</h1>
        <p className="texto-medio">{datosOrganizaciones.subtitulo}</p>
      </div>
      <ul className="lista-organizaciones">
        {datosOrganizaciones.organizaciones.map((org) => {
          const run = RUNS.find((r) => r.definicion.id === org.run);
          if (!run) {
            return (
              <li key={org.nombre} className="ficha organizacion organizacion-proxima">
                <div className="columna-apretada">
                  <h2>{org.nombre}</h2>
                  <span className="texto-pequeno">{org.epoca}</span>
                </div>
                <span className="etiqueta">{datosOrganizaciones.proximamente}</span>
              </li>
            );
          }
          const { definicion: def, descripcion } = run;
          const completada = completadas.includes(def.id);
          return (
            <li key={def.id} className={`ficha organizacion organizacion-jugable${completada ? ' ficha-dorada' : ''}`}>
              <BannerLugar def={def} etiqueta={org.epoca} />
              <div className="cuerpo-organizacion">
                <div className="fila-separada">
                  <div className="columna-apretada">
                    <h2>{def.nombre}</h2>
                    <span className="texto-pequeno">{def.ciudad}</span>
                  </div>
                  {completada ? <span className="etiqueta etiqueta-dorada">Completada</span> : <span className="etiqueta etiqueta-verde">Nueva</span>}
                </div>
                <p className="texto-medio">{descripcion}</p>
                {completada && <FilaMedallas medallas={progreso.medallas[def.id] ?? SIN_MEDALLAS} pequenas />}
                <button type="button" className="boton-primario" onClick={() => setElegida(def)}>
                  {completada ? 'Volver a infiltrarse' : 'Infiltrarse'}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {completadas.length > 0 && <p className="nota">{datosGuarida.avisoRuns}</p>}
    </main>
    </>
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
    <>
      <FondoPantalla lugar="calle" />
    <main className="pantalla escena-nombre transicion">
      <div className="barra-superior">
        <BotonVolver etiqueta="Volver a elegir golpe" alPulsar={alVolver} />
      </div>
      <BannerLugar def={def} etiqueta={`${def.nombre} · ${def.ciudad}`} />
      <div className="columna-apretada">
        <h1>¿Cómo te llamas?</h1>
        <p className="texto-medio">Así te llamarán en el {def.nombre}.</p>
      </div>
      <form className="ficha formulario-nombre" onSubmit={enviar} noValidate>
        <div className="fila-separada">
          <label htmlFor="nombre-protagonista">Nombre</label>
          <span className="texto-pequeno contador-nombre" aria-hidden="true">
            {nombre.length}/{MAX_NOMBRE}
          </span>
        </div>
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
        <button type="submit" className="boton-primario" disabled={!valido}>
          Empezar
        </button>
      </form>
    </main>
    </>
  );
}

/** Una línea con lo que lleva un mazo: cuántos Pokémon y de apoyo, y sus evoluciones. */
function resumenMazo(m: MazoDefinido): string[] {
  let pokemon = 0;
  let entrenadores = 0;
  let energias = 0;
  for (const [id, n] of m.lista) {
    const c = cartaDeCatalogo(id);
    if (c.categoria === 'Pokémon') pokemon += n;
    else if (c.categoria === 'Entrenador') entrenadores += n;
    else energias += n;
  }
  const partes = [`${pokemon} Pokémon`, `${entrenadores} Entrenadores`];
  if (energias > 0) partes.push(energias === 1 ? '1 Energía especial' : `${energias} Energías especiales`);
  const evoluciones = m.lista.filter(([id]) => {
    const c = cartaDeCatalogo(id);
    return c.categoria === 'Pokémon' && c.fase !== 'Básico';
  });
  const lineas = [partes.join(' · ')];
  if (evoluciones.length > 0) lineas.push(`Evoluciones: ${evoluciones.map(([id]) => textoDe(id).nombre).join(', ')}`);
  return lineas;
}

/** Elección del mazo inicial (Contactos) y de las cartas del Bolsillo secreto antes de empezar. */
function Preparativos({ def, alVolver, alEmpezar }: { def: DefinicionRun; alVolver: () => void; alEmpezar: (eleccion: EleccionInicio) => void }) {
  const progreso = useProgreso((s) => s.progreso);
  const mazos = mazosDisponibles(progreso, def);
  const candidatas = cartasParaBolsillo(progreso, def);
  const [mazo, setMazo] = useState(mazos[0] ?? '');
  const maximo = cartasDeBolsillo(progreso);
  const [bolsillo, setBolsillo] = useState<string[]>([]);
  const nombresElegidos = new Set(bolsillo.map((id) => textoDe(id).nombre));
  /** Por qué no se puede elegir una carta, o null si se puede. */
  const motivoBloqueo = (id: string): string | null => {
    if (bolsillo.includes(id)) return null;
    if (nombresElegidos.has(textoDe(id).nombre)) return 'Ya llevas una con este nombre';
    if (bolsillo.length >= maximo) return `Ya llevas ${maximo}`;
    return null;
  };
  const alternar = (id: string) => setBolsillo((b) => (b.includes(id) ? b.filter((x) => x !== id) : [...b, id]));
  const [detalle, setDetalle] = useState<string | null>(null);
  const cerrar = useCallback(() => setDetalle(null), []);
  return (
    <>
      <FondoPantalla lugar="calle" />
    <main className="pantalla preparativos transicion">
      <div className="barra-superior">
        <BotonVolver etiqueta="Volver al nombre" alPulsar={alVolver} />
      </div>
      <div className="columna-apretada">
        <span className="antetitulo antetitulo-dorado">
          {def.nombre} · {def.ciudad}
        </span>
        <h1>Preparativos</h1>
        <p className="texto-medio">Último paso antes de entrar: elige con qué vas.</p>
      </div>
      {mazos.length > 1 && (
        <fieldset className="grupo-preparativos">
          <legend className="antetitulo">Mazo inicial</legend>
          {mazos.map((clave) => {
            const m = def.mazos[clave];
            if (!m) return null;
            return (
              <label key={clave} className={`ficha opcion-mazo${mazo === clave ? ' ficha-dorada elegida' : ''}`}>
                <input type="radio" name="mazo-inicial" value={clave} checked={mazo === clave} onChange={() => setMazo(clave)} />
                <span className="columna-apretada">
                  <span className="nombre-mazo">{m.nombre}</span>
                  <span className="tipos-mazo">
                    {m.tiposEnergia.map((t) => (
                      <span key={t} className="punto-decorativo" aria-hidden="true">
                        <PuntoEnergia tipo={t} />
                      </span>
                    ))}
                    {m.tiposEnergia.join(', ')}
                  </span>
                  {resumenMazo(m).map((linea) => (
                    <span key={linea} className="texto-pequeno">
                      {linea}
                    </span>
                  ))}
                </span>
              </label>
            );
          })}
        </fieldset>
      )}
      {candidatas.length > 0 && (
        <fieldset className="grupo-preparativos">
          <legend className="antetitulo">Bolsillo secreto</legend>
          <p className="texto-medio">
            {maximo === 1
              ? 'Elige 1 carta de tu colección: entra en tu colección de la run y podrás ponerla en el mazo con el editor.'
              : `Elige hasta ${maximo} cartas de tu colección, con nombres distintos: entran en tu colección de la run y podrás ponerlas en el mazo con el editor.`}
          </p>
          <p className="contador-bolsillo" aria-live="polite">
            {bolsillo.length} de {maximo} {maximo === 1 ? 'carta' : 'cartas'}
          </p>
          <ul className="cartas-bolsillo">
            <li>
              <button type="button" className={`sin-bolsillo${bolsillo.length === 0 ? ' elegida' : ''}`} aria-pressed={bolsillo.length === 0} onClick={() => setBolsillo([])}>
                Ninguna
              </button>
            </li>
            {candidatas.map((id) => {
              const elegida = bolsillo.includes(id);
              const motivo = motivoBloqueo(id);
              return (
                <li key={id}>
                  <CartaVisible
                    id={id}
                    clase={`carta-bolsillo${elegida ? ' elegida' : ''}${motivo ? ' bloqueada' : ''}`}
                    verDetalle={setDetalle}
                    alPulsar={motivo ? undefined : () => alternar(id)}
                    pulsada={motivo ? undefined : elegida}
                  >
                    <span>{textoDe(id).nombre}</span>
                    {motivo && <span className="motivo-bolsillo">{motivo}</span>}
                  </CartaVisible>
                </li>
              );
            })}
          </ul>
        </fieldset>
      )}
      <button type="button" className="boton-primario" onClick={() => alEmpezar({ mazoInicial: mazo, bolsillo })}>
        Empezar
      </button>
      {detalle && <DetalleCarta id={detalle} alCerrar={cerrar} />}
    </main>
    </>
  );
}

/** Orden del editor: Pokémon por tipo y nombre, después Entrenadores y Energías. */
function ordenEditor(a: string, b: string): number {
  const ca = cartaDeCatalogo(a);
  const cb = cartaDeCatalogo(b);
  const grupo = (c: typeof ca) => (c.categoria === 'Pokémon' ? 0 : c.categoria === 'Entrenador' ? 1 : 2);
  const tipo = (c: typeof ca) => (c.categoria === 'Pokémon' ? [...ORDEN_TIPOS, 'Incoloro'].indexOf(c.tipos[0] ?? 'Incoloro') : 0);
  return grupo(ca) - grupo(cb) || tipo(ca) - tipo(cb) || textoDe(a).nombre.localeCompare(textoDe(b).nombre, 'es');
}

function contar(ids: readonly string[]): Record<string, number> {
  const mapa: Record<string, number> = {};
  for (const id of ids) mapa[id] = (mapa[id] ?? 0) + 1;
  return mapa;
}

/** Filtro del editor: un tipo de Pokémon o las cartas de apoyo (Entrenadores y Energías). */
type Filtro = 'todas' | TipoEnergia | 'apoyo';

function filtroDe(id: string): Exclude<Filtro, 'todas'> {
  const c = cartaDeCatalogo(id);
  return c.categoria === 'Pokémon' ? (c.tipos[0] ?? 'Incoloro') : 'apoyo';
}

const ORDEN_FILTROS: Exclude<Filtro, 'todas'>[] = [...ORDEN_TIPOS, 'Incoloro', 'apoyo'];

function etiquetaFiltro(f: Filtro): string {
  return f === 'todas' ? 'Todas' : f === 'apoyo' ? 'Entrenadores y Energías' : f;
}

/** Línea pequeña bajo el nombre: fase y tipo, o la categoría. */
function lineaEditor(id: string): string {
  const c = cartaDeCatalogo(id);
  if (c.categoria === 'Pokémon') return `${c.fase} · ${c.tipos.join('/')}`;
  if (c.categoria === 'Entrenador') return 'Entrenador';
  return 'Energía especial';
}

function EditorMazo({ escena, run, verDetalle }: { escena: Extract<Escena, { tipo: 'mazo' }>; run: EstadoRun; verDetalle: VerDetalle }) {
  const guardar = useRun((s) => s.guardarMazo);
  const erroresGuardado = useRun((s) => s.errores);
  const def = useRun((s) => s.def);
  // Tipos que puede generar la Zona en la época de la run (Oscuro y Metálico desde EX).
  const tiposZona = TIPOS_ZONA[def ? (epocasDeRun(def)[0] ?? 'original') : 'original'];
  const [enMazo, setEnMazo] = useState(() => contar(run.mazo));
  const [tipos, setTipos] = useState<TipoEnergia[]>(run.tiposEnergia);
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const tengo = contar(run.coleccion);
  const ids = Object.keys(tengo).sort(ordenEditor);
  const mazo = ids.flatMap((id) => Array.from({ length: enMazo[id] ?? 0 }, () => id));
  const errores = validarMazoRun(run.coleccion, mazo, tipos);
  const cortos = erroresCortos(mazo, tipos);
  // Si la validación encuentra algo que las frases cortas no cubren, se enseña tal cual.
  const visibles = errores.length > 0 ? (cortos.length > 0 ? cortos : errores) : erroresGuardado;
  // Copias por nombre: el límite de 2 es por nombre, no por id.
  const porNombre = contar(mazo.map((id) => cartaDeCatalogo(id).nombre));
  const filtros: Filtro[] = ['todas', ...ORDEN_FILTROS.filter((f) => ids.some((id) => filtroDe(id) === f))];
  const visibleConFiltro = (id: string) => filtro === 'todas' || filtroDe(id) === filtro;
  const idsMazo = ids.filter((id) => (enMazo[id] ?? 0) > 0 && visibleConFiltro(id));
  const idsColeccion = ids.filter((id) => (tengo[id] ?? 0) > (enMazo[id] ?? 0) && visibleConFiltro(id));
  const completo = mazo.length === TAMANO_MAZO;

  const cambiar = (id: string, delta: number) => setEnMazo((m) => ({ ...m, [id]: Math.max(0, (m[id] ?? 0) + delta) }));
  const alternarTipo = (t: TipoEnergia) =>
    setTipos((ts) => (ts.includes(t) ? ts.filter((x) => x !== t) : ts.length < 2 ? [...ts, t] : ts));
  const puedeAnadir = (id: string) => (enMazo[id] ?? 0) < (tengo[id] ?? 0) && (porNombre[cartaDeCatalogo(id).nombre] ?? 0) < MAX_COPIAS;
  const alMaximo = (id: string) => (porNombre[cartaDeCatalogo(id).nombre] ?? 0) >= MAX_COPIAS;
  // Ninguna carta de la colección se puede añadir: todas topan con el límite por nombre.
  const todasAlMaximo = idsColeccion.length > 0 && idsColeccion.every(alMaximo);

  return (
    <main className="pantalla escena-mazo transicion">
      <BotonMenu clase="menu-esquina" />
      <div className="columna-apretada">
        <span className="antetitulo antetitulo-dorado">Entre duelos</span>
        <h1>Tu mazo</h1>
        <p className="texto-medio">{escena.texto}</p>
      </div>

      <div
        className={`ficha contador-mazo${completo ? ' ficha-dorada contador-completo' : mazo.length > TAMANO_MAZO ? ' contador-pasado' : ''}`}
        role="status"
        aria-label={`${mazo.length} de ${TAMANO_MAZO} cartas`}
      >
        <div className="fila-separada" aria-hidden="true">
          <span className="cifra-contador">
            {mazo.length}
            <span className="de-total"> / {TAMANO_MAZO}</span>
          </span>
          <span className="texto-medio">{completo ? 'Mazo completo' : 'cartas en el mazo'}</span>
        </div>
        <div className="segmentos segmentos-mazo" aria-hidden="true">
          {Array.from({ length: TAMANO_MAZO }, (_, i) => (
            <span key={i} className={`segmento${i < mazo.length ? ' segmento-hecho' : ''}`} />
          ))}
        </div>
      </div>

      <section className="ficha" aria-labelledby="titulo-zona">
        <h2 id="titulo-zona" className="antetitulo">
          Zona de Energía · 1 o 2 tipos
        </h2>
        <div className="tipos-zona">
          {tiposZona.map((t) => (
            <button key={t} type="button" className="chip-tipo" aria-pressed={tipos.includes(t)} onClick={() => alternarTipo(t)}>
              <span className="punto-decorativo" aria-hidden="true">
                <PuntoEnergia tipo={t} tamano={12} />
              </span>
              {t}
            </button>
          ))}
        </div>
      </section>

      <div className="filtros-editor" role="group" aria-label="Filtrar por tipo">
        {filtros.map((f) => (
          <button key={f} type="button" className="chip-filtro" aria-pressed={filtro === f} onClick={() => setFiltro(f)}>
            {f !== 'todas' && f !== 'apoyo' && (
              <span className="punto-decorativo" aria-hidden="true">
                <PuntoEnergia tipo={f} tamano={10} />
              </span>
            )}
            {etiquetaFiltro(f)}
          </button>
        ))}
      </div>

      <section aria-labelledby="titulo-en-mazo">
        <h2 id="titulo-en-mazo" className="antetitulo antetitulo-dorado titulo-bloque">
          En tu mazo
        </h2>
        {idsMazo.length === 0 ? (
          <p className="nota">{mazo.length === 0 ? 'Tu mazo está vacío: añade cartas desde tu colección.' : 'No llevas cartas de este tipo.'}</p>
        ) : (
          <ul className="lista-editor">
            {idsMazo.map((id) => {
              const n = enMazo[id] ?? 0;
              const nombre = textoDe(id).nombre;
              return (
                <li key={id} className="fila-editor en-mazo">
                  <CartaVisible id={id} clase="carta-editor" verDetalle={verDetalle}>
                    <span className="columna-apretada">
                      <span className="nombre-editor">{nombre}</span>
                      <span className="texto-pequeno">{lineaEditor(id)}</span>
                    </span>
                  </CartaVisible>
                  <span className="copias-editor" aria-label={`${n} en el mazo`}>
                    ×{n}
                  </span>
                  <button type="button" className="boton-copia" aria-label={`Quitar ${nombre}`} onClick={() => cambiar(id, -1)}>
                    −
                  </button>
                  <button type="button" className="boton-copia" aria-label={`Añadir ${nombre}`} disabled={!puedeAnadir(id)} onClick={() => cambiar(id, 1)}>
                    +
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="titulo-en-coleccion">
        <h2 id="titulo-en-coleccion" className="antetitulo titulo-bloque">
          En tu colección
        </h2>
        {idsColeccion.length === 0 ? (
          <p className="nota">No te quedan cartas{filtro === 'todas' ? '' : ' de este tipo'} fuera del mazo.</p>
        ) : (
          <>
            {todasAlMaximo && (
              <p className="nota">
                Ya llevas {MAX_COPIAS} copias {idsColeccion.length === 1 ? `de ${textoDe(idsColeccion[0]!).nombre}` : 'de cada una'}, el máximo por nombre. Para meter otra, quita antes una con el mismo nombre de tu mazo.
              </p>
            )}
            <ul className="lista-editor">
            {idsColeccion.map((id) => {
              const quedan = (tengo[id] ?? 0) - (enMazo[id] ?? 0);
              const nombre = textoDe(id).nombre;
              const lleno = alMaximo(id);
              return (
                <li key={id} className="fila-editor fuera-mazo">
                  <CartaVisible id={id} clase="carta-editor" verDetalle={verDetalle}>
                    <span className="columna-apretada">
                      <span className="nombre-editor">{nombre}</span>
                      <span className="texto-pequeno" id={`motivo-coleccion-${id}`}>
                        {lineaEditor(id)} · {lleno ? `ya llevas ${MAX_COPIAS} con este nombre` : `quedan ${quedan}`}
                      </span>
                    </span>
                  </CartaVisible>
                  <button
                    type="button"
                    className="boton-copia"
                    aria-label={`Añadir ${nombre}`}
                    aria-describedby={lleno ? `motivo-coleccion-${id}` : undefined}
                    disabled={!puedeAnadir(id)}
                    onClick={() => cambiar(id, 1)}
                  >
                    +
                  </button>
                </li>
              );
            })}
            </ul>
          </>
        )}
      </section>

      <div className="pie-editor">
        {visibles.length > 0 && (
          <ul className="ficha errores-mazo" role="alert">
            {visibles.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        <button type="button" className="boton-primario" disabled={errores.length > 0} onClick={() => guardar(mazo, tipos)}>
          Guardar y seguir
        </button>
      </div>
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
