// Pantalla de duelo: tú contra la IA. Solo pinta la vista del humano y sus acciones legales.

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { costeRetiradaCon, idEstadioVisible } from '../../cards/estadios';
import tutorial from '../../story/tutorial.json';
import type { CartaPokemon } from '../../cards/catalogo';
import { REGISTRO } from '../../cards/registro';
import { esDecisionPropia, type Accion, type IdJugador, type PokemonEnJuego, type VistaJugador } from '../../engine';
import { cartaDeCatalogo, textoDe } from '../catalogo';
import { PAUSA_IA_MS, leTocaALaIA, useDuelo, type Seleccion } from './almacen';
import { CartaMano, HuecoBanca, ImagenCarta, PokemonEnJuegoVisual, PuntoEnergia, clase } from './Cartas';
import type { EfectoVisual } from './efectos';
import { ajustarCompacto, useDisposicion } from './disposicion';
import { accionesUtiles, guiaDelTurno, motivoAtaque } from './guia';
import { PanelDecision } from './PanelDecision';
import {
  AvisoRivalEligiendo,
  ContenidoDetalle,
  DetalleCarta,
  Historial,
  IndicadorObjetivos,
  ListaHistorial,
  PanelFin,
  PanelDescarte,
  PanelNuevoActivo,
  PanelPreparacion,
  PanelRetirada,
} from './Paneles';
import { BotonMenu } from '../BotonMenu';
import { useProgreso } from '../progreso/almacen';
import { FondoPantalla } from '../run/Ambiente';
import { COLOR_TIPO, HUMANO, IA } from './textos';
import './duelo.css';

const MAX_BANCA = 3;

function Puntos({ puntos, color, etiqueta }: { puntos: number; color: string; etiqueta: string }) {
  return (
    <span className="puntos" aria-label={`${etiqueta}: ${puntos} de 3`} role="img">
      <span className="puntos-texto" aria-hidden="true">
        Puntos
      </span>
      {[0, 1, 2].map((i) => (
        <span key={i} className="punto" style={{ borderColor: color, background: i < puntos ? color : 'transparent' }} />
      ))}
    </span>
  );
}

/** Destinos posibles de lo seleccionado y qué acción provoca tocar cada uno. */
function destinos(seleccion: Seleccion | null, legales: readonly Accion[], vista: VistaJugador): Map<string, () => Accion | 'conDestino'> {
  const mapa = new Map<string, () => Accion | 'conDestino'>();
  if (!seleccion) return mapa;
  if (seleccion.tipo === 'zona') {
    for (const a of legales) if (a.tipo === 'unirEnergia') mapa.set(a.destino, () => a);
  }
  if (seleccion.tipo === 'mano') {
    for (const a of legales) {
      if (a.tipo === 'evolucionar' && a.carta === seleccion.carta) mapa.set(a.objetivo, () => a);
      if (a.tipo === 'jugarBasico' && a.carta === seleccion.carta) mapa.set('banca', () => a);
    }
    const definicion = vista.definiciones[vista.cartas[seleccion.carta] ?? ''];
    if (definicion?.categoria === 'Energía' && legales.some((a) => a.tipo === 'jugarCarta' && a.carta === seleccion.carta)) {
      const yo = vista.jugadores[HUMANO];
      for (const p of [yo.activo, ...yo.banca]) if (p) mapa.set(p.carta, () => 'conDestino');
    }
  }
  return mapa;
}

/** Animaciones sobre un Pokémon en juego: daño flotante y Energía que se une. */
function efectosSobre(efectos: readonly EfectoVisual[], uid: string): ReactNode {
  const propios = efectos.filter((e) => 'carta' in e && e.carta === uid && (e.tipo === 'dano' || e.tipo === 'energia'));
  if (propios.length === 0) return null;
  return propios.map((e) =>
    e.tipo === 'dano' ? (
      <span key={e.id} className="flotante-dano" aria-hidden="true">
        −{e.valor}
        {e.debilidad && <span className="flotante-debilidad">¡Debilidad!</span>}
      </span>
    ) : e.tipo === 'energia' ? (
      <span
        key={e.id}
        className="pulso-energia"
        aria-hidden="true"
        style={{ '--color-energia': e.energia ? COLOR_TIPO[e.energia] : '#F2B544' } as CSSProperties}
      />
    ) : null,
  );
}

