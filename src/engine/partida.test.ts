// Partidas completas entre dos mazos fijos, jugadas solo con accionesLegales y aplicarAccion.
import { describe, expect, it } from 'vitest';
import type { Accion } from './acciones';

import { accionesLegales } from './legales';
import { validarMazo } from './mazo';
import { MAX_BANCA, MAX_MANO } from './reglas';
import { crearRng, enteroEntre } from './rng';
import { aplicarAccion, type EstadoPrueba, crearDuelo } from './pruebas/ayudas';
import {
  MAZO_AGUA_PSIQUICO,
  MAZO_ENTRENADORES_AGUA,
  MAZO_ENTRENADORES_FUEGO,
  MAZO_FUEGO_PLANTA,
  MAZO_FUEGO_RAYO,
  MAZO_LUCHA_AGUA,
  MAZO_PODERES_AGUA,
  MAZO_PODERES_PLANTA,
} from './pruebas/mazos';
import { itLargo } from '../testsLargos';

function nuevoDuelo(semilla: number): EstadoPrueba {
  return crearDuelo({
    mazos: [MAZO_LUCHA_AGUA, MAZO_FUEGO_RAYO],
    tiposEnergia: [['Lucha', 'Agua'], ['Fuego', 'Rayo', 'Agua']],
    semilla,
  });
}

function dueloConEntrenadores(semilla: number): EstadoPrueba {
  return crearDuelo({
    mazos: [MAZO_ENTRENADORES_FUEGO, MAZO_ENTRENADORES_AGUA],
    tiposEnergia: [['Fuego'], ['Agua']],
    semilla,
  });
}

function dueloConPoderes(semilla: number): EstadoPrueba {
  return crearDuelo({
    mazos: [MAZO_PODERES_AGUA, MAZO_PODERES_PLANTA],
    tiposEnergia: [['Agua', 'Psíquico', 'Rayo'], ['Planta', 'Fuego', 'Lucha']],
    semilla,
  });
}

/** Poderes usados en el turno actual (los que se pueden repetir se limitan en las políticas de prueba). */
function poderesEsteTurno(estado: EstadoPrueba): number {
  let inicio = estado.registro.length - 1;
  while (inicio > 0 && estado.registro[inicio]?.tipo !== 'inicioTurno') inicio--;
  return estado.registro.slice(inicio).filter((ev) => ev.tipo === 'poder' && ev.jugador === estado.jugadorActual).length;
}

function dueloConEfectos(semilla: number): EstadoPrueba {
  return crearDuelo({
    mazos: [MAZO_FUEGO_PLANTA, MAZO_AGUA_PSIQUICO],
    tiposEnergia: [['Fuego', 'Planta'], ['Agua', 'Psíquico']],
    semilla,
  });
}

/**
 * Política sencilla: preparar con la Banca más grande, elegir la primera opción en las decisiones,
 * jugar cartas, bajar Básicos, unir al Activo y atacar con el ataque más fuerte.
 */
function politicaSimple(estado: EstadoPrueba, legales: Accion[]): Accion {
  const de = <T extends Accion['tipo']>(tipo: T) => legales.filter((a): a is Extract<Accion, { tipo: T }> => a.tipo === tipo);
  const decision = de('decidir')[0];
  if (decision) return decision;
  const colocar = de('colocarInicial').sort((a, b) => b.banca.length - a.banca.length)[0];
  if (colocar) return colocar;
  const elegir = de('elegirActivo')[0];
  if (elegir) return elegir;
  const evolucion = de('evolucionar')[0];
  if (evolucion) return evolucion;
  const basico = de('jugarBasico')[0];
  if (basico) return basico;
  const jugarCarta = de('jugarCarta')[0];
  if (jugarCarta) return jugarCarta;
  const poder = de('usarPoder')[0];
  if (poder && poderesEsteTurno(estado) < 2) return poder;
  const activo = estado.jugadores[estado.jugadorActual].activo?.carta;
  const energia = de('unirEnergia').find((a) => a.destino === activo);
  if (energia) return energia;
  const ataque = de('atacar').at(-1);
  if (ataque) return ataque;
  return legales.find((a) => a.tipo === 'pasar')!;
}

