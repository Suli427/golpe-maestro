# Golpe Maestro — Documento de diseño

Dec 6, 2026 · @Marc

## Concepto

Golpe Maestro es un juego de cartas web, gratuito y sin monetización, con las reglas de Pokémon TCG Pocket y cartas reales. El jugador es un ladrón sin bando que asalta las bases de las organizaciones villanas y se queda con sus cartas.

**Premisa.** Las organizaciones (Team Rocket, Equipo Galaxia, Team Skull, Fundación Æther, Team Star...) han acumulado Pokémon y tecnología. El protagonista no quiere salvar a nadie: quiere el botín. Cada golpe le da cartas, fama y enemigos. Al final funda su propia organización.

**Pilares**

- **Tu mazo es tu botín.** Empiezas con un mazo pobre y lo mejoras exclusivamente con cartas robadas a los rivales.
- **Duelos cortos y claros.** Reglas de Pocket: 20 cartas, 3 puntos para ganar, partidas de 5-10 minutos.
- **Trama ligera entre duelos.** Diálogos breves antes y después de cada duelo y textos de transición con alguna decisión.
- **Cartas reales, nada inventado.** Todas las cartas existen en Pocket; lo único original son el protagonista, los diálogos y la historia.
- **Web y gratis.** Se juega en el navegador, sin cuentas, desplegado en Vercel.

## Historia

La campaña tiene un prólogo, cinco golpes (uno por organización) y un final. Cada golpe sube la dificultad y deja una pista que lleva al siguiente.

**Protagonista.** Un ladrón anónimo con alias elegible (provisional: «La Urraca»). No tiene equipo ni ideales: roba a quien tiene algo que merece la pena.

**Perseguidor.** Handsome (Looker), el agente de la Policía Internacional, aparece al final de cada golpe y estrecha el cerco. Tiene carta propia en Pocket, así que puede ser un rival opcional.

| Golpe | Objetivo | Personajes | Botín y gancho |
| --- | --- | --- | --- |
| Prólogo | Un almacén de barrio | Un recluta despistado | Primer mazo; tutorial de reglas |
| 1 | Team Star | Reclutas del Team Star | Cartas de Paldea; un mapa que apunta a Alola |
| 2 | Team Skull | Guzmán | Cartas de Alola; rumores de un laboratorio |
| 3 | Fundación Æther | Samina | Cartas de Ultraentes; un contacto en Sinnoh |
| 4 | Equipo Galaxia | Reclutas, Venus, Helio | Cartas de Sinnoh; descubres que Giovanni te vigila |
| 5 | Team Rocket | Reclutas, Giovanni | Cartas «del Team Rocket»; final |
| Final | Tu propia organización | Handsome | Epílogo: fundas tu banda |

El orden va de la organización más débil a la más poderosa. El Team Rocket cierra la historia porque es la facción con más cartas propias en Pocket.

**Estructura de un golpe**

1. **Reconocimiento.** Texto de entrada con una decisión (entrar por los conductos, sobornar o ir de frente).
2. **Duelo 1 — Recluta.** Mazo sencillo de la facción.
3. **Duelo 2 — Comandante.** Mazo más fuerte; la decisión anterior aplica una ventaja o desventaja.
4. **Duelo 3 — Jefe.** Mazo completo de la facción con su carta estrella.
5. **Huida.** Diálogo de cierre, reparto del botín y aparición de Handsome.

Cada duelo lleva un diálogo corto antes (3-6 líneas) y otro después, distinto según ganes o pierdas.

## Facciones y mazos

Cinco organizaciones tienen cartas de Partidario propias en Pocket, así que cada golpe puede usar solo cartas reales. El Team Rocket es la facción más completa gracias a la expansión Team Rocket's Ambition (B4a, agosto de 2026).

| Facción | Cartas de personaje en Pocket | Expansión | Idea de mazo |
| --- | --- | --- | --- |
| Team Star | Recluta del Team Star | Paldean Wonders (B2a) | Pokémon de Paldea, mazo agresivo y simple |
| Team Skull | Guzmán | Celestial Guardians (A3) | Pokémon Siniestro y Veneno de Alola |
| Fundación Æther | Samina | Extradimensional Crisis (A3a) | Ultraentes |
| Equipo Galaxia | Helio, Venus, Recluta del Equipo Galaxia | Space-Time Smackdown (A2) | Pokémon de Sinnoh, Dialga y Palkia |
| Team Rocket | Giovanni, Recluta del Team Rocket, Team Rocket's Boss | Genetic Apex (A1), Shining Revelry (A2b), Team Rocket's Ambition (B4a) | Articuno ex, Zapdos ex y Moltres ex del Team Rocket, Mewtwo, Persian, Arbok |

