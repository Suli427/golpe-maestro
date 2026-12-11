// Volcado del catálogo de cartas, un archivo por época: data/era-original.json (run A, Team
// Rocket) y data/era-ex.json (run B, Team Aqua y Team Magma). La interfaz carga cada época
// solo cuando la necesita.
//
// - Datos base en inglés: repositorio PokemonTCG/pokemon-tcg-data, fijado a un commit
//   para que regenerar el catálogo dé siempre el mismo resultado.
// - Capa de español: TCGdex, solo si la carta está completa en español. Si no, queda
//   pendiente en data/traducciones-es.json; si al menos trae el nombre, se guarda solo el
//   nombre (origen "tcgdex-nombre"). Las entradas con origen "manual" nunca se sobrescriben.
//
// Uso: npm run cartas

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const COMMIT_DATOS = '90f27d0e14cefe48ccb2b8922a7a356b2fcf0072';
const URL_DATOS = `https://raw.githubusercontent.com/PokemonTCG/pokemon-tcg-data/${COMMIT_DATOS}`;
const URL_TCGDEX = 'https://api.tcgdex.net/v2/es';

/**
 * Épocas del catálogo y sus series. Los nombres de las series son los de su edición en español
 * según WikiDex; las que no se publicaron en español conservan el nombre inglés.
 */
const EPOCAS = [
  {
    epoca: 'original',
    archivo: 'era-original.json',
    series: [
      { id: 'base1', nombre: 'Edición Básica' },
      { id: 'base2', nombre: 'Jungla' },
      { id: 'base3', nombre: 'Fósil' },
      { id: 'base5', nombre: 'Team Rocket' },
    ],
  },
  {
    epoca: 'ex',
    archivo: 'era-ex.json',
    series: [
      { id: 'ex1', nombre: 'Rubí & Zafiro' },
      { id: 'ex2', nombre: 'Sandstorm' },
      { id: 'ex3', nombre: 'Dragon' },
      { id: 'ex4', nombre: 'Team Magma vs Team Aqua' },
    ],
  },
];
const SERIES = EPOCAS.flatMap((e) => e.series);

const CONCURRENCIA = 8;
const TIEMPO_LIMITE_MS = 20_000;
const REINTENTOS = 2;

const rutaDatos = (archivo) => fileURLToPath(new URL(`../data/${archivo}`, import.meta.url));
const RUTA_TRADUCCIONES = fileURLToPath(new URL('../data/traducciones-es.json', import.meta.url));

// --- Normalización de valores del inglés a los nombres internos en español ---

const TIPOS = {
  Grass: 'Planta',
  Fire: 'Fuego',
  Water: 'Agua',
  Lightning: 'Rayo',
  Psychic: 'Psíquico',
  Fighting: 'Lucha',
  Darkness: 'Oscuro',
  Metal: 'Metálico',
  Colorless: 'Incoloro',
};
const FASES = { Basic: 'Básico', 'Stage 1': 'Fase 1', 'Stage 2': 'Fase 2' };
const TIPOS_PODER = { 'Pokémon Power': 'Poder Pokémon', 'Poké-Power': 'Poké-Power', 'Poké-Body': 'Poké-Body' };
/**
 * Subtipos de Entrenador de la época EX. En la era original no hay subtipos (salvo «Rocket's
 * Secret Machine», que se conserva tal cual).
 */
const SUBTIPOS_ENTRENADOR = {
  Supporter: 'Partidario',
  Item: 'Objeto',
  'Pokémon Tool': 'Herramienta',
  Stadium: 'Estadio',
  'Technical Machine': 'Máquina Técnica',
};
const SUBTIPOS_ENERGIA = { Basic: 'Básica', Special: 'Especial' };

function traducirValor(tabla, valor, contexto) {
  const traducido = tabla[valor];
  if (traducido === undefined) {
    throw new Error(`Valor desconocido "${valor}" en ${contexto}`);
  }
  return traducido;
}

/** Convierte "" o undefined en null. */
function textoONulo(texto) {
  return texto === undefined || texto === '' ? null : texto;
}

