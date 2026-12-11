// Efectos de Team Magma vs Team Aqua (ex4): los Pokémon y Entrenadores de los dos equipos que
// salen con los bloques actuales. Las cartas holo y no holo comparten id en esta serie.
//
// Pendientes (mecánicas nuevas, ver CLAUDE.md):
// - Estados al final del siguiente turno rival: Aqua Trance (ex4-16, ex4-57) y Slow-Acting Poison
//   (ex4-18, ex4-25, ex4-51); Team Aqua's Carvanha ex4-25 tiene además Dark Lift (Poké-Body de retirada).
// - Cambio antes del daño: Aqua Reverse (Team Aqua's Crawdaunt, ex4-2).
// - Descarte opcional antes del daño: Land Stream (Team Magma's Aggron, ex4-7).
// - No encajan con Pocket (usan Energía básica de la mano o del mazo): Hydro Reverse (ex4-6),
//   Magma Spurt (ex4-10), Auxiliary Light (ex4-28) y Self Charge (ex4-53).
// - Entrenadores: Team Aqua Belt y Team Magma Belt (Herramientas) y las Technical Machine 01.
// - Archie y Maxie (evolución jugada como Básico).
import type { Condicion, DefinicionAtaque, DefinicionPoder, Paso, RegistroCarta, Seleccion } from '../efectos';
import { elegirUno, estado, hay, moneda, monedaEstado, objeto, partidario, porCaras, remolino, siCara, siCruz } from './atajos';

const AQUA = 'Team Aqua';
const MAGMA = 'Team Magma';

// --- Atajos de esta serie ---

const anular: Paso = { tipo: 'anular' };
const si = (condicion: Condicion, entonces: Paso[], sino?: Paso[]): Paso => (sino ? { tipo: 'si', condicion, entonces, sino } : { tipo: 'si', condicion, entonces });
/** «If the Defending Pokémon has <equipo> in its name, the Defending Pokémon is now <estado>.» */
const estadoSiNombre = (nombre: string, equipo: string, e: Parameters<typeof estado>[0]): DefinicionAtaque => ({
  nombre,
  efectos: [si({ tipo: 'defensorConNombre', nombre: equipo }, [estado(e)])],
});
/** «If <condición>, this attack does N damage plus M more damage.» */
const masSi = (nombre: string, condicion: Condicion, cantidad: number): DefinicionAtaque => ({ nombre, dano: { tipo: 'masSi', condicion, cantidad } });
/** «Flip a coin. If tails, this attack does nothing.» */
const cruzAnula = (nombre: string): DefinicionAtaque => ({ nombre, efectos: [siCruz(anular)] });
/** «Flip a coin. If tails, discard an Energy card attached to <atacante>.» */
const cruzDescarta = (nombre: string): DefinicionAtaque => ({ nombre, efectos: [siCruz({ tipo: 'descartarEnergiaAtacante', cantidad: 1 })] });
/** «Your opponent switches the Defending Pokémon with 1 of his or her Benched Pokémon, if any.» */
const cambioRival = (nombre: string): DefinicionAtaque => ({ ...remolino, nombre });
const conContadores = (minimo: number): Condicion => ({ tipo: 'defensorConContadores', minimo });
const solo = (nombre: string, efectos: Paso[]): DefinicionAtaque => ({ nombre, efectos });

/** «Choose 1 of your opponent's Pokémon [Benched Pokémon]. This attack does N damage to that Pokémon.» */
const danoAlElegido = (nombre: string, cantidad: number, zona: 'todos' | 'banca', sinDebilidad = false): DefinicionAtaque =>
  solo(nombre, [
    elegirUno('objetivo', { de: 'pokemon', lado: 'rival', zona }, `Pokémon rival que recibe ${cantidad} de daño`),
    sinDebilidad ? { tipo: 'danoElegido', clave: 'objetivo', cantidad, sinDebilidad } : { tipo: 'danoElegido', clave: 'objetivo', cantidad },
  ]);

/** Todos los tipos de Energía de la época EX (Double Rainbow Energy). */
const TODOS_LOS_TIPOS = ['Planta', 'Fuego', 'Agua', 'Rayo', 'Psíquico', 'Lucha', 'Oscuro', 'Metálico'] as const;

