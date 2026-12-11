// Intérprete de efectos: ejecuta la cola de tareas de la acción en curso (ataque, carta
// jugada o retirada). Cuando un paso necesita que un jugador elija, la cola se pausa con
// una decisión pendiente (fase `decision`) y sigue al recibir la acción `decidir`.

import type { TipoEnergia } from '../cards/catalogo';
import type { RefPokemon, RequisitoEntrenador, Seleccion, FiltroCarta, FiltroPokemon, Lado, Paso } from '../cards/efectos';
import { basicoDeFase2, epocaDeSerie } from '../cards/datos';
import { REGISTRO, definicionAtaque } from '../cards/registro';
import { aplicarDanoPrincipal, ataqueEnCurso, prepararDano } from './ataque';
import {
  buscarPokemon,
  cartaDe,
  debilidadesDe,
  cartasDeEnergia,
  cartasUnidas,
  definicionDe,
  duenoDe,
  enJuego,
  limpiarEstadosYEfectos,
  nuevoPokemon,
  pokemonEnJuego,
  otro,
  quitarCartasDeEnergia,
} from './consultas';
import { AccionInvalida } from './errores';
import { cumpleCondicion } from './condiciones';
import { costeRetirada, descartarEstadio, motivoNoJugarEstadio, ponerEstadio } from './estadio';
import { aplicarEstado, hacerDano, lanzar, proteccionEvitaEfectos, registrar, resolverKOs, robar, trasAtaque } from './flujo';
import { MAX_BANCA, MAX_MANO, ULTIMO_TURNO_SIN_EVOLUCION, calcularDano, estadoQueAnulaPoder, puntosPorKO } from './reglas';
import { barajar } from './rng';
import type {
  ContextoEfecto,
  Decision,
  EstadoDuelo,
  FuenteDecision,
  IdJugador,
  Jugador,
  OpcionDecision,
  PokemonEnJuego,
  QueSeElige,
  Tarea,
  ZonaCarta,
} from './tipos';

// --- Contexto y referencias ---

function contexto(estado: EstadoDuelo): ContextoEfecto {
  if (!estado.contexto) throw new Error('No hay una acción en curso.');
  return estado.contexto;
}

function jugadorDeLado(ctx: ContextoEfecto, lado: Lado): IdJugador {
  return lado === 'propio' ? ctx.jugador : otro(ctx.jugador);
}

function eleccion(ctx: ContextoEfecto, clave: string): string[] {
  return ctx.elecciones[clave] ?? [];
}

function resolverRef(estado: EstadoDuelo, ctx: ContextoEfecto, ref: RefPokemon): PokemonEnJuego | undefined {
  if (ref === 'activoPropio') return estado.jugadores[ctx.jugador].activo ?? undefined;
  if (ref === 'activoRival') return estado.jugadores[otro(ctx.jugador)].activo ?? undefined;
  if (ref === 'usuario') return ctx.usuario ? buscarPokemon(estado, ctx.usuario)?.pokemon : undefined;
  if (ref === 'atacante' || ref === 'defensor') {
    const ataque = ctx.ataque;
    if (!ataque) return undefined;
    return buscarPokemon(estado, ref === 'atacante' ? ataque.atacante : ataque.defensor)?.pokemon;
  }
  const uid = eleccion(ctx, ref.clave)[0];
  return uid === undefined ? undefined : buscarPokemon(estado, uid)?.pokemon;
}

// --- Filtros y selecciones ---

/** ¿Se puede poner la Fase 2 `fase2` (instancia) sobre este Pokémon con Pokémon Breeder? */
function admiteFase2(estado: EstadoDuelo, pokemon: PokemonEnJuego, fase2: string): boolean {
  const definicion = definicionDe(estado, fase2);
  const basico = basicoDeFase2(definicion.nombre, epocaDeSerie(definicion.serie));
  const carta = cartaDe(estado, pokemon.carta);
  return (
    basico !== null &&
    carta.fase === 'Básico' &&
    carta.nombre === basico &&
    estado.turno > ULTIMO_TURNO_SIN_EVOLUCION &&
    pokemon.turnoEnJuego < estado.turno
  );
}

/** ¿Puede recibir un contador de daño sin quedar fuera de combate? */
function aguantaContador(estado: EstadoDuelo, p: PokemonEnJuego): boolean {
  return p.dano + 10 < cartaDe(estado, p.carta).ps;
}

function cumpleFiltroPokemon(estado: EstadoDuelo, ctx: ContextoEfecto, p: PokemonEnJuego, filtro?: FiltroPokemon): boolean {
  if (filtro === undefined) return true;
  if (typeof filtro === 'object') {
    if ('basicoDe' in filtro) {
      const fase2 = eleccion(ctx, filtro.basicoDe)[0];
      return fase2 !== undefined && admiteFase2(estado, p, fase2);
    }
    if ('conEnergiaTipo' in filtro) return cartasDeEnergia(estado, p).some((c) => c.tipos.includes(filtro.conEnergiaTipo));
    if ('nombreContiene' in filtro) {
      if (!cartaDe(estado, p.carta).nombre.includes(filtro.nombreContiene)) return false;
      if (filtro.conEnergia === 'basica') return p.energias.some((e) => e.carta === null);
      return filtro.conEnergia === undefined || p.energias.length > 0;
    }
    return cartaDe(estado, p.carta).tipos.includes(filtro.deTipo);
  }
  switch (filtro) {
    case 'puedeCederDano':
      return p.dano > 0 && enJuego(estado.jugadores[duenoDe(p.carta)]).some((q) => q !== p && aguantaContador(estado, q));
    case 'aguantaContador':
      return aguantaContador(estado, p);
    case 'conDano':
      return p.dano > 0;
    case 'conEnergia':
      return p.energias.length > 0;
    case 'conDanoYEnergia':
      return p.dano > 0 && p.energias.length > 0;
    case 'evolucionado':
      return p.debajo.length > 0;
    case 'evolucionadoNoEx':
      return p.debajo.length > 0 && !cartaDe(estado, p.carta).esEx;
  }
}

function cumpleFiltroCarta(estado: EstadoDuelo, ctx: ContextoEfecto, uid: string, filtro?: FiltroCarta): boolean {
  if (filtro === undefined) return true;
  const carta = definicionDe(estado, uid);
  if (typeof filtro === 'object') {
    if (carta.categoria !== 'Pokémon') return false;
    if ('pokemonConNombre' in filtro) return carta.nombre.includes(filtro.pokemonConNombre) && (!filtro.basico || carta.fase === 'Básico');
    const { tipo, nombre } = filtro.basicoDeTipoONombre;
    return carta.fase === 'Básico' && (carta.tipos.includes(tipo) || carta.nombre.includes(nombre));
  }
  switch (filtro) {
    case 'pokemon':
      return carta.categoria === 'Pokémon';
    case 'pokemonOEnergia':
      return carta.categoria === 'Pokémon' || carta.categoria === 'Energía';
    case 'basico':
      return carta.categoria === 'Pokémon' && carta.fase === 'Básico';
    case 'entrenador':
      return carta.categoria === 'Entrenador';
    case 'evolucion':
      return carta.categoria === 'Pokémon' && carta.fase !== 'Básico';
    case 'evolucionOscura':
      return carta.categoria === 'Pokémon' && carta.fase !== 'Básico' && carta.nombre.startsWith('Dark ');
    case 'fase2ConBasicoEnJuego':
      return (
        carta.categoria === 'Pokémon' &&
        carta.fase === 'Fase 2' &&
        enJuego(estado.jugadores[ctx.jugador]).some((p) => admiteFase2(estado, p, uid))
      );
  }
}

interface Opcion {
  id: string;
  /** Opciones con la misma equivalencia son intercambiables: solo se ofrece una combinación. */
  equivalencia: string;
  /** Energía que aporta (para la retirada). */
  unidades: number;
}

