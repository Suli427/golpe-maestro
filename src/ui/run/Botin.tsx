// Botín tras un duelo ganado (maqueta-botin): las cartas en abanico, se toca una para elegirla
// (con su detalle debajo) y «Robar <carta>» se la lleva. Las cartas nuevas de cada elección
// entran animadas y bloqueadas un momento, para que un doble toque no robe dos.

import { useEffect, useState, type CSSProperties } from 'react';
import type { Carta, TipoEnergia } from '../../cards/catalogo';
import { REGISTRO } from '../../cards/registro';
import { cartaUtil, conNombre, type DefinicionRun, type Escena, type EstadoRun } from '../../run';
import { cartaDeCatalogo, textoDe } from '../catalogo';
import { BotonMenu } from '../BotonMenu';
import { CartaVisible, ImagenCarta, PuntoEnergia, usePulsacion } from '../duelo/Cartas';
import { useProgreso } from '../progreso/almacen';
import { useRun } from './almacen';
import { personajeDe } from './Escenas';
import './botin.css';

/** Tras mostrar las cartas de botín nuevas, no se pueden robar durante este tiempo (evita el doble toque). */
export const BLOQUEO_BOTIN_MS = 450;

type VerDetalle = (id: string) => void;

const RAREZAS: Record<string, string> = {
  Common: 'Común',
  Uncommon: 'Infrecuente',
  Rare: 'Rara',
  'Rare Holo': 'Rara holo',
};

/** «Básico · Común», «Partidario · Infrecuente»... */
function lineaCarta(carta: Carta): string {
  const rareza = carta.rareza ? (RAREZAS[carta.rareza] ?? carta.rareza) : 'Promo';
  if (carta.categoria === 'Pokémon') return `${carta.fase} · ${rareza}`;
  if (carta.categoria === 'Entrenador') return `${REGISTRO[carta.id]?.entrenador?.cuentaComoPartidario ? 'Partidario' : 'Objeto'} · ${rareza}`;
  return `Energía especial · ${rareza}`;
}

/** Tipo y evolución (Pokémon) o clase de carta, para la cabecera del detalle. */
function subtituloCarta(carta: Carta): string {
  if (carta.categoria === 'Pokémon') {
    const tipos = carta.tipos.join(' y ');
    return carta.evolucionaDe ? `${tipos} · Evoluciona de ${carta.evolucionaDe}` : `${tipos} · Básico`;
  }
  if (carta.categoria === 'Entrenador') return REGISTRO[carta.id]?.entrenador?.cuentaComoPartidario ? 'Entrenador · Partidario' : 'Entrenador · Objeto';
  return 'Energía especial';
}

/** Por qué la carta te sirve (o null si no encaja con tu Zona de Energía). */
function motivoUtil(carta: Carta, tipos: readonly TipoEnergia[]): string | null {
  if (!cartaUtil(carta, tipos)) return null;
  if (carta.categoria === 'Pokémon') return `Encaja con tu Zona de Energía (${carta.tipos.filter((t) => tipos.includes(t)).join(', ')}).`;
  if (carta.categoria === 'Entrenador') return 'Los Entrenadores sirven en cualquier mazo.';
  return 'Las Energías especiales se unen sin gastar la Energía de la Zona.';
}

function CartaAbanico({
  id,
  indice,
  total,
  elegida,
  nueva,
  util,
  alElegir,
  verDetalle,
}: {
  id: string;
  indice: number;
  total: number;
  elegida: boolean;
  nueva: boolean;
  util: boolean;
  alElegir: () => void;
  verDetalle: VerDetalle;
}) {
  const pulsacion = usePulsacion(alElegir, () => verDetalle(id));
  const carta = cartaDeCatalogo(id);
  const nombre = textoDe(id).nombre;
  // Inclinación en abanico: las de los lados giran hacia fuera.
  const giro = total > 1 ? (indice - (total - 1) / 2) * (12 / (total - 1)) : 0;
  return (
    <button
      type="button"
      className={`carta-abanico${elegida ? ' elegida' : ''}`}
      style={{ '--giro': `${giro}deg`, '--retraso': `${indice * 60}ms` } as CSSProperties}
      aria-pressed={elegida}
      aria-label={`${nombre}${nueva ? ', nueva en tu colección' : ''}${util ? ', te sirve' : ''}`}
      {...pulsacion}
    >
      {nueva && (
        <span className="etiqueta etiqueta-dorada etiqueta-nueva" aria-hidden="true">
          Nueva en tu colección
        </span>
      )}
      <span className="cabecera-abanico">
        <span className="nombre-abanico">{nombre}</span>
        {util && (
          <span className="etiqueta etiqueta-verde etiqueta-sirve" aria-hidden="true">
            Te sirve
          </span>
        )}
      </span>
      <ImagenCarta id={id} />
      <span className="linea-abanico">{lineaCarta(carta)}</span>
    </button>
  );
}

