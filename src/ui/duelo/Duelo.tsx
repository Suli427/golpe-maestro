// Pantalla de duelo: tú contra la IA. Solo pinta la vista del humano y sus acciones legales.

import { useEffect } from 'react';
import type { CartaPokemon } from '../../cards/catalogo';
import { REGISTRO } from '../../cards/registro';
import { esDecisionPropia, type Accion, type PokemonEnJuego, type VistaJugador } from '../../engine';
import { cartaDeCatalogo, textoDe } from '../catalogo';
import { PAUSA_IA_MS, leTocaALaIA, useDuelo, type Seleccion } from './almacen';
import { CartaMano, HuecoBanca, PokemonEnJuegoVisual, PuntoEnergia, clase } from './Cartas';
import { PanelDecision } from './PanelDecision';
import {
  AvisoRivalEligiendo,
  DetalleCarta,
  Historial,
  IndicadorObjetivos,
  PanelFin,
  PanelNuevoActivo,
  PanelPreparacion,
  PanelRetirada,
} from './Paneles';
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

function Rival({ vista }: { vista: VistaJugador }) {
  const verDetalle = useDuelo((s) => s.verDetalle);
  const nombreRival = useDuelo((s) => s.nombres.rival);
  const rival = vista.jugadores[IA];
  const activo = rival.activo;
  const cartaActivo = activo ? (cartaDeCatalogo(vista.cartas[activo.carta]!) as CartaPokemon) : null;
  const debilidad = activo?.efectos.debilidad ?? cartaActivo?.debilidades[0]?.tipo;
  return (
    <section className="zona-rival" aria-label="Rival">
      <div className="fila-info">
        <div className="info-jugador">
          <span className="nombre-jugador">{nombreRival}</span>
          <span className="info-secundaria">
            Mano {rival.cartasEnMano} · Mazo {rival.cartasEnMazo} · Descarte {rival.descarte.length}
          </span>
        </div>
        <IndicadorObjetivos />
        <Puntos puntos={rival.puntos} color={COLOR_TIPO.Fuego} etiqueta="Puntos del rival" />
      </div>
      <div className="fila-banca" aria-label="Banca del rival">
        {Array.from({ length: MAX_BANCA }, (_, i) => {
          const p = rival.banca[i];
          return p ? (
            <PokemonEnJuegoVisual key={p.carta} pokemon={p} id={vista.cartas[p.carta]!} tamano="banca" alDetalle={() => verDetalle(vista.cartas[p.carta]!)} />
          ) : (
            <HuecoBanca key={i} etiqueta="" />
          );
        })}
      </div>
      <div className="fila-activo-rival">
        {activo ? (
          <>
            <PokemonEnJuegoVisual pokemon={activo} id={vista.cartas[activo.carta]!} tamano="activo" alDetalle={() => verDetalle(vista.cartas[activo.carta]!)} />
            <div className="datos-activo-rival">
              <span>Daño {activo.dano}</span>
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
        return (
          <button
            key={i}
            type="button"
            className={`boton-ataque${accion ? ' disponible' : ''}`}
            disabled={!accion}
            onClick={() => accion && enviar(accion)}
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

function Propio({ vista, legales }: { vista: VistaJugador; legales: readonly Accion[] }) {
  const seleccion = useDuelo((s) => s.seleccion);
  const enviar = useDuelo((s) => s.enviar);
  const jugarConDestino = useDuelo((s) => s.jugarConDestino);
  const verDetalle = useDuelo((s) => s.verDetalle);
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
      alTocar={mapa.has(p.carta) ? () => tocar(p.carta) : undefined}
      alDetalle={() => verDetalle(vista.cartas[p.carta]!)}
    />
  );
  const bajar = mapa.get('banca');
  return (
    <section className="zona-propia" aria-label="Tu campo">
      <div className="fila-activo-propio">
        {yo.activo ? pokemon(yo.activo, 'activo') : <span className="activo-vacio">Sin Activo</span>}
        {yo.activo && <BotonesAtaque vista={vista} legales={legales} activo={yo.activo} />}
      </div>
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

function ZonaYPuntos({ vista, legales }: { vista: VistaJugador; legales: readonly Accion[] }) {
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
      <div className="info-propia">
        <Puntos puntos={yo.puntos} color="#F2B544" etiqueta="Tus puntos" />
        <span className="info-secundaria">
          Mazo {yo.cartasEnMazo} · Descarte {yo.descarte.length} · {yo.partidarioJugado ? 'Partidario usado' : 'Partidario disponible'}
        </span>
      </div>
    </div>
  );
}

function Mano({ vista, legales }: { vista: VistaJugador; legales: readonly Accion[] }) {
  const seleccion = useDuelo((s) => s.seleccion);
  const seleccionar = useDuelo((s) => s.seleccionar);
  const enviar = useDuelo((s) => s.enviar);
  const verDetalle = useDuelo((s) => s.verDetalle);
  return (
    <div className="mano" aria-label="Tu mano">
      {vista.mano.map((uid) => {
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
            id={id}
            seleccionada={seleccionada}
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
  const activo = vista.jugadores[HUMANO].activo;
  const coste = activo ? (cartaDeCatalogo(vista.cartas[activo.carta]!) as CartaPokemon).costeRetirada : 0;
  const puedeRetirar = legales.some((a) => a.tipo === 'retirar');
  const pasar = legales.find((a) => a.tipo === 'pasar');
  return (
    <div className="fila-acciones">
      <button type="button" className="boton-secundario" disabled={!puedeRetirar} onClick={() => seleccionar({ tipo: 'retirada' })}>
        Retirar ({coste})
      </button>
      <button type="button" className="boton-principal" disabled={!pasar} onClick={() => pasar && enviar(pasar)}>
        Terminar turno
      </button>
    </div>
  );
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
  const seleccion = useDuelo((s) => s.seleccion);
  const seleccionar = useDuelo((s) => s.seleccionar);
  const nombres = useDuelo((s) => s.nombres);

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

  const ayuda =
    seleccion?.tipo === 'zona'
      ? 'Toca un Pokémon para unirle la Energía'
      : seleccion?.tipo === 'mano'
        ? 'Toca un destino marcado (o la carta otra vez para anular)'
        : null;

  return (
    <div className="duelo" aria-label={`Duelo contra ${nombres.rival}`}>
      <h1 className="solo-lectores">
        {nombres.jugador} contra {nombres.rival}
      </h1>
      <Rival vista={vista} />
      <Franja vista={vista} />
      <Propio vista={vista} legales={legales} />
      <ZonaYPuntos vista={vista} legales={legales} />
      {ayuda && (
        <p className="ayuda-seleccion" role="status">
          {ayuda}
        </p>
      )}
      <Mano vista={vista} legales={legales} />
      <Acciones vista={vista} legales={legales} />
      <PanelActual vista={vista} legales={legales} />
      {historialAbierto && <Historial />}
      {detalle && <DetalleCarta id={detalle} />}
    </div>
  );
}
