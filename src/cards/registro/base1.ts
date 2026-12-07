// Efectos de Edición Básica (base1): ataques, Poderes Pokémon, Entrenadores y Energía
// especial. Los ataques sin texto y con daño fijo no necesitan entrada. Están los 114 ataques
// y los 6 Poderes Pokémon (Rain Dance y Buzzap convertidos, ver CLAUDE.md).
// Entrenadores excluidos: Clefairy Doll (base1-70, con Mysterious Fossil en la fase de Fósil)
// y Energy Retrieval (base1-81, sin Energía básica en el descarte).

import type { DefinicionAtaque, DefinicionEntrenador, EstadoEspecial, Paso, RegistroCarta, Seleccion } from '../efectos';

// --- Atajos para escribir las entradas ---

const moneda = (cara: Paso[] = [], cruz: Paso[] = []): Paso => ({ tipo: 'moneda', cara, cruz });
const estado = (e: EstadoEspecial, danoVeneno?: number): Paso =>
  danoVeneno === undefined ? { tipo: 'estado', estado: e } : { tipo: 'estado', estado: e, danoVeneno };
const siCara = (...pasos: Paso[]): Paso => moneda(pasos, []);
const siCruz = (...pasos: Paso[]): Paso => moneda([], pasos);
const danoPropio = (cantidad: number): Paso => ({ tipo: 'danoPropio', cantidad });

/** "Flip a coin. If heads, the Defending Pokémon is now <estado>." */
const monedaEstado = (nombre: string, e: EstadoEspecial): DefinicionAtaque => ({ nombre, efectos: [siCara(estado(e))] });
/** "Flip N coins. This attack does X damage times the number of heads." */
const porCaras = (nombre: string, monedas = 2): DefinicionAtaque => ({ nombre, dano: { tipo: 'porCaras', monedas } });
/** "Flip a coin. If tails, <atacante> does N damage to itself." */
const cruzDanoPropio = (nombre: string, cantidad: number): DefinicionAtaque => ({
  nombre,
  efectos: [siCruz(danoPropio(cantidad))],
});
/** "Flip a coin. If heads, +10 damage; if tails, <atacante> does 10 damage to itself." */
const caraMasDiezCruzDiez = (nombre: string): DefinicionAtaque => ({
  nombre,
  efectos: [moneda([{ tipo: 'sumarDano', cantidad: 10 }], [danoPropio(10)])],
});
/** "Discard 1 <tipo> Energy card attached to <atacante> in order to use this attack." */
const descartaUna = (nombre: string, tipo: 'Fuego' | 'Psíquico' | 'Agua'): DefinicionAtaque => ({
  nombre,
  descartarEnergia: { cantidad: 1, tipo },
});
/** "Flip a coin. If heads, prevent all damage done to <atacante> during your opponent's next turn." */
const monedaProtegeDano = (nombre: string): DefinicionAtaque => ({
  nombre,
  efectos: [siCara({ tipo: 'proteger', proteccion: 'dano' })],
});
/** "+10 damage for each Water Energy attached but not used to pay for this attack's cost (max. 2)." */
const aguaExtra = (nombre: string): DefinicionAtaque => ({
  nombre,
  dano: { tipo: 'masPorEnergiaExtra', energia: 'Agua', maximo: 2 },
});
/** "Discard 1 <tipo> Energy card attached in order to use this attack. Remove all damage counters." */
const recuperar = (tipo: 'Psíquico' | 'Agua'): DefinicionAtaque => ({
  nombre: 'Recover',
  descartarEnergia: { cantidad: 1, tipo },
  efectos: [{ tipo: 'curarPropio', cantidad: 'todo' }],
});
const descartaEnergiaDefensor = (nombre: string): DefinicionAtaque => ({
  nombre,
  efectos: [{ tipo: 'descartarEnergiaDefensor', cantidad: 1 }],
});
/** Whirlwind: el rival elige un Pokémon de su Banca y lo cambia por el Defensor (después del daño). */
const remolino: DefinicionAtaque = {
  nombre: 'Whirlwind',
  efectos: [{ tipo: 'cambiarActivoRival', eligeRival: true }],
};

