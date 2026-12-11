// Piezas visuales de las cartas: imagen con hueco de respaldo, Pokémon en juego y cartas de la mano.

import { useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import type { CartaPokemon, TipoEnergia } from '../../cards/catalogo';
import type { EnergiaUnida, PokemonEnJuego } from '../../engine';
import { cartaDeCatalogo, textoDe } from '../catalogo';
import { COLOR_TIPO, NOMBRE_ESTADO } from './textos';

const DOBLE_TOQUE_MS = 280;
const PULSACION_LARGA_MS = 500;

/**
 * Toque, doble toque y pulsación larga sobre un botón. El toque simple espera un poco por si
 * llega el segundo; con el teclado (Intro o Espacio) actúa en el acto, y la tecla «i» abre el detalle.
 * En escritorio, el clic derecho abre el detalle en vez del menú contextual del navegador.
 */
export function usePulsacion(alTocar: (() => void) | undefined, alDetalle: () => void) {
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const larga = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abiertoPorLarga = useRef(false);

  const limpiar = () => {
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = null;
  };
  const cancelarLarga = () => {
    if (larga.current) clearTimeout(larga.current);
    larga.current = null;
  };

  return {
    onClick(e: MouseEvent) {
      if (abiertoPorLarga.current) {
        abiertoPorLarga.current = false;
        return;
      }
      // detail === 0: clic de teclado o sintético: sin esperar el doble toque.
      if (e.detail === 0) {
        alTocar?.();
        return;
      }
      if (temporizador.current) {
        limpiar();
        alDetalle();
        return;
      }
      if (!alTocar) {
        temporizador.current = setTimeout(limpiar, DOBLE_TOQUE_MS);
        return;
      }
      temporizador.current = setTimeout(() => {
        temporizador.current = null;
        alTocar();
      }, DOBLE_TOQUE_MS);
    },
    onPointerDown() {
      cancelarLarga();
      larga.current = setTimeout(() => {
        larga.current = null;
        abiertoPorLarga.current = true;
        limpiar();
        alDetalle();
      }, PULSACION_LARGA_MS);
    },
    onPointerUp: cancelarLarga,
    onPointerLeave: cancelarLarga,
    onPointerCancel: cancelarLarga,
    onContextMenu(e: MouseEvent) {
      e.preventDefault();
      cancelarLarga();
      limpiar();
      alDetalle();
    },
    onKeyDown(e: KeyboardEvent) {
      if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        alDetalle();
      }
    },
  };
}

/**
 * Carta que solo sirve para mirarla: el toque, el doble toque, la pulsación larga, la tecla «i»
 * y el clic derecho abren su detalle (fuera del duelo: botín, editor, final y colección).
 */
export function CartaVisible({
  id,
  clase,
  verDetalle,
  alPulsar,
  pulsada,
  children,
}: {
  id: string;
  clase: string;
  verDetalle: (id: string) => void;
  /** Acción del toque; si falta, el toque también abre el detalle. */
  alPulsar?: () => void;
  /** Si está, la carta es un botón de elección (aria-pressed). */
  pulsada?: boolean;
  children?: ReactNode;
}) {
  const abrir = () => verDetalle(id);
  const pulsacion = usePulsacion(alPulsar ?? abrir, abrir);
  const nombre = textoDe(id).nombre;
  return (
    <button type="button" className={clase} aria-label={alPulsar ? `Elegir ${nombre}` : `Ver ${nombre}`} aria-pressed={pulsada} {...pulsacion}>
      <ImagenCarta id={id} />
      {children}
    </button>
  );
}

/** Imagen de la carta; si no carga, un hueco con su nombre. */
export function ImagenCarta({ id, grande = false, clase }: { id: string; grande?: boolean; clase?: string }) {
  const [fallo, setFallo] = useState(false);
  const carta = cartaDeCatalogo(id);
  const nombre = textoDe(id).nombre;
  if (fallo) {
    return (
      <span className={`imagen-hueco ${clase ?? ''}`} role="img" aria-label={nombre}>
        {nombre}
      </span>
    );
  }
  return (
    <img
      className={clase}
      src={grande ? carta.imagen.grande : carta.imagen.pequena}
      alt={nombre}
      loading="lazy"
      draggable={false}
      onError={() => setFallo(true)}
    />
  );
}

