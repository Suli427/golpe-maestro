// Vista por jugador, filtro de eventos, decisiones tipadas e ids de instancia sin información.
import { describe, expect, it } from 'vitest';
import { aplicarAccion as aplicarMotor, crearDuelo as crearMotor } from './duelo';
import { ID, aplicarAccion, carta, crearDuelo, estadoDePrueba, type EstadoPrueba, type JugadorDePrueba } from './pruebas/ayudas';
import { MAZO_LUCHA_AGUA, MAZO_FUEGO_RAYO } from './pruebas/mazos';
import type { Decision, IdJugador } from './tipos';
import { accionesLegalesDe, esDecisionPropia, eventosVisibles, quienActua, vistaJugador } from './vista';

const NEUTRO = 'base1-18'; // Dragonair
const DCE = 'base1-96';
const duelo = (j0: JugadorDePrueba, j1: JugadorDePrueba, jugadorActual: IdJugador = 0): EstadoPrueba =>
  estadoDePrueba({ jugadores: [j0, j1], jugadorActual });
const decisionDe = (e: EstadoPrueba): Decision => {
  if (!e.decision) throw new Error('No hay decisión');
  return e.decision;
};

function dueloNuevo(semilla: number) {
  return crearDuelo({ mazos: [MAZO_LUCHA_AGUA, MAZO_FUEGO_RAYO], tiposEnergia: [['Lucha', 'Agua'], ['Fuego', 'Rayo']], semilla });
}

/** Prepara los dos jugadores con su primera colocación legal. */
function preparado(semilla: number): EstadoPrueba {
  let e = dueloNuevo(semilla);
  for (const jugador of [0, 1] as const) e = aplicarAccion(e, accionesLegalesDe(e, jugador)[0]!);
  return e;
}

describe('ids de instancia', () => {
  it('se asignan al azar: no siguen el orden de la lista del mazo ni el del mazo barajado', () => {
    const lista = MAZO_LUCHA_AGUA.map((c) => c.id);
    const ordenes = new Set<string>();
    for (let semilla = 1; semilla <= 10; semilla++) {
      const e = crearMotor({ mazos: [MAZO_LUCHA_AGUA, MAZO_FUEGO_RAYO], tiposEnergia: [['Lucha'], ['Fuego']], semilla });
      const propios = Array.from({ length: 20 }, (_, i) => `j0-${String(i + 1).padStart(2, '0')}`);
      // Son exactamente j0-01..j0-20 y cada uno es una carta del mazo.
      expect([...e.jugadores[0].mano, ...e.jugadores[0].mazo].sort()).toEqual(propios);
      expect(propios.map((uid) => e.instancias[uid]).sort()).toEqual([...lista].sort());
      // El número no sigue el orden de la lista ni la posición en el mazo barajado.
      expect(propios.map((uid) => e.instancias[uid])).not.toEqual(lista);
      expect([...e.jugadores[0].mano, ...e.jugadores[0].mazo]).not.toEqual(propios);
      ordenes.add(propios.map((uid) => e.instancias[uid]).join());
    }
    // Cada semilla da una asignación distinta.
    expect(ordenes.size).toBe(10);
  });
});

describe('aplicarAccion devuelve los eventos nuevos', () => {
  it('el estado no guarda registro y cada acción trae solo sus eventos', () => {
    const e = crearMotor({ mazos: [MAZO_LUCHA_AGUA, MAZO_FUEGO_RAYO], tiposEnergia: [['Lucha'], ['Fuego']], semilla: 3 });
    expect('registro' in e).toBe(false);
    const primera = aplicarMotor(e, accionesLegalesDe(e, 0)[0]!);
    const segunda = aplicarMotor(primera.estado, accionesLegalesDe(primera.estado, 1)[0]!);
    expect(primera.eventos).toEqual([]);
    expect(segunda.eventos[0]).toEqual({ tipo: 'inicioTurno', turno: 1, jugador: segunda.estado.primerJugador });
    expect('registro' in segunda.estado).toBe(false);
  });
});

