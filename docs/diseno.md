# Golpe Maestro — Documento de diseño

Dec 6, 2026 · @Marc

## Concepto

Golpe Maestro es un juego de cartas web, gratuito y sin monetización, que usa cartas reales del Pokémon TCG clásico jugadas con las reglas de Pokémon TCG Pocket. El jugador es un ladrón que se infiltra en las organizaciones villanas como topo y las desvalija desde dentro.

**Premisa.** Cada organización (Team Rocket, Aqua, Magma, Galaxia, Plasma, Flare, Skull, Yell...) guarda Pokémon y tecnología. El protagonista no quiere salvar a nadie: quiere el botín. Cada infiltración es una run independiente, y una historia ligera las enlaza hasta un golpe final.

**Pilares**

- **Una run, una época.** Si te infiltras en el Team Plasma, todas las cartas de esa run, las tuyas y las de los rivales, son de la época Blanco y Negro.
- **Tu mazo es tu botín.** Empiezas cada run con un mazo flojo de la época y lo mejoras con cartas robadas a los rivales.
- **Cartas clásicas, reglas de Pocket.** Mazos de 20 cartas, Zona de Energía y 3 puntos para ganar; partidas de 5-10 minutos.
- **Trama ligera.** Diálogos breves antes y después de cada duelo y textos de transición con alguna decisión.
- **Nada inventado.** Todas las cartas existen; lo único original son el protagonista, los diálogos y la historia.
- **Web y gratis.** Se juega en el navegador, sin cuentas, desplegado en Vercel.

## Historia

La campaña tiene un prólogo, una run por organización que se juega en el orden que quieras y un golpe final que se desbloquea al completar cuatro runs. Cada run cuenta su propia infiltración, y la trama común es que alguien empieza a fijarse en el ladrón.

**Protagonista.** Un ladrón anónimo con alias elegible (provisional: «La Urraca»). No tiene equipo ni ideales: se une a quien tenga algo que merezca la pena robar.

**Hilo común.** Handsome (Looker), de la Policía Internacional, aparece al final de cada run y estrecha el cerco. A la vez, Giovanni descubre que alguien está desvalijando a sus rivales y quiere reclutarlo, o eliminarlo.

| Run | Organización | Época de las cartas | Personajes |
| --- | --- | --- | --- |
| Prólogo | Un almacén de barrio | Mazo de tutorial | Un recluta despistado |
| A | Team Rocket | Original (Base, Jungla, Fósil, Team Rocket) | Reclutas, Giovanni |
| B | Team Aqua y Team Magma | EX | Aquiles, Magno |
| C | Equipo Galaxia | Diamante y Perla / Platino | Comandantes, Helio |
| D | Team Plasma | Blanco y Negro | Sabios, N, Ghechis |
| E | Team Flare | XY | Reclutas, Lysson |
| F | Team Skull y Fundación Æther | Sol y Luna | Guzmán, Samina |
| G | Team Yell y Macrocosmos | Espada y Escudo | Reclutas, Rose |
| Final | Team Rocket | Escarlata y Púrpura (Destined Rivals) | Giovanni, Handsome |

La primera versión publicada no necesita todas: con el prólogo y dos o tres runs ya es un juego completo. Se desarrolla primero la run A (Team Rocket, era original), porque sus cartas son las más sencillas de programar.

El orden va de la organización más débil a la más fuerte solo como recomendación: cualquier run desbloqueada se puede jugar.

**Estructura de una run**

1. **Reclutamiento.** Te presentas como recluta. Texto de entrada con una decisión (falsificar credenciales, sobornar o ganarte el puesto en un duelo).
2. **Duelo 1 — Recluta.** Mazo sencillo de la época.
3. **Duelo 2 — Comandante.** Mazo más fuerte; la decisión anterior aplica una ventaja o desventaja.
4. **Duelo 3 — Jefe.** El líder de la organización con su mazo completo y su carta estrella.
5. **Huida.** Diálogo de cierre, reparto del botín y aparición de Handsome.

Cada duelo lleva un diálogo corto antes (3-6 líneas) y otro después, distinto según ganes o pierdas.

## Facciones y mazos

Cada run solo admite cartas de las series del TCG clásico de su época, tanto en tu mazo como en los rivales. Como todas las cartas de una run son de la misma época, sus PS y daños están equilibrados entre sí.

