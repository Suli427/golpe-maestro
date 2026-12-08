import { useState } from "react";
import { AvisoFans } from "./AvisoFans";
import { Coleccion } from "./coleccion/Coleccion";
import { useDuelo } from "./duelo/almacen";
import { Duelo } from "./duelo/Duelo";
import { Guarida } from "./guarida/Guarida";
import { useProgreso } from "./progreso/almacen";
import { useRun } from "./run/almacen";
import { borrarRunGuardada, hayRunGuardada } from "./run/guardado";
import { PantallaRun, SeleccionRun } from "./run/PantallaRun";

type Pantalla = "inicio" | "seleccion" | "duelo" | "guarida";


export function App() {
  const [pantalla, setPantalla] = useState<Pantalla>("inicio");
  const hayRun = useRun((s) => s.run !== null);
  const enDuelo = useRun((s) => s.enDuelo);

  // Con una run en curso manda la run: su escena o su duelo.
  if (pantalla === "duelo" || (hayRun && enDuelo)) {
    return (
      <div className="pagina pagina-duelo">
        <Duelo />
        <AvisoFans />
      </div>
    );
  }

  if (hayRun || pantalla === "seleccion") {
    return (
      <div className="pagina pagina-aviso-fijo">
        {hayRun ? (
          <PantallaRun />
        ) : (
          <SeleccionRun alSalir={() => setPantalla("inicio")} />
        )}
        <AvisoFans />
      </div>
    );
  }

  return (
    <div className="pagina pagina-aviso-fijo">
      {pantalla === "guarida" ? (
        <Guarida alSalir={() => setPantalla("inicio")} />
      ) : (
        <Inicio irA={setPantalla} />
      )}
      <AvisoFans />
    </div>
  );
}

function Inicio({ irA }: { irA: (p: Pantalla) => void }) {
  const reputacion = useProgreso((s) => s.progreso.reputacion);
  const reanudar = useRun((s) => s.reanudar);
  const iniciar = useDuelo((s) => s.iniciar);
  const [guardada, setGuardada] = useState(hayRunGuardada);
  const [abandonando, setAbandonando] = useState(false);
  return (
    <main className="inicio">
      <div className="portada">
        <h1>Golpe Maestro</h1>
        <p className="lema">Roba a los villanos. Quédate sus cartas.</p>
        <p className="reputacion-inicio">
          <span className="cifra-reputacion-inicio">{reputacion}</span> de
          reputación
        </p>
        {abandonando ? (
          <div
            className="confirmar-abandono"
            role="alertdialog"
            aria-labelledby="titulo-abandono"
          >
            <p id="titulo-abandono">
              Tienes una run a medias. Si empiezas otra, la pierdes y no te da
              reputación.
            </p>
            <button
              type="button"
              className="boton-inicio"
              onClick={() => {
                borrarRunGuardada();
                setGuardada(false);
                setAbandonando(false);
                irA("seleccion");
              }}
            >
              Abandonarla y empezar otra
            </button>
            <button
              type="button"
              className="boton-inicio boton-inicio-secundario"
              autoFocus
              onClick={() => setAbandonando(false)}
            >
              Cancelar
            </button>
          </div>
        ) : (
          <>
            {guardada && (
              <button
                type="button"
                className="boton-inicio"
                onClick={() => {
                  if (!reanudar()) setGuardada(false);
                }}
              >
                Continuar run
              </button>
            )}
            <button
              type="button"
              className={`boton-inicio${guardada ? " boton-inicio-secundario" : ""}`}
              onClick={() =>
                guardada ? setAbandonando(true) : irA("seleccion")
              }
            >
              Empezar una run
            </button>
            <button
              type="button"
              className="boton-inicio boton-inicio-secundario"
              onClick={() => irA("guarida")}
            >
              Guarida
            </button>
            {/* El duelo de prueba solo existe en desarrollo, no en la versión publicada. */}
            {import.meta.env.DEV && (
              <button
                type="button"
                className="boton-inicio boton-inicio-secundario"
                onClick={() => {
                  iniciar();
                  irA("duelo");
                }}
              >
                Duelo de prueba
              </button>
            )}
          </>
        )}
      </div>
      <Coleccion />
    </main>
  );
}