function convertirCarta(c, serie) {
  const comun = {
    id: c.id,
    serie,
    numero: c.number,
    nombre: c.name,
    rareza: c.rarity ?? null,
    imagen: { pequena: c.images.small, grande: c.images.large },
  };

  if (c.supertype === 'Pokémon') {
    // La fase va primero; los Pokémon-ex llevan además el subtipo «ex» (dan 2 puntos).
    const [fase, ...resto] = c.subtypes ?? [];
    const esEx = resto.length === 1 && resto[0] === 'ex';
    if (fase === undefined || (resto.length > 0 && !esEx)) throw new Error(`${c.id}: subtipos inesperados ${c.subtypes}`);
    return {
      ...comun,
      categoria: 'Pokémon',
      ...(esEx ? { esEx: true } : {}),
      ps: Number(c.hp),
      tipos: c.types.map((t) => traducirValor(TIPOS, t, `${c.id}.types`)),
      fase: traducirValor(FASES, fase, `${c.id}.subtypes`),
      evolucionaDe: c.evolvesFrom ?? null,
      poderes: (c.abilities ?? []).map((a) => ({
        nombre: a.name,
        tipo: traducirValor(TIPOS_PODER, a.type, `${c.id}.abilities`),
        texto: a.text,
      })),
      ataques: (c.attacks ?? []).map((a) => ({
        nombre: a.name,
        coste: (a.cost ?? []).map((t) => traducirValor(TIPOS, t, `${c.id}.attacks.cost`)),
        dano: textoONulo(a.damage),
        texto: textoONulo(a.text),
      })),
      debilidades: (c.weaknesses ?? []).map((d) => ({
        tipo: traducirValor(TIPOS, d.type, `${c.id}.weaknesses`),
        valor: d.value,
      })),
      costeRetirada: c.convertedRetreatCost ?? 0,
    };
  }

  if (c.supertype === 'Trainer') {
    return {
      ...comun,
      categoria: 'Entrenador',
      subtipo: c.subtypes?.[0] === undefined ? null : (SUBTIPOS_ENTRENADOR[c.subtypes[0]] ?? c.subtypes[0]),
      texto: (c.rules ?? []).join('\n'),
    };
  }

  if (c.supertype === 'Energy') {
    return {
      ...comun,
      categoria: 'Energía',
      subtipo: traducirValor(SUBTIPOS_ENERGIA, c.subtypes?.[0], `${c.id}.subtypes`),
      texto: c.rules ? c.rules.join('\n') : null,
    };
  }

  throw new Error(`${c.id}: categoría desconocida ${c.supertype}`);
}

// --- Red ---

async function pedirJson(url) {
  let ultimoError;
  for (let intento = 0; intento <= REINTENTOS; intento++) {
    try {
      const respuesta = await fetch(url, { signal: AbortSignal.timeout(TIEMPO_LIMITE_MS) });
      if (respuesta.status === 404) return null;
      if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
      return await respuesta.json();
    } catch (error) {
      ultimoError = error;
      await new Promise((r) => setTimeout(r, 1000 * (intento + 1)));
    }
  }
  throw new Error(`${url}: ${ultimoError?.message ?? ultimoError}`);
}

/** Ejecuta tarea(elemento) para cada elemento con un máximo de `limite` a la vez. */
async function enParalelo(elementos, limite, tarea) {
  const resultados = Array.from({ length: elementos.length });
  let siguiente = 0;
  async function trabajador() {
    while (siguiente < elementos.length) {
      const i = siguiente++;
      resultados[i] = await tarea(elementos[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limite, elementos.length) }, trabajador));
  return resultados;
}

// --- Capa de español ---

function traduccionPendiente() {
  return { origen: 'pendiente', nombre: null, poderes: null, ataques: null, texto: null };
}

/** Solo el nombre en español: TCGdex lo trae pero faltan los textos. */
function traduccionSoloNombre(nombre) {
  return { origen: 'tcgdex-nombre', nombre, poderes: null, ataques: null, texto: null };
}

const noVacio = (texto) => typeof texto === 'string' && texto.trim() !== '';

/**
 * Devuelve la traducción si la carta de TCGdex está completa respecto a la inglesa:
 * nombre, y todos los Poderes, ataques y textos que tiene la versión inglesa. Si no, null.
 */
function traduccionCompleta(carta, es) {
  if (!es || !noVacio(es.name)) return null;

  if (carta.categoria === 'Pokémon') {
    const poderesEs = es.abilities ?? [];
    const ataquesEs = es.attacks ?? [];
    if (poderesEs.length !== carta.poderes.length) return null;
    if (ataquesEs.length !== carta.ataques.length) return null;
    const poderesOk = carta.poderes.every(
      (_, i) => noVacio(poderesEs[i]?.name) && noVacio(poderesEs[i]?.effect),
    );
    const ataquesOk = carta.ataques.every(
      (a, i) => noVacio(ataquesEs[i]?.name) && (a.texto === null || noVacio(ataquesEs[i]?.effect)),
    );
    if (!poderesOk || !ataquesOk) return null;
    return {
      origen: 'tcgdex',
      nombre: es.name,
      poderes: poderesEs.map((p) => ({ nombre: p.name, texto: p.effect })),
      ataques: ataquesEs.map((a, i) => ({
        nombre: a.name,
        texto: carta.ataques[i]?.texto === null ? null : a.effect,
      })),
      texto: null,
    };
  }

  // Entrenador o Energía: basta con el nombre y, si la inglesa tiene texto, el texto.
  if (carta.texto !== null && carta.texto !== '' && !noVacio(es.effect)) return null;
  return {
    origen: 'tcgdex',
    nombre: es.name,
    poderes: null,
    ataques: null,
    texto: carta.texto ? es.effect : null,
  };
}

