// Espera a que estén cargadas las épocas del catálogo que necesita una pantalla (se importan de
// forma dinámica: src/cards/datos.ts). Mientras, un aviso breve; si falla la carga, un botón
// para reintentar. Si ya están cargadas, muestra el contenido sin esperar.

import { useEffect, useState, type ReactNode } from 'react';
import type { Epoca } from '../cards/catalogo';
import { cargarEpocas, epocaCargada } from '../cards/datos';

export type CargaEpocas = 'lista' | 'cargando' | 'error';

/** Carga esas épocas (si hace falta) y dice cómo va, con una función para reintentar. */
export function useEpocas(epocas: readonly Epoca[]): [CargaEpocas, () => void] {
  const clave = [...new Set(epocas)].sort().join(',');
  const [intento, setIntento] = useState(0);
  const [estado, setEstado] = useState<{ clave: string; carga: CargaEpocas } | null>(null);
  const listas = epocas.every(epocaCargada);
  useEffect(() => {
    if (listas) return;
    let vivo = true;
    const lista = clave === '' ? [] : (clave.split(',') as Epoca[]);
    cargarEpocas(lista).then(
      () => vivo && setEstado({ clave, carga: 'lista' }),
      () => vivo && setEstado({ clave, carga: 'error' }),
    );
    return () => {
      vivo = false;
    };
  }, [clave, listas, intento]);
  const carga: CargaEpocas = listas ? 'lista' : estado?.clave === clave && estado.carga === 'error' ? 'error' : 'cargando';
  const reintentar = () => {
    setEstado(null);
    setIntento((n) => n + 1);
  };
  return [carga, reintentar];
}

export function ConEpocas({ epocas, children }: { epocas: readonly Epoca[]; children: ReactNode }) {
  const [carga, reintentar] = useEpocas(epocas);
  if (carga === 'lista') return children;
  if (carga === 'error') {
    return (
      <div className="carga-cartas" role="alert">
        <p>No se han podido cargar las cartas. Revisa la conexión.</p>
        <button type="button" className="boton-secundario" onClick={reintentar}>
          Reintentar
        </button>
      </div>
    );
  }
  return (
    <p className="carga-cartas" role="status">
      Cargando cartas…
    </p>
  );
}