/** Capa con lo que no va sobre un Pokémon: monedas y KO. */
function CapaEfectos() {
  const efectos = useDuelo((s) => s.efectos);
  const conocidas = useDuelo((s) => s.conocidas);
  const nombres = useDuelo((s) => s.nombres);
  const visibles = efectos.filter((e) => e.tipo === 'monedas' || e.tipo === 'ko');
  if (visibles.length === 0) return null;
  return (
    <div className="capa-efectos" aria-hidden="true">
      {visibles.map((e) =>
        e.tipo === 'monedas' ? (
          <span key={e.id} className="efecto-monedas">
            {e.caras.length === 1 ? 'Moneda' : 'Monedas'}{' '}
            {e.jugador === HUMANO ? '' : `de ${nombres.rival}`}:{' '}
            {e.caras.map((cara, i) => (
              <b key={i} className={cara ? 'cara' : 'cruz'}>
                {cara ? 'cara' : 'cruz'}
                {i < e.caras.length - 1 ? ', ' : ''}
              </b>
            ))}
          </span>
        ) : e.tipo === 'ko' ? (
          <span key={e.id} className={`efecto-ko${e.jugador === HUMANO ? ' ko-propio' : ''}`}>
            ¡KO! {conocidas[e.carta] ? textoDe(conocidas[e.carta]!).nombre : ''}
          </span>
        ) : null,
      )}
    </div>
  );
}

/** Nombre, mano, mazo y descarte del rival, sus puntos y (en móvil) los objetivos. */
function InfoRival({ vista, conObjetivos = true }: { vista: VistaJugador; conObjetivos?: boolean }) {
  const nombreRival = useDuelo((s) => s.nombres.rival);
  const rival = vista.jugadores[IA];
  return (
    <div className="fila-info">
      {conObjetivos && <BotonMenu clase="menu-duelo" />}
      <div className="info-jugador">
        <span className="nombre-jugador">{nombreRival}</span>
        <span className="info-secundaria">
          Mano {rival.cartasEnMano} · Mazo {rival.cartasEnMazo} ·{' '}
          <BotonDescarte jugador={IA} cantidad={rival.descarte.length} />
        </span>
      </div>
      {conObjetivos && <IndicadorObjetivos />}
      <Puntos puntos={rival.puntos} color={COLOR_TIPO.Fuego} etiqueta="Puntos del rival" />
    </div>
  );
}

function Rival({ vista, conInfo = true }: { vista: VistaJugador; conInfo?: boolean }) {
  const verDetalle = useDuelo((s) => s.verDetalle);
  const efectos = useDuelo((s) => s.efectos);
  const rival = vista.jugadores[IA];
  const activo = rival.activo;
  const cartaActivo = activo ? (cartaDeCatalogo(vista.cartas[activo.carta]!) as CartaPokemon) : null;
  const debilidad = activo?.efectos.debilidad ?? cartaActivo?.debilidades[0]?.tipo;
  return (
    <section className="zona-rival" aria-label="Rival">
      {conInfo && <InfoRival vista={vista} />}
      <div className="fila-banca" aria-label="Banca del rival">
        {Array.from({ length: MAX_BANCA }, (_, i) => {
          const p = rival.banca[i];
          return p ? (
            <PokemonEnJuegoVisual
              key={p.carta}
              pokemon={p}
              id={vista.cartas[p.carta]!}
              tamano="banca"
              alDetalle={() => verDetalle(vista.cartas[p.carta]!)}
              extra={efectosSobre(efectos, p.carta)}
            />
          ) : (
            <HuecoBanca key={i} etiqueta="" />
          );
        })}
      </div>
      <div className="fila-activo-rival">
        {activo ? (
          <>
            <PokemonEnJuegoVisual
              pokemon={activo}
              id={vista.cartas[activo.carta]!}
              tamano="activo"
              alDetalle={() => verDetalle(vista.cartas[activo.carta]!)}
              extra={efectosSobre(efectos, activo.carta)}
            />
            <div className="datos-activo-rival">
              {debilidad && <span>Debilidad {debilidad}</span>}
            </div>
          </>
        ) : (
          <span className="activo-vacio">{vista.fase === 'preparacion' ? 'El rival se prepara…' : 'Sin Activo'}</span>
        )}
      </div>
    </section>
  );
}

/** Contador de descartes que abre la pila (tuya o del rival). */
function BotonDescarte({ jugador, cantidad }: { jugador: IdJugador; cantidad: number }) {
  const abrir = useDuelo((s) => s.abrirDescarte);
  const etiqueta = jugador === HUMANO ? 'Ver tu descarte' : 'Ver el descarte del rival';
  return (
    <button type="button" className="boton-descarte" aria-label={`Descarte ${cantidad}. ${etiqueta}`} onClick={() => abrir(jugador)}>
      Descarte {cantidad}
    </button>
  );
}

