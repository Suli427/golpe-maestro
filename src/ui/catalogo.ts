// Catálogo de cartas para la interfaz: definiciones y textos visibles (español si existe).
// Las épocas se cargan con cargarEpocas (src/cards/datos.ts) antes de mostrar sus cartas.

import { textoVisible, type Carta, type TextoVisible } from '../cards/catalogo';
import { cartaPorId, traduccionDe } from '../cards/datos';

const textos = new Map<string, TextoVisible>();

export function cartaDeCatalogo(id: string): Carta {
  return cartaPorId(id);
}

/** Textos que se muestran de una carta: el español si existe y si no el inglés. */
export function textoDe(id: string): TextoVisible {
  let texto = textos.get(id);
  if (!texto) {
    texto = textoVisible(cartaPorId(id), traduccionDe(id));
    textos.set(id, texto);
  }
  return texto;
}
