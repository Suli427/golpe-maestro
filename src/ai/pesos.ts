// Pesos de la IA: cada jefe puede tener los suyos para darle personalidad.

export interface PesosIA {
  /** Bonificación por un ataque que deja fuera de combate al Defensor. */
  ko: number;
  /** Puntuación por cada punto de daño esperado de un ataque que no deja KO. */
  dano: number;
  /** Evolucionar un Pokémon. */
  evolucion: number;
  /** Unir Energía al Activo (atacante principal). */
  energiaActivo: number;
  /** Unir Energía a un Pokémon de la Banca. */
  energiaBanca: number;
  /** Jugar un Básico en la Banca. */
  basicoBanca: number;
  /** Multiplicador de la utilidad de los Entrenadores. */
  entrenador: number;
  /** Retirar (o usar Switch) cuando el Activo va a caer. */
  retirada: number;
  /** Prudencia: cuánto pesa no exponer al Activo (daño propio, Energías descartadas). */
  prudencia: number;
  /** Usos por turno de cada Poder Pokémon sin límite (Damage Swap, Energy Trans). */
  usosPoderRepetible: number;
}

/** Perfil por defecto: ni temerario ni conservador. */
export const EQUILIBRADA: PesosIA = {
  ko: 60,
  dano: 1,
  evolucion: 15,
  energiaActivo: 10,
  energiaBanca: 6,
  basicoBanca: 8,
  entrenador: 1,
  retirada: 20,
  prudencia: 1,
  usosPoderRepetible: 2,
};

/** Ejemplo de personalidad: ataca en cuanto puede y no se retira casi nunca. */
export const AGRESIVA: PesosIA = {
  ...EQUILIBRADA,
  ko: 80,
  dano: 1.5,
  retirada: 5,
  prudencia: 0.3,
};
