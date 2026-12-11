// Textos del duelo: colores de los tipos y descripción en español de los eventos visibles.

import type { TipoEnergia } from '../../cards/catalogo';
import type { EstadoEspecial } from '../../cards/efectos';
import type { EventoVisible, IdJugador, Resultado } from '../../engine';
import { cartaDeCatalogo, textoDe } from '../catalogo';

export const HUMANO: IdJugador = 0;
export const IA: IdJugador = 1;

export const COLOR_TIPO: Record<TipoEnergia, string> = {
  Planta: '#4CAF50',
  Fuego: '#E8643C',
  Agua: '#3D8BFD',
  Rayo: '#F2C230',
  Psíquico: '#9A5BD6',
  Lucha: '#B5713C',
  Oscuro: '#5B5F7A',
  Metálico: '#A3ADB8',
  Incoloro: '#C9C9C9',
};

export const NOMBRE_ESTADO: Record<EstadoEspecial, string> = {
  envenenado: 'Envenenado',
  quemado: 'Quemado',
  dormido: 'Dormido',
  paralizado: 'Paralizado',
  confundido: 'Confundido',
};

const NOMBRE_PROTECCION = {
  dano: 'evitará el daño de los ataques',
  todo: 'evitará el daño y los efectos de los ataques',
  danoHasta30: 'evitará el daño de 30 o menos',
} as const;

/**
 * Nombre visible de una instancia de carta, si se conoce, y de sus ataques y Poderes
 * (el motor los nombra en inglés, tal como están impresos).
 */
export type Nombres = ((uid: string | null | undefined) => string) & {
  ataque(uid: string, ingles: string): string;
  poder(uid: string, ingles: string): string;
};

export function crearNombres(conocidas: Readonly<Record<string, string>>): Nombres {
  const traducir = (uid: string, ingles: string, de: 'ataques' | 'poderes') => {
    const id = conocidas[uid];
    if (!id) return ingles;
    const carta = cartaDeCatalogo(id);
    if (carta.categoria !== 'Pokémon') return ingles;
    const i = carta[de].findIndex((a) => a.nombre === ingles);
    return textoDe(id)[de][i]?.nombre ?? ingles;
  };
  return Object.assign(
    (uid: string | null | undefined) => {
      const id = uid ? conocidas[uid] : undefined;
      return id ? textoDe(id).nombre : 'una carta';
    },
    {
      ataque: (uid: string, ingles: string) => traducir(uid, ingles, 'ataques'),
      poder: (uid: string, ingles: string) => traducir(uid, ingles, 'poderes'),
    },
  );
}

/** Elige la forma en segunda persona (tú) o en tercera (el rival). */
const segun = (jugador: IdJugador, tu: string, rival: string) => (jugador === HUMANO ? tu : rival);

export function textoResultado(resultado: Resultado): 'victoria' | 'derrota' | 'empate' {
  if (resultado.tipo === 'empate') return 'empate';
  return resultado.ganador === HUMANO ? 'victoria' : 'derrota';
}

