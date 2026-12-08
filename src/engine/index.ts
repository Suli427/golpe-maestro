// Motor de reglas del duelo (reglas de Pokémon TCG Pocket con cartas del TCG clásico).
// TypeScript puro: sin React, sin DOM, sin fetch y sin Math.random.
// API: crearDuelo(config), aplicarAccion(estado, accion) => { estado, eventos }, accionesLegales(estado).

export * from './rng';
export * from './tipos';
export * from './acciones';
export * from './errores';
export * from './reglas';
export * from './mazo';
export { crearDuelo, aplicarAccion, type ConfigDuelo, type ModificadoresJugador, type ResultadoAccion } from './duelo';
export { accionesLegales } from './legales';
export { vistaJugador, eventosVisibles, quienActua, accionesLegalesDe, esDecisionPropia } from './vista';
export type { VistaJugador, JugadorVisible, DecisionAjena, EventoVisible } from './vista';
export { jugarPartida, avanzar, esLegal, claveAccion, type Participante, type Paso as PasoPartida } from './controlador';
