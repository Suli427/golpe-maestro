// Tipos del catálogo de cartas (un archivo por época: data/era-original.json, data/era-ex.json)
// y de la capa de español (data/traducciones-es.json), generados por scripts/volcar-cartas.mjs.
//
// Los nombres y textos del catálogo están en inglés, tal como están impresos.
// Los valores normalizados (tipos, fases, categorías) usan nombres en español.

export type IdSerie = 'base1' | 'base2' | 'base3' | 'base5' | 'ex1' | 'ex2' | 'ex3' | 'ex4';

/** Época del catálogo: cada una es un archivo de data/ y se carga cuando hace falta. */
export type Epoca = 'original' | 'ex';

export type TipoEnergia =
  | 'Planta'
  | 'Fuego'
  | 'Agua'
  | 'Rayo'
  | 'Psíquico'
  | 'Lucha'
  /** Oscuro y Metálico llegan con la época EX; como en Pocket, la Zona puede generarlos. */
  | 'Oscuro'
  | 'Metálico'
  | 'Incoloro';

export type Fase = 'Básico' | 'Fase 1' | 'Fase 2';

export interface Ataque {
  nombre: string;
  coste: TipoEnergia[];
  /** Daño tal como está impreso ("30", "30+", "10×", "50-", "?"); null si no hace daño. */
  dano: string | null;
  texto: string | null;
}

export interface PoderPokemon {
  nombre: string;
  /**
   * Poder Pokémon (era original), Poké-Power o Poké-Body (época EX). Cada uno con su regla de la
   * época: ver motivoNoUsarPoder en src/engine.
   */
  tipo: 'Poder Pokémon' | 'Poké-Power' | 'Poké-Body';
  texto: string;
}

export interface Debilidad {
  tipo: TipoEnergia;
  /** Valor impreso ("×2"); el motor lo convierte en +20 según el reglamento. */
  valor: string;
}

interface CartaComun {
  /** Id de la carta, igual en pokemon-tcg-data y en TCGdex (p. ej. "base1-4"). */
  id: string;
  serie: IdSerie;
  numero: string;
  nombre: string;
  /** Rareza impresa ("Common", "Uncommon", "Rare", "Rare Holo", "Rare Secret"); null si no tiene. */
  rareza: string | null;
  imagen: { pequena: string; grande: string };
}

export interface CartaPokemon extends CartaComun {
  categoria: 'Pokémon';
  ps: number;
  tipos: TipoEnergia[];
  fase: Fase;
  /** Pokémon-ex: da 2 puntos al quedar fuera de combate. Solo está si es true. */
  esEx?: true;
  /** Nombre (en inglés) del Pokémon del que evoluciona; null si es Básico. */
  evolucionaDe: string | null;
  poderes: PoderPokemon[];
  ataques: Ataque[];
  debilidades: Debilidad[];
  costeRetirada: number;
}

export interface CartaEntrenador extends CartaComun {
  categoria: 'Entrenador';
  /**
   * Época EX: Partidario, Objeto, Herramienta, Estadio o Máquina Técnica. En la era original
   * solo existe "Rocket's Secret Machine"; null en el resto.
   */
  subtipo: 'Partidario' | 'Objeto' | 'Herramienta' | 'Estadio' | 'Máquina Técnica' | "Rocket's Secret Machine" | null;
  texto: string;
}

export interface CartaEnergia extends CartaComun {
  categoria: 'Energía';
  subtipo: 'Básica' | 'Especial';
  texto: string | null;
}

export type Carta = CartaPokemon | CartaEntrenador | CartaEnergia;
export type Categoria = Carta['categoria'];

export interface Catalogo {
  epoca: Epoca;
  fuente: { datos: string; commit: string; espanol: string };
  series: { id: IdSerie; nombre: string; total: number }[];
  cartas: Carta[];
}

// --- Capa de español ---

/**
 * Traducción de una carta.
 * - "tcgdex": completa, tomada de TCGdex por el script.
 * - "tcgdex-nombre": TCGdex solo trae el nombre; el resto de campos a null.
 * - "manual": escrita a mano; el script nunca la sobrescribe.
 * - "pendiente": sin traducir; todos los campos a null.
 */
export interface Traduccion {
  origen: 'tcgdex' | 'tcgdex-nombre' | 'manual' | 'pendiente';
  nombre: string | null;
  /** Mismo orden que `poderes` de la carta. */
  poderes: { nombre: string; texto: string }[] | null;
  /** Mismo orden que `ataques` de la carta. */
  ataques: { nombre: string; texto: string | null }[] | null;
  /** Texto de Entrenador o Energía especial. */
  texto: string | null;
}

export type Traducciones = Record<string, Traduccion>;

// --- Texto visible en la interfaz ---

export interface TextoVisible {
  nombre: string;
  poderes: { nombre: string; texto: string }[];
  ataques: { nombre: string; texto: string | null }[];
  texto: string | null;
  /** true si la carta tiene traducción completa al español (TCGdex o manual); false si solo el nombre o nada. */
  enEspanol: boolean;
}

/**
 * Textos que muestra la interfaz: el español si existe y, si no, el inglés,
 * campo a campo. No modifica la carta ni la traducción.
 */
export function textoVisible(carta: Carta, traduccion?: Traduccion): TextoVisible {
  const tr = traduccion && traduccion.origen !== 'pendiente' ? traduccion : undefined;

  const poderes =
    carta.categoria === 'Pokémon'
      ? carta.poderes.map((p, i) => ({
          nombre: tr?.poderes?.[i]?.nombre ?? p.nombre,
          texto: tr?.poderes?.[i]?.texto ?? p.texto,
        }))
      : [];

  const ataques =
    carta.categoria === 'Pokémon'
      ? carta.ataques.map((a, i) => ({
          nombre: tr?.ataques?.[i]?.nombre ?? a.nombre,
          texto: tr?.ataques?.[i]?.texto ?? a.texto,
        }))
      : [];

  const textoOriginal = carta.categoria === 'Pokémon' ? null : carta.texto;

  return {
    nombre: tr?.nombre ?? carta.nombre,
    poderes,
    ataques,
    texto: tr?.texto ?? textoOriginal,
    enEspanol: tr?.origen === 'tcgdex' || tr?.origen === 'manual',
  };
}