function opcionCarta(estado: EstadoDuelo, uid: string): Opcion {
  return { id: uid, equivalencia: `carta:${estado.instancias[uid]}`, unidades: 1 };
}

function opcionesDe(estado: EstadoDuelo, ctx: ContextoEfecto, seleccion: Seleccion): Opcion[] {
  const propio = estado.jugadores[ctx.jugador];
  const cartas = (uids: readonly string[], filtro?: FiltroCarta) =>
    uids.filter((uid) => uid !== ctx.carta && cumpleFiltroCarta(estado, ctx, uid, filtro)).map((uid) => opcionCarta(estado, uid));

  switch (seleccion.de) {
    case 'pokemon': {
      const jugador = estado.jugadores[jugadorDeLado(ctx, seleccion.lado)];
      const zona = seleccion.zona === 'banca' ? jugador.banca : enJuego(jugador);
      const excluido = seleccion.excluir === undefined ? undefined : resolverRef(estado, ctx, seleccion.excluir);
      return zona
        .filter((p) => p !== excluido && cumpleFiltroPokemon(estado, ctx, p, seleccion.filtro))
        .map((p) => ({ id: p.carta, equivalencia: p.carta, unidades: 1 }));
    }
    case 'mano':
      return cartas(propio.mano, seleccion.filtro);
    case 'descarte':
      return cartas(estado.jugadores[jugadorDeLado(ctx, seleccion.lado)].descarte, seleccion.filtro);
    case 'mazo':
      // Ordenadas por carta y no por posición, para que la decisión no revele el orden del mazo.
      return cartas(propio.mazo, seleccion.filtro).sort((a, b) => a.equivalencia.localeCompare(b.equivalencia) || a.id.localeCompare(b.id));
    case 'topeMazo':
      return cartas(propio.mazo.slice(seleccion.desde, seleccion.hasta + 1), seleccion.filtro);
    case 'energia': {
      const pokemon = resolverRef(estado, ctx, seleccion.en);
      if (!pokemon) return [];
      return cartasDeEnergia(estado, pokemon)
        .filter((c) => seleccion.tipo === undefined || c.tipos.includes(seleccion.tipo))
        // La Energía básica es la de la Zona (sin carta).
        .filter((c) => !seleccion.soloBasica || c.carta === null)
        .map((c) => ({ id: c.id, equivalencia: c.equivalencia, unidades: c.tipos.length }));
    }
    case 'energiaRetirada': {
      const activo = propio.activo;
      if (!activo) return [];
      return cartasDeEnergia(estado, activo).map((c) => ({ id: c.id, equivalencia: c.equivalencia, unidades: c.tipos.length }));
    }
    case 'ataque': {
      const pokemon = resolverRef(estado, ctx, seleccion.en);
      if (!pokemon) return [];
      const carta = cartaDe(estado, pokemon.carta);
      return carta.ataques
        .map((_, i) => ({ id: String(i), equivalencia: String(i), unidades: 1 }))
        .filter((o) => !seleccion.copiable || !copiaAtaques(definicionAtaque(carta, Number(o.id))?.efectos ?? []));
    }
    case 'tipoEnergia':
      return (seleccion.deLaZona ? propio.tiposEnergia : TIPOS_BASICOS).map((tipo) => ({ id: tipo, equivalencia: tipo, unidades: 1 }));
    case 'evolucion': {
      const pokemon = resolverRef(estado, ctx, seleccion.en);
      if (!pokemon || pokemon.debajo.length === 0) return [];
      return [...pokemon.debajo.slice(1), pokemon.carta].map((uid) => ({ id: uid, equivalencia: uid, unidades: 1 }));
    }
    case 'estadio':
      return estado.estadio ? [opcionCarta(estado, estado.estadio.carta)] : [];
    case 'cantidad': {
      const tope = seleccion.limite === 'mazo' ? Math.min(seleccion.hasta, propio.mazo.length) : seleccion.hasta;
      return Array.from({ length: tope + 1 }, (_, n) => ({ id: String(n), equivalencia: String(n), unidades: 1 }));
    }
  }
}

// --- Decisiones tipadas ---

function queSeElige(seleccion: Seleccion): QueSeElige {
  return seleccion.de === 'energiaRetirada' ? 'energia' : seleccion.de;
}

function fuenteDe(estado: EstadoDuelo, ctx: ContextoEfecto): FuenteDecision {
  if (ctx.ataque) {
    const carta = cartaDe(estado, ctx.ataque.atacante);
    return { tipo: 'ataque', nombre: carta.ataques[ctx.ataque.indice]?.nombre ?? '', carta: carta.id };
  }
  if (ctx.usuario) {
    const carta = cartaDe(estado, ctx.usuario);
    return { tipo: 'poder', nombre: REGISTRO[carta.id]?.poderes?.[ctx.poder ?? 0]?.nombre ?? '', carta: carta.id };
  }
  if (ctx.carta) {
    const carta = definicionDe(estado, ctx.carta);
    return { tipo: 'carta', nombre: carta.nombre, carta: carta.id };
  }
  return { tipo: 'retirada', nombre: '', carta: null };
}

/** Describe cada opción para que la interfaz y la IA no tengan que consultar el estado. */
function describirOpciones(estado: EstadoDuelo, ctx: ContextoEfecto, seleccion: Seleccion, ids: ReadonlySet<string>): OpcionDecision[] {
  const usadas = opcionesDe(estado, ctx, seleccion).filter((o) => ids.has(o.id));
  switch (seleccion.de) {
    case 'pokemon':
      return usadas.map((o): OpcionDecision => {
        const dueno = duenoDe(o.id);
        const zona = estado.jugadores[dueno].activo?.carta === o.id ? 'activo' : 'banca';
        return { tipo: 'pokemon', id: o.id, carta: estado.instancias[o.id] ?? '', dueno, zona };
      });
    case 'energia':
    case 'energiaRetirada': {
      const pokemon = seleccion.de === 'energia' ? resolverRef(estado, ctx, seleccion.en) : estado.jugadores[ctx.jugador].activo;
      if (!pokemon) return [];
      return cartasDeEnergia(estado, pokemon)
        .filter((c) => ids.has(c.id))
        .map((c) => ({
          tipo: 'energia',
          id: c.id,
          pokemon: pokemon.carta,
          tipos: [...c.tipos],
          carta: c.carta === null ? null : (estado.instancias[c.carta] ?? null),
        }));
    }
    case 'ataque': {
      const pokemon = resolverRef(estado, ctx, seleccion.en);
      if (!pokemon) return [];
      const carta = cartaDe(estado, pokemon.carta);
      return usadas.map((o) => ({
        tipo: 'ataque',
        id: o.id,
        pokemon: pokemon.carta,
        indice: Number(o.id),
        nombre: carta.ataques[Number(o.id)]?.nombre ?? '',
      }));
    }
    case 'tipoEnergia':
      return usadas.map((o) => ({ tipo: 'tipoEnergia', id: o.id, energia: o.id as TipoEnergia }));
    case 'cantidad':
      return usadas.map((o) => ({ tipo: 'cantidad', id: o.id, valor: Number(o.id) }));
    default:
      return usadas.map((o) => ({ tipo: 'carta', id: o.id, carta: estado.instancias[o.id] ?? '' }));
  }
}

function crearDecision(
  estado: EstadoDuelo,
  ctx: ContextoEfecto,
  jugador: IdJugador,
  clave: string,
  motivo: string,
  seleccion: Seleccion,
  validas: string[][],
): Decision {
  const ids = new Set(validas.flat());
  const largos = validas.map((v) => v.length);
  return {
    jugador,
    clave,
    motivo,
    que: queSeElige(seleccion),
    fuente: fuenteDe(estado, ctx),
    minimo: Math.min(...largos),
    maximo: Math.max(...largos),
    opciones: describirOpciones(estado, ctx, seleccion, ids),
    validas,
  };
}

