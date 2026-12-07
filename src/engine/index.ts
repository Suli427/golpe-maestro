// Motor de reglas del duelo (reglas de Pokémon TCG Pocket con cartas del TCG clásico).
// TypeScript puro: sin React, sin DOM, sin fetch y sin Math.random.
// API: crearDuelo(config), aplicarAccion(estado, accion) => nuevoEstado, accionesLegales(estado).

export * from './rng';
export * from './tipos';
export * from './acciones';
export * from './errores';
export * from './reglas';
export * from './mazo';
export { crearDuelo, aplicarAccion, type ConfigDuelo } from './duelo';
export { accionesLegales } from './legales';