| Organización | Series del TCG | Cartas de la organización (ejemplos) |
| --- | --- | --- |
| Team Rocket (run A) | Original (1999-2000) | Expansión *Team Rocket*: los Pokémon «Oscuros» |
| Aqua y Magma | EX | *EX Team Magma vs Team Aqua* |
| Galaxia | Diamante y Perla / Platino | Partidarios del Equipo Galaxia y Helio de la era Platino |
| Plasma | Blanco y Negro | *Plasma Storm*, *Plasma Freeze*, *Plasma Blast*; Ghechis |
| Flare | XY | Lysson; Recluta del Team Flare |
| Skull y Æther | Sol y Luna | Guzmán; Recluta del Team Skull |
| Yell y Macrocosmos | Espada y Escudo | Recluta del Team Yell |
| Team Rocket (final) | Escarlata y Púrpura | *Destined Rivals*: 83 cartas «del Team Rocket» |

**Mazo inicial de cada run.** 20 cartas comunes de la época: Pokémon Básicos y de Fase 1 y Entrenadores genéricos. Jugable pero claramente más débil que el mazo del jefe.

**Mazos rivales.** Recluta, comandante y jefe usan cartas de la organización y de su época, de menos a más fuertes. El jefe lleva la carta estrella que te llevas al ganar.

**Cómo se eligen las cartas.** La lista de cada mazo se monta consultando los datos reales de cada carta en el catálogo de su época (`data/`), que incluye la rareza de cada carta. Los ejemplos de la tabla se comprueban ahí antes de usarlos.