const TIPOS_BASICOS: readonly TipoEnergia[] = ['Planta', 'Fuego', 'Agua', 'Rayo', 'Psíquico', 'Lucha'];

/** ¿Los pasos copian ataques (Metronome)? Esos ataques no se pueden copiar, para evitar bucles. */
function copiaAtaques(pasos: readonly Paso[]): boolean {
  return pasos.some((p) => p.tipo === 'copiarAtaque' || (p.tipo === 'moneda' && copiaAtaques([...(p.cara ?? []), ...(p.cruz ?? [])])));
}

/** Opciones agrupadas por equivalencia, en el orden en que aparecen. */
function agrupar(opciones: readonly Opcion[]): Opcion[][] {
  const grupos = new Map<string, Opcion[]>();
  for (const o of opciones) {
    const grupo = grupos.get(o.equivalencia);
    if (grupo) grupo.push(o);
    else grupos.set(o.equivalencia, [o]);
  }
  return [...grupos.values()];
}

/**
 * Combinaciones de entre `minimo` y `maximo` opciones, sin repetir combinaciones equivalentes.
 * `admite` filtra las combinaciones (por cantidad de cada grupo).
 */
function combinaciones(
  opciones: readonly Opcion[],
  minimo: number,
  maximo: number,
  admite: (cuentas: readonly number[], grupos: readonly Opcion[][]) => boolean = () => true,
): string[][] {
  const grupos = agrupar(opciones);
  const resultado: string[][] = [];
  const cuentas: number[] = [];
  const recorrer = (i: number, total: number): void => {
    if (i === grupos.length) {
      if (total >= minimo && admite(cuentas, grupos)) {
        resultado.push(grupos.flatMap((g, j) => g.slice(0, cuentas[j]).map((o) => o.id)));
      }
      return;
    }
    const grupo = grupos[i]!;
    // De más a menos, para que las primeras opciones salgan primero.
    for (let n = Math.min(grupo.length, maximo - total); n >= 0; n--) {
      cuentas[i] = n;
      recorrer(i + 1, total + n);
    }
  };
  recorrer(0, 0);
  // Primero las combinaciones más cortas.
  return resultado.sort((a, b) => a.length - b.length);
}

/** Combinaciones válidas para un paso elegir. */
function validasDe(estado: EstadoDuelo, ctx: ContextoEfecto, seleccion: Seleccion, minimo: number, maximo: number): string[][] {
  const opciones = opcionesDe(estado, ctx, seleccion);
  if (seleccion.de === 'energiaRetirada') {
    // Combinaciones mínimas de cartas de Energía que pagan el coste de retirada.
    const activo = estado.jugadores[ctx.jugador].activo;
    const coste = activo ? costeRetirada(estado, activo) : 0;
    if (coste === 0) return [[]];
    return combinaciones(opciones, 1, coste, (cuentas, grupos) => {
      const unidades = (j: number) => grupos[j]![0]!.unidades;
      const total = cuentas.reduce((s, n, j) => s + n * unidades(j), 0);
      // Paga el coste y no sobra ninguna carta.
      return total >= coste && cuentas.every((n, j) => n === 0 || total - unidades(j) < coste);
    });
  }
  const minimoReal = Math.min(minimo, opciones.length);
  return combinaciones(opciones, minimoReal, Math.min(maximo, opciones.length));
}

// --- Requisitos de los Entrenadores ---

function cumpleRequisito(estado: EstadoDuelo, ctx: ContextoEfecto, requisito: RequisitoEntrenador): boolean {
  const jugador = estado.jugadores[ctx.jugador];
  switch (requisito.tipo) {
    case 'otrasCartasEnMano':
      return jugador.mano.filter((uid) => uid !== ctx.carta).length >= requisito.cantidad;
    case 'hayOpciones':
      return opcionesDe(estado, ctx, requisito.seleccion).length > 0;
    case 'bancaLibre':
      return estado.jugadores[jugadorDeLado(ctx, requisito.lado)].banca.length < MAX_BANCA;
    case 'pokemonEnJuego':
      return enJuego(jugador).length >= requisito.minimo;
    case 'cartasEnMazo':
      return jugador.mazo.length >= requisito.minimo;
    case 'activoConEstado': {
      const e = jugador.activo?.estados;
      return e !== undefined && (e.veneno !== null || e.quemado || e.rotacion !== null);
    }
    case 'usuarioActivo':
      return ctx.usuario !== undefined && jugador.activo?.carta === ctx.usuario;
  }
}

/** Motivo por el que el jugador no puede jugar ahora esa carta de la mano, o null si puede. */
export function motivoNoJugarCarta(estado: EstadoDuelo, indice: IdJugador, uid: string): string | null {
  const jugador = estado.jugadores[indice];
  if (!jugador.mano.includes(uid)) return `La carta ${uid} no está en la mano.`;
  const carta = definicionDe(estado, uid);
  const entrada = REGISTRO[carta.id];
  if (carta.categoria === 'Pokémon') return `${carta.nombre} es un Pokémon: se juega como Básico o como evolución.`;
  if (carta.categoria === 'Energía') {
    if (!entrada?.energiaEspecial) return `${carta.nombre} no se puede jugar.`;
    if (jugador.energiaEspecialJugada) return 'Solo se puede unir una Energía especial por turno.';
    if (enJuego(jugador).length === 0) return 'No tienes Pokémon en juego.';
    const soloEn = entrada.energiaEspecial.soloEn;
    const ctx: ContextoEfecto = { jugador: indice, carta: uid, ataque: null, elecciones: {} };
    return soloEn === undefined || enJuego(jugador).some((p) => cumpleFiltroPokemon(estado, ctx, p, soloEn))
      ? null
      : `No tienes ningún Pokémon al que se pueda unir ${carta.nombre}.`;
  }
  const definicion = entrada?.entrenador;
  if (!definicion) return `${carta.nombre} no está implementada.`;
  if (definicion.cuentaComoPartidario && jugador.partidarioJugado) return 'Solo se puede jugar un Partidario por turno.';
  if (definicion.estadio) return motivoNoJugarEstadio(estado, indice, uid);
  const ctx: ContextoEfecto = { jugador: indice, carta: uid, ataque: null, elecciones: {} };
  const falla = (definicion.requisitos ?? []).find((r) => !cumpleRequisito(estado, ctx, r));
  return falla ? `No se cumplen las condiciones para jugar ${carta.nombre}.` : null;
}

/** Empieza a jugar una carta de la mano (Entrenador o Energía especial) y prepara su cola. */
export function iniciarCarta(estado: EstadoDuelo, indice: IdJugador, uid: string): void {
  const motivo = motivoNoJugarCarta(estado, indice, uid);
  if (motivo) throw new AccionInvalida(motivo);
  const jugador = estado.jugadores[indice];
  const carta = definicionDe(estado, uid);
  const entrada = REGISTRO[carta.id]!;
  jugador.mano = jugador.mano.filter((c) => c !== uid);
  registrar(estado, { tipo: 'jugarCarta', jugador: indice, carta: uid });
  estado.contexto = { jugador: indice, carta: uid, ataque: null, elecciones: {} };

  if (entrada.energiaEspecial) {
    jugador.energiaEspecialJugada = true;
    estado.cola = [
      {
        tipo: 'paso',
        paso: {
          tipo: 'elegir',
          clave: 'destino',
          seleccion: entrada.energiaEspecial.soloEn
            ? { de: 'pokemon', lado: 'propio', zona: 'todos', filtro: entrada.energiaEspecial.soloEn }
            : { de: 'pokemon', lado: 'propio', zona: 'todos' },
          minimo: 1,
          maximo: 1,
          motivo: `Pokémon al que unir ${carta.nombre}`,
        },
      },
      { tipo: 'paso', paso: { tipo: 'unirEnergiaEspecial', clave: 'destino' } },
      { tipo: 'finCarta' },
    ];
    return;
  }
  const definicion = entrada.entrenador!;
  if (definicion.estadio) {
    // Se queda en juego: no pasa por la cola ni va al descarte.
    ponerEstadio(estado, indice, uid);
    estado.contexto = null;
    estado.cola = [];
    return;
  }
  if (definicion.cuentaComoPartidario) jugador.partidarioJugado = true;
  estado.cola = [...definicion.efectos.map((paso): Tarea => ({ tipo: 'paso', paso })), { tipo: 'finCarta' }];
}