/** Juega hasta el final eligiendo acciones con `elegir`. Comprueba invariantes en cada paso. */
function jugar(estado: EstadoPrueba, elegir: (e: EstadoPrueba, legales: Accion[]) => Accion): EstadoPrueba {
  let e = estado;
  for (let pasos = 0; e.fase !== 'terminado'; pasos++) {
    if (pasos > 2000) throw new Error('La partida no termina');
    const legales = accionesLegales(e);
    expect(legales.length).toBeGreaterThan(0);
    e = aplicarAccion(e, elegir(e, legales));
    comprobarInvariantes(e);
  }
  return e;
}

function comprobarInvariantes(e: EstadoPrueba): void {
  // Entre acciones la cola está vacía, salvo con una decisión pendiente.
  if (e.fase !== 'decision') {
    expect(e.cola).toEqual([]);
    expect(e.contexto).toBeNull();
  }
  for (const [indice, j] of e.jugadores.entries()) {
    expect(j.banca.length).toBeLessThanOrEqual(MAX_BANCA);
    expect(j.mano.length).toBeLessThanOrEqual(MAX_MANO);
    const enJuego = [j.activo, ...j.banca]
      .filter((p) => p !== null)
      .flatMap((p) => [
        ...p.debajo,
        p.carta,
        ...new Set(p.energias.flatMap((u) => (u.carta === null ? [] : [u.carta]))),
        ...p.temporales.map((t) => t.carta),
      ]);
    // La carta que se está jugando, mientras hay una decisión pendiente.
    const enCurso = e.contexto?.carta && e.contexto.jugador === indice ? [e.contexto.carta] : [];
    // Ninguna carta se pierde ni se duplica: siempre 20 por jugador.
    const todas = [...j.mazo, ...j.mano, ...j.descarte, ...enJuego, ...enCurso];
    expect(todas).toHaveLength(20);
    expect(new Set(todas).size).toBe(20);
    // En la Banca no hay estados especiales.
    for (const p of j.banca) expect(p.estados).toEqual({ veneno: null, quemado: false, rotacion: null });
  }
}

describe('Partida completa', () => {
  it('los mazos de prueba son legales', () => {
    expect(validarMazo(MAZO_LUCHA_AGUA)).toEqual([]);
    expect(validarMazo(MAZO_FUEGO_RAYO)).toEqual([]);
  });

  itLargo('una partida termina y es reproducible con la misma semilla', () => {
    const a = jugar(nuevoDuelo(2026), politicaSimple);
    const b = jugar(nuevoDuelo(2026), politicaSimple);
    expect(a.fase).toBe('terminado');
    expect(a.resultado).not.toBeNull();
    expect(a).toEqual(b);
    expect(jugar(nuevoDuelo(2027), politicaSimple).registro).not.toEqual(a.registro);
  });

  itLargo('con la política simple hay victorias de los dos jugadores según la semilla', () => {
    const resultados = Array.from({ length: 30 }, (_, s) => jugar(nuevoDuelo(s), politicaSimple).resultado);
    const ganadores = new Set(resultados.map((r) => (r?.tipo === 'victoria' ? r.ganador : 'empate')));
    expect(ganadores.has(0)).toBe(true);
    expect(ganadores.has(1)).toBe(true);
  });

  itLargo('jugando acciones legales al azar nunca hay errores y se cumplen las invariantes', () => {
    for (let semilla = 0; semilla < 20; semilla++) {
      for (const crear of [nuevoDuelo, dueloConEfectos, dueloConEntrenadores, dueloConPoderes]) {
        let rng = crearRng(semilla + 1000);
        const final = jugar(crear(semilla), (e, todas) => {
          // Damage Swap y Energy Trans se pueden repetir sin fin: como mucho 3 poderes por turno.
          const legales = poderesEsteTurno(e) >= 3 && todas.some((a) => a.tipo !== 'usarPoder') ? todas.filter((a) => a.tipo !== 'usarPoder') : todas;
          const tirada = enteroEntre(rng, 0, legales.length - 1);
          rng = tirada.rng;
          return legales[tirada.valor]!;
        });
        expect(final.fase).toBe('terminado');
      }
    }
    // 80 partidas completas: con toda la batería en paralelo pasan de los 5 s por defecto.
  }, 20_000);
});