/** Detalle de la carta elegida: tipo, ataques y Poderes con su texto traducido. */
function DetalleElegida({ id, tipos }: { id: string; tipos: readonly TipoEnergia[] }) {
  const carta = cartaDeCatalogo(id);
  const texto = textoDe(id);
  const motivo = motivoUtil(carta, tipos);
  return (
    <section className="ficha detalle-elegida" aria-label={`Detalle de ${texto.nombre}`} aria-live="polite">
      <div className="fila-separada detalle-cabecera">
        <h2>{texto.nombre}</h2>
        <span className="subtitulo-carta">{subtituloCarta(carta)}</span>
      </div>
      <div className="textos-carta">
        {carta.categoria === 'Pokémon' &&
          texto.poderes.map((p, i) => (
            <p key={p.nombre}>
              <b>
                {carta.poderes[i]?.tipo ?? 'Poder Pokémon'}: {p.nombre}
              </b>{' '}
              · {p.texto}
            </p>
          ))}
        {carta.categoria === 'Pokémon' &&
          carta.ataques.map((a, i) => (
            <p key={i}>
              <span className="energias-detalle">
                {a.coste.map((t, j) => (
                  <PuntoEnergia key={j} tipo={t} />
                ))}
              </span>
              <b>
                {texto.ataques[i]?.nombre ?? a.nombre}
                {a.dano ? ` ${a.dano}` : ''}
              </b>
              {texto.ataques[i]?.texto ? ` · ${texto.ataques[i]?.texto}` : ''}
            </p>
          ))}
        {texto.texto && <p>{texto.texto}</p>}
      </div>
      {motivo && <span className="motivo-util">{motivo}</span>}
    </section>
  );
}

/** Una elección del botín. Se monta de nuevo en cada elección (con `key`). */
function Eleccion({ opciones, run, verDetalle }: { opciones: string[]; run: EstadoRun; verDetalle: VerDetalle }) {
  const robar = useRun((s) => s.elegirBotin);
  const coleccion = useProgreso((s) => s.progreso.coleccion);
  const [bloqueado, setBloqueado] = useState(true);
  const [elegida, setElegida] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setBloqueado(false), BLOQUEO_BOTIN_MS);
    return () => clearTimeout(t);
  }, []);
  return (
    <>
      <ul className="abanico" aria-busy={bloqueado} aria-label="Cartas que puedes robar">
        {opciones.map((id, i) => (
          <li key={id}>
            <CartaAbanico
              id={id}
              indice={i}
              total={opciones.length}
              elegida={elegida === id}
              nueva={!coleccion.includes(id)}
              util={cartaUtil(cartaDeCatalogo(id), run.tiposEnergia)}
              alElegir={() => setElegida(id)}
              verDetalle={verDetalle}
            />
          </li>
        ))}
      </ul>
      {elegida ? (
        <DetalleElegida id={elegida} tipos={run.tiposEnergia} />
      ) : (
        <p className="ficha ficha-hundida pista-botin">Toca una carta para ver su detalle aquí.</p>
      )}
      <p className="pista">Toca una carta para elegirla · mantén pulsada para leerla entera</p>
      <button
        type="button"
        className="boton-primario"
        disabled={bloqueado || !elegida}
        onClick={() => {
          if (!elegida) return;
          setBloqueado(true);
          robar(elegida);
        }}
      >
        {elegida ? `Robar ${textoDe(elegida).nombre}` : 'Elige una carta'}
      </button>
    </>
  );
}

export function Botin({
  escena,
  def,
  run,
  verDetalle,
}: {
  escena: Extract<Escena, { tipo: 'botin' }>;
  def: DefinicionRun;
  run: EstadoRun;
  verDetalle: VerDetalle;
}) {
  const continuar = useRun((s) => s.continuar);
  const botin = run.botinEnCurso;
  if (!botin) return null;
  const ultimo = run.duelos.at(-1);
  const dueloRival = def.escenas.find((e) => e.tipo === 'duelo' && e.rival === ultimo?.rival);
  const rival = dueloRival?.tipo === 'duelo' ? personajeDe(def, run, dueloRival.quien).nombre : '';
  const estrella = escena.estrella ? 1 : 0;
  const hechas = botin.obtenidas.length - estrella;
  const total = hechas + botin.pendientes;
  const cumplidos = (ultimo?.cumplidos ?? 0) + (ultimo?.cumplidosSecretos ?? 0);
  return (
    <main className="pantalla escena-botin transicion">
      <BotonMenu clase="menu-esquina" />
      <div className="columna-apretada">
        <span className="antetitulo antetitulo-dorado">Botín de {rival}</span>
        <h1>{botin.pendientes > 0 ? 'Elige qué te llevas' : 'Te llevas'}</h1>
        <p className="texto-botin">{conNombre(escena.texto, run.nombre)}</p>
      </div>
      {botin.pendientes > 0 ? (
        <>
          <div className="chips-botin" aria-live="polite">
            <span className="etiqueta">
              Elección {hechas + 1} de {total}
            </span>
            {cumplidos > 0 && (
              <span className="etiqueta etiqueta-verde">
                +{cumplidos} por {cumplidos === 1 ? 'objetivo cumplido' : 'objetivos cumplidos'}
              </span>
            )}
            {run.decision === 'soborno' && <span className="etiqueta">−1 por el Soborno</span>}
            {run.decision === 'ganarte-puesto' && <span className="etiqueta etiqueta-verde">+1 por ganarte el puesto</span>}
          </div>
          <Eleccion key={botin.pendientes} opciones={botin.opciones} run={run} verDetalle={verDetalle} />
        </>
      ) : (
        <>
          {botin.obtenidas.length === 0 ? (
            <p className="nota">Esta vez no te llevas nada.</p>
          ) : (
            <ul className="obtenidas">
              {botin.obtenidas.map((id, i) => (
                <li key={`${id}-${i}`}>
                  <CartaVisible id={id} clase="carta-obtenida" verDetalle={verDetalle}>
                    <span>{textoDe(id).nombre}</span>
                  </CartaVisible>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="boton-primario" autoFocus onClick={continuar}>
            Continuar
          </button>
        </>
      )}
    </main>
  );
}