// --- Atajos para los Entrenadores ---

/** Elegir exactamente una opción. */
const elegirUno = (clave: string, seleccion: Seleccion, motivo: string): Paso => ({
  tipo: 'elegir',
  clave,
  seleccion,
  minimo: 1,
  maximo: 1,
  motivo,
});
const hay = (seleccion: Seleccion) => ({ tipo: 'hayOpciones' as const, seleccion });
const partidario = (efectos: Paso[], requisitos?: DefinicionEntrenador['requisitos']): DefinicionEntrenador =>
  requisitos ? { cuentaComoPartidario: true, requisitos, efectos } : { cuentaComoPartidario: true, efectos };
const objeto = (efectos: Paso[], requisitos?: DefinicionEntrenador['requisitos']): DefinicionEntrenador =>
  requisitos ? { cuentaComoPartidario: false, requisitos, efectos } : { cuentaComoPartidario: false, efectos };

const PUEDE_CEDER_DANO: Seleccion = { de: 'pokemon', lado: 'propio', zona: 'todos', filtro: 'puedeCederDano' };
const CON_PLANTA: Seleccion = { de: 'pokemon', lado: 'propio', zona: 'todos', filtro: { conEnergiaTipo: 'Planta' } };
const POKEMON_AGUA: Seleccion = { de: 'pokemon', lado: 'propio', zona: 'todos', filtro: { deTipo: 'Agua' } };
const BANCA_RIVAL: Seleccion = { de: 'pokemon', lado: 'rival', zona: 'banca' };
const BANCA_PROPIA: Seleccion = { de: 'pokemon', lado: 'propio', zona: 'banca' };
const RIVAL_CON_ENERGIA: Seleccion = { de: 'pokemon', lado: 'rival', zona: 'todos', filtro: 'conEnergia' };
const PROPIO_CON_ENERGIA: Seleccion = { de: 'pokemon', lado: 'propio', zona: 'todos', filtro: 'conEnergia' };

