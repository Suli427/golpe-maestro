// Partidas completas entre dos mazos fijos, jugadas solo con accionesLegales y aplicarAccion.
import { describe, expect, it } from 'vitest';
import type { Accion } from './acciones';
import { aplicarAccion, crearDuelo } from './duelo';
import { accionesLegales } from './legales';
import { validarMazo } from './mazo';
import { MAX_BANCA, MAX_MANO } from './reglas';
import { crearRng, enteroEntre } from './rng';
import { carta } from './pruebas/ayudas';
import type { EstadoDuelo } from './tipos';

// Básicos con solo ataques de daño fijo: 10 nombres × 2 copias por mazo.
// Machop y Voltorb aparecen en dos series: una copia de cada una cuenta como 2 del mismo nombre.
const doble = (ids: string[]) => ids.flatMap((id) => [carta(id), carta(id)]);
const MAZO_LUCHA_AGUA = [
  ...doble(['base1-7', 'base1-47', 'base1-41', 'base1-65', 'base2-53', 'base5-68', 'base1-61', 'base1-26', 'base1-67']),
  carta('base1-52'),
  carta('base5-59'),
]; // Hitmonchan, Diglett, Seel, Staryu, Goldeen, Squirtle, Rattata, Dratini, Voltorb, Machop
const MAZO_FUEGO_RAYO = [
  ...doble(['base1-28', 'base1-60', 'base1-61', 'base1-26', 'base5-70', 'base1-41', 'base1-65', 'base5-68', 'base2-53']),
  carta('base1-67'),
  carta('base5-69'),
]; // Growlithe, Ponyta, Rattata, Dratini, Zubat, Seel, Staryu, Squirtle, Goldeen, Voltorb

// Mazos de base1 con evoluciones y ataques con efectos (monedas, estados, daño variable...).
const MAZO_FUEGO_PLANTA = doble([
  'base1-46', 'base1-24', 'base1-68', 'base1-28', 'base1-23', 'base1-60', 'base1-36', 'base1-69', 'base1-33', 'base1-48',
]); // Charmander, Charmeleon, Vulpix, Growlithe, Arcanine, Ponyta, Magmar, Weedle, Kakuna, Doduo
const MAZO_AGUA_PSIQUICO = doble([
  'base1-63', 'base1-42', 'base1-65', 'base1-64', 'base1-41', 'base1-25', 'base1-35', 'base1-6', 'base1-43', 'base1-32',
]); // Squirtle, Wartortle, Staryu, Starmie, Seel, Dewgong, Magikarp, Gyarados, Abra, Kadabra

// Mazos de base1 con Entrenadores y Doble Incolora: entre los dos, todos los Entrenadores jugables.
const una = (ids: string[]) => ids.map((id) => carta(id));
const MAZO_ENTRENADORES_FUEGO = [
  ...doble(['base1-46', 'base1-24', 'base1-68']), // Charmander, Charmeleon, Vulpix
  ...una(['base1-28', 'base1-12']), // Growlithe, Ninetales (Lure)
  // Bill, Professor Oak, Potion, Super Potion, Switch, Gust of Wind, PlusPower, Defender,
  // Energy Removal, Scoop Up, Pokémon Center, Double Colorless Energy
  ...una(['base1-91', 'base1-88', 'base1-94', 'base1-90', 'base1-95', 'base1-93', 'base1-84', 'base1-80', 'base1-92', 'base1-78', 'base1-85', 'base1-96']),
];
const MAZO_ENTRENADORES_AGUA = [
  ...doble(['base1-59', 'base1-65']), // Poliwag, Staryu
  ...una(['base1-38', 'base1-13', 'base1-57']), // Poliwhirl (Amnesia), Poliwrath, Pidgey (Whirlwind)
  // Computer Search, Item Finder, Lass, Impostor Professor Oak, Maintenance, Pokédex, Revive,
  // Pokémon Flute, Full Heal, Super Energy Removal, Pokémon Breeder, Pokémon Trader, Devolution Spray
  ...una(['base1-71', 'base1-74', 'base1-75', 'base1-73', 'base1-83', 'base1-87', 'base1-89', 'base1-86', 'base1-82', 'base1-79', 'base1-76', 'base1-77', 'base1-72']),
];

function nuevoDuelo(semilla: number): EstadoDuelo {
  return crearDuelo({
    mazos: [MAZO_LUCHA_AGUA, MAZO_FUEGO_RAYO],
    tiposEnergia: [['Lucha', 'Agua'], ['Fuego', 'Rayo', 'Agua']],
    semilla,
  });
}

function dueloConEntrenadores(semilla: number): EstadoDuelo {
  return crearDuelo({
    mazos: [MAZO_ENTRENADORES_FUEGO, MAZO_ENTRENADORES_AGUA],
    tiposEnergia: [['Fuego'], ['Agua']],
    semilla,
  });
}

