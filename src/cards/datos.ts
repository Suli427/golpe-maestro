// Datos del catálogo, cargados por época. Cada época es un archivo de data/ que se importa de
// forma dinámica solo cuando hace falta (una run, el duelo de prueba, la colección, la vitrina):
// así el paquete inicial no crece con cada run. La capa de español se carga con la primera época.
//
// Las consultas son síncronas y leen lo que ya está cargado: la interfaz espera a `cargarEpocas`
// antes de mostrar una pantalla con cartas, y los tests lo cargan todo al empezar
// (src/setupTests.ts). Pedir una carta de una época sin cargar es un error.

import type { Carta, Catalogo, Epoca, TipoEnergia, Traduccion, Traducciones } from './catalogo';

export const EPOCAS: readonly Epoca[] = ['original', 'ex'];

const CARGADORES: Record<Epoca, () => Promise<{ default: unknown }>> = {
  original: () => import('../../data/era-original.json'),
  ex: () => import('../../data/era-ex.json'),
};
const cargarTraducciones = () => import('../../data/traducciones-es.json');

/** Tipos que puede generar la Zona de Energía en cada época (Oscuro y Metálico llegan con EX). */
export const TIPOS_ZONA: Record<Epoca, readonly TipoEnergia[]> = {
  original: ['Planta', 'Fuego', 'Agua', 'Rayo', 'Psíquico', 'Lucha'],
  ex: ['Planta', 'Fuego', 'Agua', 'Rayo', 'Psíquico', 'Lucha', 'Oscuro', 'Metálico'],
};

/** Época de una serie del catálogo: las series EX empiezan por «ex»; el resto son de la era original. */
export function epocaDeSerie(serie: string): Epoca {
  return serie.startsWith('ex') ? 'ex' : 'original';
}

/** Época de una carta por su id («ex4-3» → ex). */
export function epocaDeId(id: string): Epoca {
  return epocaDeSerie(id.slice(0, id.lastIndexOf('-')));
}

const porId = new Map<string, Carta>();
const porEpoca = new Map<Epoca, Carta[]>();
/** Por época: nombre de cada evolución → nombre del Pokémon del que evoluciona. */
const evolucionaDe = new Map<Epoca, Map<string, string>>();
let traducciones: Traducciones | null = null;
const enCurso = new Map<Epoca, Promise<void>>();

/** Registra una época ya leída (la usan `cargarEpoca` y los tests). */
export function registrarEpoca(catalogo: Catalogo): void {
  if (porEpoca.has(catalogo.epoca)) return;
  const evoluciones = new Map<string, string>();
  for (const carta of catalogo.cartas) {
    porId.set(carta.id, carta);
    if (carta.categoria === 'Pokémon' && carta.evolucionaDe) evoluciones.set(carta.nombre, carta.evolucionaDe);
  }
  evolucionaDe.set(catalogo.epoca, evoluciones);
  porEpoca.set(catalogo.epoca, catalogo.cartas);
}

/** Registra la capa de español (la usan `cargarEpoca` y los tests). */
export function registrarTraducciones(datos: Traducciones): void {
  traducciones ??= datos;
}

export function epocaCargada(epoca: Epoca): boolean {
  return porEpoca.has(epoca) && traducciones !== null;
}

/**
 * Olvida una época cargada (solo para los tests: comprobar lo que ve la interfaz mientras carga).
 * Se vuelve a registrar con registrarEpoca o cargarEpoca.
 */
export function descargarEpoca(epoca: Epoca): void {
  for (const carta of porEpoca.get(epoca) ?? []) porId.delete(carta.id);
  porEpoca.delete(epoca);
  evolucionaDe.delete(epoca);
}

/** Carga una época y la capa de español, si aún no lo están. */
export function cargarEpoca(epoca: Epoca): Promise<void> {
  if (epocaCargada(epoca)) return Promise.resolve();
  let promesa = enCurso.get(epoca);
  if (!promesa) {
    promesa = Promise.all([CARGADORES[epoca](), traducciones ? null : cargarTraducciones()])
      .then(([catalogo, capa]) => {
        registrarEpoca(catalogo.default as Catalogo);
        if (capa) registrarTraducciones(capa.default as Traducciones);
      })
      .finally(() => enCurso.delete(epoca));
    enCurso.set(epoca, promesa);
  }
  return promesa;
}

/** Carga varias épocas a la vez. */
export async function cargarEpocas(epocas: Iterable<Epoca>): Promise<void> {
  await Promise.all([...new Set(epocas)].map(cargarEpoca));
}

/** Épocas de una lista de ids de carta, sin repetir. */
export function epocasDe(ids: Iterable<string>): Epoca[] {
  return [...new Set([...ids].map(epocaDeId))];
}

/** Carta del catálogo por su id. Lanza si no existe o si su época no está cargada. */
export function cartaPorId(id: string): Carta {
  const carta = porId.get(id);
  if (carta) return carta;
  const epoca = epocaDeId(id);
  if (!porEpoca.has(epoca)) throw new Error(`La época «${epoca}» del catálogo no está cargada (carta ${id}).`);
  throw new Error(`No existe la carta ${id} en el catálogo.`);
}

/** Cartas de una época cargada (vacío si no lo está). */
export function cartasDeEpoca(epoca: Epoca): readonly Carta[] {
  return porEpoca.get(epoca) ?? [];
}

/** Traducción al español de una carta, si la capa está cargada y la tiene. */
export function traduccionDe(id: string): Traduccion | undefined {
  return traducciones?.[id];
}

/**
 * Nombre del Básico del que viene una Fase 2 de esa época (p. ej. "Charizard" → "Charmander"),
 * o null. Lo usa Pokémon Breeder, que pone una Fase 2 sobre su Básico aunque la Fase 1 no esté
 * en el mazo. Va por época porque un mismo nombre puede evolucionar distinto en otra serie.
 */
export function basicoDeFase2(nombre: string, epoca: Epoca): string | null {
  const mapa = evolucionaDe.get(epoca);
  const fase1 = mapa?.get(nombre);
  return fase1 === undefined ? null : (mapa?.get(fase1) ?? null);
}
