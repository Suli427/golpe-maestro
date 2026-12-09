// Panel inferior de las decisiones del motor, según qué se elige (`que`), con mínimo y máximo.

import { useState } from 'react';
import type { CartaPokemon } from '../../cards/catalogo';
import type { Decision, OpcionDecision, PokemonEnJuego, VistaJugador } from '../../engine';
import { cartaDeCatalogo, textoDe } from '../catalogo';
import { useDuelo } from './almacen';
import { ImagenCarta, PuntoEnergia } from './Cartas';
import { HUMANO, COLOR_TIPO } from './textos';

/** Clave de equivalencia de una opción: dos opciones con la misma clave son intercambiables. */
function claveOpcion(o: OpcionDecision): string {
  switch (o.tipo) {
    case 'energia':
      return o.carta ? `carta:${o.carta}` : `zona:${o.tipos.join()}`;
    case 'carta':
      return `carta:${o.carta}`;
    default:
      return o.id;
  }
}

const multiconjunto = (claves: string[]) => [...claves].sort().join('|');

/**
 * La combinación válida que corresponde a lo marcado. Las equivalentes solo aparecen una vez
 * en las válidas, así que se compara por clave de equivalencia y no por id.
 */
export function eleccionValida(decision: Decision, marcadas: readonly string[]): string[] | null {
  const porId = new Map(decision.opciones.map((o) => [o.id, o]));
  const clave = (ids: readonly string[]) => multiconjunto(ids.map((id) => (porId.get(id) ? claveOpcion(porId.get(id)!) : id)));
  const buscada = clave(marcadas);
  return decision.validas.find((v) => clave(v) === buscada) ?? null;
}

/** Nombre en español de lo que provoca la decisión. */
export function tituloDecision(decision: Pick<Decision, 'fuente'>): string {
  const { fuente } = decision;
  if (fuente.tipo === 'retirada' || !fuente.carta) return 'Retirada';
  const texto = textoDe(fuente.carta);
  const carta = cartaDeCatalogo(fuente.carta);
  if (fuente.tipo === 'carta') return texto.nombre;
  if (carta.categoria !== 'Pokémon') return fuente.nombre;
  const lista = fuente.tipo === 'ataque' ? carta.ataques : carta.poderes;
  const i = lista.findIndex((a) => a.nombre === fuente.nombre);
  const traducido = (fuente.tipo === 'ataque' ? texto.ataques : texto.poderes)[i]?.nombre ?? fuente.nombre;
  return `${traducido} de ${texto.nombre}`;
}

function buscar(vista: VistaJugador, uid: string): PokemonEnJuego | null {
  for (const j of vista.jugadores) for (const p of [j.activo, ...j.banca]) if (p?.carta === uid) return p;
  return null;
}

