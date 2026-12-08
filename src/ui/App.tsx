import { useState } from 'react';
import { AvisoFans } from './AvisoFans';
import { useDuelo } from './duelo/almacen';
import { Duelo } from './duelo/Duelo';
import { useRun } from './run/almacen';
import { PantallaRun, SeleccionRun } from './run/PantallaRun';

type Pantalla = 'inicio' | 'seleccion' | 'duelo';

export function App() {
  const [pantalla, setPantalla] = useState<Pantalla>('inicio');
  const iniciar = useDuelo((s) => s.iniciar);
  const hayRun = useRun((s) => s.run !== null);
  const enDuelo = useRun((s) => s.enDuelo);

  // Con una run en curso manda la run: su escena o su duelo.
  if (pantalla === 'duelo' || (hayRun && enDuelo)) {
    return (
      <div className="pagina pagina-duelo">
        <Duelo />
        <AvisoFans />
      </div>
    );
  }

  if (hayRun || pantalla === 'seleccion') {
    return (
      <div className="pagina pagina-run">
        {hayRun ? <PantallaRun /> : <SeleccionRun alSalir={() => setPantalla('inicio')} />}
        <AvisoFans />
      </div>
    );
  }

  return (
    <div className="pagina">
      <main className="inicio">
        <h1>Golpe Maestro</h1>
        <p className="lema">Roba a los villanos. Quédate sus cartas.</p>
        <button type="button" className="boton-inicio" onClick={() => setPantalla('seleccion')}>
          Empezar una run
        </button>
        <button
          type="button"
          className="boton-inicio boton-inicio-secundario"
          onClick={() => {
            iniciar();
            setPantalla('duelo');
          }}
        >
          Duelo de prueba
        </button>
      </main>
      <AvisoFans />
    </div>
  );
}