/** Empieza la retirada: elegir las Energías que se descartan y cambiar el Activo. */
export function iniciarRetirada(estado: EstadoDuelo, indice: IdJugador, nuevoActivo: string): void {
  estado.contexto = { jugador: indice, carta: null, ataque: null, elecciones: {} };
  estado.cola = [
    {
      tipo: 'paso',
      paso: {
        tipo: 'elegir',
        clave: 'retirada',
        seleccion: { de: 'energiaRetirada' },
        minimo: 0,
        maximo: 0,
        motivo: 'Energías que descartar para retirarse',
      },
    },
    { tipo: 'completarRetirada', nuevoActivo },
  ];
}

// --- Poderes Pokémon ---

/** Clave con la que se apunta el uso de un poder con límite. */
function claveUso(uid: string, indice: number, limite: 'unaVezPorTurno' | 'unaVezPorTurnoJugador', nombre: string): string {
  return limite === 'unaVezPorTurno' ? `${uid}:${indice}` : `jugador:${nombre}`;
}

/** Motivo por el que el jugador no puede usar ahora ese Poder Pokémon, o null si puede. */
export function motivoNoUsarPoder(estado: EstadoDuelo, indice: IdJugador, uid: string, poder: number): string | null {
  const jugador = estado.jugadores[indice];
  const pokemon = pokemonEnJuego(jugador, uid);
  if (!pokemon) return `La carta ${uid} no es un Pokémon tuyo en juego.`;
  const carta = cartaDe(estado, uid);
  const definicion = REGISTRO[carta.id]?.poderes?.[poder];
  if (!definicion || definicion.tipo !== 'activo') return `${carta.nombre} no tiene un Poder Pokémon que se pueda usar.`;
  // Regla de la época de cada tipo de Poder (estadoQueAnulaPoder).
  const anula = estadoQueAnulaPoder(carta.poderes[poder]?.tipo ?? 'Poder Pokémon', pokemon.estados);
  if (anula !== null) return `${definicion.nombre} no se puede usar: ${carta.nombre} está ${anula}.`;
  if (definicion.limite && jugador.poderesUsados.includes(claveUso(uid, poder, definicion.limite, definicion.nombre))) {
    return `${definicion.nombre} ya se usó este turno.`;
  }
  const ctx: ContextoEfecto = { jugador: indice, carta: null, usuario: uid, ataque: null, elecciones: {} };
  const falla = (definicion.requisitos ?? []).find((r) => !cumpleRequisito(estado, ctx, r));
  return falla ? `No se cumplen las condiciones para usar ${definicion.nombre}.` : null;
}

/**
 * Poderes que se activan al jugar la carta desde la mano (Summon Minions, Reel In): si la
 * carta tiene uno, prepara su cola. Devuelve si hay algo que procesar.
 * (Con Pokémon Breeder no se activa: la carta entra dentro del efecto de otra.)
 */
export function iniciarPoderAlJugar(estado: EstadoDuelo, indice: IdJugador, uid: string): boolean {
  const poderes = REGISTRO[cartaDe(estado, uid).id]?.poderes ?? {};
  for (const [i, definicion] of Object.entries(poderes)) {
    if (definicion.tipo !== 'alJugar') continue;
    registrar(estado, { tipo: 'poder', jugador: indice, pokemon: uid, poder: definicion.nombre });
    estado.contexto = { jugador: indice, carta: null, usuario: uid, poder: Number(i), ataque: null, elecciones: {} };
    estado.cola = [...definicion.efectos.map((paso): Tarea => ({ tipo: 'paso', paso })), { tipo: 'finCarta' }];
    return true;
  }
  return false;
}

/** Empieza a usar un Poder Pokémon activo y prepara su cola. */
export function iniciarPoder(estado: EstadoDuelo, indice: IdJugador, uid: string, poder: number): void {
  const motivo = motivoNoUsarPoder(estado, indice, uid, poder);
  if (motivo) throw new AccionInvalida(motivo);
  const definicion = REGISTRO[cartaDe(estado, uid).id]!.poderes![poder]!;
  if (definicion.tipo !== 'activo') return;
  if (definicion.limite) estado.jugadores[indice].poderesUsados.push(claveUso(uid, poder, definicion.limite, definicion.nombre));
  registrar(estado, { tipo: 'poder', jugador: indice, pokemon: uid, poder: definicion.nombre });
  estado.contexto = { jugador: indice, carta: null, usuario: uid, poder, ataque: null, elecciones: {} };
  estado.cola = [...definicion.efectos.map((paso): Tarea => ({ tipo: 'paso', paso })), { tipo: 'finCarta' }];
}

// --- Cola ---

/** Ejecuta la cola hasta vaciarla o hasta que haga falta una decisión. */
export function procesarCola(estado: EstadoDuelo): void {
  while (estado.cola.length > 0 && estado.decision === null) {
    if (estado.fase === 'terminado') {
      estado.cola = [];
      return;
    }
    const tarea = estado.cola.shift()!;
    ejecutarTarea(estado, tarea);
  }
}

/** Responde a la decisión pendiente y sigue con la cola. */
export function decidir(estado: EstadoDuelo, jugador: IdJugador, respuesta: readonly string[]): void {
  const decision = estado.decision;
  if (estado.fase !== 'decision' || !decision) throw new AccionInvalida('No hay ninguna decisión pendiente.');
  if (decision.jugador !== jugador) throw new AccionInvalida(`La decisión le corresponde al jugador ${decision.jugador}.`);
  const clave = [...respuesta].sort().join('|');
  const valida = decision.validas.find((v) => [...v].sort().join('|') === clave);
  if (!valida) throw new AccionInvalida(`Elección no válida para "${decision.motivo}".`);
  estado.decision = null;
  estado.fase = 'turno';
  guardarEleccion(estado, jugador, decision.clave, decision.motivo, decision.que, valida);
  procesarCola(estado);
}

function guardarEleccion(estado: EstadoDuelo, jugador: IdJugador, clave: string, motivo: string, que: QueSeElige, valor: string[]): void {
  contexto(estado).elecciones[clave] = valor;
  registrar(estado, { tipo: 'eleccion', jugador, motivo, que, eleccion: valor });
}

function ejecutarTarea(estado: EstadoDuelo, tarea: Tarea): void {
  switch (tarea.tipo) {
    case 'paso':
      ejecutarPaso(estado, tarea.paso);
      break;
    case 'calcularDano':
      estado.cola.unshift(...prepararDano(estado));
      break;
    case 'danoPrincipal':
      aplicarDanoPrincipal(estado, tarea.base);
      break;
    case 'finAtaque':
      estado.contexto = null;
      trasAtaque(estado);
      break;
    case 'finCarta': {
      const ctx = contexto(estado);
      if (ctx.carta !== null) estado.jugadores[ctx.jugador].descarte.push(ctx.carta);
      estado.contexto = null;
      // Una carta puede dejar un Pokémon fuera de combate (Devolution Spray) o sin Activo (Scoop Up).
      resolverKOs(estado, 'continuarTurno');
      break;
    }
    case 'completarRetirada':
      completarRetirada(estado, tarea.nuevoActivo);
      break;
  }
}

