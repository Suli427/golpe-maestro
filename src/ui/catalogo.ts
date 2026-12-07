// Catálogo de cartas para la interfaz: definiciones y textos visibles (español si existe).

import datosCatalogo from '../../data/era-original.json';
import datosTraducciones from '../../data/traducciones-es.json';
import { textoVisible, type Carta, type Catalogo, type Traducciones, type TextoVisible } from '../cards/catalogo';

const catalogo = datosCatalogo as Catalogo;
const traducciones = datosTraducciones as Traducciones;
const porId = new Map(catalogo.cartas.map((c) => [c.id, c]));
const textos = new Map<string, TextoVisible>();

export function cartaDeCatalogo(id: string): Carta {
  const carta = porId.get(id);
  if (!carta) throw new Error(`No existe la carta ${id} en el catálogo.`);
  return carta;
}

/** Textos que se muestran de una carta: el español si existe y si no el inglés. */
export function textoDe(id: string): TextoVisible {
  let texto = textos.get(id);
  if (!texto) {
    texto = textoVisible(cartaDeCatalogo(id), traducciones[id]);
    textos.set(id, texto);
  }
  return texto;
}
