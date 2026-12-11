// Acciones legales en un estado, para la IA y la interfaz.
// Toda acción que devuelve esta función se puede aplicar con aplicarAccion sin error.

import type { Accion } from './acciones';
import { comprobarAtaque } from './ataque';
import { cartaDe, enJuego, esBasico, inmovilizado } from './consultas';
import { motivoNoEvolucion } from './duelo';
import { costeRetirada } from './estadio';
import { motivoNoJugarCarta, motivoNoUsarPoder } from './interprete';
import { MAX_BANCA } from './reglas';
import type { EstadoDuelo, IdJugador } from './tipos';

/** Todos los subconjuntos de `lista` con como mucho `max` elementos, respetando el orden. */
function subconjuntos<T>(lista: readonly T[], max: number): T[][] {
  const resultado: T[][] = [[]];
  for (const elemento of lista) {
    const nuevos = resultado.filter((s) => s.length < max).map((s) => [...s, elemento]);
    resultado.push(...nuevos);
  }
  return resultado;
}

function accionesPreparacion(estado: EstadoDuelo, indice: IdJugador): Accion[] {
  const jugador = estado.jugadores[indice];
  if (jugador.preparado) return [];
  const basicos = jugador.mano.filter((uid) => esBasico(estado, uid));
  return basicos.flatMap((activo) =>
    subconjuntos(
      basicos.filter((uid) => uid !== activo),
      MAX_BANCA,
    ).map((banca): Accion => ({ tipo: 'colocarInicial', jugador: indice, activo, banca })),
  );
}

function accionesTurno(estado: EstadoDuelo): Accion[] {
  const indice = estado.jugadorActual;
  const jugador = estado.jugadores[indice];
  const acciones: Accion[] = [];
  const propios = enJuego(jugador);

  if (jugador.energiaDisponible !== null) {
    for (const p of propios) acciones.push({ tipo: 'unirEnergia', jugador: indice, destino: p.carta });
  }

  if (jugador.banca.length < MAX_BANCA) {
    for (const uid of jugador.mano) {
      if (esBasico(estado, uid)) acciones.push({ tipo: 'jugarBasico', jugador: indice, carta: uid });
    }
  }

  for (const p of propios) {
    cartaDe(estado, p.carta).poderes.forEach((_, poder) => {
      if (motivoNoUsarPoder(estado, indice, p.carta, poder) === null) {
        acciones.push({ tipo: 'usarPoder', jugador: indice, pokemon: p.carta, poder });
      }
    });
  }

  for (const uid of jugador.mano) {
    if (motivoNoJugarCarta(estado, indice, uid) === null) acciones.push({ tipo: 'jugarCarta', jugador: indice, carta: uid });
  }

  for (const uid of jugador.mano) {
    if (esBasico(estado, uid)) continue;
    for (const p of propios) {
      if (motivoNoEvolucion(estado, indice, uid, p.carta) === null) {
        acciones.push({ tipo: 'evolucionar', jugador: indice, carta: uid, objetivo: p.carta });
      }
    }
  }

  const activo = jugador.activo;
  if (activo) {
    const carta = cartaDe(estado, activo.carta);
    if (!jugador.haRetirado && !inmovilizado(activo) && activo.energias.length >= costeRetirada(estado, activo)) {
      for (const p of jugador.banca) acciones.push({ tipo: 'retirar', jugador: indice, nuevoActivo: p.carta });
    }
    carta.ataques.forEach((_, i) => {
      // Solo los ataques implementados que se pueden usar ahora.
      if ('definicion' in comprobarAtaque(estado, indice, i)) {
        acciones.push({ tipo: 'atacar', jugador: indice, ataque: i });
      }
    });
  }

  acciones.push({ tipo: 'pasar', jugador: indice });
  return acciones;
}

export function accionesLegales(estado: EstadoDuelo): Accion[] {
  switch (estado.fase) {
    case 'preparacion':
      return [...accionesPreparacion(estado, 0), ...accionesPreparacion(estado, 1)];
    case 'turno':
      return accionesTurno(estado);
    case 'decision': {
      const decision = estado.decision;
      if (!decision) return [];
      return decision.validas.map((eleccion): Accion => ({ tipo: 'decidir', jugador: decision.jugador, eleccion }));
    }
    case 'sustituirActivo':
      return estado.pendientesSustituir.flatMap((indice) =>
        estado.jugadores[indice].banca.map((p): Accion => ({ tipo: 'elegirActivo', jugador: indice, carta: p.carta })),
      );
    case 'terminado':
      return [];
  }
}
