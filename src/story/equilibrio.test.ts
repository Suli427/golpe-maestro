// Medición del equilibrio de la run A: la IA con el mazo inicial contra cada rival.
// Es lento, así que solo se ejecuta con «npm run test:todo» o a petición:
//   EQUILIBRIO=1 npx vitest run src/story/equilibrio.test.ts
// (en PowerShell: $env:EQUILIBRIO=1; npx vitest run src/story/equilibrio.test.ts)
import { describe, expect, it } from 'vitest';
import { crearIA } from '../ai';
import { jugarPartida } from '../engine/controlador';
import { crearDuelo, type ConfigDuelo } from '../engine/duelo';
import { MAZOS_RUN_A, cartasDe, type MazoDefinido } from './mazos';
import { TESTS_LARGOS } from '../testsLargos';

const entorno = import.meta.env as Record<string, string | undefined>;
const PARTIDAS = Number(entorno.EQUILIBRIO_PARTIDAS ?? 200);
/** Puntos de margen sobre el porcentaje de victorias objetivo de cada caso. */
const MARGEN = 8;

export const BOTIN: { quitar: string[]; poner: [string, number][] } = {
  // Los dos Rattata, Defender y Nightly Garbage Run fuera.
  quitar: ['base1-61', 'base1-61', 'base1-80', 'base5-77'],
  // Dark Kadabra, Dark Alakazam, Dark Hypno y The Boss's Way del comandante.
  poner: [['base5-39', 1], ['base5-18', 1], ['base5-26', 1], ['base5-73', 1]],
};

/**
 * Bolsillo secreto al nivel III, con una sustitución realista: las 3 mejores cartas robables en la
 * run A para cada mazo inicial, en lugar de Raticate, un Rattata y Nightly Garbage Run (Defender se
 * queda: no es una carta floja, y sin los dos Rattata faltaban Básicos y Raticate no servía).
 * Psíquico: Dark Kadabra y Dark Alakazam (sobre sus Abra) y The Boss's Way. Lucha: Switch,
 * Imposter Oak's Revenge y una segunda Super Potion (The Boss's Way no le sirve: no tiene
 * evoluciones Dark).
 */
export const BOLSILLO: Record<'inicial' | 'inicialLucha', { quitar: string[]; poner: [string, number][] }> = {
  inicial: { quitar: ['base1-40', 'base1-61', 'base5-77'], poner: [['base5-39', 1], ['base5-18', 1], ['base5-73', 1]] },
  inicialLucha: { quitar: ['base1-40', 'base1-61', 'base5-77'], poner: [['base1-95', 1], ['base5-76', 1], ['base1-90', 1]] },
};

/** Mazo inicial con 4 cartas de botín de los dos primeros rivales. */
export function conBotin(mazo: MazoDefinido): MazoDefinido {
  return cambiar(mazo, BOTIN, 'con botín');
}

/** Mazo con unas cartas quitadas y otras puestas (siguen siendo 20). */
export function cambiar(mazo: MazoDefinido, cambios: { quitar: string[]; poner: [string, number][] }, sufijo: string): MazoDefinido {
  const lista: [string, number][] = [];
  const quitar = [...cambios.quitar];
  for (const [id, n] of mazo.lista) {
    let copias = n;
    while (copias > 0 && quitar.includes(id)) {
      quitar.splice(quitar.indexOf(id), 1);
      copias--;
    }
    if (copias > 0) lista.push([id, copias]);
  }
  for (const [id, n] of cambios.poner) {
    const existente = lista.find(([i]) => i === id);
    if (existente) existente[1] += n;
    else lista.push([id, n]);
  }
  return { ...mazo, nombre: `${mazo.nombre} ${sufijo}`, lista };
}

/** Victorias, empates y derrotas del mazo `a` contra `b` en n partidas, alternando quién empieza. */
export function medir(a: MazoDefinido, b: MazoDefinido, n: number): { victorias: number; empates: number; derrotas: number } {
  const mazos: ConfigDuelo['mazos'] = [cartasDe(a.lista), cartasDe(b.lista)];
  const resultado = { victorias: 0, empates: 0, derrotas: 0 };
  for (let i = 0; i < n; i++) {
    // Semilla con la que empieza el mazo `a` en las partidas pares y `b` en las impares.
    let semilla = 50_000 + i * 97;
    const config = (): ConfigDuelo => ({ mazos, tiposEnergia: [a.tiposEnergia, b.tiposEnergia], semilla });
    while (crearDuelo(config()).primerJugador !== i % 2) semilla++;
    const { estado } = jugarPartida(crearDuelo(config()), [crearIA(), crearIA()]);
    const r = estado.resultado;
    if (r?.tipo === 'victoria') {
      if (r.ganador === 0) resultado.victorias++;
      else resultado.derrotas++;
    } else resultado.empates++;
  }
  return resultado;
}

