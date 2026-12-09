// Efectos de Team Rocket (base5): los ataques, Poderes Pokémon y Entrenadores que se
// pueden hacer con los bloques actuales. Las cartas holo y no holo comparten entrada.
//
// Pendiente (necesita mecánicas nuevas, ver CLAUDE.md): Stare, Flitter, Fling,
// Petal Whirlwind, Mass Explosion, Energy Bomb, Drag Off, Flame Pillar, Mirror Shell, Rapid
// Evolution, Vanish, Dig Under, Coin Hurl; los Poderes Sinkhole, Sneak Attack, Final Beam,
// Hay Fever, Sticky Goo y Frenzy; los Entrenadores Rocket's Sneak Attack, Digger y Goop Gas
// Attack, y las Energías Rainbow, Full Heal y Potion Energy.
// Excluidas: Here Comes Team Rocket! (base5-15, base5-71: no hay Premios), Challenge!
// (base5-74) y Rattata (base5-66: Trickery cambia un Premio).
import type { DefinicionAtaque, DefinicionPoder, Paso, RegistroCarta, Seleccion } from '../efectos';
import {
  aguaExtra,
  BANCA_PROPIA,
  descartaEnergiaDefensor,
  descartaUna,
  elegirUno,
  estado,
  hay,
  moneda,
  monedaEstado,
  objeto,
  partidario,
  porCaras,
  siCara,
  siCruz,
  danoPropio,
} from './atajos';

/** "Flip a coin. If heads, this attack does X damage plus 20 more damage." */
const caraMasVeinte = (nombre: string): DefinicionAtaque => ({ nombre, efectos: [siCara({ tipo: 'sumarDano', cantidad: 20 })] });
/** "Flip a coin. If tails, this attack does nothing." */
const cruzAnula = (nombre: string): DefinicionAtaque => ({ nombre, efectos: [siCruz({ tipo: 'anular' })] });
const conEstado = (nombre: string, e: Parameters<typeof estado>[0]): DefinicionAtaque => ({ nombre, efectos: [estado(e)] });
/** Estado especial a otro Pokémon que no es el defensor. */
const estadoEn = (e: Parameters<typeof estado>[0], objetivo: 'atacante' | 'activoPropio' | 'activoRival'): Paso => ({
  tipo: 'estado',
  estado: e,
  objetivo,
});
/**
 * "Once during your turn (before your attack), you may flip a coin. If heads, the Defending
 * Pokémon is now <estado>; if tails, your Active Pokémon is now <estado>."
 */
const monedaEstadoPoder = (nombre: string, e: 'confundido' | 'dormido'): DefinicionPoder => ({
  nombre,
  tipo: 'activo',
  limite: 'unaVezPorTurno',
  efectos: [moneda([estadoEn(e, 'activoRival')], [estadoEn(e, 'activoPropio')])],
});

const OTRO_PROPIO_CON_FUEGO: Seleccion = {
  de: 'pokemon',
  lado: 'propio',
  zona: 'todos',
  filtro: { conEnergiaTipo: 'Fuego' },
  excluir: 'usuario',
};
const NOMBRES_MAGNEMITE = ['Magnemite', 'Magneton', 'Dark Magneton'];

// --- Entradas compartidas por las cartas holo (1-14) y no holo (18-31) ---

/** "Don't apply Weakness and Resistance for this attack." */
const sinDebilidad = (nombre: string): DefinicionAtaque => ({ nombre, sinDebilidad: true });