/** Describe un evento visible para el humano; null si no merece una línea. */
export function describirEvento(evento: EventoVisible, n: Nombres): string | null {
  switch (evento.tipo) {
    case 'inicioTurno':
      return `Turno ${evento.turno}: ${segun(evento.jugador, 'te toca', 'le toca al rival')}`;
    case 'robar':
      return evento.carta === null ? 'El rival roba una carta' : `Robas ${n(evento.carta)}`;
    case 'sinRobar':
      return evento.motivo === 'mazoVacio'
        ? segun(evento.jugador, 'No robas: tu mazo está vacío', 'El rival no roba: su mazo está vacío')
        : null;
    case 'robarDescartada':
      return `${segun(evento.jugador, 'Tienes la mano llena', 'El rival tiene la mano llena')}: ${n(evento.carta)} va al descarte`;
    case 'energiaGenerada':
      return segun(evento.jugador, `Tu Zona genera Energía ${evento.energia}`, `La Zona rival genera Energía ${evento.energia}`);
    case 'energiaPerdida':
      return null;
    case 'unirEnergia':
      return `${segun(evento.jugador, 'Unes', 'El rival une')} Energía ${evento.energia} a ${n(evento.destino)}`;
    case 'unirEnergiaEspecial':
      return `${segun(evento.jugador, 'Unes', 'El rival une')} ${n(evento.carta)} a ${n(evento.destino)}`;
    case 'jugarBasico':
      return `${segun(evento.jugador, 'Bajas', 'El rival baja')} a ${n(evento.carta)} a la Banca`;
    case 'jugarCarta':
      return `${segun(evento.jugador, 'Juegas', 'El rival juega')} ${n(evento.carta)}`;
    case 'estadio':
      return `${n(evento.carta)} queda en juego como Estadio`;
    case 'estadioDescartado':
      return `${n(evento.carta)} se descarta`;
    case 'eleccion':
      return null;
    case 'evolucionar':
      return `${n(evento.sobre)} evoluciona a ${n(evento.carta)}`;
    case 'retirar':
      return `${segun(evento.jugador, 'Retiras', 'El rival retira')} a ${n(evento.anterior)}; ${n(evento.nuevo)} pasa a ser el Activo`;
    case 'cambioActivo':
      return `${n(evento.nuevo)} pasa a ser el Activo ${segun(evento.jugador, 'tuyo', 'rival')}`;
    case 'moverCarta': {
      const carta = evento.carta === null ? 'una carta' : n(evento.carta);
      const destino = { mano: 'a la mano', descarte: 'al descarte', mazo: 'al mazo', banca: 'a la Banca' }[evento.a];
      return `${carta} ${segun(evento.jugador, '', 'del rival ')}va ${destino}`.replace('  ', ' ');
    }
    case 'barajar':
      return segun(evento.jugador, 'Barajas tu mazo', 'El rival baraja su mazo');
    case 'descartarMano':
      return segun(evento.jugador, 'Descartas tu mano', 'El rival descarta su mano');
    case 'objetoTemporal':
      return `${n(evento.carta)} se une a ${n(evento.pokemon)}`;
    case 'objetoDescartado':
      return `${n(evento.carta)} se descarta`;
    case 'desevolucionar':
      return `${n(evento.pokemon)} vuelve a una fase anterior`;
    case 'devolverAMano':
      return `${n(evento.carta)} vuelve a la mano`;
    case 'moneda':
      return `Moneda (${evento.motivo}): ${evento.cara ? 'cara' : 'cruz'}`;
    case 'ataque':
      return `${n(evento.atacante)} usa ${n.ataque(evento.atacante, evento.ataque)}`;
    case 'ataqueFallido':
      return `${n(evento.atacante)} falla ${n.ataque(evento.atacante, evento.ataque)}${evento.motivo === 'confundido' ? ' por la confusión' : ''}`;
    case 'ataqueAnulado':
      return `${n.ataque(evento.atacante, evento.ataque)} no hace nada`;
    case 'ataqueBloqueado':
      return `${n(evento.carta)} no podrá usar ${n.ataque(evento.carta, evento.ataque)}`;
    case 'dano': {
      const origen = { ataque: '', propio: ' (a sí mismo)', banca: ' (Banca)', veneno: ' por el veneno', quemadura: ' por la quemadura', poder: ' (Poder)', estadio: ' (Estadio)' }[
        evento.origen
      ];
      return `${n(evento.carta)} recibe ${evento.dano} de daño${evento.debilidad ? ' (Debilidad)' : ''}${origen}`;
    }
    case 'poder':
      return `${segun(evento.jugador, 'Usas', 'El rival usa')} ${n.poder(evento.pokemon, evento.poder)}`;
    case 'contadorMovido':
      return `Un contador de daño pasa de ${n(evento.de)} a ${n(evento.a)}`;
    case 'energiaMovida':
      return `Energía ${evento.energias.join(', ')} pasa de ${n(evento.de)} a ${n(evento.a)}`;
    case 'energiaExtra':
      return `${n(evento.destino)} recibe Energía ${evento.energia}`;
    case 'energiaComo':
      return `Las Energías de ${n(evento.carta)} cuentan como ${evento.energia}`;
    case 'convertidoEnEnergia':
      return `${n(evento.carta)} pasa a ser Energía ${evento.energia} de ${n(evento.destino)}`;
    case 'destinoCompartido':
      return `${n(evento.atacante)} cae con ${n(evento.carta)}`;
    case 'debilidadCambiada':
      return `La Debilidad de ${n(evento.carta)} pasa a ser ${evento.debilidad}`;
    case 'ataqueCopiado':
      return `Copia ${evento.ataque}`;
    case 'danoEvitado':
      return `${n(evento.carta)} evita ${evento.dano} de daño`;
    case 'danoReducido':
      return `${n(evento.carta)} reduce el daño en ${evento.cantidad}`;
    case 'efectoEvitado':
      return `${n(evento.carta)} evita el efecto`;
    case 'curar':
      return `${n(evento.carta)} se cura ${evento.cantidad}`;
    case 'energiaDescartada':
      return `${n(evento.carta)} descarta Energía ${evento.energias.join(', ')}`;
    case 'estado':
      return `${n(evento.carta)} está ${NOMBRE_ESTADO[evento.estado]}`;
    case 'estadoCurado':
      return `${n(evento.carta)} ya no está ${NOMBRE_ESTADO[evento.estado]}`;
    case 'proteccion':
      return `${n(evento.carta)} ${NOMBRE_PROTECCION[evento.proteccion]}`;
    case 'revision':
      return null;
    case 'ko':
      return `${n(evento.carta)} queda fuera de combate: ${segun(evento.puntosPara, `sumas ${evento.puntos}`, `el rival suma ${evento.puntos}`)}`;
    case 'nuevoActivo':
      return `${n(evento.carta)} es el nuevo Activo ${segun(evento.jugador, 'tuyo', 'rival')}`;
    case 'fin': {
      const r = textoResultado(evento.resultado);
      return r === 'victoria' ? '¡Has ganado!' : r === 'derrota' ? 'Has perdido' : 'Empate';
    }
  }
}
