// Pantalla final de la run (maqueta-final): sello, texto, trofeo, objetivos y secretos,
// desglose de la reputación ganada, medallas y botín de la run.

import { medallasDe, type Medallas } from '../../progreso';
import { cartasEstrella, conNombre, parrafos, resumenObjetivos, type DefinicionRun, type EstadoRun } from '../../run';
import datosGuarida from '../../story/guarida.json';
import { textoDe } from '../catalogo';
import { CartaVisible } from '../duelo/Cartas';
import { useRun } from './almacen';
import './fin.css';

type VerDetalle = (id: string) => void;

export const MEDALLAS: { clave: keyof Medallas; nombre: string }[] = [
  { clave: 'completada', nombre: datosGuarida.medallas.completada },
  { clave: 'objetivos', nombre: datosGuarida.medallas.objetivos },
  { clave: 'secretos', nombre: datosGuarida.medallas.secretos },
];

/** Fila de medallas: conseguidas en dorado, las demás como círculo discontinuo. */
export function FilaMedallas({ medallas, pequenas = false }: { medallas: Medallas; pequenas?: boolean }) {
  return (
    <ul className={`medallas-fila${pequenas ? ' medallas-pequenas' : ''}`} aria-label="Medallas">
      {MEDALLAS.map(({ clave, nombre }) => (
        <li key={clave} className={`medalla-item${medallas[clave] ? ' conseguida' : ''}`}>
          <span className="circulo-medalla" aria-hidden="true">
            {medallas[clave] ? '✓' : ''}
          </span>
          <span className={pequenas ? 'solo-lectores' : undefined}>
            {nombre}
            <span className="solo-lectores">{medallas[clave] ? ': conseguida' : ': sin conseguir'}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** «Título. Resto» → [título sin el punto, resto]; si no hay punto, título genérico y texto entero. */
function separarTitulo(texto: string): [string, string] {
  const fin = texto.indexOf('. ');
  return fin < 0 ? ['Golpe completado', texto] : [texto.slice(0, fin), texto.slice(fin + 2)];
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export function FinRun({ def, run, verDetalle, alIrAGuarida }: { def: DefinicionRun; run: EstadoRun; verDetalle: VerDetalle; alIrAGuarida: () => void }) {
  const salir = useRun((s) => s.salir);
  const recompensa = useRun((s) => s.recompensa);
  const exito = run.resultado === 'exito';
  const resumen = resumenObjetivos(run, def);
  const medallas = medallasDe(run, def);
  const trofeos = exito ? cartasEstrella(def).filter((id) => run.botin.includes(id)) : [];
  // El texto de éxito empieza por su título («Golpe completado. …»): la primera frase va de sello.
  const [titulo, texto] = exito ? separarTitulo(conNombre(def.fin.exito, run.nombre)) : ['Golpe fallido', conNombre(def.fin.fracaso, run.nombre)];
  const total = def.escenas.filter((e) => e.tipo === 'duelo').length;
  return (
    <main className={`pantalla fin-run transicion ${exito ? 'fin-exito' : 'fin-fracaso'}`}>
      <div className="cabecera-fin">
        <span className="antetitulo">
          {def.nombre} · {def.ciudad}
        </span>
        <h1 className={`sello ${exito ? 'sello-exito' : 'sello-fracaso'}`}>{titulo}</h1>
        {parrafos(texto).map((p, i) => (
          <p key={i} className="texto-fin">
            {p}
          </p>
        ))}
      </div>

      {trofeos.map((id) => (
        <section key={id} className="ficha trofeo" aria-label="Trofeo conseguido">
          <CartaVisible id={id} clase="carta-trofeo" verDetalle={verDetalle} />
          <div className="columna-apretada">
            <span className="antetitulo antetitulo-dorado">Trofeo conseguido</span>
            <span className="nombre-trofeo">{textoDe(id).nombre}</span>
            <span className="texto-pequeno">Expuesto en la vitrina de tu guarida.</span>
          </div>
        </section>
      ))}

      <ul className="cifras-fin">
        <li className="ficha">
          <span className="cifra">
            {resumen.normales} <span className="de-total">de {resumen.totalNormales}</span>
          </span>
          <span className="texto-cifra">objetivos completados</span>
        </li>
        <li className="ficha">
          <span className="cifra">
            {resumen.secretos} <span className="de-total">de {resumen.totalSecretos}</span>
          </span>
          <span className="texto-cifra">objetivos secretos completados</span>
        </li>
      </ul>
      <p className="solo-lectores">
        {resumen.normales} de {resumen.totalNormales} objetivos completados. {resumen.secretos} de {resumen.totalSecretos} objetivos secretos completados.
      </p>

      {recompensa && (
        <section className="ficha ficha-dorada reputacion-fin" aria-label="Reputación ganada">
          <div className="fila-separada">
            <span className="titulo-reputacion">Reputación ganada</span>
            <span className="total-reputacion">+{recompensa.total} de reputación</span>
          </div>
          <ul className="desglose">
            <li>
              <span>{plural(run.duelos.length, 'duelo ganado', 'duelos ganados')}</span>
              <span>+{recompensa.duelos}</span>
            </li>
            {recompensa.objetivos > 0 && (
              <li>
                <span>{plural(resumen.normales, 'objetivo', 'objetivos')}</span>
                <span>+{recompensa.objetivos}</span>
              </li>
            )}
            {recompensa.secretos > 0 && (
              <li>
                <span>{plural(resumen.secretos, 'objetivo secreto', 'objetivos secretos')}</span>
                <span>+{recompensa.secretos}</span>
              </li>
            )}
            {recompensa.completar > 0 && (
              <li>
                <span>Run completada</span>
                <span>+{recompensa.completar}</span>
              </li>
            )}
            {!exito && <li className="nota-desglose">Si la run fracasa, solo cuentan los duelos ganados.</li>}
          </ul>
        </section>
      )}

      <FilaMedallas medallas={medallas} />

      <dl className="resumen-run">
        <dt>Duelos ganados</dt>
        <dd>
          {run.duelos.length} de {total}
        </dd>
        <dt>Reintentos usados</dt>
        <dd>
          {run.reintentosIniciales - run.reintentos} de {run.reintentosIniciales}
        </dd>
      </dl>

      <section aria-labelledby="titulo-botin-run">
        <h2 id="titulo-botin-run" className="antetitulo">
          Botín de la run
        </h2>
        {run.botin.length === 0 ? (
          <p className="nota">Te vas con las manos vacías.</p>
        ) : (
          <ul className="obtenidas">
            {run.botin.map((id, i) => (
              <li key={`${id}-${i}`}>
                <CartaVisible id={id} clase="carta-obtenida" verDetalle={verDetalle}>
                  <span>{textoDe(id).nombre}</span>
                </CartaVisible>
              </li>
            ))}
          </ul>
        )}
      </section>

      <button
        type="button"
        className="boton-primario"
        autoFocus
        onClick={() => {
          salir();
          alIrAGuarida();
        }}
      >
        Volver a la guarida
      </button>
      <button type="button" className="boton-secundario" onClick={salir}>
        Volver al inicio
      </button>
    </main>
  );
}
