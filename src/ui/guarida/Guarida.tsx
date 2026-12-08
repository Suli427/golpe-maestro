// Guarida: reputación, mejoras que se compran con ella, vitrina de trofeos (cartas estrella y
// medallas de cada run) y borrado del progreso con confirmación.

import { useCallback, useState } from 'react';
import { MEJORAS, SIN_MEDALLAS, tieneMejora, type Medallas } from '../../progreso';
import { cartasEstrella } from '../../run';
import datosGuarida from '../../story/guarida.json';
import { RUNS } from '../../story/runs';
import { textoDe } from '../catalogo';
import { CartaVisible } from '../duelo/Cartas';
import { DetalleCarta } from '../duelo/Paneles';
import { useProgreso } from '../progreso/almacen';
import './guarida.css';

const MEDALLAS: { clave: keyof Medallas; nombre: string }[] = [
  { clave: 'completada', nombre: datosGuarida.medallas.completada },
  { clave: 'objetivos', nombre: datosGuarida.medallas.objetivos },
  { clave: 'secretos', nombre: datosGuarida.medallas.secretos },
];

export function Guarida({ alSalir }: { alSalir: () => void }) {
  const progreso = useProgreso((s) => s.progreso);
  const errorCompra = useProgreso((s) => s.errorCompra);
  const comprar = useProgreso((s) => s.comprar);
  const [detalle, setDetalle] = useState<string | null>(null);
  const cerrar = useCallback(() => setDetalle(null), []);
  return (
    <main className="guarida">
      <h1>Guarida</h1>
      <p className="reputacion-guarida">
        <span className="cifra-reputacion">{progreso.reputacion}</span> de reputación
      </p>

      <section aria-labelledby="titulo-mejoras">
        <h2 id="titulo-mejoras">Mejoras</h2>
        <p className="nota">Se compran con reputación y se aplican a todas las runs.</p>
        <ul className="lista-mejoras">
          {MEJORAS.map((m) => {
            const comprada = tieneMejora(progreso, m.id);
            const falta = m.coste - progreso.reputacion;
            return (
              <li key={m.id} className={`mejora${comprada ? ' mejora-comprada' : ''}`}>
                <div className="mejora-cabecera">
                  <h3>{m.nombre}</h3>
                  <span className="coste-mejora">{m.coste}</span>
                </div>
                <p>{m.descripcion}</p>
                {comprada ? (
                  <p className="estado-mejora">Comprada</p>
                ) : (
                  <button
                    type="button"
                    className="boton-guarida"
                    disabled={falta > 0}
                    aria-label={`Comprar ${m.nombre} por ${m.coste} de reputación`}
                    onClick={() => comprar(m.id)}
                  >
                    {falta > 0 ? `Te faltan ${falta}` : `Comprar por ${m.coste}`}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {errorCompra && (
          <p className="error-guarida" role="alert">
            {errorCompra}
          </p>
        )}
      </section>

      <section aria-labelledby="titulo-vitrina">
        <h2 id="titulo-vitrina">Vitrina de trofeos</h2>
        {RUNS.map(({ definicion }) => {
          const medallas = progreso.medallas[definicion.id] ?? SIN_MEDALLAS;
          return (
            <div key={definicion.id} className="vitrina-run">
              <h3>{definicion.nombre}</h3>
              <ul className="estrellas">
                {cartasEstrella(definicion).map((id) => (
                  <li key={id}>
                    {progreso.estrellas.includes(id) ? (
                      <CartaVisible id={id} clase="carta-coleccion" verDetalle={setDetalle}>
                        <span className="nombre-coleccion">{textoDe(id).nombre}</span>
                      </CartaVisible>
                    ) : (
                      <span className="carta-coleccion silueta" role="img" aria-label="Carta estrella sin conseguir">
                        <span className="silueta-carta" aria-hidden="true">
                          ???
                        </span>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              <ul className="medallas">
                {MEDALLAS.map(({ clave, nombre }) => (
                  <li key={clave} className={`medalla${medallas[clave] ? ' medalla-conseguida' : ''}`}>
                    <span className="icono-medalla" aria-hidden="true">
                      {medallas[clave] ? '★' : '☆'}
                    </span>
                    <span>
                      {nombre}
                      <span className="sr-only">{medallas[clave] ? ': conseguida' : ': sin conseguir'}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>

      <BorrarProgreso />

      <button type="button" className="boton-guarida boton-guarida-secundario" onClick={alSalir}>
        Volver
      </button>
      {detalle && <DetalleCarta id={detalle} alCerrar={cerrar} />}
    </main>
  );
}

/** Botón de borrar el progreso, que pide confirmación antes. */
function BorrarProgreso() {
  const borrarTodo = useProgreso((s) => s.borrarTodo);
  const [confirmando, setConfirmando] = useState(false);
  const [borrado, setBorrado] = useState(false);
  if (confirmando) {
    return (
      <section className="borrar-progreso confirmando" role="alertdialog" aria-labelledby="titulo-borrar" aria-describedby="texto-borrar">
        <h2 id="titulo-borrar">¿Borrar todo el progreso?</h2>
        <p id="texto-borrar">
          Se borrarán la reputación, las mejoras, los trofeos, las runs completadas, la colección y la run a medias. No se puede deshacer.
        </p>
        <div className="botones-borrar">
          <button
            type="button"
            className="boton-guarida boton-peligro"
            onClick={() => {
              borrarTodo();
              setConfirmando(false);
              setBorrado(true);
            }}
          >
            Sí, borrar todo
          </button>
          <button type="button" className="boton-guarida boton-guarida-secundario" autoFocus onClick={() => setConfirmando(false)}>
            Cancelar
          </button>
        </div>
      </section>
    );
  }
  return (
    <section className="borrar-progreso">
      <button
        type="button"
        className="boton-guarida boton-guarida-secundario"
        onClick={() => {
          setBorrado(false);
          setConfirmando(true);
        }}
      >
        Borrar progreso
      </button>
      <p className="nota" role="status">
        {borrado ? 'Progreso borrado.' : ''}
      </p>
    </section>
  );
}