const DARK_ALAKAZAM: RegistroCarta = {
  ataques: {
    1: sinDebilidad('Mind Shock'),
    // Teleport Blast: después del daño, puede cambiarse por un Pokémon de su Banca.
    0: {
      nombre: 'Teleport Blast',
      efectos: [
        { tipo: 'elegir', clave: 'cambio', seleccion: BANCA_PROPIA, minimo: 0, maximo: 1, motivo: 'Pokémon de tu Banca por el que cambiar a Dark Alakazam (opcional)' },
        { tipo: 'cambiarActivo', clave: 'cambio' },
      ],
    },
  },
};
const DARK_ARBOK: RegistroCarta = {
  ataques: { 1: { nombre: 'Poison Vapor', efectos: [estado('envenenado'), { tipo: 'danoBanca', banca: 'rival', cantidad: 10 }] } },
};
const DARK_BLASTOISE: RegistroCarta = {
  ataques: {
    // Hydrocannon: +20 por cada Energía Agua que no paga el coste, hasta +40.
    0: { nombre: 'Hydrocannon', dano: { tipo: 'masPorEnergiaExtra', energia: 'Agua', maximo: 2, porUnidad: 20 } },
    1: { nombre: 'Rocket Tackle', efectos: [danoPropio(10), siCara({ tipo: 'proteger', proteccion: 'dano' })] },
  },
};
const DARK_CHARIZARD: RegistroCarta = {
  ataques: {
    // Continuous Fireball: una moneda por cada carta de Energía Fuego; 50 por cara y descarta
    // tantas Energías Fuego como caras.
    1: {
      nombre: 'Continuous Fireball',
      dano: { tipo: 'porCaras', monedas: { cartasDeEnergia: 'Fuego' } },
      efectos: [{ tipo: 'descartarEnergiaAtacante', cantidad: 'caras', tipoEnergia: 'Fuego' }],
    },
  },
};
const DARK_DRAGONITE: RegistroCarta = {
  ataques: { 0: cruzAnula('Giant Tail') },
  poderes: {
    // Summon Minions: al jugarlo desde la mano, hasta 2 Básicos del mazo a la Banca (máximo 3 en Banca).
    0: {
      nombre: 'Summon Minions',
      tipo: 'alJugar',
      efectos: [
        { tipo: 'elegir', clave: 'basicos', seleccion: { de: 'mazo', filtro: 'basico' }, minimo: 0, maximo: 2, limitarBanca: true, motivo: 'Pokémon Básicos que poner en la Banca' },
        { tipo: 'mover', clave: 'basicos', a: 'banca', publica: true },
        { tipo: 'barajarMazo', lado: 'propio' },
      ],
    },
  },
};
// Bench Manipulation: el rival lanza una moneda por cada Pokémon de su Banca; 20 por cruz, sin Debilidad.
const DARK_HYPNO: RegistroCarta = {
  ataques: { 1: { nombre: 'Bench Manipulation', dano: { tipo: 'porCaras', monedas: 'bancaRival', porCruces: true }, sinDebilidad: true } },
};
// Knock Down: la moneda la lanza el rival; con cruz, +20.
const DARK_DUGTRIO: RegistroCarta = { ataques: { 0: { nombre: 'Knock Down', efectos: [siCruz({ tipo: 'sumarDano', cantidad: 20 })] } } };
const DARK_GYARADOS: RegistroCarta = { ataques: { 0: monedaEstado('Ice Beam', 'paralizado') } };
const DARK_MAGNETON: RegistroCarta = {
  ataques: {
    0: sinDebilidad('Sonicboom'),
    // Magnetic Lines: mueve 1 Energía básica del defensor a un Pokémon de la Banca rival.
    1: {
      nombre: 'Magnetic Lines',
      efectos: [
        elegirUno('energia', { de: 'energia', en: 'defensor', soloBasica: true }, 'Energía básica del Pokémon Defensor que mover'),
        elegirUno('destino', { de: 'pokemon', lado: 'rival', zona: 'banca' }, 'Pokémon de la Banca rival que recibe la Energía'),
        { tipo: 'moverEnergia', clave: 'energia', destino: { clave: 'destino' } },
      ],
    },
  },
};
const DARK_SLOWBRO: RegistroCarta = {
  ataques: { 0: cruzAnula('Fickle Attack') },
  poderes: {
    // Reel In: al jugarlo desde la mano, hasta 3 Pokémon del descarte a la mano.
    0: {
      nombre: 'Reel In',
      tipo: 'alJugar',
      efectos: [
        { tipo: 'elegir', clave: 'cartas', seleccion: { de: 'descarte', lado: 'propio', filtro: 'pokemon' }, minimo: 0, maximo: 3, motivo: 'Pokémon del descarte que poner en la mano' },
        { tipo: 'mover', clave: 'cartas', a: 'mano', publica: true },
      ],
    },
  },
};
const DARK_WEEZING: RegistroCarta = {
  ataques: { 1: { nombre: 'Stun Gas', efectos: [moneda([estado('envenenado')], [estado('paralizado')])] } },
};

