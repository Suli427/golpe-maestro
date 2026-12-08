/** Botón redondo con una flecha para volver a la pantalla anterior. */
export function BotonVolver({ etiqueta, alPulsar }: { etiqueta: string; alPulsar: () => void }) {
  return (
    <button type="button" className="boton-redondo" aria-label={etiqueta} onClick={alPulsar}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
        <path d="M15 6l-6 6 6 6" />
      </svg>
    </button>
  );
}