/** Knock Over: «You may discard any Stadium card in play» (se elige si descartarlo, de 0 a 1). */
const KNOCK_OVER: DefinicionAtaque = solo('Knock Over', [
  { tipo: 'elegir', clave: 'estadio', seleccion: { de: 'estadio' }, minimo: 0, maximo: 1, motivo: 'Estadio que descartar (puedes no descartar ninguno)' },
  { tipo: 'descartarEstadio', clave: 'estadio' },
]);

/** Aqua Smash: +20 si el defensor tiene algún estado especial. */
const AQUA_SMASH = masSi('Aqua Smash', { tipo: 'defensorConEstado' }, 20);
/** Second Strike: +20 si el defensor ya tiene al menos 2 contadores. */
const SECOND_STRIKE = masSi('Second Strike', conContadores(2), 20);
/** Confuse Ray: «Flip a coin. If heads, the Defending Pokémon is now Confused.» */
const CONFUSE_RAY = monedaEstado('Confuse Ray', 'confundido');

/** Call for Family: un Básico del mazo, de ese tipo o del equipo, a la Banca (máximo 3 en Banca). */
const llamarFamilia = (tipo: 'Planta' | 'Incoloro', equipo: string): DefinicionAtaque =>
  solo('Call for Family', [
    {
      tipo: 'elegir',
      clave: 'basico',
      seleccion: { de: 'mazo', filtro: { basicoDeTipoONombre: { tipo, nombre: equipo } } },
      minimo: 1,
      maximo: 1,
      limitarBanca: true,
      motivo: `Pokémon Básico de tipo ${tipo} o del ${equipo} que poner en la Banca`,
    },
    { tipo: 'mover', clave: 'basico', a: 'banca', publica: true },
    { tipo: 'barajarMazo', lado: 'propio' },
  ]);

/** Night Attack y Psymist: 1 contador al Pokémon rival elegido. */
const contadorAlElegido = (clave: string): Paso[] => [
  elegirUno(clave, { de: 'pokemon', lado: 'rival', zona: 'todos' }, 'Pokémon rival que recibe 1 contador de daño'),
  { tipo: 'ponerContadores', objetivo: { clave }, cantidad: 1 },
];

/** Poké-Powers que mueven Energía entre Pokémon del equipo (Power Shift y Magma Switch). */
function moverEnergiaDelEquipo(nombre: string, equipo: string, soloBasica: boolean): DefinicionPoder {
  const origen: Seleccion = {
    de: 'pokemon',
    lado: 'propio',
    zona: 'todos',
    filtro: { nombreContiene: equipo, conEnergia: soloBasica ? 'basica' : 'cualquiera' },
  };
  const energia: Seleccion = soloBasica ? { de: 'energia', en: { clave: 'origen' }, soloBasica: true } : { de: 'energia', en: { clave: 'origen' } };
  return {
    nombre,
    tipo: 'activo',
    limite: 'unaVezPorTurno',
    requisitos: [hay(origen), { tipo: 'pokemonEnJuego', minimo: 2 }],
    efectos: [
      elegirUno('origen', origen, `Pokémon del ${equipo} del que mover Energía`),
      soloBasica
        ? { tipo: 'elegir', clave: 'energia', seleccion: energia, minimo: 1, maximo: 20, motivo: 'Energías básicas que mover' }
        : elegirUno('energia', energia, 'Energía que mover'),
      elegirUno('destino', { de: 'pokemon', lado: 'propio', zona: 'todos', excluir: { clave: 'origen' } }, 'Pokémon que recibe la Energía'),
      { tipo: 'moverEnergia', clave: 'energia', destino: { clave: 'destino' } },
    ],
  };
}

