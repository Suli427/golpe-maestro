// Guarida (maqueta-guarida): reputación, mejoras como fichas con tres estados (comprada,
// comprar, faltan X), vitrina con la carta estrella y las medallas de cada run, huecos «???»
// para las organizaciones futuras y borrado del progreso con confirmación.

import { FondoPantalla } from '../run/Ambiente';
import { useCallback, useState } from 'react';
import { MEJORAS, NIVELES_BOLSILLO, SIN_MEDALLAS, siguienteNivelBolsillo, tieneMejora } from '../../progreso';
import { cartasEstrella } from '../../run';
import datosGuarida from '../../story/guarida.json';
import { RUNS } from '../../story/runs';
import { epocasDe } from '../../cards/datos';
import { BotonVolver } from '../BotonVolver';
import { ConEpocas } from '../ConEpocas';
import { CartaVisible } from '../duelo/Cartas';
import { DetalleCarta } from '../duelo/Paneles';
import { ChipReputacion } from '../inicio/ChipReputacion';
import { useProgreso } from '../progreso/almacen';
import { FilaMedallas } from '../run/FinRun';
import './guarida.css';

const ROMANOS = ['I', 'II', 'III', 'IV', 'V'];

/** Ficha del Bolsillo secreto: el nivel actual y la compra del siguiente, en orden. */
function FichaBolsillo({ nombre, descripcion }: { nombre: string; descripcion: string }) {
  const progreso = useProgreso((s) => s.progreso);
  const comprar = useProgreso((s) => s.comprar);
  const nivel = progreso.nivelBolsillo;
  const total = NIVELES_BOLSILLO.length;
  const siguiente = siguienteNivelBolsillo(progreso);
  const falta = siguiente ? siguiente.coste - progreso.reputacion : 0;
  const estado = !siguiente ? 'comprada' : falta > 0 ? 'falta' : 'comprable';
  const accion = nivel === 0 ? 'Comprar' : 'Mejorar';
  return (
    <li className={`ficha mejora mejora-${estado}`}>
      <h3>{nombre}</h3>
      <p>{descripcion}</p>
      <div className="fila-nivel">
        {nivel > 0 && (
          <span className="nivel-mejora">
            Nivel {nivel} de {total}
          </span>
        )}
        {siguiente ? (
          <button
            type="button"
            className={falta > 0 ? 'boton-mejora boton-mejora-apagado' : 'boton-mejora'}
            disabled={falta > 0}
            aria-label={`${accion} ${nombre} al nivel ${ROMANOS[siguiente.nivel - 1] ?? siguiente.nivel} (${siguiente.cartas} ${siguiente.cartas === 1 ? 'carta' : 'cartas'}) por ${siguiente.coste} de reputación`}
            onClick={() => comprar('bolsillo-secreto')}
          >
            {falta > 0 ? `${siguiente.coste} · faltan ${falta}` : `${accion} · ${siguiente.coste}`}
          </button>
        ) : (
          <span className="estado-mejora">✓ Al máximo</span>
        )}
      </div>
    </li>
  );
}