async function leerTraduccionesPrevias() {
  try {
    return JSON.parse(await readFile(RUTA_TRADUCCIONES, 'utf8'));
  } catch {
    return {};
  }
}

// --- Programa principal ---

async function main() {
  console.log(`Descargando datos base de pokemon-tcg-data (commit ${COMMIT_DATOS.slice(0, 7)})...`);
  const cartas = [];
  const seriesCatalogo = [];
  for (const serie of SERIES) {
    const datos = await pedirJson(`${URL_DATOS}/cards/en/${serie.id}.json`);
    if (!datos) throw new Error(`No se encontró la serie ${serie.id}`);
    const convertidas = datos
      .map((c) => convertirCarta(c, serie.id))
      .sort((a, b) => Number(a.numero) - Number(b.numero) || a.numero.localeCompare(b.numero));
    cartas.push(...convertidas);
    seriesCatalogo.push({ id: serie.id, nombre: serie.nombre, total: convertidas.length });
  }

  console.log('Consultando la lista de cartas en español de TCGdex...');
  const idsEnEspanol = new Set();
  for (const serie of SERIES) {
    const set = await pedirJson(`${URL_TCGDEX}/sets/${serie.id}`);
    for (const c of set?.cards ?? []) idsEnEspanol.add(c.id);
  }

  const previas = await leerTraduccionesPrevias();
  const pendientesDeConsultar = cartas.filter(
    (c) => idsEnEspanol.has(c.id) && previas[c.id]?.origen !== 'manual',
  );
  console.log(`Descargando ${pendientesDeConsultar.length} cartas de TCGdex (${CONCURRENCIA} a la vez)...`);

  const fallos = [];
  const espanol = new Map();
  await enParalelo(pendientesDeConsultar, CONCURRENCIA, async (carta) => {
    try {
      espanol.set(carta.id, await pedirJson(`${URL_TCGDEX}/cards/${carta.id}`));
    } catch (error) {
      fallos.push(`${carta.id}: ${error.message}`);
    }
  });

  const traducciones = {};
  for (const carta of cartas) {
    const previa = previas[carta.id];
    if (previa?.origen === 'manual') {
      traducciones[carta.id] = previa;
    } else if (espanol.has(carta.id)) {
      const es = espanol.get(carta.id);
      traducciones[carta.id] =
        traduccionCompleta(carta, es) ??
        (noVacio(es?.name) ? traduccionSoloNombre(es.name) : traduccionPendiente());
    } else if (fallos.some((f) => f.startsWith(`${carta.id}:`)) && previa) {
      // Si falla la red, se conserva lo que hubiera.
      traducciones[carta.id] = previa;
    } else {
      traducciones[carta.id] = traduccionPendiente();
    }
  }

  for (const { epoca, archivo, series } of EPOCAS) {
    const ids = new Set(series.map((s) => s.id));
    const catalogo = {
      epoca,
      fuente: {
        datos: 'https://github.com/PokemonTCG/pokemon-tcg-data',
        commit: COMMIT_DATOS,
        espanol: 'https://tcgdex.dev',
      },
      series: seriesCatalogo.filter((s) => ids.has(s.id)),
      cartas: cartas.filter((c) => ids.has(c.serie)),
    };
    await writeFile(rutaDatos(archivo), JSON.stringify(catalogo, null, 2) + '\n');
  }
  await writeFile(RUTA_TRADUCCIONES, JSON.stringify(traducciones, null, 2) + '\n');

  // --- Resumen ---
  const filas = SERIES.map((serie) => {
    const deSerie = cartas.filter((c) => c.serie === serie.id);
    const contar = (origen) => deSerie.filter((c) => traducciones[c.id].origen === origen).length;
    return {
      serie: `${serie.nombre} (${serie.id})`,
      cartas: deSerie.length,
      'español TCGdex': contar('tcgdex'),
      'español manual': contar('manual'),
      'solo nombre': contar('tcgdex-nombre'),
      'solo inglés (pendiente)': contar('pendiente'),
    };
  });
  for (const { archivo, series } of EPOCAS) {
    const total = cartas.filter((c) => series.some((s) => s.id === c.serie)).length;
    console.log(`\nCatálogo: ${total} cartas en data/${archivo}`);
  }
  console.table(filas);
  if (fallos.length > 0) {
    console.warn(`\nAviso: ${fallos.length} cartas no se pudieron descargar de TCGdex:`);
    for (const f of fallos) console.warn(`  ${f}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
