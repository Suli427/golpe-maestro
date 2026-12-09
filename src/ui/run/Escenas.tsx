// Escenas de la run con ambiente: narración, diálogo, decisión y previa del duelo. La mitad
// superior dibuja el lugar de la escena; debajo va el texto, que se toca para continuar.

import type { CSSProperties, ReactNode } from 'react';
import { conNombre, lineasVisibles, parrafos, type DefinicionRun, type Escena, type EstadoRun, type Personaje } from '../../run';
import { ListaObjetivos } from '../duelo/Paneles';
import { FondoLugar } from './Ambiente';
import { useRun } from './almacen';
import { BotonMenu } from '../BotonMenu';
import './escenas.css';

/** Personaje con {nombre} ya sustituido (el protagonista se llama como el jugador). */
export function personajeDe(def: DefinicionRun, run: EstadoRun, quien: string): Personaje {
  const p = def.personajes[quien] ?? { nombre: quien, color: '#444' };
  return { ...p, nombre: conNombre(p.nombre, run.nombre) };
}

/** Iniciales del personaje: las de las palabras en mayúscula (o las primeras), como mucho 2. */
function iniciales(nombre: string): string {
  const palabras = nombre.split(/\s+/).filter((p) => p.length > 0);
  const mayusculas = palabras.filter((p) => /^\p{Lu}/u.test(p));
  return (mayusculas.length > 0 ? mayusculas : palabras)
    .slice(0, 2)
    .map((p) => [...p][0] ?? '')
    .join('')
    .toLocaleUpperCase('es');
}

/** Retrato provisional: iniciales en un círculo del color del personaje. */
export function Retrato({ personaje, grande = false }: { personaje: Personaje; grande?: boolean }) {
  return (
    <span className={`retrato${grande ? ' retrato-grande' : ''}`} style={{ '--color-personaje': personaje.color } as CSSProperties} aria-hidden="true">
      {iniciales(personaje.nombre)}
    </span>
  );
}

function IconoLugar() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}

/**
 * Mitad superior de una escena: el fondo del lugar, su etiqueta, el botón «Saltar escena»
 * (si se puede), el retrato grande del personaje y el progreso de la conversación.
 */