describe.skipIf(!entorno.EQUILIBRIO && !TESTS_LARGOS)('Equilibrio de la run A', () => {
  // [caso, mazo, rival, % de victorias objetivo]. Mazo Psíquico: los objetivos de diseño.
  // Mazo de Lucha (mejora Contactos): los valores medidos cuando se dio por bueno.
  const casos: [string, MazoDefinido, MazoDefinido, number][] = [
    ['inicial contra recluta', MAZOS_RUN_A.inicial, MAZOS_RUN_A.recluta, 70],
    ['inicial contra comandante', MAZOS_RUN_A.inicial, MAZOS_RUN_A.comandante, 50],
    ['inicial contra Giovanni', MAZOS_RUN_A.inicial, MAZOS_RUN_A.giovanni, 35],
    ['inicial con botín contra Giovanni', conBotin(MAZOS_RUN_A.inicial), MAZOS_RUN_A.giovanni, 50],
    ['Lucha contra recluta', MAZOS_RUN_A.inicialLucha, MAZOS_RUN_A.recluta, 57],
    ['Lucha contra comandante', MAZOS_RUN_A.inicialLucha, MAZOS_RUN_A.comandante, 47],
    ['Lucha contra Giovanni', MAZOS_RUN_A.inicialLucha, MAZOS_RUN_A.giovanni, 60],
    ['Lucha con botín contra Giovanni', conBotin(MAZOS_RUN_A.inicialLucha), MAZOS_RUN_A.giovanni, 56],
  ];
  it.each(casos.map(([titulo, a, b, objetivo]) => [`${titulo} (objetivo ${objetivo} % ± ${MARGEN})`, titulo, a, b, objetivo] as const))('%s', (_, titulo, a, b, objetivo) => {
    const r = medir(a, b, PARTIDAS);
    const porcentaje = (100 * r.victorias) / PARTIDAS;
    console.log(`${titulo}: ${r.victorias} victorias, ${r.empates} empates, ${r.derrotas} derrotas (${porcentaje.toFixed(1)} %)`);
    expect(r.victorias + r.empates + r.derrotas).toBe(PARTIDAS);
    // Con menos partidas (EQUILIBRIO_PARTIDAS) la medida es demasiado ruidosa para el margen.
    if (PARTIDAS < 200) return;
    expect(
      Math.abs(porcentaje - objetivo),
      `${titulo}: ${porcentaje.toFixed(1)} % de victorias, fuera de ${objetivo} % ± ${MARGEN} (de ${objetivo - MARGEN} % a ${objetivo + MARGEN} %)`,
    ).toBeLessThanOrEqual(MARGEN);
  }, 600_000);
});

// Solo informativo (sin objetivo): los dos mazos iniciales con 3 cartas de Bolsillo secreto.
describe.skipIf(!entorno.EQUILIBRIO && !TESTS_LARGOS)('Equilibrio con el Bolsillo secreto (informativo)', () => {
  const psiquico = cambiar(MAZOS_RUN_A.inicial, BOLSILLO.inicial, 'con bolsillo');
  const lucha = cambiar(MAZOS_RUN_A.inicialLucha, BOLSILLO.inicialLucha, 'con bolsillo');
  const casos: [string, MazoDefinido, MazoDefinido][] = [
    ['inicial con bolsillo contra recluta', psiquico, MAZOS_RUN_A.recluta],
    ['inicial con bolsillo contra comandante', psiquico, MAZOS_RUN_A.comandante],
    ['inicial con bolsillo contra Giovanni', psiquico, MAZOS_RUN_A.giovanni],
    ['Lucha con bolsillo contra recluta', lucha, MAZOS_RUN_A.recluta],
    ['Lucha con bolsillo contra comandante', lucha, MAZOS_RUN_A.comandante],
    ['Lucha con bolsillo contra Giovanni', lucha, MAZOS_RUN_A.giovanni],
  ];
  it.each(casos)('%s', (titulo, a, b) => {
    const r = medir(a, b, PARTIDAS);
    console.log(`${titulo}: ${r.victorias} victorias, ${r.empates} empates, ${r.derrotas} derrotas (${((100 * r.victorias) / PARTIDAS).toFixed(1)} %)`);
    expect(r.victorias + r.empates + r.derrotas).toBe(PARTIDAS);
  }, 600_000);
});