/** Schemer: descarta 1 Pokémon de la mano y roba 3 (4 si era del equipo). */
const schemer = (equipo: string) =>
  partidario(
    [
      elegirUno('pokemon', { de: 'mano', filtro: 'pokemon' }, 'Pokémon de la mano que descartar'),
      { tipo: 'mover', clave: 'pokemon', a: 'descarte', publica: true },
      si({ tipo: 'elegidoConNombre', clave: 'pokemon', nombre: equipo }, [{ tipo: 'robar', lado: 'propio', cantidad: 4 }], [{ tipo: 'robar', lado: 'propio', cantidad: 3 }]),
    ],
    [hay({ de: 'mano', filtro: 'pokemon' })],
  );

/** Ball: con cara, un Pokémon del equipo; con cruz, un Básico del equipo; se enseña y va a la mano. */
const ball = (equipo: string) => {
  const buscar = (basico: boolean): Paso[] => [
    elegirUno('buscada', { de: 'mazo', filtro: { pokemonConNombre: equipo, basico } }, `${basico ? 'Pokémon Básico' : 'Pokémon'} del ${equipo} que poner en la mano`),
    { tipo: 'mover', clave: 'buscada', a: 'mano', publica: true },
  ];
  return objeto([moneda(buscar(false), buscar(true)), { tipo: 'barajarMazo', lado: 'propio' }], [{ tipo: 'cartasEnMazo', minimo: 1 }]);
};

/** Conspirator (opción a): hasta 2 Básicos del equipo del mazo a la mano, sin la parte de Energía. */
const conspirator = (equipo: string) =>
  partidario(
    [
      {
        tipo: 'elegir',
        clave: 'basicos',
        seleccion: { de: 'mazo', filtro: { pokemonConNombre: equipo, basico: true } },
        minimo: 0,
        maximo: 2,
        motivo: `Pokémon Básicos del ${equipo} que poner en la mano`,
      },
      { tipo: 'mover', clave: 'basicos', a: 'mano', publica: true },
      { tipo: 'barajarMazo', lado: 'propio' },
    ],
    [{ tipo: 'cartasEnMazo', minimo: 1 }],
  );

/** Power Saver (regla de la run B): no puede atacar con menos de 3 Pokémon del equipo en juego. */
const powerSaver = (equipo: string): DefinicionPoder => ({ nombre: 'Power Saver', tipo: 'pasivo', efecto: { tipo: 'requiereEquipo', nombre: equipo, minimo: 3 } });

