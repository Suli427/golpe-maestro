// Efectos de ataque de Edición Básica (base1). Los ataques sin texto y con daño fijo
// no necesitan entrada. Los Poderes Pokémon llegan en la fase 3c.
//
// Ataques excluidos de momento (necesitan decisiones pendientes u otras mecánicas, ver CLAUDE.md):
// Metronome (base1-5), Lure (base1-12), Whirlwind (base1-22, base1-57), Mirror Move (base1-22),
// Leek Slap (base1-27), Amnesia (base1-38), Conversion 1 y 2 (base1-39), Destiny Bond (base1-50).

import type { DefinicionAtaque, EstadoEspecial, Paso, RegistroCarta } from '../efectos';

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

export const REGISTRO_BASE1: Record<string, RegistroCarta> = {
  // Alakazam (Poder Damage Swap: 3c)
  'base1-1': { ataques: { 0: monedaEstado('Confuse Ray', 'confundido') } },
  // Blastoise (Poder Rain Dance: 3c)
  'base1-2': { ataques: { 0: aguaExtra('Hydro Pump') } },
  // Chansey
  'base1-3': {
    ataques: {
      0: monedaProtegeDano('Scrunch'),
      1: { nombre: 'Double-edge', efectos: [danoPropio(80)] },
    },
  },
  // Charizard (Poder Energy Burn: 3c)
  // TODO(3c, decisión pendiente): elegir qué 2 Energías se descartan.
  'base1-4': { ataques: { 0: { nombre: 'Fire Spin', descartarEnergia: { cantidad: 2 } } } },
  // Clefairy: Metronome excluido
  'base1-5': { ataques: { 0: monedaEstado('Sing', 'dormido') } },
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
  // Ninetales: Lure excluido
  'base1-12': { ataques: { 1: descartaUna('Fire Blast', 'Fuego') } },
  // Poliwrath
  // TODO(3c, decisión pendiente): el atacante elige qué Energía del defensor se descarta.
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
  // Beedrill
  'base1-17': { ataques: { 0: porCaras('Twineedle'), 1: monedaEstado('Poison Sting', 'envenenado') } },
  // Dragonair
  'base1-18': { ataques: { 0: porCaras('Slam'), 1: descartaEnergiaDefensor('Hyper Beam') } },
  // Dugtrio
  'base1-19': { ataques: { 1: { nombre: 'Earthquake', efectos: [{ tipo: 'danoBanca', banca: 'propia', cantidad: 10 }] } } },
  // Electabuzz
  'base1-20': { ataques: { 0: monedaEstado('Thundershock', 'paralizado'), 1: caraMasDiezCruzDiez('Thunderpunch') } },
  // Electrode (Poder Buzzap: 3c)
  'base1-21': { ataques: { 0: cruzDanoPropio('Electric Shock', 10) } },
  // Pidgeotto: Whirlwind y Mirror Move excluidos
  // Arcanine
  'base1-23': { ataques: { 0: descartaUna('Flamethrower', 'Fuego'), 1: { nombre: 'Take Down', efectos: [danoPropio(30)] } } },
  // Charmeleon
  'base1-24': { ataques: { 1: descartaUna('Flamethrower', 'Fuego') } },
  // Dewgong
  'base1-25': { ataques: { 1: monedaEstado('Ice Beam', 'paralizado') } },
  // Farfetch'd: Leek Slap excluido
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
  // Poliwhirl: Amnesia excluido
  'base1-38': { ataques: { 1: porCaras('Doubleslap') } },
  // Porygon: Conversion 1 y 2 excluidos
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
  // Gastly: Destiny Bond excluido
  'base1-50': { ataques: { 0: monedaEstado('Sleeping Gas', 'dormido') } },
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
  // Pidgey: Whirlwind excluido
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
};
