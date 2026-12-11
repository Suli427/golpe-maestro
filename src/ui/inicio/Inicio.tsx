// Pantalla de inicio: cartel, reputación, run en curso (si hay una guardada), accesos a una
// run nueva y a la guarida, colección y resultado de la última run.

import { FondoPantalla } from '../run/Ambiente';
import { useMemo, useState } from 'react';
import { cargarEpoca } from '../../cards/datos';
import { useEpocas } from '../ConEpocas';
import { MEJORAS, precioPendiente } from '../../progreso';
import { RUNS } from '../../story/runs';
import { Coleccion } from '../coleccion/Coleccion';
import { useDuelo } from '../duelo/almacen';
import { useProgreso } from '../progreso/almacen';
import { useRun } from '../run/almacen';
import { borrarRunGuardada, epocasRunGuardada, leerRunGuardada } from '../run/guardado';
import { ChipReputacion } from './ChipReputacion';
import './inicio.css';

export type DestinoInicio = 'seleccion' | 'guarida' | 'duelo';

const BOMBILLAS = 15;

/** Cartel con bombillas (decorativo). */
function Cartel() {
  return (
    <header className="cartel">
      <div className="bombillas" aria-hidden="true">
        {Array.from({ length: BOMBILLAS }, (_, i) => (
          <span key={i} className={`bombilla${i % 2 ? ' bombilla-alterna' : ''}`} />
        ))}
      </div>
      <h1>
        Golpe{' '}
        <br />
        <span className="dorado">Maestro</span>
      </h1>
      <p className="lema">Roba a los que roban.</p>
    </header>
  );
}

/** Resumen de la run guardada para la tarjeta «Run en curso». */
function resumenRunGuardada() {
  const guardada = leerRunGuardada();
  if (!guardada) return null;
  const { def, run } = guardada;
  const duelos = def.escenas.filter((e) => e.tipo === 'duelo');
  const siguiente = duelos[Math.min(run.duelos.length, duelos.length - 1)];
  const rival = siguiente?.tipo === 'duelo' ? (def.personajes[siguiente.quien]?.nombre ?? '') : '';
  return {
    titulo: `${def.nombre} · ${def.ciudad}`,
    duelo: Math.min(run.duelos.length + 1, duelos.length),
    total: duelos.length,
    ganados: run.duelos.length,
    rival,
    reintentos: run.reintentos,
  };
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export function Inicio({ irA }: { irA: (destino: DestinoInicio) => void }) {
  const progreso = useProgreso((s) => s.progreso);
  const reanudar = useRun((s) => s.reanudar);
  const iniciar = useDuelo((s) => s.iniciar);
  // La run guardada se comprueba con las cartas de su época, que se cargan al entrar.
  const [cargaRun] = useEpocas(epocasRunGuardada());
  const [descartada, setDescartada] = useState(false);
  const enCurso = useMemo(() => (cargaRun === 'lista' && !descartada ? resumenRunGuardada() : null), [cargaRun, descartada]);
  const [abandonando, setAbandonando] = useState(false);
  const precios = MEJORAS.map((m) => precioPendiente(progreso, m.id));
  const comprables = precios.filter((p) => p !== null && p <= progreso.reputacion).length;
  const todas = precios.every((p) => p === null);
  const ultima = progreso.ultimaRun;
  const nombreUltima = ultima ? RUNS.find((r) => r.definicion.id === ultima.run)?.definicion.nombre : null;

  return (
    <>
      <FondoPantalla lugar="casino" />
    <main className="pantalla inicio transicion">
      <div className="barra-superior">
        <span className="antetitulo">Proyecto de fans</span>
        <ChipReputacion reputacion={progreso.reputacion} />
      </div>
      <Cartel />

      {enCurso && !abandonando && (
        <section className="ficha ficha-dorada tarjeta-en-curso" aria-labelledby="titulo-en-curso">
          <div className="fila-separada">
            <span className="antetitulo antetitulo-dorado" id="titulo-en-curso">
              Run en curso
            </span>
            <span className="texto-pequeno">{plural(enCurso.reintentos, 'reintento', 'reintentos')}</span>
          </div>
          <div className="columna-apretada">
            <span className="titulo-en-curso">{enCurso.titulo}</span>
            <span className="texto-medio">
              Duelo {enCurso.duelo} de {enCurso.total}: {enCurso.rival}
            </span>
          </div>
          <div className="segmentos" role="img" aria-label={`Progreso: ${enCurso.ganados} de ${enCurso.total} duelos`}>
            {Array.from({ length: enCurso.total }, (_, i) => (
              <span key={i} className={`segmento${i < enCurso.ganados ? ' segmento-hecho' : ''}`} />
            ))}
          </div>
          <button
            type="button"
            className="boton-primario"
            onClick={() => {
              if (!reanudar()) setDescartada(true);
            }}
          >
            Continuar run
          </button>
        </section>
      )}

      {abandonando ? (
        <section className="ficha confirmar-abandono" role="alertdialog" aria-labelledby="titulo-abandono">
          <p id="titulo-abandono">Tienes una run a medias. Si empiezas otra, la pierdes y no te da reputación.</p>
          <button
            type="button"
            className="boton-primario"
            onClick={() => {
              borrarRunGuardada();
              setDescartada(true);
              setAbandonando(false);
              irA('seleccion');
            }}
          >
            Abandonarla y empezar otra
          </button>
          <button type="button" className="boton-secundario" autoFocus onClick={() => setAbandonando(false)}>
            Cancelar
          </button>
        </section>
      ) : (
        <div className="accesos">
          <button
            type="button"
            className="acceso"
            // Mientras se comprueba la run guardada no se puede empezar otra (no se avisaría de que se pierde).
            disabled={cargaRun !== 'lista'}
            onClick={() => (enCurso ? setAbandonando(true) : irA('seleccion'))}
          >
            <span className="acceso-titulo">Nueva run</span>
            <span className="acceso-detalle">Elige organización</span>
          </button>
          <button type="button" className="acceso" onClick={() => irA('guarida')}>
            <span className="acceso-titulo">Guarida</span>
            <span className="acceso-detalle">
              {todas ? 'Todas las mejoras compradas' : comprables === 0 ? 'Ninguna mejora disponible' : plural(comprables, 'mejora disponible', 'mejoras disponibles')}
            </span>
          </button>
        </div>
      )}

      <Coleccion />

      {ultima && (
        <p className="ultima-run">
          Última run{nombreUltima ? ` (${nombreUltima})` : ''}:{' '}
          <span className="texto-claro">{ultima.resultado === 'exito' ? 'Golpe completado' : 'Golpe fallido'}</span> · {ultima.objetivos} de{' '}
          {ultima.totalObjetivos} objetivos · {ultima.secretos} de {ultima.totalSecretos} secretos
        </p>
      )}

      {/* El duelo de prueba solo existe en desarrollo, no en la versión publicada. */}
      {import.meta.env.DEV && (
        <button
          type="button"
          className="boton-texto enlace-prueba"
          onClick={() => {
            void cargarEpoca('original').then(() => {
              iniciar();
              irA('duelo');
            });
          }}
        >
          Duelo de prueba
        </button>
      )}
    </main>
    </>
  );
}
