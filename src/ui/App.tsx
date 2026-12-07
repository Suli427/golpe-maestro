import { useState } from 'react';
import { AvisoFans } from './AvisoFans';
import { useDuelo } from './duelo/almacen';
import { Duelo } from './duelo/Duelo';

type Pantalla = 'inicio' | 'duelo';

export function App() {
  const [pantalla, setPantalla] = useState<Pantalla>('inicio');
  const iniciar = useDuelo((s) => s.iniciar);

  if (pantalla === 'duelo') {
    return (
      <div className="pagina pagina-duelo">
        <Duelo />
        <AvisoFans />
      </div>
    );
  }

  return (
    <div className="pagina">
      <main className="inicio">
        <h1>Golpe Maestro</h1>
        <p className="lema">Roba a los villanos. Quédate sus cartas.</p>
        <button
          type="button"
          className="boton-inicio"
          onClick={() => {
            iniciar();
            setPantalla('duelo');
          }}
        >
          Jugar duelo de prueba
        </button>
      </main>
      <AvisoFans />
    </div>
  );
}