export const REGISTRO_BASE1: Record<string, RegistroCarta> = {
  // Alakazam
  'base1-1': {
    ataques: { 0: monedaEstado('Confuse Ray', 'confundido') },
    poderes: {
      // Damage Swap: mueve 1 contador de un Pokémon propio a otro sin dejarlo fuera de combate.
      0: {
        nombre: 'Damage Swap',
        tipo: 'activo',
        requisitos: [hay(PUEDE_CEDER_DANO)],
        efectos: [
          elegirUno('origen', PUEDE_CEDER_DANO, 'Pokémon del que quitar 1 contador de daño'),
          elegirUno(
            'destino',
            { de: 'pokemon', lado: 'propio', zona: 'todos', filtro: 'aguantaContador', excluir: { clave: 'origen' } },
            'Pokémon al que poner el contador de daño',
          ),
          { tipo: 'moverDano', origen: 'origen', destino: 'destino' },
        ],
      },
    },
  },
  // Blastoise
  'base1-2': {
    ataques: { 0: aguaExtra('Hydro Pump') },
    poderes: {
      // Rain Dance (convertido): una vez por turno y por jugador, une 1 Energía Agua que no sale de la Zona.
      0: {
        nombre: 'Rain Dance',
        tipo: 'activo',
        limite: 'unaVezPorTurnoJugador',
        requisitos: [hay(POKEMON_AGUA)],
        efectos: [
          elegirUno('destino', POKEMON_AGUA, 'Pokémon de Agua al que unir la Energía'),
          { tipo: 'unirEnergiaExtra', clave: 'destino', energia: 'Agua' },
        ],
      },
    },
  },
  // Chansey
  'base1-3': {
    ataques: {
      0: monedaProtegeDano('Scrunch'),
      1: { nombre: 'Double-edge', efectos: [danoPropio(80)] },
    },
  },
  // Charizard
  'base1-4': {
    ataques: { 0: { nombre: 'Fire Spin', descartarEnergia: { cantidad: 2 } } },
    poderes: {
      // Energy Burn: sus Energías cuentan como Fuego hasta el final del turno (repetirlo no cambia nada).
      0: { nombre: 'Energy Burn', tipo: 'activo', limite: 'unaVezPorTurno', efectos: [{ tipo: 'energiaComoTipo', energia: 'Fuego' }] },
    },
  },
  // Clefairy
  'base1-5': {
    ataques: {
      0: monedaEstado('Sing', 'dormido'),
      // Copia un ataque del defensor sin coste ni requisitos; Clefairy sigue siendo Incoloro.
      1: { nombre: 'Metronome', efectos: [{ tipo: 'copiarAtaque' }] },
    },
  },
  // Machamp
  'base1-8': { poderes: { 0: { nombre: 'Strikes Back', tipo: 'pasivo', efecto: { tipo: 'contraataque', cantidad: 10 } } } },
  // Gyarados
  'base1-6': { ataques: { 1: monedaEstado('Bubblebeam', 'paralizado') } },
  // Magneton
  'base1-9': {
    ataques: {
      0: monedaEstado('Thunder Wave', 'paralizado'),
      1: {
        nombre: 'Selfdestruct',
        efectos: [{ tipo: 'danoBanca', banca: 'ambas', cantidad: 20 }, danoPropio(80)],
      },
    },
  },
  // Mewtwo
  'base1-10': {
    ataques: {
      0: { nombre: 'Psychic', dano: { tipo: 'masPorEnergiaDefensor' } },
      1: { nombre: 'Barrier', descartarEnergia: { cantidad: 1, tipo: 'Psíquico' }, efectos: [{ tipo: 'proteger', proteccion: 'todo' }] },
    },
  },
  // Nidoking
  'base1-11': {
    ataques: {
      0: caraMasDiezCruzDiez('Thrash'),
      1: { nombre: 'Toxic', efectos: [estado('envenenado', 20)] },
    },
  },
  // Ninetales
  'base1-12': {
    ataques: {
      0: { nombre: 'Lure', efectos: [{ tipo: 'cambiarActivoRival', eligeRival: false }] },
      1: descartaUna('Fire Blast', 'Fuego'),
    },
  },
  // Poliwrath
  'base1-13': { ataques: { 0: aguaExtra('Water Gun'), 1: descartaEnergiaDefensor('Whirlpool') } },
  // Raichu
  'base1-14': {
    ataques: {
      0: { nombre: 'Agility', efectos: [siCara({ tipo: 'proteger', proteccion: 'todo' })] },
      1: cruzDanoPropio('Thunder', 30),
    },
  },
  // Zapdos
  'base1-16': {
    ataques: { 0: cruzDanoPropio('Thunder', 30), 1: { nombre: 'Thunderbolt', descartarEnergia: { cantidad: 'todas' } } },
  },
  // Venusaur
  'base1-15': {
    poderes: {
      // Energy Trans: pasa 1 Energía Planta de un Pokémon propio a otro.
      0: {
        nombre: 'Energy Trans',
        tipo: 'activo',
        requisitos: [hay(CON_PLANTA), { tipo: 'pokemonEnJuego', minimo: 2 }],
        efectos: [
          elegirUno('origen', CON_PLANTA, 'Pokémon del que mover 1 Energía Planta'),
          elegirUno('energia', { de: 'energia', en: { clave: 'origen' }, tipo: 'Planta' }, 'Energía Planta que mover'),
          elegirUno('destino', { de: 'pokemon', lado: 'propio', zona: 'todos', excluir: { clave: 'origen' } }, 'Pokémon que recibe la Energía'),
          { tipo: 'moverEnergia', clave: 'energia', destino: 'destino' },
        ],
      },
    },
  },
  // Beedrill
  'base1-17': { ataques: { 0: porCaras('Twineedle'), 1: monedaEstado('Poison Sting', 'envenenado') } },
  // Dragonair
  'base1-18': { ataques: { 0: porCaras('Slam'), 1: descartaEnergiaDefensor('Hyper Beam') } },
  // Dugtrio
  'base1-19': { ataques: { 1: { nombre: 'Earthquake', efectos: [{ tipo: 'danoBanca', banca: 'propia', cantidad: 10 }] } } },
  // Electabuzz
  'base1-20': { ataques: { 0: monedaEstado('Thundershock', 'paralizado'), 1: caraMasDiezCruzDiez('Thunderpunch') } },
  // Electrode
  'base1-21': {
    ataques: { 0: cruzDanoPropio('Electric Shock', 10) },
    poderes: {
      // Buzzap (convertido): queda fuera de combate (punto para el rival) y pasa a ser una
      // Energía especial de 2 unidades del tipo elegido, unida a otro Pokémon propio.
      0: {
        nombre: 'Buzzap',
        tipo: 'activo',
        requisitos: [{ tipo: 'pokemonEnJuego', minimo: 2 }],
        efectos: [
          elegirUno('tipo', { de: 'tipoEnergia' }, 'Tipo de Energía que aportará Electrode'),
          elegirUno('destino', { de: 'pokemon', lado: 'propio', zona: 'todos', excluir: 'usuario' }, 'Pokémon al que unir Electrode'),
          { tipo: 'convertirEnEnergia', claveTipo: 'tipo', claveDestino: 'destino' },
        ],
      },
    },
  },
  // Pidgeotto
  'base1-22': { ataques: { 0: remolino, 1: { nombre: 'Mirror Move', efectos: [{ tipo: 'espejo' }] } } },
  // Arcanine
  'base1-23': { ataques: { 0: descartaUna('Flamethrower', 'Fuego'), 1: { nombre: 'Take Down', efectos: [danoPropio(30)] } } },
  // Charmeleon
  'base1-24': { ataques: { 1: descartaUna('Flamethrower', 'Fuego') } },
  // Dewgong
  'base1-25': { ataques: { 1: monedaEstado('Ice Beam', 'paralizado') } },
  // Farfetch'd: Leek Slap, una vez mientras siga en juego
  'base1-27': { ataques: { 0: { nombre: 'Leek Slap', unaVezEnJuego: true, efectos: [siCruz({ tipo: 'anular' })] } } },
  // Haunter
  'base1-29': {
    ataques: {
      0: { nombre: 'Hypnosis', efectos: [estado('dormido')] },
      1: { nombre: 'Dream Eater', requisito: 'defensorDormido' },
    },
  },
  // Ivysaur
  'base1-30': { ataques: { 1: { nombre: 'Poisonpowder', efectos: [estado('envenenado')] } } },
  // Jynx
  'base1-31': {
    ataques: { 0: porCaras('Doubleslap'), 1: { nombre: 'Meditate', dano: { tipo: 'masPorContadoresDefensor' } } },
  },
  // Kadabra
  'base1-32': { ataques: { 0: recuperar('Psíquico') } },
  // Kakuna
  'base1-33': { ataques: { 0: monedaProtegeDano('Stiffen'), 1: monedaEstado('Poisonpowder', 'envenenado') } },
  // Machoke
  'base1-34': {
    ataques: {
      0: { nombre: 'Karate Chop', dano: { tipo: 'menosPorContadoresPropios' } },
      1: { nombre: 'Submission', efectos: [danoPropio(20)] },
    },
  },
  // Magikarp
  'base1-35': { ataques: { 1: { nombre: 'Flail', dano: { tipo: 'porContadoresPropios' } } } },
  // Magmar
  'base1-36': { ataques: { 1: descartaUna('Flamethrower', 'Fuego') } },
  // Nidorino
  'base1-37': { ataques: { 0: porCaras('Double Kick') } },
  // Poliwhirl
  'base1-38': {
    ataques: { 0: { nombre: 'Amnesia', efectos: [{ tipo: 'bloquearAtaqueDefensor' }] }, 1: porCaras('Doubleslap') },
  },
  // Porygon. Conversion 2 no hace nada: la Resistencia se ignora.
  'base1-39': {
    ataques: { 0: { nombre: 'Conversion 1', efectos: [{ tipo: 'cambiarDebilidadDefensor' }] }, 1: { nombre: 'Conversion 2' } },
  },
  // Raticate
  'base1-40': { ataques: { 1: { nombre: 'Super Fang', dano: { tipo: 'mitadPSRestantesDefensor' } } } },
  // Wartortle
  'base1-42': { ataques: { 0: monedaProtegeDano('Withdraw') } },
  // Abra
  'base1-43': { ataques: { 0: monedaEstado('Psyshock', 'paralizado') } },
  // Bulbasaur
  'base1-44': {
    ataques: { 0: { nombre: 'Leech Seed', efectos: [{ tipo: 'curarPropio', cantidad: 10, siHizoDano: true }] } },
  },
  // Caterpie
  'base1-45': { ataques: { 0: monedaEstado('String Shot', 'paralizado') } },
  // Charmander
  'base1-46': { ataques: { 1: descartaUna('Ember', 'Fuego') } },
  // Doduo
  'base1-48': { ataques: { 0: porCaras('Fury Attack') } },
  // Drowzee
  'base1-49': { ataques: { 1: monedaEstado('Confuse Ray', 'confundido') } },
  // Gastly
  'base1-50': {
    ataques: {
      0: monedaEstado('Sleeping Gas', 'dormido'),
      1: { nombre: 'Destiny Bond', descartarEnergia: { cantidad: 1, tipo: 'Psíquico' }, efectos: [{ tipo: 'destinoCompartido' }] },
    },
  },
  // Koffing
  'base1-51': { ataques: { 0: { nombre: 'Foul Gas', efectos: [moneda([estado('envenenado')], [estado('confundido')])] } } },
  // Magnemite
  'base1-53': {
    ataques: {
      0: monedaEstado('Thunder Wave', 'paralizado'),
      1: {
        nombre: 'Selfdestruct',
        efectos: [{ tipo: 'danoBanca', banca: 'ambas', cantidad: 10 }, danoPropio(40)],
      },
    },
  },
  // Metapod
  'base1-54': { ataques: { 0: monedaProtegeDano('Stiffen'), 1: monedaEstado('Stun Spore', 'paralizado') } },
  // Nidoran ♂
  'base1-55': { ataques: { 0: { nombre: 'Horn Hazard', efectos: [siCruz({ tipo: 'anular' })] } } },
  // Onix
  'base1-56': { ataques: { 1: { nombre: 'Harden', efectos: [{ tipo: 'proteger', proteccion: 'danoHasta30' }] } } },
  // Pidgey
  'base1-57': { ataques: { 0: remolino } },
  // Pikachu
  'base1-58': { ataques: { 1: cruzDanoPropio('Thunder Jolt', 10) } },
  // Poliwag
  'base1-59': { ataques: { 0: aguaExtra('Water Gun') } },
  // Sandshrew
  'base1-62': { ataques: { 0: { nombre: 'Sand-attack', efectos: [{ tipo: 'monedaAlAtacarDefensor' }] } } },
  // Squirtle
  'base1-63': { ataques: { 0: monedaEstado('Bubble', 'paralizado'), 1: monedaProtegeDano('Withdraw') } },
  // Starmie
  'base1-64': { ataques: { 0: recuperar('Agua'), 1: monedaEstado('Star Freeze', 'paralizado') } },
  // Tangela
  'base1-66': {
    ataques: { 0: monedaEstado('Bind', 'paralizado'), 1: { nombre: 'Poisonpowder', efectos: [estado('envenenado')] } },
  },
  // Vulpix
  'base1-68': { ataques: { 0: monedaEstado('Confuse Ray', 'confundido') } },
  // Weedle
  'base1-69': { ataques: { 0: monedaEstado('Poison Sting', 'envenenado') } },

  // --- Entrenadores ---
  // cuentaComoPartidario es explícito en cada carta (regla en CLAUDE.md): Partidario si la
  // carta muestra a una persona, más las excepciones Gust of Wind, Energy Removal y
  // Super Energy Removal.

  // Computer Search: descarta 2 cartas de la mano, busca 1 carta en el mazo.
  'base1-71': {
    entrenador: objeto(
      [
        { tipo: 'elegir', clave: 'descartes', seleccion: { de: 'mano' }, minimo: 2, maximo: 2, motivo: 'Cartas que descartar' },
        { tipo: 'mover', clave: 'descartes', a: 'descarte' },
        elegirUno('buscada', { de: 'mazo' }, 'Carta del mazo que poner en la mano'),
        { tipo: 'mover', clave: 'buscada', a: 'mano' },
        { tipo: 'barajarMazo', lado: 'propio' },
      ],
      [
        { tipo: 'otrasCartasEnMano', cantidad: 2 },
        { tipo: 'cartasEnMazo', minimo: 1 },
      ],
    ),
  },
  // Devolution Spray: descarta las fases de evolución elegidas de un Pokémon propio.
  'base1-72': {
    entrenador: objeto(
      [
        elegirUno('pokemon', { de: 'pokemon', lado: 'propio', zona: 'todos', filtro: 'evolucionado' }, 'Pokémon que desevolucionar'),
        elegirUno('fase', { de: 'evolucion', en: { clave: 'pokemon' } }, 'Fase desde la que se descartan las evoluciones'),
        { tipo: 'desevolucionar', claveFase: 'fase' },
      ],
      [hay({ de: 'pokemon', lado: 'propio', zona: 'todos', filtro: 'evolucionado' })],
    ),
  },
  // Impostor Professor Oak (adaptado): el rival baraja su mano en el mazo y roba 3.
  'base1-73': {
    entrenador: partidario([
      { tipo: 'barajarManoEnMazo', lado: 'rival' },
      { tipo: 'robar', lado: 'rival', cantidad: 3 },
    ]),
  },
  // Item Finder: descarta 2 cartas de la mano, recupera un Entrenador del descarte.
  'base1-74': {
    entrenador: objeto(
      [
        { tipo: 'elegir', clave: 'descartes', seleccion: { de: 'mano' }, minimo: 2, maximo: 2, motivo: 'Cartas que descartar' },
        { tipo: 'mover', clave: 'descartes', a: 'descarte' },
        elegirUno('recuperada', { de: 'descarte', lado: 'propio', filtro: 'entrenador' }, 'Entrenador que recuperar'),
        { tipo: 'mover', clave: 'recuperada', a: 'mano' },
      ],
      [
        { tipo: 'otrasCartasEnMano', cantidad: 2 },
        hay({ de: 'descarte', lado: 'propio', filtro: 'entrenador' }),
      ],
    ),
  },
  // Lass: los dos jugadores barajan los Entrenadores de su mano en su mazo.
  'base1-75': {
    entrenador: partidario([
      // «Los dos jugadores enseñan su mano»: los Entrenadores que vuelven al mazo se ven.
      { tipo: 'barajarManoEnMazo', lado: 'propio', soloEntrenadores: true, publica: true },
      { tipo: 'barajarManoEnMazo', lado: 'rival', soloEntrenadores: true, publica: true },
    ]),
  },
  // Pokémon Breeder: pone una Fase 2 de la mano sobre su Básico (si ese Básico pudiera evolucionar).
  'base1-76': {
    entrenador: partidario(
      [
        elegirUno('carta', { de: 'mano', filtro: 'fase2ConBasicoEnJuego' }, 'Fase 2 que poner'),
        elegirUno('pokemon', { de: 'pokemon', lado: 'propio', zona: 'todos', filtro: { basicoDe: 'carta' } }, 'Básico que evoluciona'),
        { tipo: 'evolucionarSaltando', claveCarta: 'carta', clavePokemon: 'pokemon' },
      ],
      [hay({ de: 'mano', filtro: 'fase2ConBasicoEnJuego' })],
    ),
  },
  // Pokémon Trader: cambia un Pokémon de la mano por uno del mazo.
  'base1-77': {
    entrenador: partidario(
      [
        elegirUno('entrega', { de: 'mano', filtro: 'pokemon' }, 'Pokémon de la mano que cambiar'),
        elegirUno('recibe', { de: 'mazo', filtro: 'pokemon' }, 'Pokémon del mazo que poner en la mano'),
        // «Enseña las dos cartas a tu rival.»
        { tipo: 'mover', clave: 'recibe', a: 'mano', publica: true },
        { tipo: 'mover', clave: 'entrega', a: 'mazo', publica: true },
        { tipo: 'barajarMazo', lado: 'propio' },
      ],
      [hay({ de: 'mano', filtro: 'pokemon' }), hay({ de: 'mazo', filtro: 'pokemon' })],
    ),
  },
  // Scoop Up: devuelve el Básico de un Pokémon propio a la mano y descarta lo demás.
  'base1-78': {
    entrenador: objeto(
      [
        elegirUno('pokemon', { de: 'pokemon', lado: 'propio', zona: 'todos' }, 'Pokémon que devolver a la mano'),
        { tipo: 'devolverAMano', clave: 'pokemon' },
      ],
      // Sin otro Pokémon en juego, el jugador se quedaría sin Pokémon.
      [{ tipo: 'pokemonEnJuego', minimo: 2 }],
    ),
  },
  // Super Energy Removal: descarta 1 Energía propia para descartar hasta 2 de un Pokémon rival.
  'base1-79': {
    entrenador: partidario(
      [
        elegirUno('propio', PROPIO_CON_ENERGIA, 'Pokémon propio del que descartar 1 Energía'),
        elegirUno('energiaPropia', { de: 'energia', en: { clave: 'propio' } }, 'Energía propia que descartar'),
        { tipo: 'descartarEnergias', clave: 'energiaPropia' },
        elegirUno('rival', RIVAL_CON_ENERGIA, 'Pokémon rival del que descartar Energías'),
        {
          tipo: 'elegir',
          clave: 'energiasRival',
          seleccion: { de: 'energia', en: { clave: 'rival' } },
          minimo: 1,
          maximo: 2,
          motivo: 'Energías del rival que descartar (hasta 2)',
        },
        { tipo: 'descartarEnergias', clave: 'energiasRival' },
      ],
      [hay(PROPIO_CON_ENERGIA), hay(RIVAL_CON_ENERGIA)],
    ),
  },
  // Defender: −20 al daño de ataques que recibe ese Pokémon hasta el final del siguiente turno rival.
  'base1-80': {
    entrenador: objeto([
      elegirUno('pokemon', { de: 'pokemon', lado: 'propio', zona: 'todos' }, 'Pokémon al que unir Defender'),
      { tipo: 'objetoTemporal', objetivo: { clave: 'pokemon' }, efecto: 'menosDano', cantidad: 20, hasta: 'finTurnoRival' },
    ]),
  },
  // Full Heal (adaptado): el Activo propio se cura de todos los estados, también Quemado.
  'base1-82': {
    entrenador: objeto([{ tipo: 'quitarEstados', objetivo: 'activoPropio' }], [{ tipo: 'activoConEstado' }]),
  },
  // Maintenance: baraja 2 cartas de la mano en el mazo y roba 1.
  'base1-83': {
    entrenador: objeto(
      [
        { tipo: 'elegir', clave: 'cartas', seleccion: { de: 'mano' }, minimo: 2, maximo: 2, motivo: 'Cartas que barajar en el mazo' },
        { tipo: 'mover', clave: 'cartas', a: 'mazo' },
        { tipo: 'barajarMazo', lado: 'propio' },
        { tipo: 'robar', lado: 'propio', cantidad: 1 },
      ],
      [{ tipo: 'otrasCartasEnMano', cantidad: 2 }],
    ),
  },
  // PlusPower: +10 al daño del ataque del Activo este turno.
  'base1-84': {
    entrenador: objeto([
      { tipo: 'objetoTemporal', objetivo: 'activoPropio', efecto: 'masDano', cantidad: 10, hasta: 'finTurno' },
    ]),
  },
  // Pokémon Center: cura todo el daño de los Pokémon propios dañados y descarta sus Energías.
  'base1-85': {
    entrenador: objeto([{ tipo: 'centroPokemon' }], [hay({ de: 'pokemon', lado: 'propio', zona: 'todos', filtro: 'conDano' })]),
  },
  // Pokémon Flute: pone un Básico del descarte rival en su Banca.
  'base1-86': {
    entrenador: objeto(
      [
        elegirUno('carta', { de: 'descarte', lado: 'rival', filtro: 'basico' }, 'Básico del descarte rival'),
        { tipo: 'mover', clave: 'carta', a: 'banca' },
      ],
      [{ tipo: 'bancaLibre', lado: 'rival' }, hay({ de: 'descarte', lado: 'rival', filtro: 'basico' })],
    ),
  },
  // Pokédex: ordena las 5 cartas de arriba del mazo.
  'base1-87': {
    entrenador: objeto([{ tipo: 'ordenarTope', cantidad: 5 }], [{ tipo: 'cartasEnMazo', minimo: 1 }]),
  },
  // Professor Oak (adaptado): descarta la mano y roba 4.
  'base1-88': {
    entrenador: partidario([
      { tipo: 'descartarMano' },
      { tipo: 'robar', lado: 'propio', cantidad: 4 },
    ]),
  },
  // Revive: pone un Básico del descarte propio en la Banca con daño igual a la mitad de sus PS.
  'base1-89': {
    entrenador: objeto(
      [
        elegirUno('carta', { de: 'descarte', lado: 'propio', filtro: 'basico' }, 'Básico que revivir'),
        { tipo: 'mover', clave: 'carta', a: 'banca', danoMitadPS: true },
      ],
      [{ tipo: 'bancaLibre', lado: 'propio' }, hay({ de: 'descarte', lado: 'propio', filtro: 'basico' })],
    ),
  },
  // Super Potion: descarta 1 Energía de un Pokémon propio para curarle 40.
  'base1-90': {
    entrenador: objeto(
      [
        elegirUno('pokemon', { de: 'pokemon', lado: 'propio', zona: 'todos', filtro: 'conDanoYEnergia' }, 'Pokémon que curar'),
        elegirUno('energia', { de: 'energia', en: { clave: 'pokemon' } }, 'Energía que descartar'),
        { tipo: 'descartarEnergias', clave: 'energia' },
        { tipo: 'curar', objetivo: { clave: 'pokemon' }, cantidad: 40 },
      ],
      [hay({ de: 'pokemon', lado: 'propio', zona: 'todos', filtro: 'conDanoYEnergia' })],
    ),
  },
  // Bill: roba 2.
  'base1-91': { entrenador: partidario([{ tipo: 'robar', lado: 'propio', cantidad: 2 }]) },
  // Energy Removal (Partidario por excepción): descarta 1 Energía de un Pokémon rival.
  'base1-92': {
    entrenador: partidario(
      [
        elegirUno('rival', RIVAL_CON_ENERGIA, 'Pokémon rival del que descartar 1 Energía'),
        elegirUno('energia', { de: 'energia', en: { clave: 'rival' } }, 'Energía que descartar'),
        { tipo: 'descartarEnergias', clave: 'energia' },
      ],
      [hay(RIVAL_CON_ENERGIA)],
    ),
  },
  // Gust of Wind (Partidario por excepción): cambia el Activo rival por uno de su Banca.
  'base1-93': {
    entrenador: partidario(
      [elegirUno('nuevo', BANCA_RIVAL, 'Pokémon de la Banca rival que pasa a ser el Activo'), { tipo: 'cambiarActivo', clave: 'nuevo' }],
      [hay(BANCA_RIVAL)],
    ),
  },
  // Potion: cura 20 a un Pokémon propio.
  'base1-94': {
    entrenador: objeto(
      [
        elegirUno('pokemon', { de: 'pokemon', lado: 'propio', zona: 'todos', filtro: 'conDano' }, 'Pokémon que curar'),
        { tipo: 'curar', objetivo: { clave: 'pokemon' }, cantidad: 20 },
      ],
      [hay({ de: 'pokemon', lado: 'propio', zona: 'todos', filtro: 'conDano' })],
    ),
  },
  // Switch: cambia el Activo propio por uno de la Banca.
  'base1-95': {
    entrenador: objeto(
      [elegirUno('nuevo', BANCA_PROPIA, 'Pokémon de la Banca que pasa a ser el Activo'), { tipo: 'cambiarActivo', clave: 'nuevo' }],
      [hay(BANCA_PROPIA)],
    ),
  },

  // --- Energía especial ---
  // Double Colorless Energy: aporta 2 Energías Incoloras.
  'base1-96': { energiaEspecial: { aporta: ['Incoloro', 'Incoloro'] } },
};