function completarRetirada(estado: EstadoDuelo, nuevoActivo: string): void {
  const ctx = contexto(estado);
  const jugador = estado.jugadores[ctx.jugador];
  const activo = jugador.activo!;
  const i = jugador.banca.findIndex((p) => p.carta === nuevoActivo);
  const nuevo = jugador.banca[i]!;
  const descartadas = quitarCartasDeEnergia(estado, activo, eleccion(ctx, 'retirada'));
  limpiarEstadosYEfectos(activo);
  jugador.banca[i] = activo;
  jugador.activo = nuevo;
  jugador.haRetirado = true;
  estado.contexto = null;
  registrar(estado, { tipo: 'retirar', jugador: ctx.jugador, anterior: activo.carta, nuevo: nuevo.carta, descartadas });
}

// --- Pasos ---

function pasos(...lista: Paso[]): Tarea[] {
  return lista.map((paso) => ({ tipo: 'paso', paso }));
}

/** Quita una carta de la mano, el descarte o el mazo de su dueño. */
/** Saca la carta de la mano, el descarte o el mazo de su dueño y devuelve de dónde salió. */
function sacarCarta(jugador: Jugador, uid: string): ZonaCarta {
  for (const zona of ['mano', 'descarte', 'mazo'] as const) {
    const i = jugador[zona].indexOf(uid);
    if (i !== -1) {
      jugador[zona].splice(i, 1);
      return zona;
    }
  }
  throw new Error(`La carta ${uid} no está en la mano, el descarte ni el mazo.`);
}

/** Pone una carta en la mano de su dueño; con la mano llena (10) va al descarte, como al robar. */
function aLaMano(estado: EstadoDuelo, indice: IdJugador, uid: string, desde: ZonaCarta, publica?: boolean): void {
  const jugador = estado.jugadores[indice];
  const visible = publica ? { publica } : {};
  if (jugador.mano.length >= MAX_MANO) {
    jugador.descarte.push(uid);
    registrar(estado, { tipo: 'moverCarta', jugador: indice, carta: uid, desde, a: 'descarte', ...visible });
    return;
  }
  jugador.mano.push(uid);
  registrar(estado, { tipo: 'moverCarta', jugador: indice, carta: uid, desde, a: 'mano', ...visible });
}

function barajarMazoDe(estado: EstadoDuelo, indice: IdJugador): void {
  const tirada = barajar(estado.rng, estado.jugadores[indice].mazo);
  estado.rng = tirada.rng;
  estado.jugadores[indice].mazo = tirada.valor;
  registrar(estado, { tipo: 'barajar', jugador: indice });
}

/** Cambia el Activo de su dueño por ese Pokémon de la Banca. El anterior va a la Banca y pierde sus estados. */
function cambiarActivo(estado: EstadoDuelo, uid: string): void {
  const dueno = duenoDe(uid);
  const jugador = estado.jugadores[dueno];
  const i = jugador.banca.findIndex((p) => p.carta === uid);
  const nuevo = jugador.banca[i];
  const anterior = jugador.activo;
  if (!nuevo || !anterior) return;
  limpiarEstadosYEfectos(anterior);
  jugador.banca[i] = anterior;
  jugador.activo = nuevo;
  registrar(estado, { tipo: 'cambioActivo', jugador: dueno, anterior: anterior.carta, nuevo: nuevo.carta });
}

function descartarEnergias(estado: EstadoDuelo, ids: readonly string[]): void {
  const porPokemon = new Map<PokemonEnJuego, string[]>();
  for (const id of ids) {
    const pokemon = estado.jugadores
      .flatMap(enJuego)
      .find((p) => cartasDeEnergia(estado, p).some((c) => c.id === id));
    if (pokemon) porPokemon.set(pokemon, [...(porPokemon.get(pokemon) ?? []), id]);
  }
  for (const [pokemon, suyas] of porPokemon) {
    const energias = quitarCartasDeEnergia(estado, pokemon, suyas);
    registrar(estado, { tipo: 'energiaDescartada', carta: pokemon.carta, energias });
  }
}

function curar(estado: EstadoDuelo, pokemon: PokemonEnJuego, cantidad: number | 'todo'): void {
  const curado = Math.min(pokemon.dano, cantidad === 'todo' ? pokemon.dano : cantidad);
  if (curado <= 0) return;
  pokemon.dano -= curado;
  registrar(estado, { tipo: 'curar', carta: pokemon.carta, cantidad: curado });
}

