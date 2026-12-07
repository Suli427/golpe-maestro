// Atajos para escribir las entradas del registro (comunes a todas las series).
import type { DefinicionAtaque, DefinicionEntrenador, EstadoEspecial, Paso, Seleccion } from '../efectos';

// --- Atajos para escribir las entradas ---

export const moneda = (cara: Paso[] = [], cruz: Paso[] = []): Paso => ({ tipo: 'moneda', cara, cruz });
export const estado = (e: EstadoEspecial, danoVeneno?: number): Paso =>
  danoVeneno === undefined ? { tipo: 'estado', estado: e } : { tipo: 'estado', estado: e, danoVeneno };
export const siCara = (...pasos: Paso[]): Paso => moneda(pasos, []);
export const siCruz = (...pasos: Paso[]): Paso => moneda([], pasos);
export const danoPropio = (cantidad: number): Paso => ({ tipo: 'danoPropio', cantidad });

/** "Flip a coin. If heads, the Defending Pokémon is now <estado>." */
export const monedaEstado = (nombre: string, e: EstadoEspecial): DefinicionAtaque => ({ nombre, efectos: [siCara(estado(e))] });
/** "Flip N coins. This attack does X damage times the number of heads." */
export const porCaras = (nombre: string, monedas = 2): DefinicionAtaque => ({ nombre, dano: { tipo: 'porCaras', monedas } });
/** "Flip a coin. If tails, <atacante> does N damage to itself." */
export const cruzDanoPropio = (nombre: string, cantidad: number): DefinicionAtaque => ({
  nombre,
  efectos: [siCruz(danoPropio(cantidad))],
});
/** "Flip a coin. If heads, +10 damage; if tails, <atacante> does 10 damage to itself." */
export const caraMasDiezCruzDiez = (nombre: string): DefinicionAtaque => ({
  nombre,
  efectos: [moneda([{ tipo: 'sumarDano', cantidad: 10 }], [danoPropio(10)])],
});
/** "Discard 1 <tipo> Energy card attached to <atacante> in order to use this attack." */
export const descartaUna = (nombre: string, tipo: 'Fuego' | 'Psíquico' | 'Agua'): DefinicionAtaque => ({
  nombre,
  descartarEnergia: { cantidad: 1, tipo },
});
/** "Flip a coin. If heads, prevent all damage done to <atacante> during your opponent's next turn." */
export const monedaProtegeDano = (nombre: string): DefinicionAtaque => ({
  nombre,
  efectos: [siCara({ tipo: 'proteger', proteccion: 'dano' })],
});
/** "+10 damage for each Water Energy attached but not used to pay for this attack's cost (max. 2)." */
export const aguaExtra = (nombre: string): DefinicionAtaque => ({
  nombre,
  dano: { tipo: 'masPorEnergiaExtra', energia: 'Agua', maximo: 2 },
});
/** "Discard 1 <tipo> Energy card attached in order to use this attack. Remove all damage counters." */
export const recuperar = (tipo: 'Psíquico' | 'Agua'): DefinicionAtaque => ({
  nombre: 'Recover',
  descartarEnergia: { cantidad: 1, tipo },
  efectos: [{ tipo: 'curarPropio', cantidad: 'todo' }],
});
export const descartaEnergiaDefensor = (nombre: string): DefinicionAtaque => ({
  nombre,
  efectos: [{ tipo: 'descartarEnergiaDefensor', cantidad: 1 }],
});
/** Whirlwind: el rival elige un Pokémon de su Banca y lo cambia por el Defensor (después del daño). */
export const remolino: DefinicionAtaque = {
  nombre: 'Whirlwind',
  efectos: [{ tipo: 'cambiarActivoRival', eligeRival: true }],
};

// --- Atajos para los Entrenadores ---

/** Elegir exactamente una opción. */
export const elegirUno = (clave: string, seleccion: Seleccion, motivo: string): Paso => ({
  tipo: 'elegir',
  clave,
  seleccion,
  minimo: 1,
  maximo: 1,
  motivo,
});
export const hay = (seleccion: Seleccion) => ({ tipo: 'hayOpciones' as const, seleccion });
export const partidario = (efectos: Paso[], requisitos?: DefinicionEntrenador['requisitos']): DefinicionEntrenador =>
  requisitos ? { cuentaComoPartidario: true, requisitos, efectos } : { cuentaComoPartidario: true, efectos };
export const objeto = (efectos: Paso[], requisitos?: DefinicionEntrenador['requisitos']): DefinicionEntrenador =>
  requisitos ? { cuentaComoPartidario: false, requisitos, efectos } : { cuentaComoPartidario: false, efectos };

export const PUEDE_CEDER_DANO: Seleccion = { de: 'pokemon', lado: 'propio', zona: 'todos', filtro: 'puedeCederDano' };
export const CON_PLANTA: Seleccion = { de: 'pokemon', lado: 'propio', zona: 'todos', filtro: { conEnergiaTipo: 'Planta' } };
export const POKEMON_AGUA: Seleccion = { de: 'pokemon', lado: 'propio', zona: 'todos', filtro: { deTipo: 'Agua' } };
export const BANCA_RIVAL: Seleccion = { de: 'pokemon', lado: 'rival', zona: 'banca' };
export const BANCA_PROPIA: Seleccion = { de: 'pokemon', lado: 'propio', zona: 'banca' };
export const RIVAL_CON_ENERGIA: Seleccion = { de: 'pokemon', lado: 'rival', zona: 'todos', filtro: 'conEnergia' };
export const PROPIO_CON_ENERGIA: Seleccion = { de: 'pokemon', lado: 'propio', zona: 'todos', filtro: 'conEnergia' };
