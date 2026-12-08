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

export const BOTIN: { quitar: string[]; poner: [string, number][] } = {
  // Los dos Rattata, Defender y Nightly Garbage Run fuera.
  quitar: ['base1-61', 'base1-61', 'base1-80', 'base5-77'],
  // Dark Kadabra, Dark Alakazam, Dark Hypno y The Boss's Way del comandante.
  poner: [['base5-39', 1], ['base5-18', 1], ['base5-26', 1], ['base5-73', 1]],
};

/** Mazo inicial con 4 cartas de botín de los dos primeros rivales. */
export function conBotin(mazo: MazoDefinido): MazoDefinido {
  const lista: [string, number][] = [];
  const quitar = [...BOTIN.quitar];
  for (const [id, n] of mazo.lista) {
    let copias = n;
    while (copias > 0 && quitar.includes(id)) {
      quitar.splice(quitar.indexOf(id), 1);
      copias--;
    }
    if (copias > 0) lista.push([id, copias]);
  }
  for (const [id, n] of BOTIN.poner) {
    const existente = lista.find(([i]) => i === id);
    if (existente) existente[1] += n;
    else lista.push([id, n]);
  }
  return { ...mazo, nombre: `${mazo.nombre} con botín`, lista };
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
  const casos: [string, MazoDefinido, MazoDefinido][] = [
    ['inicial contra recluta', MAZOS_RUN_A.inicial, MAZOS_RUN_A.recluta],
    ['inicial contra comandante', MAZOS_RUN_A.inicial, MAZOS_RUN_A.comandante],
    ['inicial contra Giovanni', MAZOS_RUN_A.inicial, MAZOS_RUN_A.giovanni],
    ['inicial con botín contra Giovanni', conBotin(MAZOS_RUN_A.inicial), MAZOS_RUN_A.giovanni],
    // Mazo alternativo (mejora Contactos): debe quedar a unos 5 puntos del inicial en cada caso.
    ['Lucha contra recluta', MAZOS_RUN_A.inicialLucha, MAZOS_RUN_A.recluta],
    ['Lucha contra comandante', MAZOS_RUN_A.inicialLucha, MAZOS_RUN_A.comandante],
    ['Lucha contra Giovanni', MAZOS_RUN_A.inicialLucha, MAZOS_RUN_A.giovanni],
    ['Lucha con botín contra Giovanni', conBotin(MAZOS_RUN_A.inicialLucha), MAZOS_RUN_A.giovanni],
  ];
  it.each(casos)('%s', (titulo, a, b) => {
    const r = medir(a, b, PARTIDAS);
    console.log(`${titulo}: ${r.victorias} victorias, ${r.empates} empates, ${r.derrotas} derrotas (${((100 * r.victorias) / PARTIDAS).toFixed(1)} %)`);
    expect(r.victorias + r.empates + r.derrotas).toBe(PARTIDAS);
  }, 600_000);
});
