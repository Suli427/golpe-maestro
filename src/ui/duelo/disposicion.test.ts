import { describe, expect, it } from 'vitest';
import { NIVELES_COMPACTO, ajustarCompacto, type ElementoAjustable } from './disposicion';

/** Columna falsa: su contenido mide lo que diga `altos` según el nivel compacto. */
function columna(alto: number, altos: number[]): ElementoAjustable {
  const dataset: Record<string, string | undefined> = {};
  return {
    dataset,
    clientHeight: alto,
    get scrollHeight() {
      return Math.max(alto, altos[Number(dataset.compacto)] ?? 0);
    },
  };
}

describe('ajustarCompacto', () => {
  it('sin compactar si el contenido cabe', () => {
    const c = columna(700, [650, 600, 560]);
    expect(ajustarCompacto(c)).toBe(0);
    expect(c.dataset.compacto).toBe('0');
  });

  it('el primer nivel en que cabe', () => {
    expect(ajustarCompacto(columna(620, [650, 610, 560]))).toBe(1);
    expect(ajustarCompacto(columna(580, [650, 610, 560]))).toBe(2);
  });

  it('si no cabe ni con el último nivel, se queda en él (la columna hace scroll)', () => {
    const c = columna(500, [650, 610, 560]);
    expect(ajustarCompacto(c)).toBe(NIVELES_COMPACTO);
    expect(c.dataset.compacto).toBe(String(NIVELES_COMPACTO));
  });

  it('vuelve a nivel 0 cuando hay sitio otra vez', () => {
    const altos = [650, 610, 560];
    const c = columna(580, altos);
    ajustarCompacto(c);
    altos[0] = 500;
    expect(ajustarCompacto(c)).toBe(0);
  });
});