function Franja({ vista }: { vista: VistaJugador }) {
  const ultima = useDuelo((s) => s.ultima);
  const abrir = useDuelo((s) => s.abrirHistorial);
  const texto = ultima.at(-1) ?? '';
  const turnoRival = vista.fase !== 'preparacion' && vista.fase !== 'terminado' && vista.jugadorActual === IA;
  return (
    <button type="button" className="franja" onClick={() => abrir(true)} aria-label={`Último evento: ${texto}. Abrir el historial`}>
      <span className="franja-turno">{vista.fase === 'preparacion' ? 'Preparación' : `Turno ${vista.turno}`}</span>
      <span className="franja-texto" aria-live="polite">
        {turnoRival ? 'Rival · ' : ''}
        {texto}
      </span>
    </button>
  );
}

/** El Estadio en juego (compartido), junto a la franja; abre su detalle. */
function EstadioEnJuego({ vista }: { vista: VistaJugador }) {
  const verDetalle = useDuelo((s) => s.verDetalle);
  const id = idEstadioVisible(vista);
  if (!id || !vista.estadio) return null;
  const nombre = textoDe(id).nombre;
  const de = vista.estadio.dueno === HUMANO ? 'tuyo' : 'del rival';
  return (
    <button type="button" className="estadio-en-juego" data-carta={id} onClick={() => verDetalle(id)} aria-label={`Estadio en juego: ${nombre}, ${de}. Ver la carta`}>
      <ImagenCarta id={id} clase="estadio-imagen" />
      <span className="estadio-texto" aria-hidden="true">
        <span className="estadio-etiqueta">Estadio · {de}</span>
        <span className="estadio-nombre">{nombre}</span>
      </span>
    </button>
  );
}

/** La franja del último evento y, si hay, el Estadio en juego. */
function FilaCentral({ vista }: { vista: VistaJugador }) {
  return (
    <div className="fila-central">
      <Franja vista={vista} />
      <EstadioEnJuego vista={vista} />
    </div>
  );
}