describe('vistaJugador', () => {
  it('muestra la mano propia y solo cuántas cartas tiene el rival en la mano y en el mazo', () => {
    const e = preparado(5);
    const vista = vistaJugador(e, 0);
    const texto = JSON.stringify(vista);
    expect(vista.mano).toEqual(e.jugadores[0].mano);
    expect(vista.jugadores[1].cartasEnMano).toBe(e.jugadores[1].mano.length);
    expect(vista.jugadores[1].cartasEnMazo).toBe(e.jugadores[1].mazo.length);
    expect(vista.jugadores[0].cartasEnMazo).toBe(e.jugadores[0].mazo.length);
    // Ni la semilla, ni los mazos, ni la mano rival.
    expect(texto).not.toContain('rng');
    expect(texto).not.toContain('semilla');
    for (const uid of [...e.jugadores[1].mano, ...e.jugadores[1].mazo, ...e.jugadores[0].mazo]) {
      expect(texto).not.toContain(`"${uid}"`);
    }
    // El mapa de cartas cubre lo visible: mano propia y campo de los dos.
    for (const uid of [...e.jugadores[0].mano, e.jugadores[1].activo!.carta]) expect(vista.cartas[uid]).toBe(e.instancias[uid]);
    expect(vista.definiciones[e.instancias[e.jugadores[1].activo!.carta]!]).toBeDefined();
  });

  it('en la preparación no se ve el campo rival', () => {
    let e = dueloNuevo(5);
    e = aplicarAccion(e, accionesLegalesDe(e, 1)[0]!);
    expect(e.fase).toBe('preparacion');
    expect(quienActua(e)).toEqual([0]);
    const vista = vistaJugador(e, 0);
    expect(vista.jugadores[1].activo).toBeNull();
    expect(vista.jugadores[1].preparado).toBe(true);
    expect(vistaJugador(e, 1).jugadores[1].activo).not.toBeNull();
  });

  it('la decisión es completa para quien decide y sin opciones para el rival', () => {
    // Computer Search: j0-02; se descartan 2 de la mano y se busca en el mazo.
    const e = duelo({ activo: ID.machop, mano: ['base1-71', ID.rattata, ID.diglett, ID.hitmonchan], mazo: [ID.machop, 'base1-94'] }, { activo: ID.rattata });
    const e2 = aplicarAccion(e, { tipo: 'jugarCarta', jugador: 0, carta: 'j0-02' });
    const propia = vistaJugador(e2, 0).decision;
    const ajena = vistaJugador(e2, 1).decision;
    expect(esDecisionPropia(propia)).toBe(true);
    expect(esDecisionPropia(ajena)).toBe(false);
    expect(ajena).toEqual({ jugador: 0, motivo: 'Cartas que descartar', que: 'mano', fuente: { tipo: 'carta', nombre: 'Computer Search', carta: 'base1-71' } });
    expect(vistaJugador(e2, 0).cartaEnCurso).toBe('j0-02');
    expect(quienActua(e2)).toEqual([0]);
    expect(accionesLegalesDe(e2, 1)).toEqual([]);
  });
});