function ContenidoOpcion({ opcion, vista }: { opcion: OpcionDecision; vista: VistaJugador }) {
  switch (opcion.tipo) {
    case 'pokemon': {
      const carta = cartaDeCatalogo(opcion.carta) as CartaPokemon;
      const p = buscar(vista, opcion.id);
      const lado = opcion.dueno === HUMANO ? 'Tuyo' : 'Rival';
      return (
        <>
          <ImagenCarta id={opcion.carta} clase="opcion-miniatura" />
          <span className="opcion-textos">
            <span className="opcion-titulo">{textoDe(opcion.carta).nombre}</span>
            <span className="opcion-detalle">
              {lado} · {opcion.zona === 'activo' ? 'Activo' : 'Banca'} · {carta.ps - (p?.dano ?? 0)} de {carta.ps} PS
              {p && p.energias.length > 0 ? ` · ${p.energias.length} Energías` : ''}
            </span>
          </span>
        </>
      );
    }
    case 'carta':
      return (
        <>
          <ImagenCarta id={opcion.carta} clase="opcion-miniatura" />
          <span className="opcion-textos">
            <span className="opcion-titulo">{textoDe(opcion.carta).nombre}</span>
          </span>
        </>
      );
    case 'energia':
      return (
        <>
          <span className="energias">
            {opcion.tipos.map((t, i) => (
              <PuntoEnergia key={i} tipo={t} tamano={opcion.carta ? 16 : 22} />
            ))}
          </span>
          <span className="opcion-textos">
            <span className="opcion-titulo">{opcion.carta ? textoDe(opcion.carta).nombre : `Energía ${opcion.tipos[0]}`}</span>
            <span className="opcion-detalle">
              {opcion.carta
                ? `Carta: cuenta como una y va al descarte de su dueño.`
                : 'De la Zona de Energía. Desaparece al descartarla.'}
              {` En ${textoDe(vista.cartas[opcion.pokemon] ?? opcion.pokemon).nombre}.`}
            </span>
          </span>
        </>
      );
    case 'ataque': {
      const id = vista.cartas[opcion.pokemon];
      const carta = id ? (cartaDeCatalogo(id) as CartaPokemon) : null;
      const nombre = id ? (textoDe(id).ataques[opcion.indice]?.nombre ?? opcion.nombre) : opcion.nombre;
      return (
        <span className="opcion-textos">
          <span className="opcion-titulo">{nombre}</span>
          <span className="opcion-detalle">{carta?.ataques[opcion.indice]?.dano ?? 'Sin daño'}</span>
        </span>
      );
    }
    case 'cantidad':
      return (
        <span className="opcion-textos">
          <span className="opcion-titulo">
            {opcion.valor} {opcion.valor === 1 ? 'carta' : 'cartas'}
          </span>
        </span>
      );
    case 'tipoEnergia':
      return (
        <>
          <span className="punto-energia" style={{ width: 22, height: 22, background: COLOR_TIPO[opcion.energia] }} aria-hidden="true" />
          <span className="opcion-textos">
            <span className="opcion-titulo">{opcion.energia}</span>
          </span>
        </>
      );
  }
}

export function PanelDecision({ decision, vista }: { decision: Decision; vista: VistaJugador }) {
  const enviar = useDuelo((s) => s.enviar);
  const verDetalle = useDuelo((s) => s.verDetalle);
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const unaSola = decision.maximo === 1;
  const valida = eleccionValida(decision, marcadas);

  const alternar = (id: string) => {
    setMarcadas((actuales) => {
      if (actuales.includes(id)) return actuales.filter((m) => m !== id);
      if (unaSola) return [id];
      if (actuales.length >= decision.maximo) return actuales;
      return [...actuales, id];
    });
  };

  const cantidad =
    decision.minimo === decision.maximo
      ? `Elige ${decision.minimo}`
      : decision.minimo === 0
        ? `Elige hasta ${decision.maximo}; puedes no elegir ninguna`
        : `Elige de ${decision.minimo} a ${decision.maximo}`;
  return (
    <section className="hoja" aria-label={`Decisión: ${decision.motivo}`}>
      <span className="hoja-asa" aria-hidden="true" />
      <div className="hoja-cabecera">
        <h2>{tituloDecision(decision)}</h2>
        <span className="etiqueta-decides">Decides tú</span>
      </div>
      <p className="hoja-texto">
        {decision.motivo}. {cantidad} ({marcadas.length} marcadas).
      </p>
      <div className={`opciones opciones-${decision.que}`} role={unaSola ? 'radiogroup' : 'group'} aria-label={decision.motivo}>
        {decision.opciones.map((opcion) => {
          const marcada = marcadas.includes(opcion.id);
          const idCarta = opcion.tipo === 'pokemon' || opcion.tipo === 'carta' ? opcion.carta : null;
          return (
            <button
              key={opcion.id}
              type="button"
              className={`opcion${marcada ? ' marcada' : ''}`}
              role={unaSola ? 'radio' : 'checkbox'}
              aria-checked={marcada}
              onClick={() => alternar(opcion.id)}
              onKeyDown={(e) => {
                if (idCarta && (e.key === 'i' || e.key === 'I')) verDetalle(idCarta);
              }}
              onContextMenu={(e) => {
                if (!idCarta) return;
                e.preventDefault();
                verDetalle(idCarta);
              }}
            >
              <ContenidoOpcion opcion={opcion} vista={vista} />
            </button>
          );
        })}
      </div>
      <div className="hoja-botones">
        <button
          type="button"
          className="boton-principal"
          disabled={!valida}
          onClick={() => valida && enviar({ tipo: 'decidir', jugador: HUMANO, eleccion: valida })}
        >
          Confirmar
        </button>
      </div>
    </section>
  );
}