function Escenario({
  def,
  escena,
  retrato,
  progreso,
  alSaltar,
}: {
  def: DefinicionRun;
  escena: Escena;
  retrato?: Personaje;
  progreso?: { actual: number; total: number };
  alSaltar?: () => void;
}) {
  return (
    <div className="escenario">
      <FondoLugar lugar={escena.lugar} />
      <div className="escenario-arriba">
        <span className="chip-lugar">
          <IconoLugar />
          {def.lugares[escena.lugar]}
        </span>
        <span className="escenario-botones">
          {alSaltar && (
            <button type="button" className="boton-saltar" onClick={alSaltar}>
              Saltar escena
            </button>
          )}
          <BotonMenu />
        </span>
      </div>
      {retrato && (
        <div className="retrato-escena" role="img" aria-label={`Retrato de ${retrato.nombre}`}>
          <Retrato personaje={retrato} grande />
        </div>
      )}
      {progreso && progreso.total > 1 && (
        <div className="progreso-escena" role="img" aria-label={`Progreso de la escena: línea ${progreso.actual} de ${progreso.total}`}>
          {Array.from({ length: progreso.total }, (_, i) => (
            <span key={i} className={`punto-escena${i < progreso.actual ? ' hecho' : ''}`} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Panel de texto que se toca (o se activa con Intro o Espacio) para continuar. */
function PanelTocable({ children, alTocar }: { children: ReactNode; alTocar: () => void }) {
  return (
    <button type="button" className="panel-tocable" autoFocus onClick={alTocar}>
      <span className="texto-panel">{children}</span>
      <span className="toca-continuar">
        Toca para continuar
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
          <path d="M9 6l6 6-6 6" />
        </svg>
      </span>
    </button>
  );
}

export function Narracion({ escena, def, run }: { escena: Extract<Escena, { tipo: 'narracion' }>; def: DefinicionRun; run: EstadoRun }) {
  const continuar = useRun((s) => s.continuar);
  const saltar = useRun((s) => s.saltar);
  return (
    <main className="escena escena-narracion transicion">
      <Escenario def={def} escena={escena} alSaltar={saltar} />
      <div className="escena-abajo">
        <PanelTocable alTocar={continuar}>
          {parrafos(conNombre(escena.texto, run.nombre)).map((p, i) => (
            <p key={i} className="texto-narracion">
              {p}
            </p>
          ))}
        </PanelTocable>
      </div>
    </main>
  );
}

export function Dialogo({ escena, def, run }: { escena: Extract<Escena, { tipo: 'dialogo' }>; def: DefinicionRun; run: EstadoRun }) {
  const linea = useRun((s) => s.linea);
  const continuar = useRun((s) => s.continuar);
  const saltar = useRun((s) => s.saltar);
  const lineas = lineasVisibles(escena.lineas, run.decision);
  const actual = lineas[linea];
  if (!actual) return null;
  const personaje = personajeDe(def, run, actual.quien);
  return (
    <main className="escena escena-dialogo transicion">
      <Escenario def={def} escena={escena} retrato={personaje} progreso={{ actual: linea + 1, total: lineas.length }} alSaltar={saltar} />
      <div className="escena-abajo">
        <div className="quien-habla">
          <Retrato personaje={personaje} />
          <div className="quien-datos">
            <span className="quien">{personaje.nombre}</span>
            {personaje.cargo && <span className="cargo">{personaje.cargo}</span>}
          </div>
        </div>
        <div className="linea-dialogo transicion" key={linea} aria-live="polite">
          <PanelTocable alTocar={continuar}>
            {actual.acotacion && <span className="acotacion">({conNombre(actual.acotacion, run.nombre)}) </span>}
            {conNombre(actual.texto, run.nombre)}
          </PanelTocable>
        </div>
      </div>
    </main>
  );
}

export function Decision({ escena, def, run }: { escena: Extract<Escena, { tipo: 'decision' }>; def: DefinicionRun; run: EstadoRun }) {
  const decidir = useRun((s) => s.decidir);
  return (
    <main className="escena escena-decision transicion">
      <Escenario def={def} escena={escena} />
      <div className="escena-abajo">
        <h1 className="pregunta">{conNombre(escena.texto, run.nombre)}</h1>
        <ul className="opciones-decision">
          {escena.opciones.map((o) => (
            <li key={o.efecto}>
              <button type="button" className="opcion-decision" onClick={() => decidir(o.efecto)}>
                <span className="opcion-titulo">{o.texto}</span>
                <span className="opcion-descripcion">{conNombre(o.descripcion, run.nombre)}</span>
                <span className="opcion-coste">{o.coste}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}

/** Opción elegida en la decisión de reclutamiento, para recordarla antes de cada duelo. */
function opcionElegida(def: DefinicionRun, run: EstadoRun) {
  for (const escena of def.escenas) {
    if (escena.tipo === 'decision') {
      const opcion = escena.opciones.find((o) => o.efecto === run.decision);
      if (opcion) return opcion;
    }
  }
  return null;
}

export function PrevioDuelo({ escena, def, run }: { escena: Extract<Escena, { tipo: 'duelo' }>; def: DefinicionRun; run: EstadoRun }) {
  const empezarDuelo = useRun((s) => s.empezarDuelo);
  const rival = personajeDe(def, run, escena.quien);
  const decision = opcionElegida(def, run);
  const duelos = def.escenas.filter((e) => e.tipo === 'duelo');
  const numero = duelos.indexOf(escena) + 1;
  return (
    <main className="escena escena-previo transicion">
      <Escenario def={def} escena={escena} retrato={rival} />
      <div className="escena-abajo">
        <div className="columna-apretada">
          <span className="antetitulo antetitulo-dorado">
            Duelo {numero} de {duelos.length}
          </span>
          <h1>Duelo contra {rival.nombre}</h1>
          {rival.cargo && <span className="cargo">{rival.cargo}</span>}
        </div>
        <section className="ficha" aria-label="Objetivos de atraco">
          <h2>Objetivos de atraco</h2>
          <p className="nota">Cada objetivo cumplido al ganar te da una carta más de botín. Los secretos (???) se revelan al cumplirlos.</p>
          <ListaObjetivos objetivos={escena.objetivos} estados={escena.objetivos.map(() => 'pendiente' as const)} />
        </section>
        <div className="etiquetas-previo">
          {decision && (
            <span className="etiqueta">
              <strong>{decision.texto}:</strong> {decision.coste}
            </span>
          )}
          <span className="etiqueta">
            Reintentos: {run.reintentos} de {run.reintentosIniciales}
          </span>
        </div>
        <button type="button" className="boton-primario" autoFocus onClick={empezarDuelo}>
          Empezar duelo
        </button>
      </div>
    </main>
  );
}