function ejecutarPaso(estado: EstadoDuelo, paso: Paso): void {
  const ctx = contexto(estado);
  const propio = estado.jugadores[ctx.jugador];

  /** En un ataque: ¿el defensor está protegido de los efectos? */
  const defensorProtegido = (): boolean => {
    const { defensor } = ataqueEnCurso(estado);
    if (!proteccionEvitaEfectos(estado, defensor)) return false;
    registrar(estado, { tipo: 'efectoEvitado', carta: defensor.carta });
    return true;
  };

  switch (paso.tipo) {
    // --- Ataques ---
    case 'moneda': {
      const cara = lanzar(estado, ctx.jugador, 'Efecto');
      estado.cola.unshift(...pasos(...((cara ? paso.cara : paso.cruz) ?? [])));
      break;
    }
    case 'anular': {
      // Fuera del cálculo del daño solo puede anular lo que queda del ataque.
      const { atacante, ataque } = ataqueEnCurso(estado);
      const nombre = cartaDe(estado, atacante.carta).ataques[ataque.indice]?.nombre ?? '';
      registrar(estado, { tipo: 'ataqueAnulado', jugador: ctx.jugador, atacante: atacante.carta, ataque: nombre });
      estado.cola = estado.cola.filter((t) => t.tipo === 'finAtaque');
      break;
    }
    case 'sumarDano':
      ataqueEnCurso(estado).ataque.danoExtra += paso.cantidad;
      break;
    case 'estado': {
      if (paso.objetivo !== undefined && paso.objetivo !== 'defensor') {
        // Al propio Pokémon (Frenzied Attack) o desde un Poder o un Entrenador (Pollen Stench, Sleep!).
        const objetivo = resolverRef(estado, ctx, paso.objetivo);
        if (objetivo) aplicarEstado(estado, objetivo, paso.estado, paso.danoVeneno);
        break;
      }
      const { defensor } = ataqueEnCurso(estado);
      if (defensorProtegido()) break;
      aplicarEstado(estado, defensor, paso.estado, paso.danoVeneno);
      // Mirror Move copia también los estados que puso el ataque.
      defensor.efectos.ataqueRecibido?.estados.push(
        paso.danoVeneno === undefined ? { estado: paso.estado } : { estado: paso.estado, danoVeneno: paso.danoVeneno },
      );
      break;
    }
    case 'danoPropio':
      hacerDano(estado, ataqueEnCurso(estado).atacante, paso.cantidad, 'propio');
      break;
    case 'danoBanca': {
      const cumple = (p: PokemonEnJuego) => cumpleFiltroPokemon(estado, ctx, p, paso.filtro);
      if (paso.banca === 'rival' || paso.banca === 'ambas') {
        for (const p of estado.jugadores[otro(ctx.jugador)].banca.filter(cumple)) {
          hacerDano(estado, p, paso.cantidad, 'banca', { desdeRival: true, atacante: ataqueEnCurso(estado).atacante });
        }
      }
      if (paso.banca === 'propia' || paso.banca === 'ambas') {
        for (const p of propio.banca.filter(cumple)) hacerDano(estado, p, paso.cantidad, 'banca');
      }
      break;
    }
    case 'danoElegido': {
      const uid = eleccion(ctx, paso.clave)[0];
      const rival = estado.jugadores[otro(ctx.jugador)];
      const objetivo = enJuego(rival).find((p) => p.carta === uid);
      if (!objetivo) break;
      const { ataque, atacante } = ataqueEnCurso(estado);
      if (objetivo !== rival.activo) {
        hacerDano(estado, objetivo, paso.cantidad, 'banca', { desdeRival: true, atacante });
        break;
      }
      const calculado = calcularDano(
        cartaDe(estado, atacante.carta),
        cartaDe(estado, objetivo.carta),
        paso.cantidad,
        paso.sinDebilidad ? [] : debilidadesDe(estado, objetivo),
      );
      const plusPower = atacante.temporales.filter((t) => t.efecto === 'masDano').reduce((suma, t) => suma + t.cantidad, 0);
      const hecho = hacerDano(estado, objetivo, calculado.dano + plusPower, 'ataque', { debilidad: calculado.debilidad, desdeRival: true, atacante });
      if (hecho > 0) ataque.hizoDano = true;
      break;
    }
    case 'sinAtacarSiguienteTurno': {
      const { atacante } = ataqueEnCurso(estado);
      atacante.efectos.sinAtacar = { turno: estado.turno + 2 };
      break;
    }
    case 'si':
      estado.cola.unshift(...pasos(...(cumpleCondicion(estado, ctx, paso.condicion) ? paso.entonces : (paso.sino ?? []))));
      break;
    case 'descartarTopeMazo': {
      const indice = jugadorDeLado(ctx, paso.lado);
      const jugador = estado.jugadores[indice];
      for (const uid of jugador.mazo.splice(0, paso.cantidad)) {
        jugador.descarte.push(uid);
        registrar(estado, { tipo: 'moverCarta', jugador: indice, carta: uid, desde: 'mazo', a: 'descarte', publica: true });
      }
      break;
    }
    case 'ponerContadores': {
      const objetivo = resolverRef(estado, ctx, paso.objetivo);
      if (objetivo) hacerDano(estado, objetivo, paso.cantidad * 10, 'poder');
      break;
    }
    case 'ponerContadoresATodos': {
      const lado = estado.jugadores[jugadorDeLado(ctx, paso.lado)];
      for (const p of enJuego(lado).filter((q) => cumpleFiltroPokemon(estado, ctx, q, paso.filtro))) hacerDano(estado, p, paso.cantidad * 10, 'poder');
      break;
    }
    case 'unirEnergiaElegida': {
      const destino = resolverRef(estado, ctx, paso.destino);
      const energia = eleccion(ctx, paso.clave)[0] as TipoEnergia | undefined;
      if (!destino || energia === undefined) break;
      destino.energias.push({ tipo: energia, carta: null });
      registrar(estado, { tipo: 'energiaExtra', destino: destino.carta, energia });
      break;
    }
    case 'descartarEnergiaDefensor':
      if (defensorProtegido()) break;
      estado.cola.unshift(
        ...pasos(
          {
            tipo: 'elegir',
            clave: 'energiaDefensor',
            seleccion: { de: 'energia', en: 'defensor' },
            minimo: paso.cantidad,
            maximo: paso.cantidad,
            motivo: 'Energía del Pokémon Defensor que descartar',
          },
          { tipo: 'descartarEnergias', clave: 'energiaDefensor' },
        ),
      );
      break;
    case 'curarPropio': {
      const { atacante, ataque } = ataqueEnCurso(estado);
      if (!paso.siHizoDano || ataque.hizoDano) curar(estado, atacante, paso.cantidad);
      break;
    }
    case 'proteger': {
      const { atacante } = ataqueEnCurso(estado);
      atacante.efectos.proteccion = { tipo: paso.proteccion, turno: estado.turno + 1 };
      registrar(estado, { tipo: 'proteccion', carta: atacante.carta, proteccion: paso.proteccion });
      break;
    }
    case 'monedaAlAtacarDefensor':
      if (!defensorProtegido()) ataqueEnCurso(estado).defensor.efectos.monedaAlAtacar = { turno: estado.turno + 1 };
      break;
    case 'cambiarActivoRival':
      // Desde un ataque, las protecciones del defensor lo evitan; desde un Poder (Drive Off), no.
      if (ctx.ataque !== null && defensorProtegido()) break;
      estado.cola.unshift(
        ...pasos(
          {
            tipo: 'elegir',
            clave: 'cambioRival',
            seleccion: { de: 'pokemon', lado: 'rival', zona: 'banca' },
            minimo: 1,
            maximo: 1,
            elige: paso.eligeRival ? 'rival' : 'propio',
            motivo: 'Pokémon de la Banca rival que pasa a ser el Activo',
          },
          { tipo: 'cambiarActivo', clave: 'cambioRival' },
        ),
      );
      break;
    case 'bloquearAtaqueDefensor':
      if (defensorProtegido()) break;
      estado.cola.unshift(
        ...pasos(
          {
            tipo: 'elegir',
            clave: 'ataqueBloqueado',
            seleccion: { de: 'ataque', en: 'defensor' },
            minimo: 1,
            maximo: 1,
            motivo: 'Ataque del Pokémon Defensor que no podrá usar',
          },
          { tipo: 'bloquearAtaque', clave: 'ataqueBloqueado' },
        ),
      );
      break;
    case 'bloquearAtaque': {
      const { defensor } = ataqueEnCurso(estado);
      const indice = eleccion(ctx, paso.clave)[0];
      if (indice === undefined) break;
      defensor.efectos.ataqueBloqueado = { indice: Number(indice), turno: estado.turno + 1 };
      const nombre = cartaDe(estado, defensor.carta).ataques[Number(indice)]?.nombre ?? '';
      registrar(estado, { tipo: 'ataqueBloqueado', carta: defensor.carta, ataque: nombre });
      break;
    }

    // --- Genéricos ---
    case 'elegir': {
      const maximo = paso.limitarBanca ? Math.min(paso.maximo, MAX_BANCA - propio.banca.length) : paso.maximo;
      const minimo = Math.min(paso.minimo, maximo);
      const validas = validasDe(estado, ctx, paso.seleccion, minimo, maximo);
      const elige = jugadorDeLado(ctx, paso.elige ?? 'propio');
      // Sin preguntar solo si no hay nada que elegir o si la única elección posible es
      // obligada (mínimo igual al máximo). Con «hasta» (mínimo menor que el máximo) siempre
      // se pregunta, aunque haya una sola carta, para poder no elegir nada o quedarse corto.
      const obligada = validas.length === 1 && (minimo === maximo || validas[0]!.length === 0);
      if (validas.length === 0 || obligada) {
        guardarEleccion(estado, elige, paso.clave, paso.motivo, queSeElige(paso.seleccion), validas[0] ?? []);
      } else {
        estado.decision = crearDecision(estado, ctx, elige, paso.clave, paso.motivo, paso.seleccion, validas);
        estado.fase = 'decision';
      }
      break;
    }
    case 'robar': {
      const indice = jugadorDeLado(ctx, paso.lado);
      const cantidad = typeof paso.cantidad === 'number' ? paso.cantidad : Number(eleccion(ctx, paso.cantidad.clave)[0] ?? 0);
      for (let i = 0; i < cantidad; i++) robar(estado, indice);
      break;
    }
    case 'robarHastaTener': {
      const jugador = estado.jugadores[ctx.jugador];
      while (jugador.mano.length < paso.cantidad && jugador.mazo.length > 0) robar(estado, ctx.jugador);
      break;
    }
    case 'barajarManoEnMazo': {
      const indice = jugadorDeLado(ctx, paso.lado);
      const jugador = estado.jugadores[indice];
      const van = jugador.mano.filter((uid) => !paso.soloEntrenadores || definicionDe(estado, uid).categoria === 'Entrenador');
      jugador.mano = jugador.mano.filter((uid) => !van.includes(uid));
      jugador.mazo.push(...van);
      const visible = paso.publica ? { publica: true } : {};
      for (const carta of van) registrar(estado, { tipo: 'moverCarta', jugador: indice, carta, desde: 'mano', a: 'mazo', ...visible });
      barajarMazoDe(estado, indice);
      break;
    }
    case 'descartarMano': {
      const cartas = propio.mano;
      propio.descarte.push(...cartas);
      propio.mano = [];
      registrar(estado, { tipo: 'descartarMano', jugador: ctx.jugador, cartas });
      break;
    }
    case 'mover':
      for (const uid of eleccion(ctx, paso.clave)) {
        const dueno = duenoDe(uid);
        const jugador = estado.jugadores[dueno];
        const desde = sacarCarta(jugador, uid);
        const visible = paso.publica ? { publica: true } : {};
        if (paso.a === 'banca') {
          const pokemon = nuevoPokemon(uid, estado.turno);
          // Revive: daño igual a la mitad de sus PS, redondeado a la decena inferior.
          if (paso.danoMitadPS) pokemon.dano = Math.floor(cartaDe(estado, uid).ps / 20) * 10;
          jugador.banca.push(pokemon);
        } else if (paso.a === 'mano') {
          aLaMano(estado, dueno, uid, desde, paso.publica);
          continue;
        } else {
          jugador[paso.a].push(uid);
        }
        registrar(estado, { tipo: 'moverCarta', jugador: dueno, carta: uid, desde, a: paso.a, ...visible });
      }
      break;
    case 'barajarMazo':
      barajarMazoDe(estado, jugadorDeLado(ctx, paso.lado));
      break;
    case 'ordenarTope': {
      // Se eligen una a una las cartas que irán en cada posición; la última queda sola.
      const n = Math.min(paso.cantidad, propio.mazo.length);
      const tareas: Paso[] = [];
      for (let k = 0; k < n - 1; k++) {
        const clave = `tope${k}`;
        tareas.push(
          {
            tipo: 'elegir',
            clave,
            seleccion: { de: 'topeMazo', desde: k, hasta: n - 1 },
            minimo: 1,
            maximo: 1,
            motivo: `Carta que va en la posición ${k + 1} del mazo`,
          },
          { tipo: 'colocarArriba', clave, posicion: k },
        );
      }
      estado.cola.unshift(...pasos(...tareas));
      break;
    }
    case 'colocarArriba': {
      const uid = eleccion(ctx, paso.clave)[0];
      if (uid === undefined) break;
      propio.mazo.splice(propio.mazo.indexOf(uid), 1);
      propio.mazo.splice(paso.posicion, 0, uid);
      break;
    }
    case 'curar': {
      const pokemon = resolverRef(estado, ctx, paso.objetivo);
      if (pokemon) curar(estado, pokemon, paso.cantidad);
      break;
    }
    case 'quitarEstados': {
      const pokemon = resolverRef(estado, ctx, paso.objetivo);
      if (!pokemon) break;
      const { veneno, quemado, rotacion } = pokemon.estados;
      if (veneno !== null) registrar(estado, { tipo: 'estadoCurado', carta: pokemon.carta, estado: 'envenenado' });
      if (quemado) registrar(estado, { tipo: 'estadoCurado', carta: pokemon.carta, estado: 'quemado' });
      if (rotacion !== null) registrar(estado, { tipo: 'estadoCurado', carta: pokemon.carta, estado: rotacion });
      pokemon.estados = { veneno: null, quemado: false, rotacion: null };
      break;
    }
    case 'descartarEnergias':
      descartarEnergias(estado, eleccion(ctx, paso.clave));
      break;
    case 'descartarEnergiaAtacante': {
      const { atacante } = ataqueEnCurso(estado);
      if (paso.cantidad === 'todas') {
        descartarEnergias(estado, cartasDeEnergia(estado, atacante).map((c) => c.id));
        break;
      }
      const cantidad = paso.cantidad === 'caras' ? (ataqueEnCurso(estado).ataque.caras ?? 0) : paso.cantidad;
      if (cantidad === 0) break;
      const seleccion: Seleccion = {
        de: 'energia',
        en: 'atacante',
        ...(paso.tipoEnergia === undefined ? {} : { tipo: paso.tipoEnergia }),
        ...(paso.soloBasica ? { soloBasica: true } : {}),
      };
      estado.cola.unshift(
        ...pasos(
          { tipo: 'elegir', clave: 'coste', seleccion, minimo: cantidad, maximo: cantidad, motivo: 'Energías que descartar' },
          { tipo: 'descartarEnergias', clave: 'coste' },
        ),
      );
      break;
    }
    case 'cambiarActivo': {
      const uid = eleccion(ctx, paso.clave)[0];
      if (uid !== undefined) cambiarActivo(estado, uid);
      break;
    }
    case 'objetoTemporal': {
      const pokemon = resolverRef(estado, ctx, paso.objetivo);
      if (!pokemon || ctx.carta === null) break;
      const turno = paso.hasta === 'finTurno' ? estado.turno : estado.turno + 1;
      pokemon.temporales.push({ carta: ctx.carta, efecto: paso.efecto, cantidad: paso.cantidad, turno });
      registrar(estado, { tipo: 'objetoTemporal', carta: ctx.carta, pokemon: pokemon.carta });
      ctx.carta = null;
      break;
    }
    case 'evolucionarSaltando': {
      const carta = eleccion(ctx, paso.claveCarta)[0];
      const uid = eleccion(ctx, paso.clavePokemon)[0];
      const pokemon = uid === undefined ? undefined : buscarPokemon(estado, uid)?.pokemon;
      if (carta === undefined || !pokemon) break;
      propio.mano = propio.mano.filter((c) => c !== carta);
      pokemon.debajo.push(pokemon.carta);
      pokemon.carta = carta;
      pokemon.turnoEnJuego = estado.turno;
      limpiarEstadosYEfectos(pokemon);
      registrar(estado, { tipo: 'evolucionar', jugador: ctx.jugador, carta, sobre: uid! });
      break;
    }
    case 'desevolucionar': {
      const fase = eleccion(ctx, paso.claveFase)[0];
      const pokemon = enJuego(propio).find((p) => p.carta === fase || p.debajo.includes(fase ?? ''));
      if (fase === undefined || !pokemon) break;
      const pila = [...pokemon.debajo, pokemon.carta];
      const i = pila.indexOf(fase);
      const descartadas = pila.slice(i);
      propio.descarte.push(...descartadas);
      pokemon.carta = pila[i - 1]!;
      pokemon.debajo = pila.slice(0, i - 1);
      // Como al evolucionar: sin estados ni efectos de ataques.
      limpiarEstadosYEfectos(pokemon);
      registrar(estado, { tipo: 'desevolucionar', jugador: ctx.jugador, pokemon: pokemon.carta, descartadas });
      // Double Rainbow Energy: se descarta si el Pokémon deja de estar evolucionado.
      const sobran = cartasDeEnergia(estado, pokemon).filter((c) => {
        const soloEn = c.carta === null ? undefined : REGISTRO[definicionDe(estado, c.carta).id]?.energiaEspecial?.soloEn;
        return soloEn !== undefined && !cumpleFiltroPokemon(estado, ctx, pokemon, soloEn);
      });
      if (sobran.length > 0) descartarEnergias(estado, sobran.map((c) => c.id));
      break;
    }
    case 'devolverAMano': {
      const uid = eleccion(ctx, paso.clave)[0];
      const encontrado = uid === undefined ? undefined : buscarPokemon(estado, uid);
      if (!encontrado) break;
      const { pokemon, dueno } = encontrado;
      const jugador = estado.jugadores[dueno];
      const [basico, ...evoluciones] = [...pokemon.debajo, pokemon.carta];
      const descartadas = [...evoluciones, ...cartasUnidas(pokemon)];
      jugador.descarte.push(...descartadas);
      if (jugador.activo === pokemon) jugador.activo = null;
      else jugador.banca = jugador.banca.filter((p) => p !== pokemon);
      // Si era el Activo, su dueño elige otro en finCarta, como tras un KO.
      registrar(estado, { tipo: 'devolverAMano', jugador: dueno, carta: basico!, descartadas });
      aLaMano(estado, dueno, basico!, 'juego');
      break;
    }
    case 'centroPokemon':
      for (const p of enJuego(propio).filter((p) => p.dano > 0)) {
        curar(estado, p, 'todo');
        const ids = cartasDeEnergia(estado, p).map((c) => c.id);
        if (ids.length > 0) descartarEnergias(estado, ids);
      }
      break;
    case 'unirEnergiaEspecial': {
      const uid = eleccion(ctx, paso.clave)[0];
      const pokemon = uid === undefined ? undefined : buscarPokemon(estado, uid)?.pokemon;
      const carta = ctx.carta;
      if (!pokemon || carta === null) break;
      const especial = REGISTRO[definicionDe(estado, carta).id]?.energiaEspecial;
      const comodin = especial?.comodin;
      for (const tipo of especial?.aporta ?? []) pokemon.energias.push(comodin ? { tipo, carta, comodin: [...comodin] } : { tipo, carta });
      registrar(estado, { tipo: 'unirEnergiaEspecial', jugador: ctx.jugador, destino: pokemon.carta, carta });
      ctx.carta = null;
      break;
    }
    case 'copiarAtaque':
      estado.cola.unshift(
        ...pasos(
          {
            tipo: 'elegir',
            clave: 'copia',
            seleccion: { de: 'ataque', en: 'defensor', copiable: true },
            minimo: 1,
            maximo: 1,
            motivo: 'Ataque del Pokémon Defensor que copiar',
          },
          { tipo: 'ejecutarCopia', clave: 'copia' },
        ),
      );
      break;
    case 'ejecutarCopia': {
      const { ataque, defensor } = ataqueEnCurso(estado);
      const indice = eleccion(ctx, paso.clave)[0];
      if (indice === undefined) break;
      const carta = cartaDe(estado, defensor.carta);
      ataque.copia = { carta: carta.id, indice: Number(indice) };
      registrar(estado, { tipo: 'ataqueCopiado', carta: defensor.carta, ataque: carta.ataques[Number(indice)]?.nombre ?? '' });
      // El ataque copiado se resuelve como uno propio, sin coste ni requisitos.
      estado.cola.unshift({ tipo: 'calcularDano' });
      break;
    }
    case 'espejo': {
      const { atacante, defensor } = ataqueEnCurso(estado);
      const recibido = atacante.efectos.ataqueRecibido;
      if (!recibido || recibido.turno !== estado.turno - 1) break;
      // El resultado final: el mismo daño (sin volver a aplicar la Debilidad) y los mismos estados.
      hacerDano(estado, defensor, recibido.dano, 'ataque', { desdeRival: true, atacante });
      if (recibido.estados.length > 0 && !defensorProtegido()) {
        for (const e of recibido.estados) aplicarEstado(estado, defensor, e.estado, e.danoVeneno);
      }
      break;
    }
    case 'destinoCompartido': {
      const { atacante } = ataqueEnCurso(estado);
      atacante.efectos.destinoCompartido = { turno: estado.turno + 1 };
      break;
    }
    case 'cambiarDebilidadDefensor': {
      const { defensor } = ataqueEnCurso(estado);
      if (cartaDe(estado, defensor.carta).debilidades.length === 0 || defensorProtegido()) break;
      estado.cola.unshift(
        ...pasos(
          {
            tipo: 'elegir',
            clave: 'debilidad',
            seleccion: { de: 'tipoEnergia' },
            minimo: 1,
            maximo: 1,
            motivo: 'Nueva Debilidad del Pokémon Defensor',
          },
          { tipo: 'fijarDebilidad', clave: 'debilidad' },
        ),
      );
      break;
    }
    case 'fijarDebilidad': {
      const { defensor } = ataqueEnCurso(estado);
      const tipo = eleccion(ctx, paso.clave)[0] as TipoEnergia | undefined;
      if (tipo === undefined) break;
      defensor.efectos.debilidad = tipo;
      registrar(estado, { tipo: 'debilidadCambiada', carta: defensor.carta, debilidad: tipo });
      break;
    }

    // --- Poderes Pokémon ---
    case 'moverDano': {
      const origen = resolverRef(estado, ctx, { clave: paso.origen });
      const destino = resolverRef(estado, ctx, { clave: paso.destino });
      if (!origen || !destino || origen.dano < 10) break;
      origen.dano -= 10;
      destino.dano += 10;
      registrar(estado, { tipo: 'contadorMovido', de: origen.carta, a: destino.carta });
      break;
    }
    case 'moverEnergia': {
      const id = eleccion(ctx, paso.clave)[0];
      const destino = resolverRef(estado, ctx, paso.destino);
      // El origen puede ser propio (Energy Trans) o el defensor (Magnetic Lines).
      const origen = [...enJuego(propio), ...enJuego(estado.jugadores[otro(ctx.jugador)])].find((p) =>
        cartasDeEnergia(estado, p).some((c) => c.id === id),
      );
      if (id === undefined || !destino || !origen) break;
      if (ctx.ataque && origen.carta === ctx.ataque.defensor && defensorProtegido()) break;
      // Todas las elegidas del mismo origen (Power Shift mueve varias): se quitan sin descartarlas y se unen al destino.
      const ids = new Set(eleccion(ctx, paso.clave));
      const cartas = cartasDeEnergia(estado, origen).filter((c) => ids.has(c.id));
      const indices = new Set(cartas.flatMap((c) => (c.carta === null ? [Number(c.id.split('/e')[1])] : [])));
      const especiales = new Set(cartas.flatMap((c) => (c.carta === null ? [] : [c.carta])));
      origen.energias = origen.energias.filter((e, i) => (e.carta === null ? !indices.has(i) : !especiales.has(e.carta)));
      const tipos = cartas.flatMap((c) => c.tipos);
      for (const c of cartas) for (const tipo of c.tipos) destino.energias.push({ tipo, carta: c.carta });
      registrar(estado, { tipo: 'energiaMovida', de: origen.carta, a: destino.carta, energias: tipos });
      break;
    }
    case 'descartarEstadio': {
      const elegido = eleccion(ctx, paso.clave)[0];
      if (elegido !== undefined && estado.estadio?.carta === elegido) descartarEstadio(estado);
      break;
    }
    case 'unirEnergiaExtra': {
      const destino = resolverRef(estado, ctx, paso.destino);
      if (!destino) break;
      destino.energias.push({ tipo: paso.energia, carta: null });
      registrar(estado, { tipo: 'energiaExtra', destino: destino.carta, energia: paso.energia });
      break;
    }
    case 'energiaComoTipo': {
      const usuario = resolverRef(estado, ctx, 'usuario');
      if (!usuario) break;
      usuario.efectos.energiaComo = { tipo: paso.energia, turno: estado.turno };
      registrar(estado, { tipo: 'energiaComo', carta: usuario.carta, energia: paso.energia });
      break;
    }
    case 'convertirEnEnergia': {
      const usuario = resolverRef(estado, ctx, 'usuario');
      const destino = resolverRef(estado, ctx, { clave: paso.claveDestino });
      const tipo = eleccion(ctx, paso.claveTipo)[0] as TipoEnergia | undefined;
      if (!usuario || !destino || tipo === undefined) break;
      // Queda fuera de combate: el rival suma sus puntos.
      const rival = otro(ctx.jugador);
      const puntos = puntosPorKO(cartaDe(estado, usuario.carta));
      propio.descarte.push(...usuario.debajo, ...cartasUnidas(usuario));
      if (propio.activo === usuario) propio.activo = null;
      else propio.banca = propio.banca.filter((p) => p !== usuario);
      estado.jugadores[rival].puntos += puntos;
      registrar(estado, { tipo: 'ko', jugador: ctx.jugador, carta: usuario.carta, puntosPara: rival, puntos });
      // Y pasa a ser una Energía de 2 unidades del tipo elegido.
      destino.energias.push({ tipo, carta: usuario.carta }, { tipo, carta: usuario.carta });
      registrar(estado, { tipo: 'convertidoEnEnergia', jugador: ctx.jugador, carta: usuario.carta, destino: destino.carta, energia: tipo });
      break;
    }
    default: {
      const desconocido: never = paso;
      throw new Error(`Paso desconocido: ${JSON.stringify(desconocido)}`);
    }
  }
}