export function PuntoEnergia({ tipo, tamano = 12 }: { tipo: TipoEnergia; tamano?: number }) {
  return (
    <span
      className="punto-energia"
      style={{ width: tamano, height: tamano, background: COLOR_TIPO[tipo] }}
      role="img"
      aria-label={`Energía ${tipo}`}
    />
  );
}

/** Energía comodín: un punto con los colores de sus tipos («Energía Agua u Oscuro», «de cualquier tipo»). */
function PuntoComodin({ tipos, tamano = 12 }: { tipos: readonly TipoEnergia[]; tamano?: number }) {
  const cualquiera = tipos.length > 3;
  const colores = cualquiera ? ['#e53935', '#fdd835', '#43a047', '#1e88e5', '#8e24aa'] : tipos.map((t) => COLOR_TIPO[t]);
  const paso = 100 / colores.length;
  const fondo = `conic-gradient(${colores.map((c, i) => `${c} ${i * paso}% ${(i + 1) * paso}%`).join(', ')})`;
  const nombre = cualquiera ? 'de cualquier tipo' : tipos.join(' u ');
  return (
    <span
      className="punto-energia punto-comodin"
      style={{ width: tamano, height: tamano, background: fondo }}
      role="img"
      aria-label={`Energía comodín: ${nombre}`}
    />
  );
}

export function Energias({ energias }: { energias: readonly EnergiaUnida[] }) {
  return (
    <span className="energias">
      {energias.map((e, i) => (e.comodin ? <PuntoComodin key={i} tipos={e.comodin} /> : <PuntoEnergia key={i} tipo={e.tipo} />))}
    </span>
  );
}

function estados(p: PokemonEnJuego): string[] {
  const lista: string[] = [];
  if (p.estados.rotacion) lista.push(NOMBRE_ESTADO[p.estados.rotacion]);
  if (p.estados.veneno !== null) lista.push(NOMBRE_ESTADO.envenenado);
  if (p.estados.quemado) lista.push(NOMBRE_ESTADO.quemado);
  return lista;
}

interface PropsPokemon {
  pokemon: PokemonEnJuego;
  /** Id de catálogo de la carta de arriba. */
  id: string;
  tamano: 'activo' | 'banca';
  /** Resaltado como destino posible de la acción seleccionada. */
  destino?: boolean;
  /** Tu Activo (borde dorado). */
  propio?: boolean;
  /** Atenuado: hay algo seleccionado y este Pokémon no es un destino. */
  atenuado?: boolean;
  alTocar?: () => void;
  alDetalle: () => void;
  extra?: ReactNode;
}

/**
 * Marcadores sobre la mitad de abajo de una carta (zona de ataques y texto, que se lee en el
 * detalle), para no tapar el nombre ni la ilustración: PS restantes con su barra y el daño,
 * Energías unidas, estados especiales y efectos temporales.
 */
export function MarcadoresPokemon({ pokemon, ps }: { pokemon: PokemonEnJuego; ps: number }) {
  const restante = Math.max(0, ps - pokemon.dano);
  const porcentaje = Math.round((restante / ps) * 100);
  const lista = estados(pokemon);
  return (
    <span className="marcadores" aria-hidden="true">
      {(lista.length > 0 || pokemon.temporales.length > 0) && (
        <span className="marcador-chips">
          {lista.map((e) => (
            <span key={e} className="marcador-estado">
              {e}
            </span>
          ))}
          {pokemon.temporales.map((t, i) => (
            <span key={i} className="marcador-temporal">
              {t.efecto === 'masDano' ? '+10' : '−20'}
            </span>
          ))}
        </span>
      )}
      {pokemon.energias.length > 0 && (
        <span className="marcador-energias">
          <Energias energias={pokemon.energias} />
        </span>
      )}
      <span className="marcador-vida">
        <span className="barra-vida">
          <span style={{ width: `${porcentaje}%`, background: porcentaje > 50 ? '#4CAF50' : porcentaje > 25 ? '#F2B544' : '#E8643C' }} />
        </span>
        <span className="marcador-ps">
          {restante}/{ps} PS
        </span>
        {pokemon.dano > 0 && <span className="marcador-dano">−{pokemon.dano}</span>}
      </span>
    </span>
  );
}

