// Mazos fijos para las partidas completas de los tests (motor e IA).

import { carta } from './ayudas';

// Básicos con solo ataques de daño fijo: 10 nombres × 2 copias por mazo.
// Machop y Voltorb aparecen en dos series: una copia de cada una cuenta como 2 del mismo nombre.
const doble = (ids: string[]) => ids.flatMap((id) => [carta(id), carta(id)]);
export const MAZO_LUCHA_AGUA = [
  ...doble(['base1-7', 'base1-47', 'base1-41', 'base1-65', 'base2-53', 'base5-68', 'base1-61', 'base1-26', 'base1-67']),
  carta('base1-52'),
  carta('base5-59'),
]; // Hitmonchan, Diglett, Seel, Staryu, Goldeen, Squirtle, Rattata, Dratini, Voltorb, Machop
export const MAZO_FUEGO_RAYO = [
  ...doble(['base1-28', 'base1-60', 'base1-61', 'base1-26', 'base5-70', 'base1-41', 'base1-65', 'base5-68', 'base2-53']),
  carta('base1-67'),
  carta('base5-69'),
]; // Growlithe, Ponyta, Rattata, Dratini, Zubat, Seel, Staryu, Squirtle, Goldeen, Voltorb

// Mazos de base1 con evoluciones y ataques con efectos (monedas, estados, daño variable...).
export const MAZO_FUEGO_PLANTA = doble([
  'base1-46', 'base1-24', 'base1-68', 'base1-28', 'base1-23', 'base1-60', 'base1-36', 'base1-69', 'base1-33', 'base1-48',
]); // Charmander, Charmeleon, Vulpix, Growlithe, Arcanine, Ponyta, Magmar, Weedle, Kakuna, Doduo
export const MAZO_AGUA_PSIQUICO = doble([
  'base1-63', 'base1-42', 'base1-65', 'base1-64', 'base1-41', 'base1-25', 'base1-35', 'base1-6', 'base1-43', 'base1-32',
]); // Squirtle, Wartortle, Staryu, Starmie, Seel, Dewgong, Magikarp, Gyarados, Abra, Kadabra

// Mazos de base1 con Entrenadores y Doble Incolora: entre los dos, todos los Entrenadores jugables.
const una = (ids: string[]) => ids.map((id) => carta(id));
export const MAZO_ENTRENADORES_FUEGO = [
  ...doble(['base1-46', 'base1-24', 'base1-68']), // Charmander, Charmeleon, Vulpix
  ...una(['base1-28', 'base1-12']), // Growlithe, Ninetales (Lure)
  // Bill, Professor Oak, Potion, Super Potion, Switch, Gust of Wind, PlusPower, Defender,
  // Energy Removal, Scoop Up, Pokémon Center, Double Colorless Energy
  ...una(['base1-91', 'base1-88', 'base1-94', 'base1-90', 'base1-95', 'base1-93', 'base1-84', 'base1-80', 'base1-92', 'base1-78', 'base1-85', 'base1-96']),
];
export const MAZO_ENTRENADORES_AGUA = [
  ...doble(['base1-59', 'base1-65']), // Poliwag, Staryu
  ...una(['base1-38', 'base1-13', 'base1-57']), // Poliwhirl (Amnesia), Poliwrath, Pidgey (Whirlwind)
  // Computer Search, Item Finder, Lass, Impostor Professor Oak, Maintenance, Pokédex, Revive,
  // Pokémon Flute, Full Heal, Super Energy Removal, Pokémon Breeder, Pokémon Trader, Devolution Spray
  ...una(['base1-71', 'base1-74', 'base1-75', 'base1-73', 'base1-83', 'base1-87', 'base1-89', 'base1-86', 'base1-82', 'base1-79', 'base1-76', 'base1-77', 'base1-72']),
];

// Mazos con los 6 Poderes Pokémon y los ataques con mecánicas propias.
export const MAZO_PODERES_AGUA = [
  ...doble(['base1-43', 'base1-63', 'base1-67', 'base1-5', 'base1-39', 'base1-50']), // Abra, Squirtle, Voltorb, Clefairy, Porygon, Gastly
  // Kadabra, Alakazam, Wartortle, Blastoise, Electrode, Farfetch'd, Pidgey, Pidgeotto
  ...una(['base1-32', 'base1-1', 'base1-42', 'base1-2', 'base1-21', 'base1-27', 'base1-57', 'base1-22']),
];
export const MAZO_PODERES_PLANTA = [
  ...doble(['base1-44', 'base1-46', 'base1-52', 'base1-76', 'base1-91', 'base1-96']), // Bulbasaur, Charmander, Machop, Breeder, Bill, DCE
  // Ivysaur, Venusaur, Charmeleon, Charizard, Machoke, Machamp, Professor Oak, Switch
  ...una(['base1-30', 'base1-15', 'base1-24', 'base1-4', 'base1-34', 'base1-8', 'base1-88', 'base1-95']),
];

// Mazos de los equipos de ex4 (fase B2c): Estadios, Poké-Powers, Power Saver y los bloques nuevos.
export const MAZO_TEAM_AQUA = una([
  'ex4-3', 'ex4-56', 'ex4-86', 'ex4-31', 'ex4-31', 'ex4-52', 'ex4-52', 'ex4-4', 'ex4-29', 'ex4-54',
  'ex4-55', 'ex4-15', 'ex4-86', 'ex4-26', 'ex4-26', 'ex4-14', 'ex4-75', 'ex4-69', 'ex4-77', 'ex4-78',
]); // Kyogre, Spheal, Sealeo, Electrike, Manectric, Poochyena, Mightyena, Corphish, Crawdaunt, Aqua Energy, Ball, Schemer, Conspirator, Hideout
export const MAZO_TEAM_MAGMA = una([
  'ex4-23', 'ex4-9', 'ex4-58', 'ex4-58', 'ex4-20', 'ex4-36', 'ex4-32', 'ex4-87', 'ex4-8', 'ex4-33',
  'ex4-64', 'ex4-87', 'ex4-19', 'ex4-19', 'ex4-88', 'ex4-62', 'ex4-65', 'ex4-37', 'ex4-80', 'ex4-83',
]); // Zangoose, Groudon, Aron, Lairon, Baltoy, Claydol, Numel, Camerupt, Houndour, Poochyena, Mightyena, Magma Energy, Double Rainbow, Ball, Hideout
