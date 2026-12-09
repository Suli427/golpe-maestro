// Colección de la pantalla de inicio: todas las cartas que se pueden robar en las runs
// disponibles; las robadas se ven y abren su detalle, las demás son una silueta con «???».

import { FondoPantalla } from '../run/Ambiente';
import { useCallback, useState } from 'react';
import { cartaDeCatalogo, textoDe } from '../catalogo';
import { CartaVisible } from '../duelo/Cartas';
import { DetalleCarta } from '../duelo/Paneles';
import { CARTAS_ROBABLES, useProgreso } from '../progreso/almacen';
import './coleccion.css';

const GRUPO = { Pokémon: 0, Entrenador: 1, Energía: 2 } as const;

/** Orden de la colección: Pokémon, Entrenadores y Energías; dentro, por serie y número. */
const ORDENADAS = [...CARTAS_ROBABLES].sort((a, b) => {
  const ca = cartaDeCatalogo(a);
  const cb = cartaDeCatalogo(b);
  return (
    GRUPO[ca.categoria] - GRUPO[cb.categoria] ||
    ca.serie.localeCompare(cb.serie) ||
    Number.parseInt(ca.numero, 10) - Number.parseInt(cb.numero, 10)
  );
});

/** Miniaturas que se ven con la colección plegada. */
const MINIATURAS = 6;

export function Coleccion() {
  const robadas = useProgreso((s) => s.progreso.coleccion);
  const [abierta, setAbierta] = useState(false);
  const [detalle, setDetalle] = useState<string | null>(null);
  const cerrar = useCallback(() => setDetalle(null), []);
  const conjunto = new Set(robadas);
  const cuantas = ORDENADAS.filter((id) => conjunto.has(id)).length;
  const porcentaje = ORDENADAS.length === 0 ? 0 : Math.round((100 * cuantas) / ORDENADAS.length);
  // Las últimas robadas primero; el resto de miniaturas, huecos «???».
  const recientes = robadas.filter((id) => conjunto.has(id)).slice(-MINIATURAS).reverse();
  return (
    <section className="coleccion" aria-labelledby="titulo-coleccion">
      <FondoPantalla lugar="escondite" clase="fondo-seccion" />
      <button type="button" className="acceso-coleccion" aria-expanded={abierta} aria-controls="rejilla-coleccion" onClick={() => setAbierta((a) => !a)}>
        <span className="coleccion-cabecera">
          <span className="titulo-coleccion" id="titulo-coleccion">
            Colección
          </span>
          <span className="contador-coleccion">
            {cuantas} de {ORDENADAS.length} robadas
          </span>
        </span>
        <span className="barra" aria-hidden="true">
          <span className="barra-relleno" style={{ width: `${porcentaje}%` }} />
        </span>
        <span className="miniaturas" aria-hidden="true">
          {Array.from({ length: MINIATURAS }, (_, i) => {
            const id = recientes[i];
            return id ? (
              <img key={id} className="miniatura" src={cartaDeCatalogo(id).imagen.pequena} alt="" loading="lazy" draggable={false} />
            ) : (
              <span key={`hueco-${i}`} className="miniatura hueco-carta">
                ???
              </span>
            );
          })}
        </span>
        <span className="pista-coleccion">{abierta ? 'Ocultar la colección' : 'Ver toda la colección'}</span>
      </button>
      {abierta && (
        <ul className="rejilla-coleccion transicion" id="rejilla-coleccion">
          {ORDENADAS.map((id) => (
            <li key={id}>
              {conjunto.has(id) ? (
                <CartaVisible id={id} clase="carta-coleccion" verDetalle={setDetalle}>
                  <span className="nombre-coleccion">{textoDe(id).nombre}</span>
                </CartaVisible>
              ) : (
                <span className="carta-coleccion silueta" role="img" aria-label="Carta sin robar">
                  <span className="silueta-carta" aria-hidden="true">
                    ???
                  </span>
                  <span className="nombre-coleccion" aria-hidden="true">
                    ???
                  </span>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {detalle && <DetalleCarta id={detalle} alCerrar={cerrar} />}
    </section>
  );
}
