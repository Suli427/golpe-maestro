// Colección de la pantalla de inicio: todas las cartas que se pueden robar en las runs
// disponibles; las robadas se ven y abren su detalle, las demás son una silueta con «???».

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

export function Coleccion() {
  const robadas = useProgreso((s) => s.progreso.coleccion);
  const [detalle, setDetalle] = useState<string | null>(null);
  const cerrar = useCallback(() => setDetalle(null), []);
  const conjunto = new Set(robadas);
  const cuantas = ORDENADAS.filter((id) => conjunto.has(id)).length;
  return (
    <section className="coleccion" aria-labelledby="titulo-coleccion">
      <div className="coleccion-cabecera">
        <h2 id="titulo-coleccion">Colección</h2>
        <p className="contador-coleccion">
          {cuantas} de {ORDENADAS.length} robadas
        </p>
      </div>
      <ul className="rejilla-coleccion">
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
      {detalle && <DetalleCarta id={detalle} alCerrar={cerrar} />}
    </section>
  );
}