/** Un Pokémon en juego: la carta completa (63:88) con sus marcadores encima. */
export function PokemonEnJuegoVisual({ pokemon, id, tamano, destino, propio, atenuado, alTocar, alDetalle, extra }: PropsPokemon) {
  const carta = cartaDeCatalogo(id) as CartaPokemon;
  const nombre = textoDe(id).nombre;
  const restante = Math.max(0, carta.ps - pokemon.dano);
  const pulsacion = usePulsacion(alTocar, alDetalle);
  const lista = estados(pokemon);
  const color = COLOR_TIPO[carta.tipos[0] ?? 'Incoloro'];
  return (
    <button
      type="button"
      data-carta={id}
      className={`pokemon pokemon-${tamano}${destino ? ' es-destino' : ''}${propio ? ' es-propio' : ''}${atenuado ? ' atenuado' : ''}`}
      style={{ borderColor: destino ? undefined : color }}
      aria-label={`${nombre}, ${restante} de ${carta.ps} PS${lista.length ? `, ${lista.join(', ')}` : ''}${
        pokemon.energias.length ? `, ${pokemon.energias.length} Energías` : ''
      }${pokemon.temporales.map((t) => (t.efecto === 'masDano' ? ', +10 al daño' : ', −20 al daño recibido')).join('')}`}
      {...pulsacion}
    >
      <ImagenCarta id={id} grande={tamano === 'activo'} clase="carta-imagen" />
      <MarcadoresPokemon pokemon={pokemon} ps={carta.ps} />
      {extra}
    </button>
  );
}

/** Hueco vacío de la Banca; con `alTocar` es un destino (bajar un Básico). */
export function HuecoBanca({ alTocar, etiqueta }: { alTocar?: () => void; etiqueta: string }) {
  if (!alTocar) return <span className="hueco-banca" aria-hidden="true" />;
  return (
    <button type="button" className="hueco-banca es-destino" onClick={alTocar} aria-label={etiqueta}>
      +
    </button>
  );
}

/** Subtítulo de una carta de la mano: fase, Partidario, Objeto o Energía especial. */
export function clase(id: string, cuentaComoPartidario: boolean | undefined): string {
  const carta = cartaDeCatalogo(id);
  if (carta.categoria === 'Pokémon') return carta.fase;
  if (carta.categoria === 'Energía') return 'Energía esp.';
  if (carta.subtipo === 'Estadio') return 'Estadio';
  return cuentaComoPartidario ? 'Partidario' : 'Objeto';
}

interface PropsMano {
  id: string;
  /** En el abanico de escritorio: posición respecto al centro (gira e inclina la carta). */
  giro?: number;
  seleccionada: boolean;
  /** Acaba de llegar a la mano (animación de entrada). */
  llega?: boolean;
  jugable: boolean;
  subtitulo: string;
  alTocar?: () => void;
  alDetalle: () => void;
}

export function CartaMano({ id, giro, seleccionada, llega, jugable, subtitulo, alTocar, alDetalle }: PropsMano) {
  const pulsacion = usePulsacion(jugable ? alTocar : undefined, alDetalle);
  const nombre = textoDe(id).nombre;
  return (
    <button
      type="button"
      data-carta={id}
      className={`carta-mano${seleccionada ? ' seleccionada' : ''}${jugable ? '' : ' no-jugable'}${llega ? ' llega-mano' : ''}`}
      aria-pressed={seleccionada}
      style={giro === undefined ? undefined : ({ '--giro': giro } as CSSProperties)}
      aria-label={`${nombre} (${subtitulo})${jugable ? '' : ', no se puede jugar ahora'}`}
      {...pulsacion}
    >
      <ImagenCarta id={id} clase="carta-imagen" />
      <span className="carta-mano-tipo">{subtitulo}</span>
    </button>
  );
}