/** Banda de guía: qué puedes hacer ahora y los pasos del turno (Energía, Cartas, Atacar). */
function BandaGuia({ vista, legales }: { vista: VistaJugador; legales: readonly Accion[] }) {
  const seleccion = useDuelo((s) => s.seleccion);
  const nombreRival = useDuelo((s) => s.nombres.rival);
  if (vista.fase === 'preparacion' || vista.fase === 'terminado') return null;
  const guia = guiaDelTurno(vista, legales, seleccion);
  if (!guia) {
    const texto = vista.jugadorActual === IA ? `Turno de ${nombreRival}…` : 'Esperando una elección…';
    return (
      <div className="banda-guia banda-espera" role="status">
        <span className="banda-frase">{texto}</span>
      </div>
    );
  }
  return (
    <div className="banda-guia" role="status">
      <span className="banda-frase">
        Tu turno · <span className="banda-accion">{guia.frase}</span>
      </span>
      <ol className="pasos-turno" aria-label="Pasos del turno">
        {guia.pasos.map((p, i) => (
          <li key={p.clave} className={`paso-turno paso-${p.estado}`}>
            <span aria-hidden="true">{p.estado === 'listo' ? '✓' : i + 1}</span> {p.nombre}
            <span className="solo-lectores">{p.estado === 'actual' ? ': ahora' : p.estado === 'pendiente' ? ': pendiente' : ': nada pendiente'}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function BotonesAtaque({ vista, legales, activo }: { vista: VistaJugador; legales: readonly Accion[]; activo: PokemonEnJuego }) {
  const enviar = useDuelo((s) => s.enviar);
  const id = vista.cartas[activo.carta]!;
  const carta = cartaDeCatalogo(id) as CartaPokemon;
  const texto = textoDe(id);
  const poderes = legales.filter((a): a is Extract<Accion, { tipo: 'usarPoder' }> => a.tipo === 'usarPoder');
  return (
    <div className="ataques">
      {carta.ataques.map((ataque, i) => {
        const accion = legales.find((a) => a.tipo === 'atacar' && a.ataque === i);
        const nombre = texto.ataques[i]?.nombre ?? ataque.nombre;
        // En tu turno, por qué no se puede usar (fuera de él no se explica nada).
        const motivo = !accion && vista.fase === 'turno' && vista.jugadorActual === HUMANO ? motivoAtaque(vista, i, legales) : null;
        return (
          <div key={i} className="ataque-con-motivo">
            <button
              type="button"
              className={`boton-ataque${accion ? ' disponible' : ''}`}
              disabled={!accion}
              onClick={() => accion && enviar(accion)}
              aria-describedby={motivo ? `motivo-ataque-${i}` : undefined}
              aria-label={`Atacar con ${nombre}${ataque.dano ? `, ${ataque.dano} de daño` : ''}. Coste: ${ataque.coste.join(', ') || 'ninguno'}`}
            >
              <span className="energias" aria-hidden="true">
                {ataque.coste.map((t, j) => (
                  <PuntoEnergia key={j} tipo={t} tamano={10} />
                ))}
              </span>
              <span className="ataque-nombre">{nombre}</span>
              <span className="ataque-dano">{ataque.dano ?? ''}</span>
            </button>
            {motivo && (
              <span id={`motivo-ataque-${i}`} className="motivo-ataque">
                {motivo}
              </span>
            )}
          </div>
        );
      })}
      {poderes.map((a) => {
        const idPokemon = vista.cartas[a.pokemon]!;
        const nombrePoder = textoDe(idPokemon).poderes[a.poder]?.nombre ?? '';
        return (
          <button key={`${a.pokemon}:${a.poder}`} type="button" className="boton-poder" onClick={() => enviar(a)}>
            Usar {nombrePoder} ({textoDe(idPokemon).nombre})
          </button>
        );
      })}
    </div>
  );
}

function Propio({
  vista,
  legales,
  burbuja,
  conAtaques = true,
}: {
  vista: VistaJugador;
  legales: readonly Accion[];
  burbuja: ReactNode;
  conAtaques?: boolean;
}) {
  const seleccion = useDuelo((s) => s.seleccion);
  const enviar = useDuelo((s) => s.enviar);
  const jugarConDestino = useDuelo((s) => s.jugarConDestino);
  const verDetalle = useDuelo((s) => s.verDetalle);
  const efectos = useDuelo((s) => s.efectos);
  const yo = vista.jugadores[HUMANO];
  const mapa = destinos(seleccion, legales, vista);

  const tocar = (uid: string) => {
    const accion = mapa.get(uid)?.();
    if (!accion) return;
    if (accion === 'conDestino' && seleccion?.tipo === 'mano') jugarConDestino(seleccion.carta, uid);
    else if (accion !== 'conDestino') enviar(accion);
  };
  const pokemon = (p: PokemonEnJuego, tamano: 'activo' | 'banca') => (
    <PokemonEnJuegoVisual
      key={p.carta}
      pokemon={p}
      id={vista.cartas[p.carta]!}
      tamano={tamano}
      propio={tamano === 'activo'}
      destino={mapa.has(p.carta)}
      atenuado={seleccion !== null && seleccion.tipo !== 'retirada' && !mapa.has(p.carta)}
      alTocar={mapa.has(p.carta) ? () => tocar(p.carta) : undefined}
      alDetalle={() => verDetalle(vista.cartas[p.carta]!)}
      extra={efectosSobre(efectos, p.carta)}
    />
  );
  const bajar = mapa.get('banca');
  return (
    <section className="zona-propia" aria-label="Tu campo">
      <div className="fila-activo-propio">
        {yo.activo ? pokemon(yo.activo, 'activo') : <span className="activo-vacio">Sin Activo</span>}
        {conAtaques && yo.activo && <BotonesAtaque vista={vista} legales={legales} activo={yo.activo} />}
      </div>
      {burbuja}
      <div className="fila-banca" aria-label="Tu Banca">
        {Array.from({ length: MAX_BANCA }, (_, i) => {
          const p = yo.banca[i];
          if (p) return pokemon(p, 'banca');
          const primeroLibre = i === yo.banca.length;
          return (
            <HuecoBanca
              key={`hueco-${i}`}
              etiqueta="Bajar a la Banca"
              alTocar={bajar && primeroLibre ? () => enviar(bajar() as Accion) : undefined}
            />
          );
        })}
      </div>
    </section>
  );
}

/** Tus puntos, mazo, descarte y si queda Partidario. */
function InfoPropia({ vista }: { vista: VistaJugador }) {
  const yo = vista.jugadores[HUMANO];
  return (
    <div className="info-propia">
      <Puntos puntos={yo.puntos} color="#F2B544" etiqueta="Tus puntos" />
      <span className="info-secundaria">
        Mazo {yo.cartasEnMazo} · <BotonDescarte jugador={HUMANO} cantidad={yo.descarte.length} /> ·{' '}
        {yo.partidarioJugado ? 'Partidario usado' : 'Partidario disponible'}
      </span>
    </div>
  );
}

function ZonaYPuntos({ vista, legales, conInfo = true }: { vista: VistaJugador; legales: readonly Accion[]; conInfo?: boolean }) {
  const seleccion = useDuelo((s) => s.seleccion);
  const seleccionar = useDuelo((s) => s.seleccionar);
  const yo = vista.jugadores[HUMANO];
  const puedeUnir = legales.some((a) => a.tipo === 'unirEnergia');
  const activa = seleccion?.tipo === 'zona';
  const actual = yo.energiaDisponible;
  return (
    <div className="fila-zona">
      <button
        type="button"
        className={`zona-energia${activa ? ' seleccionada' : ''}`}
        disabled={!puedeUnir}
        aria-pressed={activa}
        onClick={() => seleccionar(activa ? null : { tipo: 'zona' })}
        aria-label={`Zona de Energía: ahora ${actual ?? 'ninguna'}, siguiente ${yo.energiaSiguiente}${puedeUnir ? '. Tócala y después un Pokémon para unirla' : ''}`}
      >
        <span className="zona-circulo" style={{ background: actual ? COLOR_TIPO[actual] : '#2A3650' }} aria-hidden="true">
          {actual ? 1 : 0}
        </span>
        <span className="zona-textos" aria-hidden="true">
          <span className="zona-titulo">Zona de Energía</span>
          <span className="info-secundaria">Siguiente: {yo.energiaSiguiente}</span>
        </span>
      </button>
      {conInfo && <InfoPropia vista={vista} />}
    </div>
  );
}

function Mano({ vista, legales, abanico = false }: { vista: VistaJugador; legales: readonly Accion[]; abanico?: boolean }) {
  const seleccion = useDuelo((s) => s.seleccion);
  const efectos = useDuelo((s) => s.efectos);
  const llegan = new Set(efectos.flatMap((e) => (e.tipo === 'llegaMano' ? [e.carta] : [])));
  const seleccionar = useDuelo((s) => s.seleccionar);
  const enviar = useDuelo((s) => s.enviar);
  const verDetalle = useDuelo((s) => s.verDetalle);
  return (
    <div className={abanico ? 'mano mano-abanico' : 'mano'} aria-label="Tu mano">
      {vista.mano.map((uid, i) => {
        const id = vista.cartas[uid]!;
        const carta = cartaDeCatalogo(id);
        const jugar = legales.find((a) => a.tipo === 'jugarCarta' && a.carta === uid);
        const conObjetivo =
          legales.some((a) => (a.tipo === 'jugarBasico' || a.tipo === 'evolucionar') && a.carta === uid) ||
          (carta.categoria === 'Energía' && jugar !== undefined);
        const seleccionada = seleccion?.tipo === 'mano' && seleccion.carta === uid;
        const alTocar = () => {
          if (conObjetivo) seleccionar(seleccionada ? null : { tipo: 'mano', carta: uid });
          else if (jugar) enviar(jugar);
        };
        return (
          <CartaMano
            key={uid}
            giro={abanico ? i - (vista.mano.length - 1) / 2 : undefined}
            id={id}
            seleccionada={seleccionada}
            llega={llegan.has(uid)}
            jugable={conObjetivo || jugar !== undefined}
            subtitulo={clase(id, REGISTRO[id]?.entrenador?.cuentaComoPartidario)}
            alTocar={alTocar}
            alDetalle={() => verDetalle(id)}
          />
        );
      })}
    </div>
  );
}

function Acciones({ vista, legales }: { vista: VistaJugador; legales: readonly Accion[] }) {
  const enviar = useDuelo((s) => s.enviar);
  const seleccionar = useDuelo((s) => s.seleccionar);
  const [confirmando, setConfirmando] = useState(false);
  const puedeAtacar = legales.some((a) => a.tipo === 'atacar');
  // Dorado solo cuando ya no queda nada útil por hacer.
  const listo = accionesUtiles(legales).length === 0;
  const activo = vista.jugadores[HUMANO].activo;
  const coste = activo ? costeRetiradaCon(cartaDeCatalogo(vista.cartas[activo.carta]!) as CartaPokemon, idEstadioVisible(vista)) : 0;
  const puedeRetirar = legales.some((a) => a.tipo === 'retirar');
  const pasar = legales.find((a) => a.tipo === 'pasar');
  return (
    <div className="fila-acciones">
      <button type="button" className="boton-secundario" disabled={!puedeRetirar} onClick={() => seleccionar({ tipo: 'retirada' })}>
        Retirar ({coste})
      </button>
      <button
        type="button"
        className={listo ? 'boton-principal boton-terminar' : 'boton-terminar boton-terminar-pendiente'}
        disabled={!pasar}
        onClick={() => {
          if (!pasar) return;
          if (puedeAtacar) setConfirmando(true);
          else enviar(pasar);
        }}
      >
        Terminar turno
      </button>
      {confirmando && pasar && (
        <div className="confirmar-terminar" role="alertdialog" aria-labelledby="titulo-confirmar-terminar">
          <p id="titulo-confirmar-terminar">Aún puedes atacar. ¿Terminar el turno sin atacar?</p>
          <div className="hoja-botones">
            <button type="button" className="boton-secundario" autoFocus onClick={() => setConfirmando(false)}>
              Seguir jugando
            </button>
            <button
              type="button"
              className="boton-principal"
              onClick={() => {
                setConfirmando(false);
                enviar(pasar);
              }}
            >
              Terminar turno
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

type AnclaTutorial = 'zona' | 'propio' | 'ataques' | 'mano' | 'acciones';

/**
 * Tutorial del primer duelo de una run: un consejo cada vez, en una burbuja bajo la parte
 * de la pantalla de la que habla. Los dos primeros avanzan solos al elegir la Energía de la
 * Zona y al unirla. Al terminarlo o saltarlo queda visto en el progreso.
 */
function useTutorial(vista: VistaJugador, legales: readonly Accion[]) {
  const enRun = useDuelo((s) => s.run !== null);
  const seleccion = useDuelo((s) => s.seleccion);
  const visto = useProgreso((s) => s.progreso.tutorialVisto);
  const marcarTutorial = useProgreso((s) => s.marcarTutorial);
  // Solo se guardan 0 (aún con la Energía) o del 2 en adelante; el 1 sale de la selección.
  const [pasoGuardado, setPaso] = useState(0);
  const [previoLeido, setPrevioLeido] = useState(false);
  const activo = enRun && !visto && vista.fase === 'turno' && vista.jugadorActual === HUMANO && seleccion?.tipo !== 'retirada';
  const puedeUnir = legales.some((a) => a.tipo === 'unirEnergia');
  const zonaElegida = seleccion?.tipo === 'zona';

  // Avance automático: con la Energía de la Zona elegida se pasa al consejo 2 y, al unirla
  // (ya no se puede unir otra), al 3. Se ajusta durante el render, sin efecto.
  const uniendo = activo && zonaElegida && puedeUnir;
  const [uniendoAntes, setUniendoAntes] = useState(uniendo);
  if (uniendo !== uniendoAntes) {
    setUniendoAntes(uniendo);
    if (uniendoAntes && activo && !puedeUnir && pasoGuardado < 2) setPaso(2);
  }
  const paso = pasoGuardado >= 2 ? pasoGuardado : zonaElegida ? 1 : 0;

  const consejo = tutorial.consejos[paso];
  if (!activo || !consejo) return null;
  const terminar = () => marcarTutorial(true);
  // El primer consejo espera a un turno con Energía en la Zona. Si empiezas tú, tu primer
  // turno no la tiene: antes sale un consejo previo, fuera de la cuenta de los 5.
  if (paso === 0 && !puedeUnir) {
    if (vista.turno !== 1 || previoLeido) return null;
    const previo = tutorial.previo;
    return {
      ancla: previo.ancla as AnclaTutorial,
      titulo: previo.titulo,
      texto: previo.texto,
      automatico: false,
      saltar: terminar,
      siguiente: () => setPrevioLeido(true),
    };
  }
  return {
    ancla: consejo.ancla as AnclaTutorial,
    titulo: tutorial.titulo.replace('{n}', String(paso + 1)).replace('{total}', String(tutorial.consejos.length)),
    texto: consejo.texto,
    automatico: 'avance' in consejo,
    saltar: terminar,
    siguiente: () => (paso + 1 >= tutorial.consejos.length ? terminar() : setPaso(paso + 1)),
  };
}

/** Burbuja del consejo; `arriba`: encima de lo que explica, con la flecha hacia abajo. */
function BurbujaTutorial({ consejo, arriba = false }: { consejo: NonNullable<ReturnType<typeof useTutorial>>; arriba?: boolean }) {
  return (
    <section className={`burbuja-tutorial burbuja-${consejo.ancla}${arriba ? ' burbuja-arriba' : ''}`} aria-labelledby="titulo-tutorial" aria-live="polite">
      <span className="flecha-tutorial" aria-hidden="true" />
      <h2 id="titulo-tutorial">{consejo.titulo}</h2>
      <p>{consejo.texto}</p>
      <div className="botones-tutorial">
        <button type="button" className="boton-saltar-tutorial" onClick={consejo.saltar}>
          {tutorial.saltar}
        </button>
        {!consejo.automatico && (
          <button type="button" className="boton-entendido" onClick={consejo.siguiente}>
            {tutorial.entendido}
          </button>
        )}
      </div>
    </section>
  );
}

/**
 * Panel de detalle de escritorio: la carta señalada (ratón o foco), si no la que pediste ver,
 * la que tienes seleccionada en la mano o tu Activo.
 */
function PanelDetalle({ vista }: { vista: VistaJugador }) {
  const senalada = useDuelo((s) => s.senalada);
  const detalle = useDuelo((s) => s.detalle);
  const seleccion = useDuelo((s) => s.seleccion);
  const activo = vista.jugadores[HUMANO].activo;
  const id =
    senalada ??
    detalle ??
    (seleccion?.tipo === 'mano' ? vista.cartas[seleccion.carta] : undefined) ??
    (activo ? vista.cartas[activo.carta] : undefined);
  return (
    <section className="panel-detalle" aria-label="Detalle de la carta" aria-live="polite">
      {id ? (
        <>
          <h2 className="panel-detalle-titulo">{textoDe(id).nombre}</h2>
          <div className="panel-detalle-cuerpo">
            <ContenidoDetalle id={id} imagenFlexible />
          </div>
        </>
      ) : (
        <p className="hoja-texto">Pasa el ratón por una carta para verla aquí.</p>
      )}
    </section>
  );
}

/**
 * Barra de «Retirar» y «Terminar turno»: fija abajo en móvil y tableta, y debajo de la mano en
 * escritorio. El consejo del tutorial sobre ella sale encima, sin mover nada.
 */
function BarraAcciones({ vista, legales, burbuja }: { vista: VistaJugador; legales: readonly Accion[]; burbuja: ReactNode }) {
  return (
    <div className="barra-acciones">
      {burbuja}
      <Acciones vista={vista} legales={legales} />
    </div>
  );
}

/**
 * Columna derecha de escritorio sin scroll: tras cada pintado y al cambiar de tamaño, sube el nivel
 * compacto (letra del detalle y banda de guía) solo si el contenido no cabe.
 */
function useAjusteCompacto() {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (ref.current) ajustarCompacto(ref.current);
  });
  useEffect(() => {
    const elemento = ref.current;
    if (!elemento || typeof ResizeObserver === 'undefined') return;
    const observador = new ResizeObserver(() => ajustarCompacto(elemento));
    observador.observe(elemento);
    return () => observador.disconnect();
  }, []);
  return ref;
}

/** Panel inferior que toca según la fase. */
function PanelActual({ vista, legales }: { vista: VistaJugador; legales: readonly Accion[] }) {
  const seleccion = useDuelo((s) => s.seleccion);
  const historial = useDuelo((s) => s.historial.length);
  if (vista.fase === 'terminado') return <PanelFin vista={vista} />;
  if (vista.fase === 'preparacion') {
    return legales.some((a) => a.tipo === 'colocarInicial') ? <PanelPreparacion vista={vista} legales={legales} /> : null;
  }
  const decision = vista.decision;
  if (vista.fase === 'decision' && decision) {
    if (esDecisionPropia(decision) && decision.jugador === HUMANO) {
      return <PanelDecision key={`${decision.clave}-${historial}`} decision={decision} vista={vista} />;
    }
    return <AvisoRivalEligiendo motivo={decision.motivo} />;
  }
  if (vista.fase === 'sustituirActivo') {
    if (legales.some((a) => a.tipo === 'elegirActivo')) return <PanelNuevoActivo vista={vista} legales={legales} />;
    return <AvisoRivalEligiendo motivo="Su nuevo Activo" />;
  }
  if (seleccion?.tipo === 'retirada') return <PanelRetirada vista={vista} legales={legales} />;
  return null;
}

export function Duelo() {
  const vista = useDuelo((s) => s.vista);
  const legales = useDuelo((s) => s.legales);
  const estado = useDuelo((s) => s.estado);
  const pasoIA = useDuelo((s) => s.pasoIA);
  const detalle = useDuelo((s) => s.detalle);
  const historialAbierto = useDuelo((s) => s.historialAbierto);
  const descarteAbierto = useDuelo((s) => s.descarteAbierto);
  const seleccion = useDuelo((s) => s.seleccion);
  const seleccionar = useDuelo((s) => s.seleccionar);
  const nombres = useDuelo((s) => s.nombres);
  // El duelo de prueba, en el casino.
  const lugar = useDuelo((s) => s.run?.lugar ?? 'casino');
  const consejo = useTutorial(vista, legales);
  const burbuja = (ancla: AnclaTutorial, arriba = false) =>
    consejo?.ancla === ancla && <BurbujaTutorial key={consejo.titulo} consejo={consejo} arriba={arriba} />;
  const disposicion = useDisposicion();
  const senalar = useDuelo((s) => s.senalar);
  const refAccion = useAjusteCompacto();

  // Turno de la IA: una acción cada PAUSA_IA_MS, para que se pueda seguir en la franja.
  useEffect(() => {
    if (!leTocaALaIA(estado)) return;
    const t = setTimeout(() => pasoIA(), PAUSA_IA_MS);
    return () => clearTimeout(t);
  }, [estado, pasoIA]);

  // Escape anula la selección en curso.
  useEffect(() => {
    if (!seleccion) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') seleccionar(null);
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [seleccion, seleccionar]);

  const capas = (
    <>
      <CapaEfectos />
      <PanelActual vista={vista} legales={legales} />
      {historialAbierto && <Historial />}
      {descarteAbierto !== null && <PanelDescarte vista={vista} jugador={descarteAbierto} />}
    </>
  );

  if (disposicion === 'escritorio') {
    // El detalle va al panel de la derecha; solo es modal si hay otro panel abierto encima.
    const conPanel = descarteAbierto !== null || historialAbierto || vista.fase !== 'turno' || seleccion?.tipo === 'retirada';
    const activo = vista.jugadores[HUMANO].activo;
    // Señalar con el ratón o el foco una carta del tablero la enseña en el panel de detalle.
    const senalarDesde = (objetivo: EventTarget) => {
      const carta = objetivo instanceof Element ? objetivo.closest('[data-carta]') : null;
      senalar(carta?.getAttribute('data-carta') ?? null);
    };
    return (
      <div className="duelo duelo-escritorio" aria-label={`Duelo contra ${nombres.rival}`}>
        <FondoPantalla lugar={lugar} />
        <h1 className="solo-lectores">
          {nombres.jugador} contra {nombres.rival}
        </h1>
        <aside className="columna-info" aria-label="Información de la partida">
          <BotonMenu clase="menu-duelo" />
          <section className="tarjeta-info" aria-label="Rival">
            <InfoRival vista={vista} conObjetivos={false} />
          </section>
          <section className="tarjeta-info" aria-label="Tú">
            <span className="nombre-jugador">{nombres.jugador}</span>
            <InfoPropia vista={vista} />
          </section>
          <IndicadorObjetivos desplegado />
          <section className="historial-fijo" aria-labelledby="titulo-historial-fijo">
            <h2 id="titulo-historial-fijo">Historial</h2>
            <ListaHistorial />
          </section>
        </aside>
        <div
          className="columna-tablero"
          onPointerOver={(e) => senalarDesde(e.target)}
          onPointerLeave={() => senalar(null)}
          onFocus={(e) => senalarDesde(e.target)}
          onBlur={() => senalar(null)}
        >
          <div className="tablero-escritorio">
            <Rival vista={vista} conInfo={false} />
            <FilaCentral vista={vista} />
            <Propio vista={vista} legales={legales} burbuja={null} conAtaques={false} />
            {burbuja('propio')}
            <ZonaYPuntos vista={vista} legales={legales} conInfo={false} />
            {burbuja('zona')}
          </div>
          {burbuja('mano', true)}
          <Mano vista={vista} legales={legales} abanico />
          <BarraAcciones vista={vista} legales={legales} burbuja={burbuja('acciones', true)} />
        </div>
        <aside className="columna-accion" aria-label="Tus acciones" ref={refAccion}>
          <BandaGuia vista={vista} legales={legales} />
          <PanelDetalle vista={vista} />
          {activo && <BotonesAtaque vista={vista} legales={legales} activo={activo} />}
          {burbuja('ataques')}
        </aside>
        {capas}
        {detalle && conPanel && <DetalleCarta id={detalle} />}
      </div>
    );
  }

  return (
    <div className={`duelo${disposicion === 'tableta' ? ' duelo-tableta' : ''}`} aria-label={`Duelo contra ${nombres.rival}`}>
      <FondoPantalla lugar={lugar} />
      <h1 className="solo-lectores">
        {nombres.jugador} contra {nombres.rival}
      </h1>
      <Rival vista={vista} />
      <FilaCentral vista={vista} />
      <BandaGuia vista={vista} legales={legales} />
      <Propio vista={vista} legales={legales} burbuja={burbuja('ataques')} />
      {burbuja('propio')}
      <ZonaYPuntos vista={vista} legales={legales} />
      {burbuja('zona')}
      <Mano vista={vista} legales={legales} />
      {burbuja('mano')}
      <BarraAcciones vista={vista} legales={legales} burbuja={burbuja('acciones', true)} />
      {capas}
      {detalle && <DetalleCarta id={detalle} />}
    </div>
  );
}
