// Paneles del duelo: preparación, retirada, nuevo Activo, fin de partida, historial y detalle de carta.

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { costeRetiradaCon, idEstadioVisible } from '../../cards/estadios';
import type { CartaPokemon } from '../../cards/catalogo';
import type { Accion, IdJugador, PokemonEnJuego, VistaJugador } from '../../engine';
import { cartaDeCatalogo, textoDe } from '../catalogo';
import { useDuelo } from './almacen';
import { CartaVisible, ImagenCarta, PuntoEnergia } from './Cartas';
import { objetivoVisible, type EstadoObjetivo, type Objetivo } from '../../run';
import { HUMANO, textoResultado } from './textos';

/** Hoja inferior con título y botones. */
function Hoja({ titulo, etiqueta, texto, children }: { titulo: string; etiqueta?: string; texto?: string; children: ReactNode }) {
  return (
    <section className="hoja" aria-label={titulo}>
      <span className="hoja-asa" aria-hidden="true" />
      <div className="hoja-cabecera">
        <h2>{titulo}</h2>
        {etiqueta && <span className="etiqueta-decides">{etiqueta}</span>}
      </div>
      {texto && <p className="hoja-texto">{texto}</p>}
      {children}
    </section>
  );
}

/** Ventana modal cerrable con Escape, que devuelve el foco al cerrarse. */
function Modal({ titulo, alCerrar, children, clase }: { titulo: string; alCerrar: () => void; children: ReactNode; clase?: string }) {
  const cerrar = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    cerrar.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') alCerrar();
    };
    window.addEventListener('keydown', tecla);
    return () => {
      window.removeEventListener('keydown', tecla);
      anterior?.focus?.();
    };
  }, [alCerrar]);
  return (
    <div className="fondo-modal" onClick={alCerrar}>
      <div className={`modal ${clase ?? ''}`} role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()}>
        <div className="modal-cabecera">
          <h2>{titulo}</h2>
          <button ref={cerrar} type="button" className="boton-cerrar" onClick={alCerrar} aria-label="Cerrar">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function OpcionPokemon({ id, p, marcada, alTocar, extra }: { id: string; p?: PokemonEnJuego; marcada: boolean; alTocar: () => void; extra?: string }) {
  const carta = cartaDeCatalogo(id) as CartaPokemon;
  const verDetalle = useDuelo((s) => s.verDetalle);
  return (
    <button
      type="button"
      className={`opcion${marcada ? ' marcada' : ''}`}
      aria-pressed={marcada}
      onClick={alTocar}
      onContextMenu={(e) => {
        e.preventDefault();
        verDetalle(id);
      }}
    >
      <ImagenCarta id={id} clase="opcion-miniatura" />
      <span className="opcion-textos">
        <span className="opcion-titulo">{textoDe(id).nombre}</span>
        <span className="opcion-detalle">
          {carta.ps - (p?.dano ?? 0)} de {carta.ps} PS{p && p.energias.length ? ` · ${p.energias.length} Energías` : ''}
          {extra ? ` · ${extra}` : ''}
        </span>
      </span>
    </button>
  );
}

/** Preparación: el primer Básico marcado es el Activo y los demás van a la Banca (hasta 3). */
export function PanelPreparacion({ vista, legales }: { vista: VistaJugador; legales: readonly Accion[] }) {
  const enviar = useDuelo((s) => s.enviar);
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const basicos = vista.mano.filter((uid) => {
    const c = vista.definiciones[vista.cartas[uid] ?? ''];
    return c?.categoria === 'Pokémon' && c.fase === 'Básico';
  });
  const alternar = (uid: string) =>
    setMarcadas((m) => (m.includes(uid) ? m.filter((x) => x !== uid) : m.length >= 4 ? m : [...m, uid]));
  const [activo, ...banca] = marcadas;
  const accion: Accion | null = activo ? { tipo: 'colocarInicial', jugador: HUMANO, activo, banca } : null;
  const legal = accion !== null && legales.some((a) => a.tipo === 'colocarInicial' && a.activo === activo && a.banca.join() === banca.join());
  return (
    <Hoja titulo="Prepara tu equipo" etiqueta="Decides tú" texto="El primero que marques será el Activo; los demás van a la Banca (hasta 3).">
      <div className="opciones">
        {basicos.map((uid) => {
          const i = marcadas.indexOf(uid);
          return (
            <OpcionPokemon
              key={uid}
              id={vista.cartas[uid]!}
              marcada={i !== -1}
              alTocar={() => alternar(uid)}
              extra={i === 0 ? 'Activo' : i > 0 ? 'Banca' : undefined}
            />
          );
        })}
      </div>
      <div className="hoja-botones">
        <button type="button" className="boton-principal" disabled={!legal} onClick={() => accion && legal && enviar(accion)}>
          Empezar
        </button>
      </div>
    </Hoja>
  );
}