export const REGISTRO_EX4: Record<string, RegistroCarta> = {
  // --- Team Aqua ---
  // Team Aqua's Cacturne. Dark Bind: puedes descartar 1 Energía Oscura (de la Zona o carta) y entonces Paralizado.
  'ex4-1': {
    ataques: {
      0: solo('Dark Bind', [
        { tipo: 'elegir', clave: 'oscura', seleccion: { de: 'energia', en: 'atacante', tipo: 'Oscuro' }, minimo: 0, maximo: 1, motivo: 'Energía Oscura que descartar para paralizar (puedes no descartar)' },
        si({ tipo: 'elegido', clave: 'oscura' }, [{ tipo: 'descartarEnergias', clave: 'oscura' }, estado('paralizado')]),
      ]),
      1: solo('Poison Barb', [estado('envenenado')]),
    },
  },
  // Team Aqua's Kyogre: Power Saver; Aqua Trip (cara Confundido, cruz Dormido); Aqua Smash.
  'ex4-3': {
    poderes: { 0: powerSaver(AQUA) },
    ataques: { 0: solo('Aqua Trip', [moneda([estado('confundido')], [estado('dormido')])]), 1: AQUA_SMASH },
  },
  // Team Aqua's Manectric: Power Shift (Energías básicas de 1 Pokémon del Team Aqua a otro propio); Thunderspark.
  'ex4-4': {
    poderes: { 0: moverEnergiaDelEquipo('Power Shift', AQUA, true) },
    ataques: { 0: solo('Thunderspark', [{ tipo: 'danoBanca', banca: 'ambas', cantidad: 10, filtro: 'conEnergia' }]) },
  },
  // Team Aqua's Sharpedo: Rage; Aqua Slash (no puede atacar en tu siguiente turno).
  'ex4-5': {
    ataques: { 0: { nombre: 'Rage', dano: { tipo: 'masPorContadoresPropios' } }, 1: solo('Aqua Slash', [{ tipo: 'sinAtacarSiguienteTurno' }]) },
  },
  // Team Aqua's Crawdaunt (no ex): Poison Reaction; Double Claw (2 monedas, +20 por cara).
  'ex4-14': {
    ataques: {
      0: masSi('Poison Reaction', { tipo: 'defensorConEstado', estado: 'envenenado' }, 20),
      1: { nombre: 'Double Claw', dano: { tipo: 'masPorCaras', monedas: 2, porCara: 20 } },
    },
  },
  // Team Aqua's Mightyena: Bite es simple; Mystic Fang (Confundido si el defensor es Pokémon-ex).
  'ex4-15': { ataques: { 1: solo('Mystic Fang', [si({ tipo: 'defensorEx' }, [estado('confundido')])]) } },
  // Team Aqua's Seviper: Call for Family (Planta o Team Aqua); Thick Poison.
  'ex4-17': {
    ataques: { 0: llamarFamilia('Planta', AQUA), 1: solo('Thick Poison', [moneda([estado('confundido'), estado('envenenado')], [estado('envenenado')])]) },
  },
  // Team Aqua's Cacnea: Paralyzing Gaze; Pin Missile (4 monedas).
  'ex4-24': { ataques: { 0: monedaEstado('Paralyzing Gaze', 'paralizado'), 1: porCaras('Pin Missile', 4) } },
  // Team Aqua's Corphish: Double Pinchers; Dark Poison (descarta 1 Energía básica o no hace nada; Envenenado).
  'ex4-26': {
    ataques: {
      0: porCaras('Double Pinchers'),
      1: solo('Dark Poison', [
        si({ tipo: 'atacanteConEnergia', soloBasica: true }, [{ tipo: 'descartarEnergiaAtacante', cantidad: 1, soloBasica: true }, estado('envenenado')], [anular]),
      ]),
    },
  },
  // Team Aqua's Manectric (no ex): Aqua Beam (Confundido si es del Team Magma); Chaos Crush.
  'ex4-29': {
    ataques: {
      0: estadoSiNombre('Aqua Beam', MAGMA, 'confundido'),
      1: solo('Chaos Crush', [si({ tipo: 'defensorConEstado', estado: 'confundido' }, [{ tipo: 'descartarEnergiaDefensor', cantidad: 1 }])]),
    },
  },
  // Team Aqua's Mightyena: Aqua Call (hasta 3 Pokémon del Team Aqua del mazo a la mano); Wave Splash es simple.
  'ex4-30': {
    ataques: {
      0: solo('Aqua Call', [
        { tipo: 'elegir', clave: 'buscadas', seleccion: { de: 'mazo', filtro: { pokemonConNombre: AQUA } }, minimo: 0, maximo: 3, motivo: 'Pokémon del Team Aqua que poner en la mano' },
        { tipo: 'mover', clave: 'buscadas', a: 'mano', publica: true },
        { tipo: 'barajarMazo', lado: 'propio' },
      ]),
    },
  },
  // Team Aqua's Sealeo: Aurora Beam es simple; Knock Over.
  'ex4-31': { ataques: { 1: KNOCK_OVER } },
  // Team Aqua's Carvanha: Confuse Ray; Poison Fang.
  'ex4-47': { ataques: { 0: CONFUSE_RAY, 1: solo('Poison Fang', [estado('envenenado')]) } },
  // Team Aqua's Carvanha ex4-48: los dos ataques son simples (sin entrada).
  // Team Aqua's Chinchou: Confuse Ray; Wave Splash es simple.
  'ex4-49': { ataques: { 0: CONFUSE_RAY } },
  // Team Aqua's Corphish: Toxic Grip.
  'ex4-50': { ataques: { 0: solo('Toxic Grip', [estado('envenenado')]) } },
  // Team Aqua's Electrike: Scratch es simple; Thundershock.
  'ex4-52': { ataques: { 1: monedaEstado('Thundershock', 'paralizado') } },
  // Team Aqua's Poochyena: Double Scratch; Tail Slap es simple.
  'ex4-54': { ataques: { 0: porCaras('Double Scratch') } },
  // Team Aqua's Poochyena: Roar; Aqua Crush.
  'ex4-55': { ataques: { 0: cambioRival('Roar'), 1: solo('Aqua Crush', [siCara({ tipo: 'descartarEnergiaDefensor', cantidad: 1 })]) } },
  // Team Aqua's Spheal: Powder Snow.
  'ex4-56': { ataques: { 0: solo('Powder Snow', [estado('dormido')]) } },

  // --- Team Magma ---
  // Team Magma's Claydol: Magma Switch (1 Energía de un Pokémon del Team Magma a otro propio); Dark Hand.
  'ex4-8': {
    poderes: { 0: moverEnergiaDelEquipo('Magma Switch', MAGMA, false) },
    ataques: { 0: masSi('Dark Hand', { tipo: 'masCartasEnManoQueRival' }, 20) },
  },
  // Team Magma's Rhydon: Magma Jab (la Resistencia se ignora: sin efecto); Shoot Down.
  'ex4-11': { ataques: { 0: solo('Magma Jab', []), 1: estadoSiNombre('Shoot Down', AQUA, 'confundido') } },
  // Team Magma's Torkoal: Magma Burn (descarta la carta de arriba del mazo rival; con cruz, 1 Energía Fuego); Hot Air.
  'ex4-12': {
    ataques: {
      0: solo('Magma Burn', [
        { tipo: 'descartarTopeMazo', lado: 'rival', cantidad: 1 },
        siCruz({ tipo: 'descartarEnergiaAtacante', cantidad: 1, tipoEnergia: 'Fuego' }),
      ]),
      1: solo('Hot Air', [{ tipo: 'descartarEnergiaAtacante', cantidad: 1, tipoEnergia: 'Fuego' }, { tipo: 'cambiarActivoRival', eligeRival: true }]),
    },
  },
  // Team Magma's Camerupt: Overheat (convertido: 1 Energía de un tipo de tu Zona, sin salir de ella, y 2 contadores); Flame Ball.
  'ex4-19': {
    poderes: {
      0: {
        nombre: 'Overheat',
        tipo: 'activo',
        limite: 'unaVezPorTurno',
        efectos: [
          elegirUno('tipo', { de: 'tipoEnergia', deLaZona: true }, 'Tipo de Energía que unir a Team Magma’s Camerupt'),
          { tipo: 'unirEnergiaElegida', clave: 'tipo', destino: 'usuario' },
          { tipo: 'ponerContadores', objetivo: 'usuario', cantidad: 2 },
        ],
      },
    },
    ataques: {
      0: solo('Flame Ball', [
        { tipo: 'elegir', clave: 'fuego', seleccion: { de: 'energia', en: 'atacante', tipo: 'Fuego' }, minimo: 0, maximo: 1, motivo: 'Energía Fuego que mover a la Banca (puedes no moverla)' },
        si({ tipo: 'elegido', clave: 'fuego' }, [
          elegirUno('destino', { de: 'pokemon', lado: 'propio', zona: 'banca' }, 'Pokémon de la Banca que recibe la Energía Fuego'),
          { tipo: 'moverEnergia', clave: 'fuego', destino: { clave: 'destino' } },
        ]),
      ]),
    },
  },
  // Team Magma's Lairon: Body Slam; Tackle es simple.
  'ex4-20': { ataques: { 0: monedaEstado('Body Slam', 'paralizado') } },
  // Team Magma's Rhydon (no ex): Second Strike; Land Crush.
  'ex4-22': { ataques: { 0: SECOND_STRIKE, 1: cruzDescarta('Land Crush') } },
  // Team Magma's Zangoose: Call for Family (Incoloro o Team Magma); Team Play.
  'ex4-23': { ataques: { 0: llamarFamilia('Incoloro', MAGMA), 1: { nombre: 'Team Play', dano: { tipo: 'porPokemonConNombre', nombre: MAGMA } } } },
  // Team Magma's Baltoy: Psymist (por cada cara, 1 contador al Pokémon rival elegido); Pain Amplifier.
  'ex4-32': {
    ataques: {
      0: solo('Psymist', [siCara(...contadorAlElegido('psymist1')), siCara(...contadorAlElegido('psymist2'))]),
      1: solo('Pain Amplifier', [{ tipo: 'ponerContadoresATodos', lado: 'rival', filtro: 'conDano', cantidad: 1 }]),
    },
  },
  // Team Magma's Claydol (no ex): Clay Curse (2 contadores repartidos como quieras); Clay Pulse.
  'ex4-33': {
    ataques: {
      0: solo('Clay Curse', [...contadorAlElegido('curse1'), ...contadorAlElegido('curse2')]),
      1: solo('Clay Pulse', [{ tipo: 'danoBanca', banca: 'rival', cantidad: 10, filtro: 'conDano' }]),
    },
  },
  // Team Magma's Houndoom: Target Scorch (Quemado si es del Team Aqua); Damage Burn.
  'ex4-34': { ataques: { 0: estadoSiNombre('Target Scorch', AQUA, 'quemado'), 1: masSi('Damage Burn', conContadores(1), 20) } },
  // Team Magma's Houndour: Singe; Dark Shock.
  'ex4-35': { ataques: { 0: monedaEstado('Singe', 'quemado'), 1: monedaEstado('Dark Shock', 'paralizado') } },
  // Team Magma's Lairon: Gnaw es simple; Land Sonic (Confundido si ya tenía contadores).
  'ex4-36': { ataques: { 1: solo('Land Sonic', [si(conContadores(1), [estado('confundido')])]) } },
  // Team Magma's Mightyena: Call for Help (si es el Activo, 1 Pokémon del Team Magma del mazo a la mano); Lunge.
  'ex4-37': {
    poderes: {
      0: {
        nombre: 'Call for Help',
        tipo: 'activo',
        limite: 'unaVezPorTurno',
        requisitos: [{ tipo: 'usuarioActivo' }, { tipo: 'cartasEnMazo', minimo: 1 }],
        efectos: [
          elegirUno('buscada', { de: 'mazo', filtro: { pokemonConNombre: MAGMA } }, 'Pokémon del Team Magma que poner en la mano'),
          { tipo: 'mover', clave: 'buscada', a: 'mano', publica: true },
          { tipo: 'barajarMazo', lado: 'propio' },
        ],
      },
    },
    ataques: { 0: cruzAnula('Lunge') },
  },
  // Team Magma's Rhyhorn: Double Damage (10 al Defensor); Horn Rush.
  'ex4-38': { ataques: { 0: { nombre: 'Double Damage', dano: { tipo: 'cantidad', cantidad: 10 } }, 1: cruzAnula('Horn Rush') } },
  // Team Magma's Aron ex4-58: los dos ataques son simples (sin entrada).
  // Team Magma's Baltoy: Peck es simple; Double Spin.
  'ex4-60': { ataques: { 1: porCaras('Double Spin') } },
  // Team Magma's Baltoy: Night Attack (1 contador al Pokémon rival elegido); Spinning Attack es simple.
  'ex4-61': { ataques: { 0: solo('Night Attack', contadorAlElegido('objetivo')) } },
  // Team Magma's Houndour: Combustion es simple; Super Singe.
  'ex4-62': { ataques: { 1: solo('Super Singe', [estado('quemado')]) } },
  // Team Magma's Houndour: Kick Away; Steady Firebreathing es simple.
  'ex4-63': { ataques: { 0: cambioRival('Kick Away') } },
  // Team Magma's Numel: Collect (roba 1); Combustion es simple.
  'ex4-64': { ataques: { 0: solo('Collect', [{ tipo: 'robar', lado: 'propio', cantidad: 1 }]) } },
  // Team Magma's Poochyena: Snarl (cara: 10 de daño; cruz: Paralizado).
  'ex4-65': { ataques: { 0: { nombre: 'Snarl', dano: { tipo: 'cantidad', cantidad: 0 }, efectos: [moneda([{ tipo: 'sumarDano', cantidad: 10 }], [estado('paralizado')])] } } },
  // Team Magma's Poochyena: Darkness Call; Sharp Fang es simple.
  'ex4-66': { ataques: { 0: cambioRival('Darkness Call') } },
  // Team Magma's Rhyhorn: Double Stab; Second Strike.
  'ex4-67': { ataques: { 0: porCaras('Double Stab'), 1: SECOND_STRIKE } },
  // Team Magma's Rhyhorn ex4-68: Ram es simple; Knock Over.
  'ex4-68': { ataques: { 1: KNOCK_OVER } },

  // --- Entrenadores (en la época EX manda el subtipo impreso) ---
  'ex4-69': { entrenador: schemer(AQUA) },
  'ex4-70': { entrenador: schemer(MAGMA) },
  'ex4-75': { entrenador: ball(AQUA) },
  'ex4-77': { entrenador: conspirator(AQUA) },
  'ex4-80': { entrenador: ball(MAGMA) },
  'ex4-82': { entrenador: conspirator(MAGMA) },
  // Team Aqua Hideout: los Pokémon sin «Team Aqua» en el nombre pagan 1 Incolora más para retirarse.
  'ex4-78': { entrenador: { cuentaComoPartidario: false, efectos: [], estadio: { retiradaExtra: { cantidad: 1, salvoNombre: AQUA } } } },
  // Team Magma Hideout: al jugar desde la mano un Básico sin «Team Magma» en el nombre, su jugador le pone 1 contador.
  'ex4-83': {
    entrenador: { cuentaComoPartidario: false, efectos: [], estadio: { contadoresAlJugarBasico: { cantidad: 1, salvoNombre: MAGMA } } },
  },

  // --- Daño al Pokémon elegido (fase B3a) ---
  // Team Magma's Groudon: Power Saver; Linear Attack (20 al Pokémon rival elegido); Pulverize (+20 con 2 contadores o más).
  'ex4-9': {
    poderes: { 0: powerSaver(MAGMA) },
    ataques: { 0: danoAlElegido('Linear Attack', 20, 'todos'), 1: masSi('Pulverize', conContadores(2), 20) },
  },
  // Team Magma's Mightyena: Overrun (10 al defensor y 10 al Pokémon de la Banca elegido); Bite Off (+40 a un Pokémon-ex).
  'ex4-21': {
    ataques: { 0: danoAlElegido('Overrun', 10, 'banca'), 1: masSi('Bite Off', { tipo: 'defensorEx' }, 40) },
  },
  // Team Aqua's Electrike: Random Spark; Plasma (con cara, 1 Energía Rayo que no sale de la Zona: no hay Energía básica en el descarte).
  'ex4-27': {
    ataques: {
      0: danoAlElegido('Random Spark', 10, 'todos'),
      1: solo('Plasma', [siCara({ tipo: 'unirEnergiaExtra', destino: 'atacante', energia: 'Rayo' })]),
    },
  },
  // Team Magma's Aron: Dig Under (10 al Pokémon rival elegido, sin Debilidad).
  'ex4-59': { ataques: { 0: danoAlElegido('Dig Under', 10, 'todos', true) } },

  // --- Energías especiales comodín (fase B3a) ---
  // Aqua Energy: solo en Pokémon del Team Aqua; 2 unidades, cada una Agua u Oscuro; se descarta al final de tu turno.
  'ex4-86': {
    energiaEspecial: { aporta: ['Agua', 'Agua'], comodin: ['Agua', 'Oscuro'], soloEn: { nombreContiene: AQUA }, descartarFinTurno: true },
  },
  // Magma Energy: solo en Pokémon del Team Magma; 2 unidades, cada una Lucha u Oscuro; se descarta al final de tu turno.
  'ex4-87': {
    energiaEspecial: { aporta: ['Lucha', 'Lucha'], comodin: ['Lucha', 'Oscuro'], soloEn: { nombreContiene: MAGMA }, descartarFinTurno: true },
  },
  // Double Rainbow Energy: solo en Pokémon evolucionados que no son ex; 2 unidades de cualquier tipo; −10 al daño que hace; se descarta si deja de estar evolucionado.
  'ex4-88': {
    energiaEspecial: { aporta: ['Incoloro', 'Incoloro'], comodin: [...TODOS_LOS_TIPOS], soloEn: 'evolucionadoNoEx', menosDanoHecho: 10 },
  },
};