Fuentes: [Partidarios del TCG en Bulbapedia](https://bulbapedia.bulbagarden.net/wiki/Category:Supporter_cards), [Destined Rivals en pokemon.com](https://www.pokemon.com/us/pokemon-news/preview-five-team-rockets-cards-from-pokemon-tcg-scarlet-violet-destined-rivals).

## Reglas del duelo

El duelo usa las reglas de Pokémon TCG Pocket con cartas del TCG clásico, adaptadas con el reglamento de conversión de más abajo. Antes de programar el motor hay que contrastar cada regla con el juego oficial.

**Preparación**

- Mazo de 20 cartas, máximo 2 copias con el mismo nombre y al menos un Pokémon Básico.
- Mano inicial de 5 cartas con al menos un Básico garantizado.
- Cada jugador elige 1 Pokémon Activo y hasta 3 en Banca.

**Turno**

1. Robar una carta (con el mazo vacío no se roba y no se pierde).
2. La Zona de Energía genera 1 Energía de los tipos del mazo; el jugador que empieza no la recibe en su primer turno.
3. Acciones en cualquier orden: unir 1 Energía, jugar Básicos en Banca, evolucionar, cartas de Objeto sin límite, 1 Partidario por turno, Herramientas (1 por Pokémon), habilidades y retirada.
4. Atacar, lo que termina el turno.

**Victoria**

- 3 puntos: un Pokémon normal da 1 punto, un Pokémon ex da 2 y un Mega ex da 3.
- También ganas si el rival se queda sin Pokémon en juego.

**Detalles que el motor debe cubrir**

- No se puede evolucionar un Pokémon el mismo turno en que entra en juego ni en el primer turno de cada jugador.
- Debilidad: +20 de daño. No hay Resistencia.
- Retirada: descartar tantas Energías como su coste.
- Estados: Envenenado, Quemado, Dormido, Paralizado y Confundido, resueltos entre turnos.
- Lanzamientos de moneda con un generador aleatorio con semilla, para poder repetir partidas en los tests.

**Reglamento de conversión (cartas clásicas → reglas de Pocket)**

| Elemento de la carta clásica | Cómo funciona aquí |
| --- | --- |
| Energía básica | No va en el mazo; la genera la Zona de Energía. Los costes de ataque impresos se respetan |
| Energía especial | Carta del mazo que se une desde la mano como efecto: no gasta la Energía de la Zona, máximo 1 por turno, aporta la Energía que indique y aplica su texto (p. ej. Doble Energía Incolora = 2 Incoloras) |
| Cartas de Premio | Se convierten en puntos: cada Pokémon da los que daba en Premios (normal 1; EX, GX, V y ex 2; VMAX 3) |
| «Busca Energía en tu mazo o pila de descartes» | Se toma de la Zona de Energía |
| Banca de 5 | Banca de 3 |
| Mazo de 60, 4 copias | Mazo de 20, máximo 2 copias; 1 carta AS TÁCTICO como mucho |
| Estadio | Se permite: 1 en juego, compartido por ambos jugadores |
| Debilidad ×2 | +20 de daño, como en Pocket |
| Resistencia | Se ignora |
| Entrenador de la era original que muestra a una persona (Profesor Oak, Bill...) | Cuenta como Partidario: 1 por turno |

Cada carta se revisa con este reglamento al programar su efecto. Si una carta no se puede adaptar con sentido, no entra en el catálogo.

## Bucle de juego

Cada run es independiente: empiezas con el mazo inicial de la época, robas cartas duelo a duelo y lo pierdes al terminar. Entre runs se conservan la reputación, las mejoras de la guarida, los trofeos y el avance de la historia.

**Dentro de una run**

1. Eliges la organización y recibes el mazo inicial de su época.
2. Decisión de reclutamiento, con efecto en los duelos.
3. Tres duelos (recluta, comandante, jefe). Tras cada victoria eliges botín y ajustas el mazo.
4. Huida: la run termina y se reparte la reputación.

**Decisiones de reclutamiento.** Punto de partida, a equilibrar jugando:

| Opción | Efecto en el duelo |
| --- | --- |
| Credenciales falsas | El rival empieza con 4 cartas en mano en vez de 5 |
| Soborno | Empiezas con 1 punto, pero el botín es menor |
| Ganarte el puesto | Sin ventaja, pero el botín es mayor |

**Objetivos de atraco.** Retos opcionales por duelo, como «gana antes del turno 8» o «noquea a su Pokémon EX». Cumplirlos mejora el botín y la reputación.

**Botín.** Al ganar eliges 1 carta entre 3 sacadas del mazo rival; cada objetivo cumplido añade una elección. Al vencer al jefe te llevas además su carta estrella.

**Derrota.** Cada run tiene 2 reintentos. Si se agotan, la run fracasa y solo cobras la reputación de los duelos ganados.

**Entre runs**

| Qué se conserva | Para qué sirve |
| --- | --- |
| Reputación | Moneda para mejorar la guarida |
| Mejoras de la guarida | Ventajas para todas las runs: elegir botín entre 4 cartas, un reintento más, mazos iniciales alternativos |
| Trofeos | La carta estrella de cada jefe vencido queda expuesta en la vitrina de la guarida |
| Historia | Las runs completadas desbloquean diálogos nuevos y, con cuatro, el golpe final |

**Rejugabilidad.** Cada run vuelve a empezar desde cero, así que se puede repetir con otras decisiones y otro botín. Al terminar la historia se desbloquea un modo difícil con mazos de jefe mejorados.

## Escenas y diálogos

Toda la narrativa vive en archivos de datos, separada del código, para poder escribir y corregir textos sin tocar la lógica. Cada golpe es un archivo con sus escenas en orden.

**Tipos de escena**

- `dialogo`: líneas de personajes con retrato y nombre.
- `narracion`: texto de transición sin personaje.
- `decision`: 2-3 opciones con su efecto.
- `duelo`: referencia al mazo rival, objetivos de atraco y escenas de victoria o derrota.
- `botin`: reparto de cartas.

**Ejemplo (run del Team Plasma)**

```json
{
  "id": "run-plasma",
  "epoca": "blanco-y-negro",
  "escenas": [
    { "tipo": "narracion", "texto": "El Team Plasma recluta gente con buenas intenciones. Por suerte, nadie comprueba las tuyas." },
    { "tipo": "decision", "opciones": [
      { "texto": "Presentar credenciales falsas", "efecto": "credenciales" },
      { "texto": "Ganarte el puesto en un duelo", "efecto": "ganarte-puesto" }
    ]},
    { "tipo": "dialogo", "lineas": [
      { "quien": "recluta-plasma", "texto": "¿Tú también quieres liberar a los Pokémon?" },
      { "quien": "urraca", "texto": "Algo así. Liberarlos de sus dueños actuales." }
    ]},
    { "tipo": "duelo", "mazo": "plasma-recluta",
      "objetivos": ["ganar-antes-turno-8"],
      "victoria": "plasma-tras-recluta", "derrota": "plasma-reintento" }
  ]
}
```

**Tono.** Ladrón con humor seco, frases cortas y sin escenas largas: un diálogo de duelo no debería pasar de 6 líneas por lado.

## Arquitectura técnica

Una web estática en Vite + React + TypeScript, desplegada en Vercel, sin servidor ni base de datos. El motor de reglas es TypeScript puro e independiente de la interfaz, para poder probarlo con tests.

&#91;embedded content: arquitectura · build y navegador\]

Las cartas se descargan una sola vez al compilar; en el navegador, la interfaz solo envía acciones al motor y muestra el estado que devuelve.

| Pieza | Elección | Motivo |
| --- | --- | --- |
| Interfaz | Vite + React + TypeScript | Rápido, estático, encaja con Vercel |
| Estado de la UI | Zustand | Simple; el estado del duelo lo lleva el motor |
| Motor | TypeScript puro, acciones → nuevo estado | Testeable y reproducible |
| Tests | Vitest | Mismo ecosistema que Vite |
| Datos de cartas | Base en inglés de [pokemon-tcg-data](https://github.com/PokemonTCG/pokemon-tcg-data), fijada a un commit, agrupada por época y volcada a JSON con un script | Datos completos y reproducibles; sin depender de una API mientras se juega |
| Español | Capa aparte (`data/traducciones-es.json`): de [TCGdex](https://tcgdex.dev) si la carta está completa en español; si no, traducción manual solo para las cartas que entran en mazos. La interfaz muestra el español si existe y si no el inglés | TCGdex en español no trae los ataques ni los textos de la era original |
| Imágenes | Cargadas desde `images.pokemontcg.io`, las URL del catálogo | No se alojan en el repositorio |
| Guardado | localStorage con número de versión | Run en curso y progreso entre runs por separado; sin cuentas ni backend |
| Despliegue | GitHub + Vercel, vista previa por rama | Gratis para proyectos personales |

**Efectos de carta.** El catálogo da el texto de cada carta, pero no su lógica. Cada carta del catálogo tiene un efecto programado a mano, adaptado con el reglamento de conversión, en un registro indexado por su id y con su test. Una carta sin efecto implementado no puede entrar en ningún mazo.

**IA rival.** Heurística por prioridades (atacar si noquea, evolucionar, cargar Energía en el atacante principal, usar el Partidario). Cada jefe ajusta sus pesos para tener personalidad.

```
src/
  engine/      motor de reglas (sin React)
  cards/       registro de efectos por id de carta
  ai/          IA rival
  story/       runs y escenas en JSON
  ui/          pantallas: guarida, mapa, escena, duelo
data/          catálogo por época (generado) y traducciones al español
scripts/       script que descarga el catálogo
```

## Plan de desarrollo

Siete fases, cada una jugable o comprobable al terminar. El primer hito es un duelo completo contra la IA con dos mazos fijos; la historia llega después.

1. **Base del proyecto.** Repositorio, Vite + React + TypeScript, Vitest, `CLAUDE.md` y despliegue en Vercel.
   - Hecho cuando: una página en blanco está publicada en Vercel.
2. **Catálogo de cartas.** Script que descarga las cartas de las series de una época (base en inglés de pokemon-tcg-data, español de TCGdex cuando está completo) y genera `data/era-original.json` y `data/traducciones-es.json`.
   - Hecho cuando: el JSON tiene las 311 cartas de la era original (Base, Jungla, Fósil, Team Rocket) con texto, rareza e imagen.
3. **Motor de reglas.** Preparación, turnos, Energía, ataques, debilidad, retirada, estados y puntos, con tests.
   - Hecho cuando: una partida completa se juega por código y los tests pasan.
4. **Duelo jugable.** Pantalla de duelo y una IA básica.
   - Hecho cuando: se puede ganar y perder contra la IA en el navegador.
5. **Primera run completa.** Motor de escenas, diálogos, decisión de reclutamiento, tres duelos de la primera organización y botín.
   - Hecho cuando: el prólogo y la primera run se juegan de principio a fin.
6. **Guarida y guardado.** Reputación, mejoras, vitrina de trofeos, editor del mazo de la run y partida guardada.
   - Hecho cuando: las cartas robadas se pueden meter en el mazo y la partida sobrevive a recargar la página.
7. **Resto de runs.** Una run por iteración: catálogo de su época, mazos, efectos, escenas y pruebas.
   - Hecho cuando: el final se puede jugar.

**Cómo trabajar con Claude Code**

- Una fase por sesión, empezando por pedirle un plan y revisándolo antes de que escriba código.
- Cada carta nueva entra con su efecto y su test en el mismo cambio.
- `CLAUDE.md` en la raíz del repositorio con las reglas del proyecto, para que cada sesión empiece con el contexto.

## Riesgos y avisos

El mayor riesgo es legal: las cartas, sus ilustraciones y los nombres son propiedad de The Pokémon Company, y no monetizar no lo cambia. El segundo es el alcance: cada carta nueva cuesta programación.

| Riesgo | Qué hacer |
| --- | --- |
| Petición de retirada por propiedad intelectual | Aviso visible de proyecto de fans no oficial; sin logos oficiales; imágenes cargadas desde un CDN externo, no alojadas en el repositorio; sin anuncios ni donaciones; tener copia del código para seguir en local |
| Demasiadas cartas que programar | Catálogo cerrado por época (unas 60-80 cartas por run) y publicar con pocas runs; una carta sin efecto programado no entra en ningún mazo |
| Reglas de Pocket mal entendidas | Contrastar cada regla con el juego oficial y cubrirla con un test; aplicar siempre el reglamento de conversión y descartar las cartas que no encajen |
| Las fuentes de datos cambian o caen | El catálogo se guarda como JSON en el repositorio, generado desde un commit fijo; solo las imágenes dependen de un servicio externo |
| Duelos desequilibrados | Ajustar valores de decisiones y botín jugando, empezando por el golpe 1 |
