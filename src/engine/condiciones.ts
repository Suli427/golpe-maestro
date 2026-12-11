// Condiciones de los pasos `si` y de los cálculos `masSi` (src/cards/efectos.ts).

import type { Condicion } from '../cards/efectos';
import { buscarPokemon, cartaDe, cartasDeEnergia, definicionDe, otro } from './consultas';
import type { ContextoEfecto, EstadoDuelo } from './tipos';

/** ¿Depende de una elección hecha durante el efecto? Esas no se comprueban antes del daño. */
export function dependeDeEleccion(condicion: Condicion): boolean {
  return condicion.tipo === 'elegido' || condicion.tipo === 'elegidoConNombre';
}

export function cumpleCondicion(estado: EstadoDuelo, ctx: ContextoEfecto, condicion: Condicion): boolean {
  const defensor = ctx.ataque ? buscarPokemon(estado, ctx.ataque.defensor)?.pokemon : undefined;
  const atacante = ctx.ataque ? buscarPokemon(estado, ctx.ataque.atacante)?.pokemon : undefined;
  switch (condicion.tipo) {
    case 'defensorConEstado': {
      if (!defensor) return false;
      const { veneno, quemado, rotacion } = defensor.estados;
      switch (condicion.estado) {
        case undefined:
          return veneno !== null || quemado || rotacion !== null;
        case 'envenenado':
          return veneno !== null;
        case 'quemado':
          return quemado;
        default:
          return rotacion === condicion.estado;
      }
    }
    case 'defensorConContadores':
      return defensor !== undefined && defensor.dano >= condicion.minimo * 10;
    case 'defensorEx':
      return defensor !== undefined && cartaDe(estado, defensor.carta).esEx === true;
    case 'defensorConNombre':
      return defensor !== undefined && cartaDe(estado, defensor.carta).nombre.includes(condicion.nombre);
    case 'masCartasEnManoQueRival':
      return estado.jugadores[ctx.jugador].mano.length > estado.jugadores[otro(ctx.jugador)].mano.length;
    case 'atacanteConEnergia':
      return atacante !== undefined && cartasDeEnergia(estado, atacante).some((c) => !condicion.soloBasica || c.carta === null);
    case 'elegido':
      return (ctx.elecciones[condicion.clave] ?? []).length > 0;
    case 'elegidoConNombre': {
      const uid = ctx.elecciones[condicion.clave]?.[0];
      return uid !== undefined && definicionDe(estado, uid).nombre.includes(condicion.nombre);
    }
  }
}
