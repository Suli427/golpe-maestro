// Estadios: un Estadio compartido en juego, 1 por turno, sin repetir el nombre del que hay, y el
// anterior al descarte de quien lo jugó. Team Aqua Hideout, Team Magma Hideout y Knock Over.
import { describe, expect, it } from 'vitest';
import { elegirAccion } from '../ai/ia';
import { EQUILIBRADA } from '../ai/pesos';
import { accionesLegales } from './legales';
import { ID, aplicarAccion, estadoDePrueba } from './pruebas/ayudas';
import { vistaJugador } from './vista';

const AQUA_HIDEOUT = 'ex4-78';
const MAGMA_HIDEOUT = 'ex4-83';
const SPHEAL = 'ex4-56'; // Team Aqua's Spheal, retirada 1
const ARON = 'ex4-58'; // Team Magma's Aron, Básico
const RHYHORN = 'ex4-68'; // Team Magma's Rhyhorn: Ram y Knock Over (Lucha + Incoloro)

const jugar = (jugador: 0 | 1, carta: string) => ({ tipo: 'jugarCarta' as const, jugador, carta });

describe('Estadios', () => {
  it('se quedan en juego, compartidos; el siguiente descarta el anterior a la pila de quien lo jugó', () => {
    let e = estadoDePrueba({
      jugadores: [{ activo: ID.machop, mano: [MAGMA_HIDEOUT, AQUA_HIDEOUT] }, { activo: ID.machop, mano: [AQUA_HIDEOUT] }],
      jugadorActual: 1,
    });
    // El rival juega Team Aqua Hideout: queda en juego, no en su descarte.
    e = aplicarAccion(e, jugar(1, 'j1-02'));
    expect(e.estadio).toEqual({ carta: 'j1-02', dueno: 1 });
    expect(e.jugadores[1].descarte).toEqual([]);
    expect(e.registro).toContainEqual({ tipo: 'estadio', jugador: 1, carta: 'j1-02' });
    // Los dos lo ven.
    expect(vistaJugador(e, 0).estadio).toEqual({ carta: 'j1-02', dueno: 1 });
    expect(vistaJugador(e, 0).cartas['j1-02']).toBe(AQUA_HIDEOUT);

    e = aplicarAccion(e, { tipo: 'pasar', jugador: 1 });
    // No se puede jugar uno con el mismo nombre que el que está en juego.
    expect(accionesLegales(e)).not.toContainEqual(jugar(0, 'j0-03'));
    // Team Magma Hideout lo sustituye: Team Aqua Hideout va al descarte del rival.
    e = aplicarAccion(e, jugar(0, 'j0-02'));
    expect(e.estadio).toEqual({ carta: 'j0-02', dueno: 0 });
    expect(e.jugadores[1].descarte).toEqual(['j1-02']);
    expect(e.registro).toContainEqual({ tipo: 'estadioDescartado', jugador: 1, carta: 'j1-02' });
    // Solo 1 Estadio por turno: ya no puede jugar Team Aqua Hideout aunque el nombre sea otro.
    expect(accionesLegales(e)).not.toContainEqual(jugar(0, 'j0-03'));
  });

  it('el límite de 1 por turno se renueva en el turno siguiente del jugador', () => {
    let e = estadoDePrueba({
      jugadores: [{ activo: ID.machop, mano: [MAGMA_HIDEOUT, AQUA_HIDEOUT], mazo: [ID.rattata, ID.rattata] }, { activo: ID.machop, mazo: [ID.rattata] }],
    });
    e = aplicarAccion(e, jugar(0, 'j0-02'));
    e = aplicarAccion(e, { tipo: 'pasar', jugador: 0 });
    e = aplicarAccion(e, { tipo: 'pasar', jugador: 1 });
    expect(accionesLegales(e)).toContainEqual(jugar(0, 'j0-03'));
  });

  it('Team Aqua Hideout: los Pokémon sin «Team Aqua» en el nombre pagan 1 Energía más para retirarse', () => {
    const conHideout = (activo: string) => {
      let e = estadoDePrueba({
        jugadores: [{ activo: { id: activo, energias: ['Lucha'] }, banca: [ID.rattata], mano: [AQUA_HIDEOUT] }, { activo: ID.machop }],
      });
      e = aplicarAccion(e, jugar(0, 'j0-03'));
      return e;
    };
    // Machop (retirada 1) con 1 Energía ya no puede retirarse.
    const machop = conHideout(ID.machop);
    expect(accionesLegales(machop).some((a) => a.tipo === 'retirar')).toBe(false);
    expect(() => aplicarAccion(machop, { tipo: 'retirar', jugador: 0, nuevoActivo: 'j0-02' })).toThrow('Retirar cuesta 2');
    // Team Aqua's Spheal (retirada 1) sí.
    expect(accionesLegales(conHideout(SPHEAL)).some((a) => a.tipo === 'retirar')).toBe(true);
  });

  it('Team Magma Hideout: un Básico sin «Team Magma» jugado desde la mano recibe 1 contador', () => {
    let e = estadoDePrueba({
      jugadores: [{ activo: ID.machop, mano: [MAGMA_HIDEOUT, ID.rattata, ARON] }, { activo: ID.machop }],
    });
    e = aplicarAccion(e, jugar(0, 'j0-02'));
    e = aplicarAccion(e, { tipo: 'jugarBasico', jugador: 0, carta: 'j0-03' });
    e = aplicarAccion(e, { tipo: 'jugarBasico', jugador: 0, carta: 'j0-04' });
    const [rattata, aron] = e.jugadores[0].banca;
    expect(rattata?.dano).toBe(10);
    expect(aron?.dano).toBe(0);
    expect(e.registro).toContainEqual({ tipo: 'dano', carta: 'j0-03', dano: 10, debilidad: false, origen: 'estadio' });
  });

  describe('Knock Over', () => {
    const conEstadio = (dueno: 0 | 1) => {
      let e = estadoDePrueba({
        jugadores: [
          { activo: { id: RHYHORN, energias: ['Lucha', 'Lucha'] }, mano: dueno === 0 ? [AQUA_HIDEOUT] : [] },
          { activo: ID.machop, banca: [ID.rattata], mano: dueno === 1 ? [AQUA_HIDEOUT] : [] },
        ],
        jugadorActual: dueno,
      });
      e = aplicarAccion(e, jugar(dueno, dueno === 0 ? 'j0-02' : 'j1-03'));
      if (dueno === 1) e = aplicarAccion(e, { tipo: 'pasar', jugador: 1 });
      return e;
    };

    it('pregunta si descartar el Estadio (puedes no descartarlo) y lo descarta si lo eliges', () => {
      let e = aplicarAccion(conEstadio(1), { tipo: 'atacar', jugador: 0, ataque: 1 });
      expect(e.decision?.que).toBe('estadio');
      expect(e.decision?.validas).toEqual([[], ['j1-03']]);
      e = aplicarAccion(e, { tipo: 'decidir', jugador: 0, eleccion: ['j1-03'] });
      expect(e.estadio).toBeNull();
      expect(e.jugadores[1].descarte).toContain('j1-03');
    });

    it('sin elegir nada, el Estadio sigue en juego', () => {
      let e = aplicarAccion(conEstadio(1), { tipo: 'atacar', jugador: 0, ataque: 1 });
      e = aplicarAccion(e, { tipo: 'decidir', jugador: 0, eleccion: [] });
      expect(e.estadio?.carta).toBe('j1-03');
    });

    it('sin Estadio en juego no pregunta nada', () => {
      const e = estadoDePrueba({ jugadores: [{ activo: { id: RHYHORN, energias: ['Lucha', 'Lucha'] } }, { activo: ID.machop }] });
      const tras = aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 1 });
      expect(tras.decision).toBeNull();
      expect(tras.jugadores[1].activo?.dano).toBe(10);
    });

    it('la IA descarta el Estadio que la perjudica y se queda el que perjudica al rival', () => {
      // Team Aqua Hideout encarece la retirada de Rhyhorn (Magma) y la de Machop y Rattata del rival.
      const decidir = (e: ReturnType<typeof conEstadio>) => {
        const tras = aplicarAccion(e, { tipo: 'atacar', jugador: 0, ataque: 1 });
        return elegirAccion(vistaJugador(tras, 0), accionesLegales(tras), EQUILIBRADA).accion;
      };
      // Perjudica a 2 rivales y a 1 propio: se queda.
      expect(decidir(conEstadio(1))).toEqual({ tipo: 'decidir', jugador: 0, eleccion: [] });
    });
  });

  it('la IA solo juega un Estadio que la favorece', () => {
    const elegir = (propio: string, rival: string) => {
      const e = estadoDePrueba({ jugadores: [{ activo: propio, mano: [AQUA_HIDEOUT] }, { activo: rival }] });
      return elegirAccion(vistaJugador(e, 0), accionesLegales(e), EQUILIBRADA).accion;
    };
    // Team Aqua Hideout con Spheal (Aqua) contra Machop: le favorece.
    expect(elegir(SPHEAL, ID.machop)).toEqual(jugar(0, 'j0-02'));
    // Con Machop contra Spheal: le perjudica, no lo juega.
    expect(elegir(ID.machop, SPHEAL)).not.toEqual(jugar(0, 'j0-02'));
  });
});
