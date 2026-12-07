# Golpe Maestro

Juego de cartas web (fan game no oficial, sin monetización) que usa cartas reales del Pokémon TCG clásico jugadas con las reglas de Pokémon TCG Pocket. El jugador es un ladrón que se infiltra en organizaciones villanas y las desvalija. Cada organización es una run independiente, y todas las cartas de esa run (las del jugador y las de los rivales) son de la época del TCG de esa organización: por ejemplo, la run del Team Plasma solo usa cartas de la serie Blanco y Negro. Una historia ligera enlaza las runs, con diálogos cortos antes y después de cada duelo.

El diseño completo está en `docs/diseno.md`.

## Stack

- Vite + React + TypeScript (modo estricto, `noUncheckedIndexedAccess`)
- Zustand para el estado de la interfaz (a partir de la fase 4)
- Vitest + jsdom + Testing Library
- Datos de cartas volcados a `data/` con un script, un archivo por época:
  - Base en inglés (nombres, textos, números, rareza, imágenes) desde PokemonTCG/pokemon-tcg-data, fijado a un commit.
  - Capa de español aparte en `data/traducciones-es.json`: de TCGdex (https://tcgdex.dev) solo si la carta está completa en español (`tcgdex`); si TCGdex solo trae el nombre, se guarda el nombre (`tcgdex-nombre`); si no, queda `pendiente` y se traduce a mano (`manual`) solo cuando la carta entra en un mazo.
  - La interfaz muestra el español si existe y si no el inglés (`textoVisible` en `src/cards/catalogo.ts`).
- Despliegue estático en Vercel; sin backend; guardado en localStorage con número de versión

## Estructura

```
src/
  engine/   motor de reglas: TypeScript puro, sin React ni DOM
  cards/    tipos del catálogo y registro de efectos de carta, indexado por id (igual en pokemon-tcg-data y TCGdex)
  ai/       IA rival heurística
  story/    runs y escenas en JSON
  ui/       pantallas: guarida, selección de run, escena, duelo
data/       catálogo de cartas por época (era-original.json), generado (no editar a mano);
            traducciones-es.json es la excepción: las entradas "manual" se escriben a mano
scripts/    script de volcado del catálogo
```

## Épocas por organización

| Run | Organización | Series del TCG permitidas |
|---|---|---|
| A | Team Rocket | Original (Base, Jungla, Fósil, Team Rocket) |
| B | Team Aqua y Team Magma | EX |
| C | Equipo Galaxia | Diamante y Perla / Platino |
| D | Team Plasma | Blanco y Negro |
| E | Team Flare | XY |
| F | Team Skull y Fundación Æther | Sol y Luna |
| G | Team Yell y Macrocosmos | Espada y Escudo |
| Final | Team Rocket | Escarlata y Púrpura |

Toda carta usada en una run debe pertenecer a una serie de su época. Validarlo con un test sobre los mazos.

## Reglas de duelo (base: Pocket)

- Mazo de 20 cartas, máximo 2 copias por nombre, al menos un Pokémon Básico, como mucho 1 carta AS TÁCTICO.
- Mano inicial de 5 cartas con al menos un Básico. 1 Activo y hasta 3 en Banca.
- Turno: robar, la Zona de Energía genera 1 Energía, acciones, atacar (termina el turno).
  - El que empieza NO roba ni recibe Energía en su primer turno. El segundo jugador sí, desde su primer turno.
  - Con el mazo vacío no se roba y no se pierde. Con 10 cartas en la mano (límite) se roba igualmente y la carta robada va al descarte.
  - La Zona genera 1 Energía de un tipo elegido al azar (RNG) entre los del mazo (de 1 a 3 tipos, nunca Incoloro). La Energía no unida se pierde al final del turno.
  - Se puede atacar en el primer turno si se tiene la Energía.
- Acciones: unir 1 Energía de la Zona, jugar Básicos, evolucionar (no en el primer turno ni el turno en que el Pokémon entra), Objetos sin límite, 1 Partidario por turno, 1 Herramienta por Pokémon, 1 Estadio en juego compartido, habilidades, retirada (1 vez por turno, descartar Energías según el coste).
- Evolución: Fase 1 sobre su Básico y Fase 2 sobre su Fase 1 (se compara el nombre de `evolucionaDe`). No en los turnos 1 y 2 (primer turno de cada jugador) ni sobre un Pokémon que entró o evolucionó este turno. Conserva Energías y daño; quita estados y efectos de ataques.
- Victoria: 3 puntos o el rival sin Pokémon en juego. Si los dos lo cumplen a la vez (3 puntos a la vez o los dos sin Pokémon), es empate.
- Límite de 50 turnos (contando los de los dos jugadores; Pocket usa 50 contra la IA): al terminar el turno 50 sin ganador, el duelo acaba en empate. Para la run, el empate cuenta como derrota (se aplica en la fase 5).
- Estados (reglas de Pocket), resueltos en la revisión al final de cada turno sobre los dos Activos; los KO se comprueban después:
  - Envenenado: 10 de daño en cada revisión (20 con Toxic de Nidoking).
  - Quemado: 20 de daño en cada revisión y moneda: con cara se cura.
  - Dormido: no ataca ni se retira; en cada revisión, moneda: con cara despierta.
  - Paralizado: no ataca ni se retira; se cura en la revisión al final del siguiente turno de su dueño.
  - Confundido: al atacar, moneda: con cruz el ataque no ocurre (sin daño a sí mismo). Puede retirarse.
  - Dormido, Paralizado y Confundido se sustituyen entre sí; Envenenado y Quemado se acumulan con todo.
  - Retirarse, evolucionar o ir a la Banca quitan los estados.
- Decisiones: cuando un efecto pide elegir (Energías al retirarse o como coste, objetivos de un Entrenador...), el motor se detiene en la fase `decision` con las combinaciones válidas; las equivalentes (misma carta o mismo tipo de Energía) se ofrecen una sola vez y si solo hay una se aplica sin preguntar. Se responde con la acción `decidir`.
- Límite de la mano: una carta que iría a una mano con 10 cartas va al descarte, tanto al robar como por efectos (Scoop Up, Computer Search...).
- Comprobar cada regla con el juego oficial antes de darla por buena.

## Reglamento de conversión (cartas clásicas → reglas de Pocket)

- Energía básica: no va en el mazo; la genera la Zona de Energía. Los costes de ataque impresos se respetan.
- Energía especial: carta del mazo que se une desde la mano como efecto. No gasta la Energía de la Zona, máximo 1 por turno, aporta la Energía que indique y aplica su texto (p. ej. Doble Incolora = 2 Incoloras). Cuenta como una sola carta de Energía (al descartar o al pagar la retirada) y va al descarte de su dueño. Cada Energía de la Zona unida cuenta como una carta de Energía.
- Premios → puntos: cada Pokémon da tantos puntos como Premios daba (normal 1; EX, GX, V y ex 2; VMAX 3).
- «Busca Energía en tu mazo o pila de descartes» → se toma de la Zona de Energía.
- Banca de 5 → banca de 3.
- Debilidad ×2 → +20 de daño. Resistencia: se ignora.
- Era original (Base, Jungla, Fósil, Team Rocket): no existían los Partidarios.
  - Regla general: los Entrenadores que muestran a una persona (Professor Oak, Bill, Impostor Professor Oak, Lass, Pokémon Breeder, Pokémon Trader...) cuentan como Partidario: 1 por turno. El resto son Objetos, sin límite.
  - Excepciones que cuentan como Partidario aunque no muestren a una persona, por su fuerza: Gust of Wind, Energy Removal y Super Energy Removal.
  - Cada Entrenador lleva en su registro de `src/cards` el campo explícito `cuentaComoPartidario` (true o false); nunca se deduce de la imagen. El motor usa ese campo para el límite de 1 Partidario por turno.
- Entrenadores de base1 adaptados (el resto se juega tal como está impreso):
  - Professor Oak: descarta la mano y roba 4 (no 7).
  - Impostor Professor Oak: el rival baraja la mano en su mazo y roba 3 (no 7).
  - Full Heal: quita todos los estados del Activo, también Quemado.
  - PlusPower y Defender: Objetos que se unen al Pokémon con un efecto temporal (+10 al daño de su ataque este turno; −20 al daño de ataques que recibe hasta el final del siguiente turno rival) y después se descartan.
- Entrenadores excluidos: Energy Retrieval (no hay Energía básica en el descarte) y Clefairy Doll (se hará con Mysterious Fossil en la fase de Fósil).
- Si una carta no se puede adaptar con sentido, no entra en el catálogo.

## Reglas del proyecto

- El motor es puro: `aplicarAccion(estado, accion) => nuevoEstado`. Nada de React, fetch ni Math.random dentro de `src/engine`.
- Toda aleatoriedad usa el RNG con semilla de `src/engine/rng.ts`, guardado en el estado.
- Solo cartas reales del TCG clásico. No inventar cartas ni cambiar sus textos o números: la adaptación se hace en el efecto programado, siguiendo el reglamento de conversión.
- Cada carta con efecto tiene su implementación en `src/cards/` y su test en el mismo cambio. Una carta sin efecto implementado no puede aparecer en ningún mazo (`cartaJugable`, comprobado en `validarMazo` y `crearDuelo`).
- Registro de efectos (`src/cards/registro/`, un archivo por serie): los efectos se describen como datos con los bloques de `src/cards/efectos.ts` y el motor los interpreta con una cola de tareas que se puede pausar con una decisión (`src/engine/interprete.ts` y `src/engine/ataque.ts`). Los ataques sin texto y con daño fijo no necesitan entrada. Un efecto que no encaje en los bloques se añade como bloque nuevo, reutilizable, con su test.
- El estado de la run en curso (mazo, botín, reintentos) y el progreso entre runs (reputación, mejoras, trofeos, historia) se guardan por separado.
- Los textos de la historia viven en `src/story/*.json`, nunca escritos dentro de componentes.
- Las imágenes de las cartas se cargan desde las URL del catálogo (`images.pokemontcg.io`); no se guardan en el repositorio.
- Interfaz y comentarios del código en español.
- El aviso de proyecto de fans no oficial (`src/ui/AvisoFans.tsx`) se ve en todas las pantallas.

## Comandos

- `npm run dev`: servidor local
- `npm test`: tests
- `npm run build`: comprobación de tipos y build de producción
- `npm run cartas`: regenera `data/era-original.json` y `data/traducciones-es.json` (conserva las traducciones `manual`) y muestra un resumen por serie

## Pendiente para la fase 3c (segunda parte)

- Poderes Pokémon de base1 (Alakazam, Blastoise, Charizard, Machamp, Venusaur, Electrode).
- Ataques de base1 excluidos (6 de 114): Metronome (Clefairy), Mirror Move (Pidgeotto), Leek Slap (Farfetch'd), Conversion 1 y 2 (Porygon), Destiny Bond (Gastly).

## Forma de trabajar

- Una fase por sesión. Antes de escribir código, proponer un plan corto y esperar confirmación.
- Ejecutar tests y build antes de dar algo por terminado, y hacer commit con un mensaje descriptivo.
- Primera run en desarrollo: A, Team Rocket de la era original (sus cartas son las más sencillas).
- Fases: 1 base (hecha) → 2 catálogo de la primera época (hecha) → 3 motor (3a núcleo, 3b evolución, estados y efectos de ataque, y 3c primera parte, decisiones, Entrenadores y Energía especial, hechas; 3c segunda parte, Poderes Pokémon, pendiente) → 4 duelo jugable → 5 primera run completa → 6 guarida y guardado → 7 resto de runs.
