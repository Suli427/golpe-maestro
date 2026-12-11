import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { AvisoFans } from "./AvisoFans";
import { epocasDeRun } from "../run";
import { AVISO_RUN_GUARDADA, ContextoMenu } from "./BotonMenu";
import { ConEpocas } from "./ConEpocas";
import { Duelo } from "./duelo/Duelo";
import { Guarida } from "./guarida/Guarida";
import { Inicio } from "./inicio/Inicio";
import { useRun } from "./run/almacen";
import { PantallaRun, SeleccionRun } from "./run/PantallaRun";

type Pantalla = "inicio" | "seleccion" | "duelo" | "guarida";

export function App() {
  const [pantalla, setPantalla] = useState<Pantalla>("inicio");
  const hayRun = useRun((s) => s.run !== null);
  const def = useRun((s) => s.def);
  // Épocas del catálogo de la run en curso (o la del duelo de prueba): se cargan antes de mostrarla.
  const epocas = def ? epocasDeRun(def) : (["original"] as const);
  const enDuelo = useRun((s) => s.enDuelo);
  const escena = useRun((s) => (s.run ? `${s.run.escena}-${s.run.resultado ?? ""}` : ""));
  const volver = () => setPantalla("inicio");
  const [aviso, setAviso] = useState<string | null>(null);

  // Botón de menú: la run ya está guardada; se sale al inicio y se avisa. Si es el turno de la
  // IA, el duelo se desmonta con su pausa y la IA sigue al continuar la run.
  const irAlInicio = useCallback(() => {
    const habiaRun = useRun.getState().run !== null;
    useRun.getState().salir();
    setPantalla("inicio");
    setAviso(habiaRun ? AVISO_RUN_GUARDADA : null);
  }, []);
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 5000);
    return () => clearTimeout(t);
  }, [aviso]);

  // Cada pantalla nueva (o escena de la run) empieza arriba, no donde se quedó la anterior.
  useLayoutEffect(() => {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [pantalla, hayRun, enDuelo, escena]);

  // Con una run en curso manda la run: su escena o su duelo.
  if (pantalla === "duelo" || (hayRun && enDuelo)) {
    return (
      <ContextoMenu.Provider value={irAlInicio}>
        <div className="pagina pagina-duelo">
          <ConEpocas epocas={epocas}>
            <Duelo />
          </ConEpocas>
          <AvisoFans />
        </div>
      </ContextoMenu.Provider>
    );
  }

  let contenido;
  if (hayRun)
    contenido = (
      <ConEpocas epocas={epocas}>
        <PantallaRun alIrAGuarida={() => setPantalla("guarida")} />
      </ConEpocas>
    );
  else if (pantalla === "seleccion") contenido = <SeleccionRun alSalir={volver} />;
  else if (pantalla === "guarida") contenido = <Guarida alSalir={volver} />;
  else contenido = <Inicio irA={setPantalla} />;

  return (
    <ContextoMenu.Provider value={irAlInicio}>
      <div className="pagina pagina-aviso-fijo">
        {contenido}
        {aviso && !hayRun && (
          <p className="aviso-breve" role="status">
            {aviso}
          </p>
        )}
        <AvisoFans />
      </div>
    </ContextoMenu.Provider>
  );
}
