import { describe, expect, it } from 'vitest';
import { barajar, crearRng, enteroEntre, lanzarMoneda, siguiente, type EstadoRng } from './rng';

/** Saca n valores seguidos encadenando el estado. */
function secuencia(rng: EstadoRng, n: number): number[] {
  const valores: number[] = [];
  let estado = rng;
  for (let i = 0; i < n; i++) {
    const tirada = siguiente(estado);
    valores.push(tirada.valor);
    estado = tirada.rng;
  }
  return valores;
}

describe('RNG con semilla', () => {
  it('la misma semilla produce la misma secuencia', () => {
    expect(secuencia(crearRng(42), 20)).toEqual(secuencia(crearRng(42), 20));
  });

  it('semillas distintas producen secuencias distintas', () => {
    expect(secuencia(crearRng(1), 10)).not.toEqual(secuencia(crearRng(2), 10));
  });

  it('es puro: llamar dos veces con el mismo estado da el mismo resultado', () => {
    const rng = crearRng(7);
    expect(siguiente(rng)).toEqual(siguiente(rng));
  });

  it('los valores están en [0, 1)', () => {
    for (const valor of secuencia(crearRng(123), 1000)) {
      expect(valor).toBeGreaterThanOrEqual(0);
      expect(valor).toBeLessThan(1);
    }
  });

  it('enteroEntre respeta los límites y los alcanza', () => {
    const vistos = new Set<number>();
    let rng = crearRng(5);
    for (let i = 0; i < 500; i++) {
      const tirada = enteroEntre(rng, 1, 6);
      vistos.add(tirada.valor);
      rng = tirada.rng;
    }
    expect([...vistos].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('enteroEntre rechaza rangos no válidos', () => {
    expect(() => enteroEntre(crearRng(1), 3, 1)).toThrow(RangeError);
  });

  it('lanzarMoneda saca caras y cruces de forma reproducible', () => {
    const lanzar = (semilla: number) => {
      const resultados: boolean[] = [];
      let rng = crearRng(semilla);
      for (let i = 0; i < 100; i++) {
        const tirada = lanzarMoneda(rng);
        resultados.push(tirada.valor);
        rng = tirada.rng;
      }
      return resultados;
    };
    const resultados = lanzar(99);
    expect(resultados).toEqual(lanzar(99));
    expect(resultados).toContain(true);
    expect(resultados).toContain(false);
  });

  it('barajar es reproducible, conserva las cartas y no modifica la lista original', () => {
    const mazo = Array.from({ length: 20 }, (_, i) => `carta-${i}`);
    const original = [...mazo];
    const a = barajar(crearRng(2026), mazo);
    const b = barajar(crearRng(2026), mazo);

    expect(a).toEqual(b);
    expect(mazo).toEqual(original);
    expect([...a.valor].sort()).toEqual([...original].sort());
    expect(a.valor).not.toEqual(original);
  });
});
