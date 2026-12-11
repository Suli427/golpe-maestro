// Efectos de Team Magma vs Team Aqua (ex4). Por ahora, los Estadios de los equipos y los ataques
// que los descartan; el resto de los Pokémon de los equipos llega en la fase B2c.
import type { DefinicionAtaque, RegistroCarta } from '../efectos';

/** Knock Over: «You may discard any Stadium card in play» (se elige si descartarlo, de 0 a 1). */
const KNOCK_OVER: DefinicionAtaque = {
  nombre: 'Knock Over',
  efectos: [
    { tipo: 'elegir', clave: 'estadio', seleccion: { de: 'estadio' }, minimo: 0, maximo: 1, motivo: 'Estadio que descartar (puedes no descartar ninguno)' },
    { tipo: 'descartarEstadio', clave: 'estadio' },
  ],
};

export const REGISTRO_EX4: Record<string, RegistroCarta> = {
  // --- Pokémon ---
  // Team Aqua's Sealeo: Aurora Beam es simple; Knock Over.
  'ex4-31': { ataques: { 1: KNOCK_OVER } },
  // Team Magma's Rhyhorn: Ram es simple; Knock Over.
  'ex4-68': { ataques: { 1: KNOCK_OVER } },

  // --- Estadios (subtipo impreso: en la época EX manda el subtipo) ---
  // Team Aqua Hideout: los Pokémon sin «Team Aqua» en el nombre pagan 1 Incolora más para retirarse.
  'ex4-78': { entrenador: { cuentaComoPartidario: false, efectos: [], estadio: { retiradaExtra: { cantidad: 1, salvoNombre: 'Team Aqua' } } } },
  // Team Magma Hideout: al jugar desde la mano un Básico sin «Team Magma» en el nombre, su jugador le pone 1 contador.
  'ex4-83': {
    entrenador: { cuentaComoPartidario: false, efectos: [], estadio: { contadoresAlJugarBasico: { cantidad: 1, salvoNombre: 'Team Magma' } } },
  },
};