export const REGISTRO_BASE5: Record<string, RegistroCarta> = {
  'base5-1': DARK_ALAKAZAM,
  'base5-18': DARK_ALAKAZAM,
  'base5-2': DARK_ARBOK,
  'base5-19': DARK_ARBOK,
  'base5-3': DARK_BLASTOISE,
  'base5-20': DARK_BLASTOISE,
  'base5-4': DARK_CHARIZARD,
  'base5-21': DARK_CHARIZARD,
  'base5-5': DARK_DRAGONITE,
  'base5-22': DARK_DRAGONITE,
  'base5-6': DARK_DUGTRIO,
  'base5-23': DARK_DUGTRIO,
  'base5-9': DARK_HYPNO,
  'base5-26': DARK_HYPNO,
  'base5-8': DARK_GYARADOS,
  'base5-25': DARK_GYARADOS,
  'base5-11': DARK_MAGNETON,
  'base5-28': DARK_MAGNETON,
  'base5-12': DARK_SLOWBRO,
  'base5-29': DARK_SLOWBRO,
  'base5-14': DARK_WEEZING,
  'base5-31': DARK_WEEZING,

  // Dark Charmeleon. Fireball: con cara descarta 1 Energía Fuego; con cruz no hace nada.
  // (El coste de [Fuego ×3] ya asegura que lleva Energía Fuego.)
  'base5-32': {
    ataques: {
      1: {
        nombre: 'Fireball',
        efectos: [moneda([{ tipo: 'descartarEnergiaAtacante', cantidad: 1, tipoEnergia: 'Fuego' }], [{ tipo: 'anular' }])],
      },
    },
  },
  // Dark Dragonair
  'base5-33': {
    ataques: { 0: caraMasVeinte('Tail Strike') },
    poderes: {
      // Evolutionary Light: busca una carta de evolución en el mazo, la enseña y va a la mano.
      0: {
        nombre: 'Evolutionary Light',
        tipo: 'activo',
        limite: 'unaVezPorTurno',
        requisitos: [{ tipo: 'cartasEnMazo', minimo: 1 }],
        efectos: [
          { tipo: 'elegir', clave: 'buscada', seleccion: { de: 'mazo', filtro: 'evolucion' }, minimo: 0, maximo: 1, motivo: 'Carta de evolución que poner en la mano' },
          { tipo: 'mover', clave: 'buscada', a: 'mano', publica: true },
          { tipo: 'barajarMazo', lado: 'propio' },
        ],
      },
    },
  },
  // Dark Flareon
  'base5-35': {
    ataques: {
      0: { nombre: 'Rage', dano: { tipo: 'masPorContadoresPropios' } },
      // Playing with Fire: con cara, descarta 1 Energía Fuego y +20.
      1: {
        nombre: 'Playing with Fire',
        efectos: [siCara({ tipo: 'sumarDano', cantidad: 20 }, { tipo: 'descartarEnergiaAtacante', cantidad: 1, tipoEnergia: 'Fuego' })],
      },
    },
  },
  // Dark Gloom
  'base5-36': {
    ataques: { 0: conEstado('Poisonpowder', 'envenenado') },
    poderes: { 0: monedaEstadoPoder('Pollen Stench', 'confundido') },
  },
  // Dark Golduck. Third Eye: descarta 1 Energía para robar 3 cartas.
  // Dark Golduck. Third Eye: roba hasta 3 cartas (elige cuántas, de 0 a 3, sin pasar del mazo).
  'base5-37': {
    ataques: {
      0: {
        nombre: 'Third Eye',
        descartarEnergia: { cantidad: 1 },
        efectos: [
          { tipo: 'elegir', clave: 'cuantas', seleccion: { de: 'cantidad', hasta: 3, limite: 'mazo' }, minimo: 1, maximo: 1, motivo: 'Cuántas cartas robar' },
          { tipo: 'robar', lado: 'propio', cantidad: { clave: 'cuantas' } },
        ],
      },
    },
  },
  // Dark Jolteon
  'base5-38': {
    ataques: {
      0: { nombre: 'Lightning Flash', efectos: [{ tipo: 'monedaAlAtacarDefensor' }] },
      1: { nombre: 'Thunder Attack', efectos: [moneda([estado('paralizado')], [danoPropio(10)])] },
    },
  },
  // Dark Kadabra. Matter Exchange: descarta 1 carta de la mano para robar 1.
  'base5-39': {
    ataques: { 0: sinDebilidad('Mind Shock') },
    poderes: {
      0: {
        nombre: 'Matter Exchange',
        tipo: 'activo',
        limite: 'unaVezPorTurno',
        requisitos: [{ tipo: 'otrasCartasEnMano', cantidad: 1 }],
        efectos: [
          elegirUno('descarte', { de: 'mano' }, 'Carta que descartar para robar 1'),
          { tipo: 'mover', clave: 'descarte', a: 'descarte' },
          { tipo: 'robar', lado: 'propio', cantidad: 1 },
        ],
      },
    },
  },
  // Dark Machoke. Knock Back: el rival elige el Pokémon de su Banca que pasa a ser Activo.
  'base5-40': { ataques: { 1: { nombre: 'Knock Back', efectos: [{ tipo: 'cambiarActivoRival', eligeRival: true }] } } },
  // Dark Muk
  'base5-41': { ataques: { 0: conEstado('Sludge Punch', 'envenenado') } },
  // Dark Persian. Fascinate: con cara, el atacante elige el nuevo Activo rival.
  'base5-42': {
    ataques: {
      0: { nombre: 'Fascinate', requisito: 'rivalConBanca', efectos: [siCara({ tipo: 'cambiarActivoRival', eligeRival: false })] },
      1: monedaEstado('Poison Claws', 'envenenado'),
    },
  },
  // Dark Primeape. Frenzied Attack: queda Confundido después del daño.
  'base5-43': { ataques: { 0: { nombre: 'Frenzied Attack', efectos: [estadoEn('confundido', 'atacante')] } } },
  // Dark Vaporeon
  'base5-45': { ataques: { 1: descartaEnergiaDefensor('Whirlpool') } },
  // Dark Wartortle
  'base5-46': { ataques: { 0: porCaras('Doubleslap') } },
  // Porygon. Conversion 1 como el de base1.
  'base5-48': {
    ataques: { 0: { nombre: 'Conversion 1', efectos: [{ tipo: 'cambiarDebilidadDefensor' }] }, 1: monedaEstado('Psybeam', 'confundido') },
  },
  // Abra
  'base5-49': { ataques: { 1: monedaEstado('Psyshock', 'paralizado') } },
  // Charmander. Gather Fire: mueve 1 Energía Fuego de otro Pokémon propio a Charmander.
  'base5-50': {
    poderes: {
      0: {
        nombre: 'Gather Fire',
        tipo: 'activo',
        limite: 'unaVezPorTurno',
        requisitos: [hay(OTRO_PROPIO_CON_FUEGO)],
        efectos: [
          elegirUno('origen', OTRO_PROPIO_CON_FUEGO, 'Pokémon del que mover 1 Energía Fuego'),
          elegirUno('energia', { de: 'energia', en: { clave: 'origen' }, tipo: 'Fuego' }, 'Energía Fuego que mover'),
          { tipo: 'moverEnergia', clave: 'energia', destino: 'usuario' },
        ],
      },
    },
  },
  // Dark Raticate
  'base5-51': { ataques: { 1: cruzAnula('Hyper Fang') } },
  // Dratini
  'base5-53': { ataques: { 0: monedaEstado('Wrap', 'paralizado') } },
  // Drowzee
  'base5-54': {
    ataques: { 0: conEstado('Nightmare', 'dormido') },
    poderes: { 0: monedaEstadoPoder('Long-Distance Hypnosis', 'dormido') },
  },
  // Eevee
  'base5-55': { ataques: { 1: { nombre: 'Sand-attack', efectos: [{ tipo: 'monedaAlAtacarDefensor' }] } } },
  // Ekans
  'base5-56': { ataques: { 1: monedaEstado('Poison Sting', 'envenenado') } },
  // Grimer
  'base5-57': {
    ataques: {
      0: conEstado('Poison Gas', 'dormido'),
      1: { nombre: 'Sticky Hands', efectos: [siCara({ tipo: 'sumarDano', cantidad: 20 }, estado('paralizado'))] },
    },
  },
  // Koffing
  'base5-58': { ataques: { 1: monedaEstado('Poison Gas', 'envenenado') } },
  // Magnemite. Magnetism: +10 por cada Magnemite, Magneton y Dark Magneton de tu Banca.
  'base5-60': { ataques: { 1: { nombre: 'Magnetism', dano: { tipo: 'masPorNombresEnBanca', nombres: NOMBRES_MAGNEMITE } } } },
  // Mankey
  'base5-61': {
    ataques: { 0: { nombre: 'Mischief', efectos: [{ tipo: 'barajarMazo', lado: 'rival' }] }, 1: caraMasVeinte('Anger') },
  },
  // Oddish
  'base5-63': { ataques: { 0: conEstado('Sleep Powder', 'dormido'), 1: conEstado('Poisonpowder', 'envenenado') } },
  // Ponyta
  'base5-64': { ataques: { 0: descartaUna('Ember', 'Fuego') } },
  // Psyduck
  'base5-65': { ataques: { 0: { nombre: 'Dizziness', efectos: [{ tipo: 'robar', lado: 'propio', cantidad: 1 }] }, 1: aguaExtra('Water Gun') } },
  // Slowpoke. Afternoon Nap: «busca una Energía Psíquica en tu mazo» → une 1 Energía Psíquica
  // que no sale de la Zona (reglamento de conversión).
  'base5-67': { ataques: { 0: { nombre: 'Afternoon Nap', efectos: [{ tipo: 'unirEnergiaExtra', destino: 'atacante', energia: 'Psíquico' }] } } },
  // Dark Raichu. Surprise Thunder: con cara, otra moneda: 20 (cara) o 10 (cruz) a cada Pokémon de la Banca rival.
  'base5-83': {
    ataques: {
      0: {
        nombre: 'Surprise Thunder',
        efectos: [siCara(moneda([{ tipo: 'danoBanca', banca: 'rival', cantidad: 20 }], [{ tipo: 'danoBanca', banca: 'rival', cantidad: 10 }]))],
      },
    },
  },

  // --- Entrenadores ---
  // cuentaComoPartidario según la ilustración: The Boss's Way (Giovanni) e Imposter Oak's
  // Revenge (el impostor) muestran a una persona; Nightly Garbage Run y Sleep! no.

  // The Boss's Way: busca una carta de evolución «Dark», la enseña y va a la mano.
  'base5-73': {
    entrenador: partidario(
      [
        elegirUno('buscada', { de: 'mazo', filtro: 'evolucionOscura' }, 'Carta de evolución Dark que poner en la mano'),
        { tipo: 'mover', clave: 'buscada', a: 'mano', publica: true },
        { tipo: 'barajarMazo', lado: 'propio' },
      ],
      [{ tipo: 'cartasEnMazo', minimo: 1 }],
    ),
  },
  // Imposter Oak's Revenge (tal como está impresa): descarta 1 carta; el rival baraja su mano en el mazo y roba 4.
  'base5-76': {
    entrenador: partidario(
      [
        elegirUno('descarte', { de: 'mano' }, 'Carta que descartar'),
        { tipo: 'mover', clave: 'descarte', a: 'descarte' },
        { tipo: 'barajarManoEnMazo', lado: 'rival' },
        { tipo: 'robar', lado: 'rival', cantidad: 4 },
      ],
      [{ tipo: 'otrasCartasEnMano', cantidad: 1 }],
    ),
  },
  // Nightly Garbage Run: hasta 3 Pokémon del descarte vuelven al mazo (la Energía básica
  // nunca está en el descarte: la genera la Zona).
  'base5-77': {
    entrenador: objeto(
      [
        { tipo: 'elegir', clave: 'cartas', seleccion: { de: 'descarte', lado: 'propio', filtro: 'pokemon' }, minimo: 0, maximo: 3, motivo: 'Pokémon del descarte que barajar en el mazo' },
        { tipo: 'mover', clave: 'cartas', a: 'mazo', publica: true },
        { tipo: 'barajarMazo', lado: 'propio' },
      ],
      [hay({ de: 'descarte', lado: 'propio', filtro: 'pokemon' })],
    ),
  },
  // Sleep!: con cara, el Pokémon Activo rival queda Dormido.
  'base5-79': { entrenador: objeto([siCara(estadoEn('dormido', 'activoRival'))]) },
};