// Mazos con los 6 Poderes Pokémon y los ataques con mecánicas propias.
const MAZO_PODERES_AGUA = [
  ...doble(['base1-43', 'base1-63', 'base1-67', 'base1-5', 'base1-39', 'base1-50']), // Abra, Squirtle, Voltorb, Clefairy, Porygon, Gastly
  // Kadabra, Alakazam, Wartortle, Blastoise, Electrode, Farfetch'd, Pidgey, Pidgeotto
  ...una(['base1-32', 'base1-1', 'base1-42', 'base1-2', 'base1-21', 'base1-27', 'base1-57', 'base1-22']),
];
const MAZO_PODERES_PLANTA = [
  ...doble(['base1-44', 'base1-46', 'base1-52', 'base1-76', 'base1-91', 'base1-96']), // Bulbasaur, Charmander, Machop, Breeder, Bill, DCE
  // Ivysaur, Venusaur, Charmeleon, Charizard, Machoke, Machamp, Professor Oak, Switch
  ...una(['base1-30', 'base1-15', 'base1-24', 'base1-4', 'base1-34', 'base1-8', 'base1-88', 'base1-95']),
];

function dueloConPoderes(semilla: number): EstadoDuelo {
  return crearDuelo({
    mazos: [MAZO_PODERES_AGUA, MAZO_PODERES_PLANTA],
    tiposEnergia: [['Agua', 'Psíquico', 'Rayo'], ['Planta', 'Fuego', 'Lucha']],
    semilla,
  });
}

/** Poderes usados en el turno actual (los que se pueden repetir se limitan en las políticas de prueba). */
function poderesEsteTurno(estado: EstadoDuelo): number {
  let inicio = estado.registro.length - 1;
  while (inicio > 0 && estado.registro[inicio]?.tipo !== 'inicioTurno') inicio--;
  return estado.registro.slice(inicio).filter((ev) => ev.tipo === 'poder' && ev.jugador === estado.jugadorActual).length;
}

function dueloConEfectos(semilla: number): EstadoDuelo {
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
function politicaSimple(estado: EstadoDuelo, legales: Accion[]): Accion {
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
function jugar(estado: EstadoDuelo, elegir: (e: EstadoDuelo, legales: Accion[]) => Accion): EstadoDuelo {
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

function comprobarInvariantes(e: EstadoDuelo): void {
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

  it('una partida termina y es reproducible con la misma semilla', () => {
    const a = jugar(nuevoDuelo(2026), politicaSimple);
    const b = jugar(nuevoDuelo(2026), politicaSimple);
    expect(a.fase).toBe('terminado');
    expect(a.resultado).not.toBeNull();
    expect(a).toEqual(b);
    expect(jugar(nuevoDuelo(2027), politicaSimple).registro).not.toEqual(a.registro);
  });

  it('con la política simple hay victorias de los dos jugadores según la semilla', () => {
    const resultados = Array.from({ length: 30 }, (_, s) => jugar(nuevoDuelo(s), politicaSimple).resultado);
    const ganadores = new Set(resultados.map((r) => (r?.tipo === 'victoria' ? r.ganador : 'empate')));
    expect(ganadores.has(0)).toBe(true);
    expect(ganadores.has(1)).toBe(true);
  });

  it('jugando acciones legales al azar nunca hay errores y se cumplen las invariantes', () => {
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
  });
});

describe('Partida completa con evoluciones y efectos', () => {
  it('los mazos son legales y todas sus cartas están implementadas', () => {
    expect(validarMazo(MAZO_FUEGO_PLANTA)).toEqual([]);
    expect(validarMazo(MAZO_AGUA_PSIQUICO)).toEqual([]);
  });

  it('es reproducible con la misma semilla y usa evoluciones, monedas y estados', () => {
    const a = jugar(dueloConEfectos(7), politicaSimple);
    expect(a).toEqual(jugar(dueloConEfectos(7), politicaSimple));

    const tipos = new Set(
      Array.from({ length: 30 }, (_, s) => jugar(dueloConEfectos(s), politicaSimple).registro.map((ev) => ev.tipo)).flat(),
    );
    for (const tipo of ['evolucionar', 'moneda', 'estado', 'revision', 'ko', 'energiaDescartada', 'fin']) {
      expect(tipos.has(tipo as never), tipo).toBe(true);
    }
  });

  it('con la política simple hay victorias de los dos jugadores según la semilla', () => {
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

  it('es reproducible y juega Entrenadores, Energía especial y decisiones', () => {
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

  it('es reproducible y usa los Poderes Pokémon y los ataques con mecánicas propias', () => {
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
