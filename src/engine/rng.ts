// Generador de números aleatorios con semilla (mulberry32).
//
// El motor es puro: el estado del RNG es un número de 32 bits que se guarda
// dentro del estado de la partida. Cada función recibe ese estado y devuelve
// el resultado junto con el estado siguiente, sin mutar nada. Así, la misma
// semilla produce siempre la misma partida.

/** Estado interno del RNG: un entero sin signo de 32 bits. */
export type EstadoRng = number;

/** Resultado de una tirada: el valor obtenido y el estado del RNG tras usarlo. */
export interface Tirada<T> {
  valor: T;
  rng: EstadoRng;
}

/** Crea el estado inicial del RNG a partir de una semilla entera. */
export function crearRng(semilla: number): EstadoRng {
  return semilla >>> 0;
}

/** Devuelve un número decimal en [0, 1) y el estado siguiente. */
export function siguiente(rng: EstadoRng): Tirada<number> {
  const nuevo = (rng + 0x6d2b79f5) >>> 0;
  let t = nuevo;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const valor = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { valor, rng: nuevo };
}

/** Devuelve un entero en [min, max], ambos incluidos. */
export function enteroEntre(rng: EstadoRng, min: number, max: number): Tirada<number> {
  if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
    throw new RangeError(`Rango no válido: [${min}, ${max}]`);
  }
  const tirada = siguiente(rng);
  return { valor: min + Math.floor(tirada.valor * (max - min + 1)), rng: tirada.rng };
}

/** Lanza una moneda: true es cara, false es cruz. */
export function lanzarMoneda(rng: EstadoRng): Tirada<boolean> {
  const tirada = siguiente(rng);
  return { valor: tirada.valor < 0.5, rng: tirada.rng };
}

/** Devuelve una copia barajada de la lista (Fisher-Yates); no modifica la original. */
export function barajar<T>(rng: EstadoRng, lista: readonly T[]): Tirada<T[]> {
  const copia = [...lista];
  let estado = rng;
  for (let i = copia.length - 1; i > 0; i--) {
    const tirada = enteroEntre(estado, 0, i);
    estado = tirada.rng;
    const j = tirada.valor;
    [copia[i], copia[j]] = [copia[j] as T, copia[i] as T];
  }
  return { valor: copia, rng: estado };
}