/** Retirada, paso 1: elegir el nuevo Activo (se puede cancelar). Las Energías las pide el motor después. */
export function PanelRetirada({ vista, legales }: { vista: VistaJugador; legales: readonly Accion[] }) {
  const enviar = useDuelo((s) => s.enviar);
  const seleccionar = useDuelo((s) => s.seleccionar);
  const [nuevo, setNuevo] = useState<string | null>(null);
  const yo = vista.jugadores[HUMANO];
  const activo = yo.activo;
  if (!activo) return null;
  const carta = cartaDeCatalogo(vista.cartas[activo.carta]!) as CartaPokemon;
  const posibles = legales.filter((a): a is Extract<Accion, { tipo: 'retirar' }> => a.tipo === 'retirar');
  return (
    <Hoja
      titulo={`Retirar a ${textoDe(carta.id).nombre}`}
      etiqueta="Decides tú"
      texto={`Coste de retirada: ${costeRetiradaCon(carta, idEstadioVisible(vista))}${costeRetiradaCon(carta, idEstadioVisible(vista)) > carta.costeRetirada ? ' (con el Estadio)' : ''}. Elige el nuevo Activo.`}
    >
      <div className="opciones">
        {posibles.map((a) => (
          <OpcionPokemon
            key={a.nuevoActivo}
            id={vista.cartas[a.nuevoActivo]!}
            p={yo.banca.find((p) => p.carta === a.nuevoActivo)}
            marcada={nuevo === a.nuevoActivo}
            alTocar={() => setNuevo(a.nuevoActivo)}
          />
        ))}
      </div>
      <div className="hoja-botones">
        <button type="button" className="boton-secundario" onClick={() => seleccionar(null)}>
          Cancelar
        </button>
        <button
          type="button"
          className="boton-principal"
          disabled={nuevo === null}
          onClick={() => nuevo && enviar({ tipo: 'retirar', jugador: HUMANO, nuevoActivo: nuevo })}
        >
          Confirmar
        </button>
      </div>
    </Hoja>
  );
}

/** Tras un KO: elegir el nuevo Activo de la Banca (no se puede cancelar). */
export function PanelNuevoActivo({ vista, legales }: { vista: VistaJugador; legales: readonly Accion[] }) {
  const enviar = useDuelo((s) => s.enviar);
  const [nuevo, setNuevo] = useState<string | null>(null);
  const yo = vista.jugadores[HUMANO];
  const posibles = legales.filter((a): a is Extract<Accion, { tipo: 'elegirActivo' }> => a.tipo === 'elegirActivo');
  return (
    <Hoja titulo="Elige tu nuevo Activo" etiqueta="Decides tú" texto="Tu Activo ha quedado fuera de combate.">
      <div className="opciones">
        {posibles.map((a) => (
          <OpcionPokemon
            key={a.carta}
            id={vista.cartas[a.carta]!}
            p={yo.banca.find((p) => p.carta === a.carta)}
            marcada={nuevo === a.carta}
            alTocar={() => setNuevo(a.carta)}
          />
        ))}
      </div>
      <div className="hoja-botones">
        <button
          type="button"
          className="boton-principal"
          disabled={nuevo === null}
          onClick={() => nuevo && enviar({ tipo: 'elegirActivo', jugador: HUMANO, carta: nuevo })}
        >
          Confirmar
        </button>
      </div>
    </Hoja>
  );
}

export function AvisoRivalEligiendo({ motivo }: { motivo: string }) {
  return (
    <section className="hoja hoja-espera" aria-live="polite" aria-label="Turno del rival">
      <p className="hoja-texto">
        <strong>El rival está eligiendo…</strong> {motivo}
      </p>
    </section>
  );
}

const MARCA_OBJETIVO: Record<EstadoObjetivo, string> = { pendiente: '○', cumplido: '✓', fallido: '✗' };

/** Texto con que se muestra un objetivo secreto mientras no se cumple. */
export const TEXTO_SECRETO = '???';

/**
 * Estado que se enseña de un objetivo. Un secreto fallido se enseña como pendiente durante el
 * duelo (no da pistas); solo el panel final (`final`) lo marca como fallido.
 */
export function estadoMostrado(objetivo: Objetivo, estado: EstadoObjetivo, final: boolean): EstadoObjetivo {
  return objetivo.secreto && estado === 'fallido' && !final ? 'pendiente' : estado;
}

