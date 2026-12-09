// Botón de menú de la run y del duelo: vuelve al inicio. La run ya se guarda en cada paso,
// así que no pide confirmación; el inicio enseña un aviso breve.

import { createContext, useContext } from 'react';

/** Lo da `App`: sale de la run (o del duelo de prueba) al inicio. Sin él, no hay botón. */
export const ContextoMenu = createContext<(() => void) | null>(null);

export const AVISO_RUN_GUARDADA = 'Tu run queda guardada. Puedes continuarla desde el inicio.';

export function BotonMenu({ clase }: { clase?: string }) {
  const volver = useContext(ContextoMenu);
  if (!volver) return null;
  return (
    <button type="button" className={`boton-menu${clase ? ` ${clase}` : ''}`} aria-label="Volver al inicio" title="Volver al inicio" onClick={volver}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
        <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      </svg>
    </button>
  );
}
