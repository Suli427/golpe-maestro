import { describe, expect, it } from 'vitest';
import type { Carta, CartaPokemon, TipoEnergia } from '../../cards/catalogo';
import {
  accionesLegalesDe,
  aplicarAccion,
  crearDuelo,
  crearRng,
  enteroEntre,
  quienActua,
  vistaJugador,
  type Accion,
  type EstadoDuelo,
  type PokemonEnJuego,
} from '../../engine';
import { MAZO_AGUA_PSIQUICO, MAZO_FUEGO_PLANTA, MAZO_PODERES_AGUA, MAZO_PODERES_PLANTA } from '../../engine/pruebas/mazos';
import { MAZOS_RUN_A, cartasDe } from '../../story/mazos';
import { cartaDeCatalogo } from '../catalogo';
import { accionesUtiles, energiasQueFaltan, fraseEnergiasQueFaltan, guiaDelTurno, motivoAtaque } from './guia';
import { itLargo } from '../../testsLargos';

const mazo = (clave: keyof typeof MAZOS_RUN_A) => ({ cartas: cartasDe(MAZOS_RUN_A[clave].lista), tipos: MAZOS_RUN_A[clave].tiposEnergia });

/** Parejas de mazos de la run A y de las pruebas del motor (con efectos y Poderes). */
const PAREJAS: { mazos: [Carta[], Carta[]]; tipos: [TipoEnergia[], TipoEnergia[]] }[] = [
  ...(
    [
      ['inicial', 'recluta'],
      ['inicialLucha', 'comandante'],
      ['giovanni', 'inicial'],
      ['comandante', 'giovanni'],
    ] as const
  ).map(([a, b]) => ({ mazos: [mazo(a).cartas, mazo(b).cartas] as [Carta[], Carta[]], tipos: [mazo(a).tipos, mazo(b).tipos] as [TipoEnergia[], TipoEnergia[]] })),
  { mazos: [MAZO_FUEGO_PLANTA, MAZO_AGUA_PSIQUICO], tipos: [['Fuego', 'Planta'], ['Agua', 'Psíquico']] },
  { mazos: [MAZO_PODERES_AGUA, MAZO_PODERES_PLANTA], tipos: [['Agua', 'Psíquico', 'Rayo'], ['Planta', 'Fuego', 'Lucha']] },
];

/** Juega una partida al azar y llama a `revisar` antes de cada acción de turno. */
function jugarAlAzar(estadoInicial: EstadoDuelo, semilla: number, revisar: (estado: EstadoDuelo, jugador: 0 | 1) => void) {
  let estado = estadoInicial;
  let rng = crearRng(semilla);
  let poderesEsteTurno = 0;
  let turno = estado.turno;
  for (let paso = 0; paso < 5000 && estado.fase !== 'terminado'; paso++) {
    const jugador = quienActua(estado)[0]!;
    if (estado.fase === 'turno') revisar(estado, jugador);
    if (estado.turno !== turno) {
      turno = estado.turno;
      poderesEsteTurno = 0;
    }
    let legales = accionesLegalesDe(estado, jugador);
    // Los Poderes que se repiten sin fin (Damage Swap, Energy Trans): como mucho 3 por turno.
    if (poderesEsteTurno >= 3 && legales.some((a) => a.tipo !== 'usarPoder')) legales = legales.filter((a) => a.tipo !== 'usarPoder');
    const tirada = enteroEntre(rng, 0, legales.length - 1);
    rng = tirada.rng;
    const accion = legales[tirada.valor]!;
    if (accion.tipo === 'usarPoder') poderesEsteTurno++;
    estado = aplicarAccion(estado, accion).estado;
  }
  return estado;
}

describe('Guía del turno: motivo de los ataques', () => {
  itLargo('en partidas al azar, motivoAtaque es null exactamente cuando el ataque es legal', () => {
    let comprobados = 0;
    let conMotivo = 0;
    for (const [n, pareja] of PAREJAS.entries()) {
      for (let semilla = 0; semilla < 4; semilla++) {
        const inicial = crearDuelo({ mazos: pareja.mazos, tiposEnergia: pareja.tipos, semilla: semilla * 31 + n });
        const final = jugarAlAzar(inicial, semilla + 500 + n * 7, (estado, jugador) => {
          const vista = vistaJugador(estado, jugador);
          const legales = accionesLegalesDe(estado, jugador);
          const activo = vista.jugadores[jugador].activo;
          if (!activo) return;
          const carta = cartaDeCatalogo(vista.cartas[activo.carta]!) as CartaPokemon;
          carta.ataques.forEach((_, i) => {
            const legal = legales.some((a) => a.tipo === 'atacar' && a.ataque === i);
            const motivo = motivoAtaque(vista, i, legales);
            comprobados++;
            if (motivo !== null) conMotivo++;
            expect(motivo === null, `${carta.nombre}, ataque ${i}, turno ${estado.turno}: ${motivo}`).toBe(legal);
            if (motivo !== null) expect(motivo).toMatch(/\.$/);
          });
        });
        expect(final.fase).toBe('terminado');
      }
    }
    // Las partidas pasan por ataques disponibles y no disponibles.
    expect(comprobados).toBeGreaterThan(500);
    expect(conMotivo).toBeGreaterThan(50);
    expect(comprobados - conMotivo).toBeGreaterThan(50);
  }, 30_000);

  it('cuenta las Energías que faltan por tipo y de cualquier tipo', () => {
    expect(fraseEnergiasQueFaltan(energiasQueFaltan([], ['Lucha']))).toBe('Falta 1 Energía Lucha.');
    expect(fraseEnergiasQueFaltan(energiasQueFaltan(['Lucha'], ['Lucha', 'Lucha', 'Lucha']))).toBe('Faltan 2 Energías Lucha.');
    expect(fraseEnergiasQueFaltan(energiasQueFaltan(['Agua'], ['Lucha', 'Incoloro', 'Incoloro']))).toBe('Faltan 2 Energías: 1 Lucha y 1 de cualquier tipo.');
    expect(fraseEnergiasQueFaltan(energiasQueFaltan([], ['Incoloro']))).toBe('Falta 1 Energía de cualquier tipo.');
    expect(fraseEnergiasQueFaltan(energiasQueFaltan([], ['Fuego', 'Agua', 'Incoloro']))).toBe('Faltan 3 Energías: 1 Fuego, 1 Agua y 1 de cualquier tipo.');
  });
});