/** Lista de objetivos de atraco con su estado; los secretos, como «???» hasta que se cumplen. */
export function ListaObjetivos({
  objetivos,
  estados,
  final = false,
}: {
  objetivos: readonly Objetivo[];
  estados: readonly EstadoObjetivo[];
  final?: boolean;
}) {
  return (
    <ul className="lista-objetivos" aria-label="Objetivos de atraco">
      {objetivos.map((o, i) => {
        const estado = estadoMostrado(o, estados[i] ?? 'pendiente', final);
        const texto = objetivoVisible(o, estado) ? o.texto : TEXTO_SECRETO;
        return (
          <li key={i} className={`objetivo objetivo-${estado}${o.secreto ? ' objetivo-secreto' : ''}`}>
            <span aria-hidden="true">{MARCA_OBJETIVO[estado]}</span> {texto}
            <span className="solo-lectores">
              : {o.secreto ? 'secreto, ' : ''}
              {estado}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Indicador pequeño de objetivos durante el duelo: cumplidos sobre el total; al tocarlo, la lista. */
export function IndicadorObjetivos({ desplegado = false }: { desplegado?: boolean }) {
  const objetivos = useDuelo((s) => s.objetivos);
  const estados = useDuelo((s) => s.estadosObjetivos);
  const [abiertoPulsado, setAbierto] = useState(false);
  const abierto = desplegado || abiertoPulsado;
  if (objetivos.length === 0) return null;
  const cumplidos = estados.filter((e) => e === 'cumplido').length;
  const mostrados = objetivos.map((o, i) => estadoMostrado(o, estados[i] ?? 'pendiente', false));
  return (
    <div className={`indicador-objetivos${desplegado ? ' objetivos-desplegados' : ''}`}>
      <button
        type="button"
        className="boton-objetivos"
        disabled={desplegado}
        aria-expanded={abierto}
        onClick={() => setAbierto(!abierto)}
        aria-label={`Objetivos de atraco: ${cumplidos} de ${objetivos.length} cumplidos`}
      >
        <span className="marcas-objetivo" aria-hidden="true">
          {mostrados.map((e, i) => (
            <span key={i} className={`marca-objetivo objetivo-${e}`}>
              {MARCA_OBJETIVO[e]}
            </span>
          ))}
        </span>
        <span className="etiqueta-objetivos" aria-hidden="true">
          objetivos
        </span>
      </button>
      {abierto && <ListaObjetivos objetivos={objetivos} estados={estados} />}
    </div>
  );
}

export function PanelFin({ vista }: { vista: VistaJugador }) {
  const iniciar = useDuelo((s) => s.iniciar);
  const continuar = useDuelo((s) => s.continuar);
  const enRun = useDuelo((s) => s.run !== null);
  const textos = useDuelo((s) => s.textosResultado);
  const objetivos = useDuelo((s) => s.objetivos);
  const estados = useDuelo((s) => s.estadosObjetivos);
  if (!vista.resultado) return null;
  const resultado = textoResultado(vista.resultado);
  const titulo = resultado === 'victoria' ? 'Victoria' : resultado === 'derrota' ? 'Derrota' : 'Empate';
  return (
    <div className="fondo-modal">
      <div className={`modal modal-fin fin-${resultado}`} role="dialog" aria-modal="true" aria-label={titulo}>
        <h2>{titulo}</h2>
        <p>{textos[resultado]}</p>
        <p className="marcador">
          Tú {vista.jugadores[HUMANO].puntos} · Rival {vista.jugadores[1].puntos}
        </p>
        {objetivos.length > 0 && <ListaObjetivos objetivos={objetivos} estados={estados} final />}
        {enRun ? (
          <button type="button" className="boton-principal" autoFocus onClick={continuar}>
            Continuar
          </button>
        ) : (
          <button type="button" className="boton-principal" autoFocus onClick={() => iniciar()}>
            Jugar otra vez
          </button>
        )}
      </div>
    </div>
  );
}

/** Líneas del historial, de la más antigua a la más reciente; se desplaza hasta la última. */
export function ListaHistorial() {
  const historial = useDuelo((s) => s.historial);
  const fin = useRef<HTMLLIElement>(null);
  useEffect(() => {
    fin.current?.scrollIntoView?.({ block: 'nearest' });
  }, [historial.length]);
  if (historial.length === 0) return <p className="hoja-texto">Todavía no ha pasado nada.</p>;
  return (
    <ol className="historial">
      {historial.map((l, i) => (
        <li key={l.id} ref={i === historial.length - 1 ? fin : undefined} className={l.inicioTurno ? 'historial-turno' : undefined}>
          {l.texto}
        </li>
      ))}
    </ol>
  );
}

export function Historial() {
  const abrir = useDuelo((s) => s.abrirHistorial);
  return (
    <Modal titulo="Historial de la partida" alCerrar={() => abrir(false)} clase="modal-historial">
      <ListaHistorial />
    </Modal>
  );
}

/**
 * Pila de descartes de un jugador (información pública, de la vista), de la más reciente a
 * la más antigua. Cada carta abre su detalle.
 */
export function PanelDescarte({ vista, jugador }: { vista: VistaJugador; jugador: IdJugador }) {
  const abrir = useDuelo((s) => s.abrirDescarte);
  const verDetalle = useDuelo((s) => s.verDetalle);
  const nombres = useDuelo((s) => s.nombres);
  // Con el detalle de una carta abierto encima, Escape cierra solo el detalle.
  const cerrar = useCallback(() => {
    if (useDuelo.getState().detalle === null) abrir(null);
  }, [abrir]);
  const pila = [...vista.jugadores[jugador].descarte].reverse();
  const titulo = jugador === HUMANO ? 'Tu descarte' : `Descarte de ${nombres.rival}`;
  return (
    <Modal titulo={`${titulo} (${pila.length})`} alCerrar={cerrar} clase="modal-descarte">
      {pila.length === 0 ? (
        <p className="hoja-texto">Todavía no hay cartas en esta pila.</p>
      ) : (
        <>
          <p className="hoja-texto">De la más reciente a la más antigua. Toca una carta para verla.</p>
          <ol className="lista-descarte">
            {pila.map((uid) => (
              <li key={uid}>
                <CartaVisible id={vista.cartas[uid] ?? ''} clase="carta-descarte" verDetalle={verDetalle} />
              </li>
            ))}
          </ol>
        </>
      )}
    </Modal>
  );
}

/** Detalle de una carta. Sin `alCerrar`, cierra el detalle del almacén del duelo (fuera del duelo, pásalo estable). */
export function DetalleCarta({ id, alCerrar }: { id: string; alCerrar?: () => void }) {
  const verDetalle = useDuelo((s) => s.verDetalle);
  const cerrarDuelo = useCallback(() => verDetalle(null), [verDetalle]);
  return (
    <Modal titulo={textoDe(id).nombre} alCerrar={alCerrar ?? cerrarDuelo} clase="modal-detalle">
      <ContenidoDetalle id={id} />
    </Modal>
  );
}

/** Imagen grande y texto (traducido si existe) de una carta: el modal y el panel de escritorio. */
/** Con `imagenFlexible` (panel de escritorio), la imagen ocupa el espacio libre y es lo primero que se encoge. */
export function ContenidoDetalle({ id, imagenFlexible = false }: { id: string; imagenFlexible?: boolean }) {
  const carta = cartaDeCatalogo(id);
  const texto = textoDe(id);
  return (
    <>
      {!texto.enEspanol && <p className="aviso-ingles">Texto en inglés: esta carta aún no tiene traducción completa.</p>}
      {imagenFlexible ? (
        <div className="detalle-imagen-marco">
          <ImagenCarta id={id} grande clase="detalle-imagen" />
        </div>
      ) : (
        <ImagenCarta id={id} grande clase="detalle-imagen" />
      )}
      {carta.categoria === 'Pokémon' && (
        <dl className="detalle-datos">
          <div>
            <dt>PS</dt>
            <dd>{carta.ps}</dd>
          </div>
          <div>
            <dt>Fase</dt>
            <dd>{carta.fase}</dd>
          </div>
          <div>
            <dt>Debilidad</dt>
            <dd>{carta.debilidades.map((d) => `${d.tipo} (+20)`).join(', ') || 'Ninguna'}</dd>
          </div>
          <div>
            <dt>Retirada</dt>
            <dd>{carta.costeRetirada}</dd>
          </div>
          {carta.esEx && (
            <div>
              <dt>Puntos</dt>
              <dd>2 (Pokémon-ex)</dd>
            </div>
          )}
        </dl>
      )}
      {carta.categoria === 'Pokémon' &&
        texto.poderes.map((p, i) => (
          <div key={p.nombre} className="detalle-bloque">
            <h3>
              {carta.poderes[i]?.tipo ?? 'Poder Pokémon'}: {p.nombre}
            </h3>
            <p>{p.texto}</p>
          </div>
        ))}
      {carta.categoria === 'Pokémon' &&
        carta.ataques.map((a, i) => (
          <div key={i} className="detalle-bloque">
            <h3>
              <span className="energias">
                {a.coste.map((t, j) => (
                  <PuntoEnergia key={j} tipo={t} />
                ))}
              </span>{' '}
              {texto.ataques[i]?.nombre ?? a.nombre} {a.dano ? <strong>{a.dano}</strong> : null}
            </h3>
            {texto.ataques[i]?.texto && <p>{texto.ataques[i]?.texto}</p>}
          </div>
        ))}
      {texto.texto && <p className="detalle-bloque">{texto.texto}</p>}
    </>
  );
}