describe('Partida completa con evoluciones y efectos', () => {
  it('los mazos son legales y todas sus cartas están implementadas', () => {
    expect(validarMazo(MAZO_FUEGO_PLANTA)).toEqual([]);
    expect(validarMazo(MAZO_AGUA_PSIQUICO)).toEqual([]);
  });

  itLargo('es reproducible con la misma semilla y usa evoluciones, monedas y estados', () => {
    const a = jugar(dueloConEfectos(7), politicaSimple);
    expect(a).toEqual(jugar(dueloConEfectos(7), politicaSimple));

    const tipos = new Set(
      Array.from({ length: 30 }, (_, s) => jugar(dueloConEfectos(s), politicaSimple).registro.map((ev) => ev.tipo)).flat(),
    );
    for (const tipo of ['evolucionar', 'moneda', 'estado', 'revision', 'ko', 'energiaDescartada', 'fin']) {
      expect(tipos.has(tipo as never), tipo).toBe(true);
    }
  });

  itLargo('con la política simple hay victorias de los dos jugadores según la semilla', () => {
    const resultados = Array.from({ length: 30 }, (_, s) => jugar(dueloConEfectos(s), politicaSimple).resultado);
    const ganadores = new Set(resultados.map((r) => (r?.tipo === 'victoria' ? r.ganador : 'empate')));
    expect(ganadores.has(0)).toBe(true);
    expect(ganadores.has(1)).toBe(true);
  });
});

describe('Partida completa con Entrenadores y Doble Incolora', () => {
  it('los mazos son legales y todas sus cartas están implementadas', () => {
    expect(validarMazo(MAZO_ENTRENADORES_FUEGO)).toEqual([]);
    expect(validarMazo(MAZO_ENTRENADORES_AGUA)).toEqual([]);
  });

  itLargo('es reproducible y juega Entrenadores, Energía especial y decisiones', () => {
    const a = jugar(dueloConEntrenadores(11), politicaSimple);
    expect(a).toEqual(jugar(dueloConEntrenadores(11), politicaSimple));

    const partidas = Array.from({ length: 30 }, (_, s) => jugar(dueloConEntrenadores(s), politicaSimple));
    const tipos = new Set(partidas.flatMap((p) => p.registro.map((ev) => ev.tipo)));
    for (const tipo of ['jugarCarta', 'eleccion', 'unirEnergiaEspecial', 'objetoTemporal', 'cambioActivo', 'moverCarta', 'fin']) {
      expect(tipos.has(tipo as never), tipo).toBe(true);
    }
    // Se juegan todas las cartas de Entrenador de los dos mazos en alguna partida.
    const jugadas = new Set(
      partidas.flatMap((p) => p.registro.flatMap((ev) => (ev.tipo === 'jugarCarta' ? [p.instancias[ev.carta]] : []))),
    );
    const entrenadores = [...MAZO_ENTRENADORES_FUEGO, ...MAZO_ENTRENADORES_AGUA].filter((c) => c.categoria !== 'Pokémon');
    const sinJugar = [...new Set(entrenadores.map((c) => c.id))].filter((id) => !jugadas.has(id));
    expect(sinJugar).toEqual([]);
  });
});

describe('Partida completa con Poderes Pokémon', () => {
  it('los mazos son legales y todas sus cartas están implementadas', () => {
    expect(validarMazo(MAZO_PODERES_AGUA)).toEqual([]);
    expect(validarMazo(MAZO_PODERES_PLANTA)).toEqual([]);
  });

  itLargo('es reproducible y usa los Poderes Pokémon y los ataques con mecánicas propias', () => {
    const a = jugar(dueloConPoderes(5), politicaSimple);
    expect(a).toEqual(jugar(dueloConPoderes(5), politicaSimple));

    const partidas = Array.from({ length: 40 }, (_, s) => jugar(dueloConPoderes(s), politicaSimple));
    const registro = partidas.flatMap((p) => p.registro);
    const poderes = new Set(registro.flatMap((ev) => (ev.tipo === 'poder' ? [ev.poder] : [])));
    expect([...poderes].sort()).toEqual(['Buzzap', 'Damage Swap', 'Energy Burn', 'Energy Trans', 'Rain Dance', 'Strikes Back']);
    const tipos = new Set(registro.map((ev) => ev.tipo));
    for (const tipo of ['contadorMovido', 'energiaExtra', 'energiaComo', 'energiaMovida', 'convertidoEnEnergia', 'ataqueCopiado']) {
      expect(tipos.has(tipo as never), tipo).toBe(true);
    }
  });
});
