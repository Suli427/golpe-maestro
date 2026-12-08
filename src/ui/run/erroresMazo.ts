// Errores del editor de mazo en frases cortas, para la interfaz. La validación completa sigue
// siendo `validarMazoRun` (src/run); esto solo la explica con menos palabras.

import type { TipoEnergia } from '../../cards/catalogo';
import { MAX_COPIAS, TAMANO_MAZO } from '../../engine/mazo';
import { cartaDeCatalogo, textoDe } from '../catalogo';

/** Frases cortas con lo que le falta o le sobra al mazo; vacía si no hay nada que decir. */
export function erroresCortos(mazo: readonly string[], tipos: readonly TipoEnergia[]): string[] {
  const errores: string[] = [];
  const falta = TAMANO_MAZO - mazo.length;
  if (falta > 0) errores.push(falta === 1 ? 'Falta 1 carta.' : `Faltan ${falta} cartas.`);
  if (falta < 0) errores.push(falta === -1 ? 'Sobra 1 carta.' : `Sobran ${-falta} cartas.`);

  // El límite de copias es por nombre (en inglés en el catálogo); se enseña el nombre visible.
  const porNombre = new Map<string, { id: string; n: number }>();
  for (const id of mazo) {
    const nombre = cartaDeCatalogo(id).nombre;
    const actual = porNombre.get(nombre);
    porNombre.set(nombre, { id: actual?.id ?? id, n: (actual?.n ?? 0) + 1 });
  }
  for (const { id, n } of porNombre.values()) {
    if (n > MAX_COPIAS) errores.push(`Máximo ${MAX_COPIAS} copias de ${textoDe(id).nombre}.`);
  }

  const esBasico = (id: string) => {
    const c = cartaDeCatalogo(id);
    return c.categoria === 'Pokémon' && c.fase === 'Básico';
  };
  if (!mazo.some(esBasico)) errores.push('Falta un Pokémon Básico.');
  if (tipos.length < 1 || tipos.length > 2) errores.push('Elige 1 o 2 tipos de Energía.');
  return errores;
}
