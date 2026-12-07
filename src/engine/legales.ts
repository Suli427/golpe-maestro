// Acciones legales en un estado, para la IA y la interfaz.
// Toda acción que devuelve esta función se puede aplicar con aplicarAccion sin error.

import type { Accion } from './acciones';
import { cartaDe, esBasico } from './duelo';
import { MAX_BANCA, ataqueSoportado, puedePagar } from './reglas';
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
  const enJuego = [jugador.activo, ...jugador.banca].filter((p) => p !== null);

  if (jugador.energiaDisponible !== null) {
    for (const p of enJuego) acciones.push({ tipo: 'unirEnergia', jugador: indice, destino: p.carta });
  }

  if (jugador.banca.length < MAX_BANCA) {
    for (const uid of jugador.mano) {
      if (esBasico(estado, uid)) acciones.push({ tipo: 'jugarBasico', jugador: indice, carta: uid });
    }
  }

  const activo = jugador.activo;
  if (activo) {
    const carta = cartaDe(estado, activo.carta);
    if (!jugador.haRetirado && activo.energias.length >= carta.costeRetirada) {
      for (const p of jugador.banca) acciones.push({ tipo: 'retirar', jugador: indice, nuevoActivo: p.carta });
    }
    carta.ataques.forEach((ataque, i) => {
      // Los ataques no soportados todavía no se ofrecen.
      if (ataqueSoportado(ataque) && puedePagar(activo.energias, ataque.coste)) {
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
    case 'sustituirActivo': {
      const indice = estado.pendienteSustituir;
      if (indice === null) return [];
      return estado.jugadores[indice].banca.map(
        (p): Accion => ({ tipo: 'elegirActivo', jugador: indice, carta: p.carta }),
      );
    }
    case 'terminado':
      return [];
  }
}