describe('eventosVisibles', () => {
  it('el rival no ve qué carta se roba', () => {
    const e = preparado(7);
    const quien = e.jugadorActual;
    const { estado, eventos } = aplicarMotor(e, { tipo: 'pasar', jugador: quien });
    const robo = eventos.find((ev) => ev.tipo === 'robar');
    expect(robo).toBeDefined();
    const roba = estado.jugadorActual;
    const propios = eventosVisibles(estado, eventos, roba);
    const ajenos = eventosVisibles(estado, eventos, quien);
    expect(propios.eventos).toContainEqual(robo);
    expect(ajenos.eventos).toContainEqual({ tipo: 'robar', jugador: roba, carta: null });
    if (robo?.tipo === 'robar') {
      expect(propios.cartas[robo.carta]).toBe(estado.instancias[robo.carta]);
      expect(ajenos.cartas[robo.carta]).toBeUndefined();
    }
  });

  it('las cartas buscadas en el mazo y la elección quedan ocultas para el rival', () => {
    const e = duelo({ activo: ID.machop, mano: ['base1-71', ID.rattata, ID.diglett, ID.hitmonchan], mazo: [ID.machop, 'base1-94'] }, { activo: ID.rattata });
    const e2 = aplicarAccion(e, { tipo: 'jugarCarta', jugador: 0, carta: 'j0-02' });
    const e3 = aplicarAccion(e2, { tipo: 'decidir', jugador: 0, eleccion: ['j0-03', 'j0-04'] });
    const { eventos } = aplicarMotor(e3, { tipo: 'decidir', jugador: 0, eleccion: ['j0-06'] });
    const rival = eventosVisibles(e3, eventos, 1).eventos;
    const propio = eventosVisibles(e3, eventos, 0).eventos;
    expect(propio).toContainEqual({ tipo: 'moverCarta', jugador: 0, carta: 'j0-06', desde: 'mazo', a: 'mano' });
    expect(rival).toContainEqual({ tipo: 'moverCarta', jugador: 0, carta: null, desde: 'mazo', a: 'mano' });
    expect(rival).toContainEqual(expect.objectContaining({ tipo: 'eleccion', que: 'mazo', eleccion: null }));
    // El descarte de la mano sí se ve.
    const descartes = eventosVisibles(e2, aplicarMotor(e2, { tipo: 'decidir', jugador: 0, eleccion: ['j0-03', 'j0-04'] }).eventos, 1);
    expect(descartes.eventos).toContainEqual({ tipo: 'moverCarta', jugador: 0, carta: 'j0-03', desde: 'mano', a: 'descarte' });
    expect(descartes.cartas['j0-03']).toBe(ID.rattata);
  });

  it('Pokémon Trader enseña las dos cartas al rival', () => {
    // j0-02 Trader, j0-03 Rattata (mano), j0-04 Diglett (mazo)
    const e = duelo({ activo: ID.machop, mano: ['base1-77', ID.rattata], mazo: [ID.diglett] }, { activo: ID.rattata });
    const { estado, eventos } = aplicarMotor(e, { tipo: 'jugarCarta', jugador: 0, carta: 'j0-02' });
    const rival = eventosVisibles(estado, eventos, 1);
    expect(rival.eventos).toContainEqual({ tipo: 'moverCarta', jugador: 0, carta: 'j0-04', desde: 'mazo', a: 'mano', publica: true });
    expect(rival.eventos).toContainEqual({ tipo: 'moverCarta', jugador: 0, carta: 'j0-03', desde: 'mano', a: 'mazo', publica: true });
    expect(rival.cartas['j0-04']).toBe(ID.diglett);
  });
});