export function Guarida({ alSalir }: { alSalir: () => void }) {
  const progreso = useProgreso((s) => s.progreso);
  const errorCompra = useProgreso((s) => s.errorCompra);
  const comprar = useProgreso((s) => s.comprar);
  const [detalle, setDetalle] = useState<string | null>(null);
  const cerrar = useCallback(() => setDetalle(null), []);
  return (
    <>
      <FondoPantalla lugar="escondite" />
    <main className="pantalla guarida transicion">
      <div className="barra-superior">
        <BotonVolver etiqueta="Volver al inicio" alPulsar={alSalir} />
        <ChipReputacion reputacion={progreso.reputacion} />
      </div>

      <div className="columna-apretada">
        <h1>Tu guarida</h1>
        <p className="subtitulo-guarida">Invierte tu reputación en mejoras para todas las runs.</p>
      </div>

      <section aria-labelledby="titulo-mejoras">
        <h2 id="titulo-mejoras" className="antetitulo">
          Mejoras
        </h2>
        <ul className="rejilla-mejoras">
          {MEJORAS.map((m) => {
            if (m.id === 'bolsillo-secreto') {
              return <FichaBolsillo key={m.id} nombre={m.nombre} descripcion={m.descripcion} />;
            }
            const comprada = tieneMejora(progreso, m.id);
            const falta = m.coste - progreso.reputacion;
            const estado = comprada ? 'comprada' : falta > 0 ? 'falta' : 'comprable';
            return (
              <li key={m.id} className={`ficha mejora mejora-${estado}`}>
                <h3>{m.nombre}</h3>
                <p>{m.descripcion}</p>
                {comprada ? (
                  <span className="estado-mejora">✓ Comprada</span>
                ) : (
                  <button
                    type="button"
                    className={falta > 0 ? 'boton-mejora boton-mejora-apagado' : 'boton-mejora'}
                    disabled={falta > 0}
                    aria-label={`Comprar ${m.nombre} por ${m.coste} de reputación`}
                    onClick={() => comprar(m.id)}
                  >
                    {falta > 0 ? `${m.coste} · faltan ${falta}` : `Comprar · ${m.coste}`}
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
        <h2 id="titulo-vitrina" className="antetitulo">
          Vitrina de trofeos
        </h2>
        <ConEpocas epocas={epocasDe(progreso.estrellas)}>
        <div className="ficha ficha-hundida vitrina">
          {RUNS.map(({ definicion }) => {
            const medallas = progreso.medallas[definicion.id] ?? SIN_MEDALLAS;
            return (
              <div key={definicion.id} className="fila-vitrina">
                {cartasEstrella(definicion).map((id) =>
                  progreso.estrellas.includes(id) ? (
                    <CartaVisible key={id} id={id} clase="carta-vitrina" verDetalle={setDetalle} />
                  ) : (
                    <span key={id} className="carta-vitrina hueco-carta" role="img" aria-label="Carta estrella sin conseguir">
                      ???
                    </span>
                  ),
                )}
                <div className="datos-vitrina">
                  <h3>
                    {definicion.nombre} · {definicion.ciudad}
                  </h3>
                  <FilaMedallas medallas={medallas} pequenas />
                </div>
              </div>
            );
          })}
          <div className="separador" aria-hidden="true" />
          <div className="fila-vitrina fila-futura">
            <span className="carta-vitrina hueco-carta" aria-hidden="true">
              ???
            </span>
            <p>Próximas organizaciones: {datosGuarida.avisoRuns.charAt(0).toLocaleLowerCase('es') + datosGuarida.avisoRuns.slice(1)}</p>
          </div>
        </div>
        </ConEpocas>
      </section>

      <VerTutorial />
      <BorrarProgreso />
      {detalle && <DetalleCarta id={detalle} alCerrar={cerrar} />}
    </main>
    </>
  );
}

/** Vuelve a activar el tutorial del primer duelo. */
function VerTutorial() {
  const visto = useProgreso((s) => s.progreso.tutorialVisto);
  const marcarTutorial = useProgreso((s) => s.marcarTutorial);
  const textos = datosGuarida.tutorial;
  return (
    <section aria-labelledby="titulo-tutorial-guarida" className="ficha tutorial-guarida">
      <h2 id="titulo-tutorial-guarida" className="antetitulo">
        {textos.titulo}
      </h2>
      <p>{textos.texto}</p>
      <button type="button" className="boton-secundario" disabled={!visto} onClick={() => marcarTutorial(false)}>
        {textos.boton}
      </button>
      <p className="nota-borrado" role="status">
        {visto ? '' : textos.hecho}
      </p>
    </section>
  );
}

/** Botón de borrar el progreso, que pide confirmación antes. */
function BorrarProgreso() {
  const borrarTodo = useProgreso((s) => s.borrarTodo);
  const [confirmando, setConfirmando] = useState(false);
  const [borrado, setBorrado] = useState(false);
  if (confirmando) {
    return (
      <section className="ficha borrar-progreso confirmando" role="alertdialog" aria-labelledby="titulo-borrar" aria-describedby="texto-borrar">
        <h2 id="titulo-borrar">¿Borrar todo el progreso?</h2>
        <p id="texto-borrar">
          Se borrarán la reputación, las mejoras, los trofeos, las runs completadas, la colección y la run a medias. No se puede deshacer.
        </p>
        <div className="botones-borrar">
          <button
            type="button"
            className="boton-primario boton-peligro"
            onClick={() => {
              borrarTodo();
              setConfirmando(false);
              setBorrado(true);
            }}
          >
            Sí, borrar todo
          </button>
          <button type="button" className="boton-secundario" autoFocus onClick={() => setConfirmando(false)}>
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
        className="boton-texto boton-peligro-texto"
        onClick={() => {
          setBorrado(false);
          setConfirmando(true);
        }}
      >
        Borrar todo el progreso
      </button>
      <p className="nota-borrado" role="status">
        {borrado ? 'Progreso borrado.' : ''}
      </p>
    </section>
  );
}
