/** Acción que no se puede aplicar en el estado actual. */
export class AccionInvalida extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'AccionInvalida';
  }
}

/** Ataque con texto o daño variable: todavía no está programado. */
export class AtaqueNoSoportado extends AccionInvalida {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'AtaqueNoSoportado';
  }
}