describe('decisiones tipadas', () => {
  it('Fire Spin: Energías con su tipo y su carta', () => {
    // j0-01 Charizard con 4 Fuego y una DCE (j0-02).
    const e = duelo({ activo: { id: ID.charizard, energias: ['Fuego', 'Fuego', 'Fuego', 'Fuego'], especiales: [DCE] } }, { activo: NEUTRO });
    const d = decisionDe(aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 0 }));
    expect(d.que).toBe('energia');
    expect(d.fuente).toEqual({ tipo: 'ataque', nombre: 'Fire Spin', carta: ID.charizard });
    expect([d.minimo, d.maximo]).toEqual([2, 2]);
    expect(d.opciones).toEqual([
      { tipo: 'energia', id: 'j0-01/e0', pokemon: 'j0-01', tipos: ['Fuego'], carta: null },
      { tipo: 'energia', id: 'j0-01/e1', pokemon: 'j0-01', tipos: ['Fuego'], carta: null },
      { tipo: 'energia', id: 'j0-02', pokemon: 'j0-01', tipos: ['Incoloro', 'Incoloro'], carta: DCE },
    ]);
  });

  it('Energy Removal: Pokémon rivales y después sus Energías', () => {
    const e = duelo(
      { activo: ID.machop, mano: ['base1-92'] },
      { activo: { id: NEUTRO, energias: ['Agua'] }, banca: [{ id: ID.rattata, especiales: [DCE] }] },
    );
    const e2 = aplicarAccion(e, { tipo: 'jugarCarta', jugador: 0, carta: 'j0-02' });
    const d = decisionDe(e2);
    expect(d.que).toBe('pokemon');
    expect(d.fuente).toEqual({ tipo: 'carta', nombre: 'Energy Removal', carta: 'base1-92' });
    expect(d.opciones).toEqual([
      { tipo: 'pokemon', id: 'j1-01', carta: NEUTRO, dueno: 1, zona: 'activo' },
      { tipo: 'pokemon', id: 'j1-02', carta: ID.rattata, dueno: 1, zona: 'banca' },
    ]);
  });

  it('Metronome: ataques del Defensor con su nombre', () => {
    const e = duelo({ activo: { id: ID.clefairy, energias: ['Agua', 'Agua', 'Agua'] } }, { activo: ID.hitmonchan });
    const d = decisionDe(aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 1 }));
    expect(d.que).toBe('ataque');
    expect(d.fuente.nombre).toBe('Metronome');
    expect(d.opciones).toEqual([
      { tipo: 'ataque', id: '0', pokemon: 'j1-01', indice: 0, nombre: 'Jab' },
      { tipo: 'ataque', id: '1', pokemon: 'j1-01', indice: 1, nombre: 'Special Punch' },
    ]);
  });

  it('Buzzap: tipos de Energía, con el poder como fuente', () => {
    const e = duelo({ activo: 'base1-21', banca: [ID.machop] }, { activo: NEUTRO });
    const d = decisionDe(aplicarAccion(e, { tipo: 'usarPoder', jugador: 0, pokemon: 'j0-01', poder: 0 }));
    expect(d.que).toBe('tipoEnergia');
    expect(d.fuente).toEqual({ tipo: 'poder', nombre: 'Buzzap', carta: 'base1-21' });
    expect(d.opciones.map((o) => (o.tipo === 'tipoEnergia' ? o.energia : null))).toEqual(['Planta', 'Fuego', 'Agua', 'Rayo', 'Psíquico', 'Lucha']);
  });

  it('incluye las cartas que quedan en tu mazo, ordenadas por id, pero no las del rival', () => {
    const e = estadoDePrueba({
      jugadores: [
        { activo: ID.machop, mazo: [ID.rattata, ID.machop, 'base1-94'] },
        { activo: ID.machop, mazo: ['base1-91', 'base1-91'] },
      ],
    });
    const vista = vistaJugador(e, 0);
    expect(vista.mazoPropio).toEqual([ID.rattata, ID.machop, 'base1-94'].sort());
    // Sin ids de instancia: no dice qué carta va en qué posición.
    for (const uid of e.jugadores[0].mazo) expect(vista.cartas[uid]).toBeUndefined();
    expect(vista.definiciones['base1-94']?.nombre).toBe('Potion');
    expect(vista.definiciones['base1-91']).toBeUndefined();
    expect(vistaJugador(e, 1).mazoPropio).toEqual(['base1-91', 'base1-91']);
  });

  it('las opciones del mazo no revelan su orden', () => {
    // El mazo tiene Potion encima de Machop; las opciones salen ordenadas por carta.
    const e = duelo({ activo: ID.machop, mano: ['base1-71', ID.rattata, ID.diglett, ID.hitmonchan], mazo: ['base1-94', ID.machop] }, { activo: ID.rattata });
    const e2 = aplicarAccion(aplicarAccion(e, { tipo: 'jugarCarta', jugador: 0, carta: 'j0-02' }), { tipo: 'decidir', jugador: 0, eleccion: ['j0-03', 'j0-04'] });
    expect(decisionDe(e2).opciones.map((o) => (o.tipo === 'carta' ? o.carta : null))).toEqual([ID.machop, 'base1-94']);
    expect(carta('base1-94').nombre).toBe('Potion');
  });
});
