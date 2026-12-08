import { describe, expect, it } from 'vitest';
import { LUGARES } from '../run/tipos';
import { RUNS } from './runs';

describe('Datos de las runs para la interfaz', () => {
  it.each(RUNS.map((r) => [r.definicion.id, r.definicion] as const))('%s: cada escena tiene un lugar con su etiqueta', (_, def) => {
    expect(def.ciudad.trim()).not.toBe('');
    for (const lugar of LUGARES) expect(def.lugares[lugar]?.trim(), lugar).toBeTruthy();
    for (const escena of def.escenas) expect(LUGARES, escena.id).toContain(escena.lugar);
  });

  it.each(RUNS.map((r) => [r.definicion.id, r.definicion] as const))('%s: los personajes, salvo el protagonista, tienen cargo', (_, def) => {
    const sinCargo = Object.entries(def.personajes).filter(([id, p]) => id !== 'protagonista' && !p.cargo?.trim());
    expect(sinCargo.map(([id]) => id)).toEqual([]);
  });
});
