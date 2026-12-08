import { useLayoutEffect, useState } from "react";
import { AvisoFans } from "./AvisoFans";
import { Duelo } from "./duelo/Duelo";
import { Guarida } from "./guarida/Guarida";
import { Inicio } from "./inicio/Inicio";
import { useRun } from "./run/almacen";
import { PantallaRun, SeleccionRun } from "./run/PantallaRun";

type Pantalla = "inicio" | "seleccion" | "duelo" | "guarida";

export function App() {
  const [pantalla, setPantalla] = useState<Pantalla>("inicio");
  const hayRun = useRun((s) => s.run !== null);
  const enDuelo = useRun((s) => s.enDuelo);
  const escena = useRun((s) => (s.run ? `${s.run.escena}-${s.run.resultado ?? ""}` : ""));
  const volver = () => setPantalla("inicio");

  // Cada pantalla nueva (o escena de la run) empieza arriba, no donde se quedó la anterior.
  useLayoutEffect(() => {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [pantalla, hayRun, enDuelo, escena]);

  // Con una run en curso manda la run: su escena o su duelo.
  if (pantalla === "duelo" || (hayRun && enDuelo)) {
    return (
      <div className="pagina pagina-duelo">
        <Duelo />
        <AvisoFans />
      </div>
    );
  }

  let contenido;
  if (hayRun) contenido = <PantallaRun alIrAGuarida={() => setPantalla("guarida")} />;
  else if (pantalla === "seleccion") contenido = <SeleccionRun alSalir={volver} />;
  else if (pantalla === "guarida") contenido = <Guarida alSalir={volver} />;
  else contenido = <Inicio irA={setPantalla} />;

  return (
    <div className="pagina pagina-aviso-fijo">
      {contenido}
      <AvisoFans />
    </div>
  );
}
