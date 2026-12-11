// Efectos de Ruby & Sapphire (ex1): las cartas de los mazos iniciales de la run B (fase B3b).
// Los ataques sin texto y con daño fijo no necesitan entrada (Taillow, Aron, Poochyena...).
import type { DefinicionAtaque, RegistroCarta } from '../efectos';
import { BANCA_PROPIA, BANCA_RIVAL, RIVAL_CON_ENERGIA, elegirUno, estado, hay, moneda, monedaEstado, objeto, partidario, remolino, siCara } from './atajos';

/** «Flip a coin. If heads, this attack does N damage plus M more damage.» */
const caraMas = (nombre: string, porCara: number): DefinicionAtaque => ({ nombre, dano: { tipo: 'masPorCaras', monedas: 1, porCara } });

export const REGISTRO_EX1: Record<string, RegistroCarta> = {
  // --- Pokémon ---
  // Ralts: Headbutt es simple; Hypnoblast deja Dormido al defensor.
  'ex1-67': { ataques: { 1: { nombre: 'Hypnoblast', efectos: [estado('dormido')] } } },
  // Kirlia: Removal Beam (con cara, descarta 1 Energía del defensor); Super Psy es simple.
  'ex1-34': { ataques: { 0: { nombre: 'Removal Beam', efectos: [siCara({ tipo: 'descartarEnergiaDefensor', cantidad: 1 })] } } },
  // Swellow: Drive Off (Poké-Power, solo desde el puesto de Activo: el rival cambia su Activo por uno de su Banca); Wing Attack es simple.
  'ex1-46': {
    poderes: {
      0: {
        nombre: 'Drive Off',
        tipo: 'activo',
        limite: 'unaVezPorTurno',
        requisitos: [{ tipo: 'usuarioActivo' }, hay(BANCA_RIVAL)],
        efectos: [{ tipo: 'cambiarActivoRival', eligeRival: true }],
      },
    },
  },
  // Hariyama: Shove (con cara, Paralizado); Slap Down (40 + 10 por cara de 2 monedas).
  'ex1-33': {
    ataques: {
      0: monedaEstado('Shove', 'paralizado'),
      1: { nombre: 'Slap Down', dano: { tipo: 'masPorCaras', monedas: 2, porCara: 10 } },
    },
  },
  // Makuhita: Fling (el rival cambia su Activo por uno de su Banca); Low Kick es simple.
  'ex1-57': { ataques: { 0: { ...remolino, nombre: 'Fling' } } },
  // Phanpy: Stampede es simple; Trembler (con cara, 10 y Paralizado; con cruz, nada).
  'ex1-62': {
    ataques: { 1: { nombre: 'Trembler', dano: { tipo: 'cantidad', cantidad: 10 }, efectos: [moneda([estado('paralizado')], [{ tipo: 'anular' }])] } },
  },
  // Mightyena: Bite es simple; Ambush (con cara, 30 más).
  'ex1-42': { ataques: { 1: caraMas('Ambush', 30) } },

  // --- Entrenadores (Objeto o Partidario según el subtipo impreso) ---
  // Energy Removal 2: con cara, descarta 1 Energía de un Pokémon rival.
  'ex1-80': {
    entrenador: objeto(
      [
        siCara(
          elegirUno('rival', RIVAL_CON_ENERGIA, 'Pokémon rival del que descartar 1 Energía'),
          elegirUno('energia', { de: 'energia', en: { clave: 'rival' } }, 'Energía que descartar'),
          { tipo: 'descartarEnergias', clave: 'energia' },
        ),
      ],
      [hay(RIVAL_CON_ENERGIA)],
    ),
  },
  // Poké Ball: con cara, un Pokémon (Básico o evolución) del mazo a la mano.
  'ex1-86': {
    entrenador: objeto(
      [
        siCara(
          elegirUno('buscada', { de: 'mazo', filtro: 'pokemon' }, 'Pokémon del mazo que poner en la mano'),
          { tipo: 'mover', clave: 'buscada', a: 'mano', publica: true },
          { tipo: 'barajarMazo', lado: 'propio' },
        ),
      ],
      [{ tipo: 'cartasEnMazo', minimo: 1 }],
    ),
  },
  // PokéNav: mira las 3 de arriba y pone en la mano un Pokémon o una Energía especial; las otras se quedan arriba.
  'ex1-88': {
    entrenador: objeto(
      [
        elegirUno('vista', { de: 'topeMazo', desde: 0, hasta: 2, filtro: 'pokemonOEnergia' }, 'Carta que poner en la mano (Pokémon o Energía)'),
        { tipo: 'mover', clave: 'vista', a: 'mano', publica: true },
      ],
      [{ tipo: 'cartasEnMazo', minimo: 1 }],
    ),
  },
  // Professor Birch (Partidario): roba hasta tener 6 cartas en la mano.
  'ex1-89': { entrenador: partidario([{ tipo: 'robarHastaTener', cantidad: 6 }], [{ tipo: 'cartasEnMazo', minimo: 1 }]) },
  // Potion: quita 2 contadores (20) a un Pokémon propio.
  'ex1-91': {
    entrenador: objeto(
      [
        elegirUno('pokemon', { de: 'pokemon', lado: 'propio', zona: 'todos', filtro: 'conDano' }, 'Pokémon que curar'),
        { tipo: 'curar', objetivo: { clave: 'pokemon' }, cantidad: 20 },
      ],
      [hay({ de: 'pokemon', lado: 'propio', zona: 'todos', filtro: 'conDano' })],
    ),
  },
  // Switch: cambia el Activo propio por uno de la Banca.
  'ex1-92': {
    entrenador: objeto(
      [elegirUno('nuevo', BANCA_PROPIA, 'Pokémon de la Banca que pasa a ser el Activo'), { tipo: 'cambiarActivo', clave: 'nuevo' }],
      [hay(BANCA_PROPIA)],
    ),
  },
};
