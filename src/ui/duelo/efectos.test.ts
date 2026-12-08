import { describe, expect, it } from 'vitest';
import type { EventoVisible } from '../../engine';
import { efectosDeEventos } from './efectos';

const sinId = (lista: ReturnType<typeof efectosDeEventos>) => lista.map(({ id: _id, ...resto }) => resto);

describe('Efectos visuales del duelo', () => {
  it('daño, KO y Energía unida salen de sus eventos', () => {
    const eventos: EventoVisible[] = [
      { tipo: 'unirEnergia', jugador: 0, destino: 'a', energia: 'Lucha' },
      { tipo: 'unirEnergiaEspecial', jugador: 0, destino: 'a', carta: 'dce' },
      { tipo: 'dano', carta: 'b', dano: 50, debilidad: true, origen: 'ataque' },
      { tipo: 'dano', carta: 'c', dano: 0, debilidad: false, origen: 'ataque' },
      { tipo: 'ko', jugador: 1, carta: 'b', puntosPara: 0, puntos: 1 },
    ];
    expect(sinId(efectosDeEventos(eventos, 0))).toEqual([
      { tipo: 'energia', carta: 'a', energia: 'Lucha' },
      { tipo: 'energia', carta: 'a', energia: null },
      { tipo: 'dano', carta: 'b', valor: 50, debilidad: true },
      { tipo: 'ko', carta: 'b', jugador: 1 },
    ]);
  });

  it('las monedas seguidas de un jugador se juntan en un efecto', () => {
    const eventos: EventoVisible[] = [
      { tipo: 'moneda', jugador: 0, cara: true, motivo: 'x' },
      { tipo: 'moneda', jugador: 0, cara: false, motivo: 'x' },
      { tipo: 'moneda', jugador: 1, cara: true, motivo: 'y' },
    ];
    expect(sinId(efectosDeEventos(eventos, 0))).toEqual([
      { tipo: 'monedas', jugador: 0, caras: [true, false] },
      { tipo: 'monedas', jugador: 1, caras: [true] },
    ]);
  });

  it('solo anima las cartas que llegan a tu mano, no las que roba el rival', () => {
    const eventos: EventoVisible[] = [
      { tipo: 'robar', jugador: 0, carta: 'm1' },
      { tipo: 'robar', jugador: 1, carta: null },
      { tipo: 'moverCarta', jugador: 0, carta: 'm2', desde: 'descarte', a: 'mano' },
      { tipo: 'moverCarta', jugador: 0, carta: 'm3', desde: 'mano', a: 'descarte' },
    ];
    expect(sinId(efectosDeEventos(eventos, 0))).toEqual([
      { tipo: 'llegaMano', carta: 'm1' },
      { tipo: 'llegaMano', carta: 'm2' },
    ]);
  });

  it('cada efecto tiene un id distinto, para que la animación empiece de nuevo', () => {
    const eventos: EventoVisible[] = [{ tipo: 'dano', carta: 'b', dano: 10, debilidad: false, origen: 'veneno' }];
    const [a] = efectosDeEventos(eventos, 0);
    const [b] = efectosDeEventos(eventos, 0);
    expect(a!.id).not.toBe(b!.id);
  });
});