Team Rocket's Ambition también trae las cartas de Entrenador Master Plan y Thieving Machine, perfectas como botín final.

**Mazo inicial del jugador.** 20 cartas básicas de Genetic Apex (Pokémon comunes y Poké Ball, Investigación de Profesores). Debe ser jugable pero claramente más débil que los mazos de los jefes.

**Cómo se eligen las cartas.** La lista exacta de cada mazo se monta al empezar el desarrollo, consultando los datos reales de cada carta en TCGdex. Cada mazo de jefe tiene 20 cartas legales (máximo 2 copias por nombre).

Fuentes: [lista de Partidarios de Pocket en Bulbapedia](<https://bulbapedia.bulbagarden.net/wiki/Supporter_(TCG_Pocket)>), [Team Rocket's Ambition en Dexerto](https://www.dexerto.com/pokemon/pokemon-tcg-pocket-team-rockets-ambition-cards-set-3400588/).

## Reglas del duelo

El duelo replica las reglas de Pokémon TCG Pocket para que las cartas funcionen tal como están escritas. Antes de programar el motor hay que contrastar esta lista con las reglas oficiales del juego.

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

## Bucle de juego

El ciclo es: elegir golpe → decisión de entrada → tres duelos → botín → ajustar el mazo en la guarida → siguiente golpe. La progresión sale entera de las cartas robadas.

**Decisiones de entrada.** Cada golpe ofrece 2-3 opciones con efecto en los duelos:

| Opción | Efecto en el duelo |
| --- | --- |
| Sigilo (conductos, disfraz) | El rival empieza con 4 cartas en mano en vez de 5 |
| Soborno | Empiezas con 1 punto, pero el botín es menor |
| A lo bruto | Sin ventaja, pero el botín es mayor |

Los valores exactos se equilibran jugando; esta tabla es el punto de partida.

**Objetivos de atraco.** Retos opcionales por duelo, como «gana antes del turno 8» o «noquea a su Pokémon ex». Cumplirlos mejora el botín.

**Botín.** Al ganar eliges 1 carta entre 3 sacadas del mazo rival; cada objetivo cumplido añade una elección. Al vencer al jefe te llevas además su carta estrella.

**Derrota.** Puedes repetir el duelo sin perder lo ya robado en ese golpe. Así se evita la frustración en un juego centrado en la historia.

**Guarida.** Pantalla entre golpes con la colección, el editor de mazos y el mapa de golpes desbloqueados.

**Rejugabilidad.** Al terminar la historia se desbloquean los golpes en modo difícil (mazos de jefe mejorados) y un modo libre contra cualquier facción.

## Escenas y diálogos

Toda la narrativa vive en archivos de datos, separada del código, para poder escribir y corregir textos sin tocar la lógica. Cada golpe es un archivo con sus escenas en orden.

**Tipos de escena**

- `dialogo`: líneas de personajes con retrato y nombre.
- `narracion`: texto de transición sin personaje.
- `decision`: 2-3 opciones con su efecto.
- `duelo`: referencia al mazo rival, objetivos de atraco y escenas de victoria o derrota.
- `botin`: reparto de cartas.

**Ejemplo (golpe 1, Team Star)**

```json
{
  "id": "golpe-1-team-star",
  "escenas": [
    { "tipo": "narracion", "texto": "La base del Team Star huele a pintura fresca y a exceso de confianza." },
    { "tipo": "decision", "opciones": [
      { "texto": "Colarse por el garaje", "efecto": "sigilo" },
      { "texto": "Entrar por la puerta principal", "efecto": "bruto" }
    ]},
    { "tipo": "dialogo", "lineas": [
      { "quien": "recluta", "texto": "¡Eh! ¡Esta base es del Team Star!" },
      { "quien": "urraca", "texto": "Lo era. Ahora es un punto de recogida." }
    ]},
    { "tipo": "duelo", "mazo": "team-star-recluta",
      "objetivos": ["ganar-antes-turno-8"],
      "victoria": "golpe-1-tras-recluta", "derrota": "golpe-1-reintento" }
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
| Datos de cartas | [TCGdex](https://tcgdex.dev) en español, volcado a JSON en tiempo de build | Sin depender de la API mientras se juega |
| Imágenes | Cargadas desde el CDN de TCGdex | No se alojan en el repositorio |
| Guardado | localStorage con número de versión | Sin cuentas ni backend |
| Despliegue | GitHub + Vercel, vista previa por rama | Gratis para proyectos personales |

**Efectos de carta.** TCGdex da el texto de cada carta, pero no su lógica. Cada carta del catálogo tiene un efecto programado a mano en un registro indexado por su id, con su test. Una carta sin efecto implementado no puede entrar en ningún mazo.

**IA rival.** Heurística por prioridades (atacar si noquea, evolucionar, cargar Energía en el atacante principal, usar el Partidario). Cada jefe ajusta sus pesos para tener personalidad.

```
src/
  engine/      motor de reglas (sin React)
  cards/       registro de efectos por id de carta
  ai/          IA rival
  story/       golpes y escenas en JSON
  ui/          pantallas: guarida, mapa, escena, duelo
data/          cartas volcadas de TCGdex (generado)
scripts/       script que descarga el catálogo
```

## Plan de desarrollo

Siete fases, cada una jugable o comprobable al terminar. El primer hito es un duelo completo contra la IA con dos mazos fijos; la historia llega después.

1. **Base del proyecto.** Repositorio, Vite + React + TypeScript, Vitest, `CLAUDE.md` y despliegue en Vercel.
   - Hecho cuando: una página en blanco está publicada en Vercel.
2. **Catálogo de cartas.** Script que descarga de TCGdex, en español, las cartas de una lista y genera `data/cartas.json`.
   - Hecho cuando: el JSON tiene las 40 cartas de los dos primeros mazos con texto e imagen.
3. **Motor de reglas.** Preparación, turnos, Energía, ataques, debilidad, retirada, estados y puntos, con tests.
   - Hecho cuando: una partida completa se juega por código y los tests pasan.
4. **Duelo jugable.** Pantalla de duelo y una IA básica.
   - Hecho cuando: se puede ganar y perder contra la IA en el navegador.
5. **Golpe 1 completo.** Motor de escenas, diálogos, decisión de entrada, tres duelos del Team Star y botín.
   - Hecho cuando: el prólogo y el golpe 1 se juegan de principio a fin.
6. **Guarida y guardado.** Colección, editor de mazos y partida guardada.
   - Hecho cuando: las cartas robadas se pueden meter en el mazo y la partida sobrevive a recargar la página.
7. **Resto de golpes.** Un golpe por iteración: mazos, efectos de sus cartas, escenas y pruebas.
   - Hecho cuando: el final se puede jugar.

**Cómo trabajar con Claude Code**

- Una fase por sesión, empezando por pedirle un plan y revisándolo antes de que escriba código.
- Cada carta nueva entra con su efecto y su test en el mismo cambio.
- `CLAUDE.md` en la raíz del repositorio con las reglas del proyecto, para que cada sesión empiece con el contexto.

## Riesgos y avisos

El mayor riesgo es legal: las cartas, sus ilustraciones y los nombres son propiedad de The Pokémon Company, y no monetizar no lo cambia. El segundo es el alcance: cada carta nueva cuesta programación.

| Riesgo | Qué hacer |
| --- | --- |
| Petición de retirada por propiedad intelectual | Aviso visible de proyecto de fans no oficial; sin logos oficiales; imágenes cargadas desde TCGdex, no alojadas en el repositorio; sin anuncios ni donaciones; tener copia del código para seguir en local |
| Demasiadas cartas que programar | Catálogo cerrado (unas 100 cartas para toda la historia); una carta sin efecto programado no entra en ningún mazo |
| Reglas de Pocket mal entendidas | Contrastar cada regla con el juego oficial y cubrirla con un test |
| TCGdex cambia o cae | El catálogo se guarda como JSON en el repositorio al compilar; solo las imágenes dependen del servicio |
| Duelos desequilibrados | Ajustar valores de decisiones y botín jugando, empezando por el golpe 1 |
