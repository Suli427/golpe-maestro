import { useState } from "react";
import { AvisoFans } from "./AvisoFans";
import { Coleccion } from "./coleccion/Coleccion";
import { useDuelo } from "./duelo/almacen";
import { Duelo } from "./duelo/Duelo";
import { useRun } from "./run/almacen";
import { PantallaRun, SeleccionRun } from "./run/PantallaRun";

type Pantalla = "inicio" | "seleccion" | "duelo";

export function App() {
  const [pantalla, setPantalla] = useState<Pantalla>("inicio");
  const iniciar = useDuelo((s) => s.iniciar);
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
      <main className="inicio">
        <div className="portada">
          <h1>Golpe Maestro</h1>
          <p className="lema">Roba a los villanos. Quédate sus cartas.</p>
          <button
            type="button"
            className="boton-inicio"
            onClick={() => setPantalla("seleccion")}
          >
            Empezar una run
          </button>
          <button
            type="button"
            className="boton-inicio boton-inicio-secundario"
            onClick={() => {
              iniciar();
              setPantalla("duelo");
            }}
          >
            Duelo de prueba
          </button>
        </div>
        <Coleccion />
      </main>
      <AvisoFans />
    </div>
  );
}
