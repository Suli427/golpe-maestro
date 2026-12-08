import { describe, expect, it } from 'vitest';
import { LUGARES } from '../run/tipos';
import organizaciones from './organizaciones.json';
import { RUNS } from './runs';

describe('Datos de las runs para la interfaz', () => {
  it.each(RUNS.map((r) => [r.definicion.id, r.definicion] as const))('%s: cada escena tiene un lugar con su etiqueta', (_, def) => {
    expect(def.ciudad.trim()).not.toBe('');
    for (const lugar of LUGARES) expect(def.lugares[lugar]?.trim(), lugar).toBeTruthy();
    for (const escena of def.escenas) expect(LUGARES, escena.id).toContain(escena.lugar);
  });

  it('cada run tiene su tarjeta de organización en la selección', () => {
    const conRun = organizaciones.organizaciones.flatMap((o) => ('run' in o && o.run ? [o.run] : []));
    expect([...conRun].sort()).toEqual(RUNS.map((r) => r.definicion.id).sort());
  });

  it.each(RUNS.map((r) => [r.definicion.id, r.definicion] as const))('%s: los personajes, salvo el protagonista, tienen cargo', (_, def) => {
    const sinCargo = Object.entries(def.personajes).filter(([id, p]) => id !== 'protagonista' && !p.cargo?.trim());
    expect(sinCargo.map(([id]) => id)).toEqual([]);
  });
});
