// Chip dorado con la reputación (inicio y guarida).

export function ChipReputacion({ reputacion }: { reputacion: number }) {
  return (
    <span className="chip-reputacion" role="status" aria-label={`Reputación: ${reputacion}`}>
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
        <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />
      </svg>
      <span className="cifra-reputacion-inicio">{reputacion}</span> rep.
    </span>
  );
}