/** Duelo de la run A ya en el primer turno del humano (jugador 0), con el Activo dado. */
function enTurno(): EstadoDuelo {
  let estado = crearDuelo({ mazos: [mazo('inicialLucha').cartas, mazo('recluta').cartas], tiposEnergia: [['Lucha'], ['Planta']], semilla: 3 });
  // Preparación: cada jugador coloca el primer Básico posible y confirma.
  for (let i = 0; i < 20 && estado.fase === 'preparacion'; i++) {
    const jugador = quienActua(estado)[0]!;
    const legales = accionesLegalesDe(estado, jugador);
    const colocar = legales.find((a) => a.tipo === 'colocarInicial');
    const accion = estado.jugadores[jugador].activo ? (legales.find((a) => a.tipo !== 'colocarInicial') ?? colocar) : colocar;
    estado = aplicarAccion(estado, accion!).estado;
  }
  return estado;
}

/** Hasta el turno del jugador 0 en el que tenga Energía para unir (pasando el resto de turnos). */
function hastaUnirEnergia(): EstadoDuelo {
  let estado = enTurno();
  for (let i = 0; i < 20; i++) {
    const jugador = quienActua(estado)[0]!;
    const legales = accionesLegalesDe(estado, jugador);
    if (jugador === 0 && legales.some((a) => a.tipo === 'unirEnergia')) return estado;
    estado = aplicarAccion(estado, legales.find((a) => a.tipo === 'pasar') ?? legales[0]!).estado;
  }
  throw new Error('No se ha llegado.');
}

describe('Guía del turno: frase y pasos', () => {
  it('con Energía en la Zona pide unirla y marca el paso de Energía', () => {
    const estado = hastaUnirEnergia();
    const vista = vistaJugador(estado, 0);
    const legales = accionesLegalesDe(estado, 0);
    const guia = guiaDelTurno(vista, legales, null)!;
    expect(guia.frase).toBe('Une una Energía a un Pokémon');
    expect(guia.pasos.map((p) => [p.nombre, p.estado])[0]).toEqual(['Energía', 'actual']);
    expect(guiaDelTurno(vista, legales, { tipo: 'zona' })!.frase).toBe('Toca un Pokémon con borde dorado para unirle la Energía');
  });

  it('sin nada útil que hacer, todos los pasos están listos y pide terminar', () => {
    const estado = hastaUnirEnergia();
    const vista = vistaJugador(estado, 0);
    const soloPasar: Accion[] = [{ tipo: 'pasar', jugador: 0 }];
    const guia = guiaDelTurno(vista, soloPasar, null)!;
    expect(guia.frase).toBe('Termina el turno');
    expect(guia.pasos.every((p) => p.estado === 'listo')).toBe(true);
    expect(accionesUtiles(soloPasar)).toEqual([]);
    const conAtaque: Accion[] = [...soloPasar, { tipo: 'atacar', jugador: 0, ataque: 0 }];
    expect(guiaDelTurno(vista, conAtaque, null)!.frase).toBe('Ataca o termina el turno');
    expect(guiaDelTurno(vista, conAtaque, null)!.pasos.at(-1)!.estado).toBe('actual');
  });

  it('fuera de tu turno no hay guía', () => {
    const estado = hastaUnirEnergia();
    expect(guiaDelTurno(vistaJugador(estado, 1), accionesLegalesDe(estado, 1), null)).toBeNull();
  });

  it('el motivo da una pista si unir la Energía de la Zona al Activo deja el ataque listo', () => {
    const estado = hastaUnirEnergia();
    const vista = vistaJugador(estado, 0);
    const legales = accionesLegalesDe(estado, 0);
    const activo = vista.jugadores[0].activo as PokemonEnJuego;
    const carta = cartaDeCatalogo(vista.cartas[activo.carta]!) as CartaPokemon;
    const i = carta.ataques.findIndex((a) => a.coste.length === activo.energias.length + 1);
    expect(i, `Ningún ataque de ${carta.nombre} cuesta una Energía más de las que tiene`).not.toBe(-1);
    const motivo = motivoAtaque(vista, i, legales)!;
    expect(motivo).toMatch(/^Falta 1 Energía/);
    expect(motivo).toMatch(/Si unes la Energía de la Zona a .+, podrás usar .+ este turno\.$/);
  });
});
