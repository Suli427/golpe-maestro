// Efectos de Dragon (ex3): las cartas de los mazos iniciales de la run B (fase B3b).
// Bagon (ex3-49) solo tiene ataques simples y no necesita entrada.
import type { RegistroCarta } from '../efectos';
import { monedaEstado, remolino } from './atajos';

export const REGISTRO_EX3: Record<string, RegistroCarta> = {
  // Shelgon: Energy Guard (Poké-Body: −10 al daño de los ataques rivales con Energía básica unida); Rollout es simple.
  'ex3-41': { poderes: { 0: { nombre: 'Energy Guard', tipo: 'pasivo', efecto: { tipo: 'reducirDano', cantidad: 10, conEnergiaBasica: true } } } },
  // Houndour: Roar (el rival cambia su Activo por uno de su Banca); Bite es simple.
  'ex3-59': { ataques: { 0: { ...remolino, nombre: 'Roar' } } },
  // Meditite: Punch es simple; Meditate (10 + 10 por contador del defensor).
  'ex3-37': { ataques: { 1: { nombre: 'Meditate', dano: { tipo: 'masPorContadoresDefensor' } } } },
  // Trapinch: Bind (con cara, Paralizado); Rock Smash (con cara, 20 más).
  'ex3-79': {
    ataques: {
      0: monedaEstado('Bind', 'paralizado'),
      1: { nombre: 'Rock Smash', dano: { tipo: 'masPorCaras', monedas: 1, porCara: 20 } },
    },
  },
};
