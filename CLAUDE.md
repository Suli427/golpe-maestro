# Golpe Maestro

Juego de cartas web (fan game no oficial, sin monetización) que usa cartas reales del Pokémon TCG clásico jugadas con las reglas de Pokémon TCG Pocket. El jugador es un ladrón que se infiltra en organizaciones villanas y las desvalija. Cada organización es una run independiente, y todas las cartas de esa run (las del jugador y las de los rivales) son de la época del TCG de esa organización: por ejemplo, la run del Team Plasma solo usa cartas de la serie Blanco y Negro. Una historia ligera enlaza las runs, con diálogos cortos antes y después de cada duelo.

El diseño completo está en `docs/diseno.md`.

## Stack

- Vite + React + TypeScript (modo estricto, `noUncheckedIndexedAccess`)
- Zustand para el estado de la interfaz (a partir de la fase 4)
- Vitest + jsdom + Testing Library
- Linter: oxlint (`.oxlintrc.json`: categoría `correctness` y plugins typescript, unicorn, oxc, react y vitest; `npm run lint` falla también con avisos). No ESLint: typescript-eslint no admite TypeScript 7 (no tiene API de JavaScript). Reglas cambiadas a propósito: `vitest/valid-expect` admite 2 argumentos (`expect(valor, mensaje)` es válido en Vitest) y `vitest/no-conditional-expect` está desactivada (los tests que recorren el catálogo o una partida comprueban según cada caso). Los tipos los comprueba `tsc -b` (en `npm run build`).
- Datos de cartas volcados a `data/` con un script, un archivo por época:
  - Base en inglés (nombres, textos, números, rareza, imágenes) desde PokemonTCG/pokemon-tcg-data, fijado a un commit.
  - Capa de español aparte en `data/traducciones-es.json`: de TCGdex (https://tcgdex.dev) solo si la carta está completa en español (`tcgdex`); si TCGdex solo trae el nombre, se guarda el nombre (`tcgdex-nombre`); si no, queda `pendiente` y se traduce a mano (`manual`) solo cuando la carta entra en un mazo.
  - Traducciones `manual` de la era original: consultar primero los nombres oficiales en español en WikiDex (https://www.wikidex.net), tanto de la carta como de sus ataques y Poderes (p. ej. Golpe de viento, Super Poción, PoderPlus, Energía Incolora Doble). Solo si WikiDex no lo tiene, traducción natural con la terminología oficial del TCG.
  - Cartas sin edición en español (WikiDex lo indica; p. ej. toda la expansión Team Rocket salvo Energía Arcoíris): el nombre de la carta se deja en inglés, como en WikiDex, y se traducen los textos y los nombres de ataques y Poderes.
  - La interfaz muestra el español si existe y si no el inglés (`textoVisible` en `src/cards/catalogo.ts`).
  - Carga por época (`src/cards/datos.ts`): cada archivo de época (y la capa de español) se importa de forma dinámica solo cuando hace falta (`cargarEpocas`), para que el paquete inicial no crezca con cada run. Las consultas (`cartaPorId`, `traduccionDe`, `basicoDeFase2`) son síncronas y leen lo cargado; pedir una carta de una época sin cargar lanza un error. La interfaz espera con `ConEpocas`/`useEpocas` (`src/ui/ConEpocas.tsx`, «Cargando cartas…» y «Reintentar» si falla): la run y su duelo (`epocasDeRun`), la selección de run al elegir una, el duelo de prueba, la colección al desplegarla (y sus miniaturas), la vitrina y la run guardada del inicio (`epocasRunGuardada`; hasta que carga, «Nueva run» está desactivado y `leerRunGuardada` devuelve null sin borrar nada). En los tests están todas cargadas (`src/setupTests.ts`; `descargarEpoca` solo para tests). Nada lee cartas al importar un módulo: el almacén del duelo empieza vacío (`sinDuelo`) y los mazos del duelo de prueba se leen al pedirlos. Paquete inicial: 670 kB (160 kB gzip) antes y 445 kB (133 kB gzip) después; la era original son 192 kB aparte y la EX, 253 kB.
- Despliegue estático en Vercel; sin backend; guardado en localStorage con número de versión

## Estructura

```
src/
  engine/   motor de reglas: TypeScript puro, sin React ni DOM
  cards/    tipos del catálogo y registro de efectos de carta, indexado por id (igual en pokemon-tcg-data y TCGdex)
  ai/       IA rival heurística (solo usa la vista y las acciones legales)
  run/      flujo de una run: escenas, decisión, duelos con reintentos, objetivos, botín y editor (TypeScript puro)
  progreso/ progreso entre runs: reputación, mejoras, medallas y validación de lo guardado (TypeScript puro)
  story/    runs y escenas en JSON (run-a.json, run-a-mazos.json; runs.ts las une) y textos de la guarida (guarida.json)
  ui/       pantallas: guarida, selección de run, escena, duelo (ui/duelo: almacén Zustand, pantalla y paneles; ui/run: almacén y pantallas de la run; ui/coleccion: colección de cartas robadas; ui/inicio: pantalla de inicio; ui/progreso: almacén del progreso; ui/guarida: guarida)
data/       catálogo de cartas por época (era-original.json, era-ex.json), generado (no editar a mano);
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
  - La Energía siguiente se tira por adelantado (al crear el duelo y cada vez que se genera una) y es pública, como en Pocket: `energiaSiguiente`.
  - Se puede atacar en el primer turno si se tiene la Energía.
- Acciones: unir 1 Energía de la Zona, jugar Básicos, evolucionar (no en el primer turno ni el turno en que el Pokémon entra), Objetos sin límite, 1 Partidario por turno, 1 Herramienta por Pokémon, 1 Estadio en juego compartido, habilidades, retirada (1 vez por turno, descartar Energías según el coste).
- Evolución: Fase 1 sobre su Básico y Fase 2 sobre su Fase 1 (se compara el nombre de `evolucionaDe`). Pokémon Oscuros: la Fase 1 oscura evoluciona del Básico normal (Charmander → Dark Charmeleon) y la Fase 2 oscura solo de la Fase 1 oscura (Dark Charmeleon → Dark Charizard; Charmeleon no). No en los turnos 1 y 2 (primer turno de cada jugador) ni sobre un Pokémon que entró o evolucionó este turno. Conserva Energías y daño; quita estados y efectos de ataques.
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
- Decisiones: cuando un efecto pide elegir (Energías al retirarse o como coste, objetivos de un Entrenador...), el motor se detiene en la fase `decision` con las combinaciones válidas; las equivalentes (misma carta o mismo tipo de Energía) se ofrecen una sola vez. Si solo hay una elección válida se aplica sin preguntar, pero solo cuando el mínimo y el máximo son iguales (o no hay nada que elegir): con «hasta» («up to»: mínimo 0 y máximo N) siempre se pregunta, aunque haya una sola carta, y se puede no elegir ninguna. Una cantidad («roba hasta 3») se elige con la selección `cantidad` (opciones 0 a N, sin pasar del mazo). Se responde con la acción `decidir`. Cada decisión dice qué se elige (`que`: Pokémon, cartas de la mano, el mazo o el descarte, Energías, ataque, tipo...), quién la provoca (`fuente`) y describe sus `opciones` (para las Energías, su tipo y su carta), para dibujarlas sin consultar el estado.
- Límite de la mano: una carta que iría a una mano con 10 cartas va al descarte, tanto al robar como por efectos (Scoop Up, Computer Search...).
- Comprobar cada regla con el juego oficial antes de darla por buena.

## Reglamento de conversión (cartas clásicas → reglas de Pocket)

- Energía básica: no va en el mazo; la genera la Zona de Energía. Los costes de ataque impresos se respetan.
- Energía especial: carta del mazo que se une desde la mano como efecto. No gasta la Energía de la Zona, máximo 1 por turno, aporta la Energía que indique y aplica su texto (p. ej. Energía Incolora Doble = 2 Incoloras). Cuenta como una sola carta de Energía (al descartar o al pagar la retirada) y va al descarte de su dueño. Cada Energía de la Zona unida cuenta como una carta de Energía.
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
- Team Rocket (base5):
  - Excluidas: Here Comes Team Rocket! (no hay Premios), Challenge! y Rattata (base5-66: Trickery cambia un Premio; Dark Raticate evoluciona del Rattata de base1).
  - Partidario por la ilustración: The Boss's Way (Giovanni) e Imposter Oak's Revenge; Objetos: Nightly Garbage Run y Sleep!.
  - Imposter Oak's Revenge se juega tal como está impresa (el rival roba 4). Cartas con «up to» registradas: Nightly Garbage Run (0 a 3), Super Energy Removal (0 a 2 Energías rivales), Dark Dragonite (0 a 2), Dark Slowbro (0 a 3) y Dark Golduck (Third Eye: elige robar de 0 a 3; la IA roba las que le caben en la mano). En Potion, Super Potion y Pokédex el «up to» no es una elección. Full Heal Energy quita también Quemado. Nightly Garbage Run solo recupera Pokémon (no hay Energía básica en el descarte). Afternoon Nap une 1 Energía Psíquica que no sale de la Zona.
  - Las cartas holo y no holo comparten entrada en el registro. Dark Vileplume tiene distinta Debilidad en base5-13 (Fuego) y base5-30 (Lucha): comprobarlo con la carta oficial antes de usarlo.
  - Mecánicas añadidas para los mazos de la run A: ataques sin Debilidad (`sinDebilidad`: Mind Shock, Sonicboom, Bench Manipulation), monedas según las cartas de Energía de un tipo o la Banca rival y descarte por caras (Continuous Fireball, Bench Manipulation) y Poderes al jugar la carta desde la mano (`alJugar`: Summon Minions, Reel In; con Pokémon Breeder no se activan).
  - Pendientes, con mecánicas nuevas (se implementan cuando un mazo las necesite): daño al Pokémon elegido (Stare, Flitter, Dig Under, Coin Hurl, Flame Pillar, Sneak Attack), Poderes bloqueados (Stare, Goop Gas Attack), efecto según caras (Petal Whirlwind), contar Pokémon por nombre en juego (Mass Explosion), barajar un Pokémon en el mazo (Fling, Vanish), cambio antes del daño (Drag Off), repartir Energías (Energy Bomb), devolver daño (Mirror Shell), evolucionar desde el mazo (Rapid Evolution), Sneak Attack (Poder al jugar la carta con daño al Pokémon elegido), Poderes pasivos nuevos (Sinkhole, Final Beam, Hay Fever, Sticky Goo, Frenzy), ver la mano rival (Rocket's Sneak Attack), cadena de monedas (Digger) y Energías especiales con efecto al unirlas o comodín (Rainbow, Full Heal y Potion Energy).
- Poderes Pokémon (era original):
  - Regla de la época: un Poder Pokémon no funciona si su Pokémon está Dormido, Confundido o Paralizado (en la Banca no hay estados, así que allí siempre funciona). Los activos se usan con la acción `usarPoder` en tu turno; los pasivos (Strikes Back) los aplica el motor.
  - Literales: Damage Swap, Energy Burn, Strikes Back y Energy Trans. Energy Burn dura todo el turno, también para las Energías que se unan después, así que se ofrece una vez por turno. Strikes Back también responde al daño de ataques en la Banca y no lo evitan Defender ni las protecciones.
  - Rain Dance (convertido): una vez por turno y por jugador, aunque haya varios Blastoise, une 1 Energía Agua que no sale de la Zona a un Pokémon de Agua propio.
  - Buzzap (convertido): Electrode queda fuera de combate (el rival suma el punto) y pasa a ser una Energía especial de 2 unidades del tipo elegido (uno de los 6 básicos), unida a otro Pokémon propio. Cuenta como una carta de Energía; las cartas de debajo van al descarte.
- Ataques de base1 adaptados:
  - Metronome: copia un ataque del Defensor sin su coste, sus descartes de Energía ni sus requisitos; Clefairy sigue siendo Incoloro. No copia otro Metronome, y copiar Leek Slap no lo agota.
  - Mirror Move: si recibió un ataque en el turno anterior del rival, hace al Defensor el mismo daño final (sin volver a aplicar la Debilidad) y los mismos estados especiales; el resto de efectos no se copian.
  - Destiny Bond: solo el daño de un ataque activa el KO del atacante; el veneno o la quemadura de la revisión no.
  - Conversion 1: la Debilidad cambiada dura mientras el Pokémon siga Activo y sin evolucionar. Conversion 2 no hace nada, porque la Resistencia se ignora.
  - Leek Slap: queda agotado al usarlo, aunque falle por la moneda o por Confundido, mientras Farfetch'd siga en juego (también si pasa por la Banca).
- Si una carta no se puede adaptar con sentido, no entra en el catálogo.
- Época EX (run B: Team Aqua y Team Magma), decisiones de la fase B1:
  - Series `ex1` a `ex4` (Ruby & Sapphire, Sandstorm, Dragon, Team Magma vs Team Aqua), en `data/era-ex.json`. Solo `ex1` tuvo edición en español («Rubí & Zafiro»); en `ex2` a `ex4` el nombre de la carta se queda en inglés y se traducen los textos y los nombres de ataques y Poderes.
  - Tipos Oscuro y Metálico (nombres del TCG en español según WikiDex): como en Pocket, son tipos básicos que puede generar la Zona (`TIPOS_ZONA` por época en `src/cards/datos.ts`; el editor ofrece los de la época de la run). Las Energías especiales Darkness Energy y Metal Energy de `ex1` son cartas aparte (pendientes). Buzzap sigue ofreciendo los 6 tipos de su época.
  - Doble tipo: la Debilidad se aplica si coincide cualquiera de los tipos del atacante (+20 una sola vez); para la Zona y los filtros por tipo cuentan los dos.
  - Pokémon-ex (`esEx` en el catálogo): 2 puntos al quedar fuera de combate (`puntosPorKO`); el detalle lo indica.
  - Poderes (`estadoQueAnulaPoder` en `src/engine/reglas.ts`, tipo impreso en el catálogo y en el detalle): «Poké-Power» y «Poké-Body», en inglés como en WikiDex. Un Poké-Power no funciona con ningún estado especial (tampoco Envenenado ni Quemado); un Poké-Body funciona siempre. El Poder Pokémon de la era original sigue con su regla.
  - Los Partidarios ya existen en la época: el subtipo impreso del catálogo (Partidario, Objeto, Herramienta, Estadio, Máquina Técnica) manda; no se aplica la regla de la ilustración.
  - Conspirator (Aqua y Magma): hasta 2 Básicos del equipo, sin la parte de Energía.
  - Power Saver (Team Aqua's Kyogre, Team Magma's Groudon): el ataque se puede usar con 3 o más Pokémon del equipo en juego, contando los dos lados y al propio Kyogre o Groudon.
  - Entran los dos Hideout (Estadios).
  - Pendientes: Team Aqua Belt y Team Magma Belt (Herramientas), las dos Technical Machine 01, Archie y Maxie (evolución jugada como Básico), Aqua Energy, Magma Energy y Double Rainbow Energy (comodines), las Energías especiales de `ex1` y las mecánicas nuevas de los Pokémon de los equipos (daño al Pokémon elegido, estados al final del siguiente turno rival, cambio antes del daño, Dark Lift). No encajan con Pocket: Hydro Reverse, Magma Spurt, Self Charge y Auxiliary Light (usan Energía básica en la mano o el mazo). Los Pokémon sin equipo de `ex1` a `ex4` se clasifican cuando se elijan los mazos.

## Reglas del proyecto

- El motor es puro: `aplicarAccion(estado, accion) => { estado, eventos }`, con solo los eventos de esa acción; el estado no guarda el registro. Nada de React, fetch ni Math.random dentro de `src/engine`.
- Información oculta: la IA y la interfaz solo usan `vistaJugador(estado, jugador)` (su mano, cuántas cartas tiene el rival en la mano y el mazo, descartes, campo, puntos y `mazoPropio`: qué cartas quedan en tu propio mazo, ordenadas por id, como lo deduciría cualquier jugador que conoce su lista; sin semilla ni orden de los mazos), `eventosVisibles` (sin las cartas que el rival roba o mueve entre mano y mazo, salvo las que se enseñan) y `accionesLegalesDe`. Los ids de instancia se asignan al azar al crear el duelo, así que un id no revela qué carta es. `jugarPartida` (`src/engine/controlador.ts`) hace jugar a dos participantes y rechaza cualquier acción ilegal.
- IA (`src/ai`): puntúa cada acción legal con pesos configurables por jefe (`PesosIA`, perfil `EQUILIBRADA`); primero prepara (evolucionar, Energía al atacante, Entrenadores útiles, retirarse si el Activo va a caer) y después ataca o pasa. The Boss's Way solo puntúa si queda en el mazo (`mazoPropio`) una evolución Dark cuyo Pokémon previo está en juego o en la mano y que no tiene ya en la mano; Imposter Oak's Revenge, solo con el rival a 7 cartas o más, descontando la mitad del valor de la carta que descarta. Limita los poderes repetibles por turno con su memoria y resuelve los empates de forma determinista: con la misma semilla, una partida IA contra IA es siempre igual. No importa `EstadoDuelo` (lo comprueba un test).
- Toda aleatoriedad usa el RNG con semilla de `src/engine/rng.ts`, guardado en el estado.
- Solo cartas reales del TCG clásico. No inventar cartas ni cambiar sus textos o números: la adaptación se hace en el efecto programado, siguiendo el reglamento de conversión.
- Cada carta con efecto tiene su implementación en `src/cards/` y su test en el mismo cambio. Una carta sin efecto implementado no puede aparecer en ningún mazo (`cartaJugable`, comprobado en `validarMazo` y `crearDuelo`).
- Registro de efectos (`src/cards/registro/`, un archivo por serie): los efectos se describen como datos con los bloques de `src/cards/efectos.ts` y el motor los interpreta con una cola de tareas que se puede pausar con una decisión (`src/engine/interprete.ts` y `src/engine/ataque.ts`). Los ataques sin texto y con daño fijo no necesitan entrada. Un efecto que no encaje en los bloques se añade como bloque nuevo, reutilizable, con su test.
- El estado de la run en curso (mazo, botín, reintentos) y el progreso entre runs (reputación, mejoras, trofeos, historia) se guardan por separado.
- Los textos de la historia viven en `src/story/*.json`, nunca escritos dentro de componentes.
- Las imágenes de las cartas se cargan desde las URL del catálogo (`images.pokemontcg.io`); no se guardan en el repositorio.
- Interfaz y comentarios del código en español.
- El aviso de proyecto de fans no oficial (`src/ui/AvisoFans.tsx`) se ve en todas las pantallas (en el duelo, la run y el inicio, fijo abajo y por encima de los paneles, con la clase `pagina-aviso-fijo`).
- Interfaz del duelo: el almacén Zustand (`src/ui/duelo/almacen.ts`) hace de controlador y guarda el estado completo; los componentes solo leen `vistaJugador` del humano, sus `accionesLegalesDe` y los eventos visibles, y envían acciones con `enviar`. La IA actúa de una en una con una pausa de 600 ms. Primero móvil (390 px), ancho máximo 480 px, botones reales de 44 px como mínimo y foco visible. Detalle de carta con pulsación larga, doble toque, la tecla «i» o el clic derecho (sin menú del navegador), en el duelo, el botín y el editor de mazo. Los contadores de descartes (tuyo y del rival) abren su pila (`PanelDescarte`, desde la vista), de la más reciente a la más antigua, con el detalle de cada carta.
- Duelo guiado (fase 7b, `docs/maqueta/maqueta-duelo-guiado.html`):
  - Banda de guía en tu turno (`guiaDelTurno`, `src/ui/duelo/guia.ts`): qué hacer ahora y los pasos Energía, Cartas y Atacar, calculados con las acciones legales. Con algo elegido, los destinos válidos tienen borde dorado y el resto se atenúa.
  - Bajo cada ataque no disponible, el motivo (`motivoAtaque`, que copia `comprobarAtaque` del motor desde la vista: «Falta 1 Energía Lucha.»). Un test juega partidas al azar y comprueba que devuelve null exactamente cuando el ataque es legal.
  - Animaciones (`src/ui/duelo/efectos.ts`: `efectosDeEventos` saca de los eventos visibles de cada acción daño flotante, KO, monedas, Energía unida y cartas que llegan a la mano): menos de 600 ms y sin ellas con `prefers-reduced-motion`.
  - «Terminar turno» es dorado solo cuando no quedan acciones útiles (`accionesUtiles`); si aún puedes atacar, pide confirmación.
  - Tutorial del primer duelo de una run: 5 consejos en burbujas (textos en `src/story/tutorial.json`), uno cada vez y bajo lo que explican; los dos primeros avanzan solos al elegir y unir la Energía. Si empiezas tú, en tu primer turno (sin Energía) sale antes un consejo previo (`previo`), fuera de la cuenta. Al terminarlo o saltarlo, `tutorialVisto` queda a true en el progreso; «Ver tutorial otra vez» en la guarida lo vuelve a poner a false.
- Cartas y disposición del duelo:
  - Cartas completas (proporción 63:88, sin recortar): imagen pequeña de pokemontcg.io en la mano y la Banca, grande en el Activo y el detalle. Los Pokémon en juego llevan marcadores en la mitad de abajo (`MarcadoresPokemon`: PS restantes con barra, daño «−30», Energías, estados y efectos temporales), sin tapar el nombre ni la ilustración.
  - Tres disposiciones (`useDisposicion`, `src/ui/duelo/disposicion.ts`; sin matchMedia, móvil): menos de 768 px, la de móvil; de 768 a 1199, la misma hasta 760 px de ancho y con cartas más grandes (en horizontal, hasta 900 px y con la Banca junto al Activo); desde 1200, tres columnas a la altura justa de la ventana (100dvh menos el aviso), sin scroll de página: información de los dos jugadores, objetivos e historial siempre visible a la izquierda; tablero con la Banca junto al Activo, la mano en abanico (la carta señalada se amplía) y debajo «Retirar» y «Terminar turno» en el centro; guía, panel de detalle (la carta señalada con el ratón o el foco, la que pediste ver, la seleccionada o tu Activo) y ataques a la derecha. En escritorio el detalle es modal solo si hay otro panel abierto.
  - «Retirar» y «Terminar turno» van en `BarraAcciones` (con su confirmación y el consejo del tutorial encima): fija abajo, sobre el aviso de fans, en móvil y tableta; debajo de la mano en escritorio.
  - Columna derecha de escritorio entera sin scroll: la imagen del detalle ocupa el alto libre (63:88 sin recorte, mínimo 120 px) y es lo primero que se encoge; si aun así no cabe, `ajustarCompacto` sube `data-compacto` (1 y 2: letra del detalle algo menor y banda de guía más apretada) y solo al final hay scroll.
  - Los tamaños de carta son variables CSS (`--ancho-activo`, `--ancho-banca`, `--ancho-mano`; Banca y mano en proporción al Activo) y dependen también del alto: en escritorio y en tableta horizontal (1024×768, 1366×768, 1440×900) se juega un turno sin desplazarse; en móvil vertical todo cabe hasta la Zona de Energía y el scroll es solo para ver la mano entera.
  - Fuera del duelo (botín, colección, editor, Bolsillo, vitrina, final): cartas completas y rejillas `auto-fill` que crecen con el ancho (reglas en `src/ui/comun.css`, con `:root` delante para ganar a las de cada pantalla). Botín y editor llegan a 760 px desde 768 y a 1100 desde 1200; en el editor, desde 768 px cada carta es una ficha con su imagen y los botones debajo. La colección desplegada del inicio se sale de su columna hasta 1100 px.
- Duelo de prueba: mazos fijos de base1 en `src/story/duelo-prueba.json` (Agua contra Lucha, equilibrados en partidas IA contra IA).
- Mazos de la run A en `src/story/run-a-mazos.json` (cargados con `src/story/mazos.ts`): los iniciales del jugador (`mazosIniciales` de la run; comunes e infrecuentes, sin Fase 2): el de siempre (Psíquico) y el alternativo de Lucha (mejora Contactos), Recluta Toni (Planta), Comandante César (Psíquico) y Giovanni (Fuego, con Dark Charizard como carta estrella). Un test comprueba que son legales, jugables, de la época y están traducidos.
- Run (`src/run`, funciones puras con el RNG con semilla guardado en `EstadoRun`; la interfaz las envuelve en `src/ui/run/almacen.ts`):
  - Escenas del JSON (`narracion`, `dialogo`, `decision`, `duelo`, `botin`, `mazo`) en orden; `siguiente`, `victoria` y `derrota` saltan por id. Sin escenas pendientes, la run termina con éxito.
  - Cada escena tiene `lugar` (`casino`, `almacén`, `laboratorio`, `despacho`, `calle`; su etiqueta en `lugares` de la run, que también tiene `ciudad`) y cada personaje salvo el protagonista un `cargo`; lo comprueba `src/story/runs.test.ts`. «Saltar escena» (`saltar` del almacén) solo existe en narraciones y diálogos.
  - Decisión de reclutamiento (`ConfigDuelo.modificadores`): Credenciales falsas (el rival empieza con 4 cartas), Soborno (empiezas con 1 punto; una elección de botín menos, puede quedarse en 0) y Ganarte el puesto (una elección más). La pantalla explica el coste de cada opción (`coste` en el JSON).
  - Opciones de la run (`OpcionesRun`, guardadas en `EstadoRun` al crearla para que una run a medias no cambie): mazo inicial, cartas por botín, reintentos y cartas del Bolsillo secreto (`bolsillo`, una lista; una run guardada con el formato antiguo, una carta o null, se lee como lista). Salen de las mejoras con `opcionesDeRun` (`src/progreso`); con Contactos o Bolsillo secreto, tras el nombre hay una pantalla de preparativos.
  - Botón de menú (`BotonMenu`, `src/ui/BotonMenu.tsx`; 44 px, «Volver al inicio»): en las escenas, el botín, el editor y el duelo (también el de prueba). Sale al inicio sin confirmar, porque la run ya está guardada, y el inicio avisa «Tu run queda guardada. Puedes continuarla desde el inicio.». Si es el turno de la IA, al continuar la IA sigue. La acción la da `App` con `ContextoMenu`; sin ella no hay botón.
  - Nombre del protagonista: se pide antes de la run (1 a 16 caracteres, `validarNombre`), se guarda en `EstadoRun.nombre` y sustituye `{nombre}` en los textos y en la etiqueta del diálogo.
  - 2 reintentos por run (3 con Plan B): perder o empatar gasta uno y repite el duelo con otra semilla; sin reintentos, la run fracasa.
  - Objetivos de atraco (`ganarAntesDeTurno`, contando solo tus turnos; `koCarta`, por nombre del catálogo; `sinPerderPokemon`; `sinEstado`, ningún Pokémon propio con ese estado; `sinRetirar`, sin retirarse, el cambio por efectos como Switch no cuenta; `sinPuntosRival`): se siguen con los eventos visibles del jugador, se enseñan antes del duelo y durante él (indicador pendiente/cumplido/fallido) y solo cuentan si ganas. Los objetivos con `secreto` (uno por duelo) se muestran como «???» hasta que se cumplen; uno fallido sigue oculto hasta el panel final. También suman botín.
  - Pantalla final (`FinRun.tsx`): sello con el título (la primera frase del texto de éxito, o «Golpe fallido»), trofeo, objetivos y secretos completados (`resumenObjetivos`), desglose de la reputación y medallas.
  - Colección (`src/ui/coleccion`): todas las cartas robables (mazos rivales y cartas estrella, `cartasRobables`) con el contador «X de Y robadas»; las robadas se ven y abren el detalle, el resto es una silueta «???». Cuenta como robada al elegirla en el botín, aunque la run fracase. Forma parte del progreso.
  - Botín (`Botin.tsx`): las cartas en abanico con las etiquetas «Nueva en tu colección» y «Te sirve»; un toque elige una y enseña su detalle debajo, y «Robar <carta>» se la lleva. Tras cada elección, las cartas nuevas entran sin elegir y bloqueadas un momento (`BLOQUEO_BOTIN_MS`) para que un doble toque no robe dos. 1 elección + objetivos cumplidos (± la decisión); cada elección es 1 carta entre 3 distintas del mazo rival (4 con Ojo de experto), al menos una útil (Entrenador, Energía especial o Pokémon de un tipo de tu Zona). Al vencer al jefe se suma su carta estrella.
  - Editor del mazo entre duelos: 20 cartas legales de tu colección (mazo inicial + botín, sin pasar de las copias que tienes) y 1 o 2 tipos de Zona. Contador grande y fijo arriba («X / 20» con 20 segmentos), filtros por tipo (y «Entrenadores y Energías»), bloques «En tu mazo» y «En tu colección» (las copias que no van en el mazo) una línea que explica el límite de 2 copias por nombre cuando no se puede añadir ninguna carta de la colección, y errores en frases cortas (`erroresCortos`, `src/ui/run/erroresMazo.ts`; la validación sigue siendo `validarMazoRun`).
  - El guion de la run A está en `run-a.json` (borrador en `docs/guion-run-a.md`).
- Guardado (localStorage, cada clave con número de versión y lecturas y escrituras en try/catch; datos rotos o de otra versión se descartan):
  - Run en curso (`golpe-maestro:run`, `src/ui/run/guardado.ts`): `EstadoRun`, línea del diálogo y, durante un duelo, su `EstadoDuelo` (serializable) con lo que ha visto el jugador. Se escribe tras cada cambio de la run y cada acción del duelo; las definiciones de carta se toman del catálogo al leer. En el inicio, «Continuar run»; empezar otra pide confirmación y la abandona sin recompensa. Al terminar la run (éxito o fracaso) se suma al progreso una sola vez y se borra.
  - Progreso (`golpe-maestro:progreso`, `src/ui/progreso/almacen.ts`): reputación, mejoras, colección, cartas estrella, medallas, runs completadas, el resumen de la última run (`ultimaRun`) y si se vio el tutorial (`tutorialVisto`). Migra y borra la colección de la fase 5c (`golpe-maestro:coleccion`). La guarida lo borra todo (también la run guardada) tras confirmar.
- Reputación (`reputacionDe`): 10 por duelo ganado, 5 por objetivo, 10 por objetivo secreto y 20 por completar la run; si fracasa, solo los duelos ganados. Se ve en el inicio, la guarida y el final de la run.
- Guarida (`src/ui/guarida`, textos en `src/story/guarida.json`): mejoras para todas las runs (Contactos 50: mazo inicial alternativo; Ojo de experto 60: botín de 4 cartas; Plan B 80: un reintento más; Bolsillo secreto, con 3 niveles que se compran en orden (`NIVELES_BOLSILLO` en `guarida.json`; `nivelBolsillo` en el progreso; I 120: 1 carta, II 180: 2, III 250: 3): cartas de tu colección de la época, con nombres distintos (`nombresDistintos`), entran en la colección de la run, no en el mazo; las cartas estrella de los jefes, como Dark Charizard, no se pueden llevar: `cartaValidaParaBolsillo`. En la guarida, una sola ficha con el nivel actual y el siguiente con su precio («Nivel 1 de 3 · Mejorar · 180»); en preparativos se eligen hasta N cartas. Un progreso guardado con el Bolsillo comprado y sin `nivelBolsillo` pasa al nivel I) y vitrina de trofeos (carta estrella de cada jefe vencido y medallas por run: completada, todos los objetivos, todos los secretos; se guardan las mejores).
- Aspecto de las pantallas fuera del duelo (fase 7a, según `docs/maqueta/`): estilos comunes en `src/ui/comun.css` (fondo #0E1320, superficies #172033, dorado #F2B544 para las acciones, Inter y Space Grotesk). Inicio (`src/ui/inicio`): cartel, reputación, tarjeta «Run en curso» (organización, duelo, rival, reintentos y progreso), accesos a «Nueva run» y «Guarida» (con las mejoras que puedes comprar), colección plegable y la última run (`ultimaRun` del progreso). Escenas (`src/ui/run/Escenas.tsx`): media pantalla con el fondo del lugar dibujado con formas (`Ambiente.tsx`, sin imágenes externas), retrato grande de quien habla y «Toca para continuar». Guarida: mejoras en tres estados (comprada, comprar, faltan X), vitrina por run y hueco «???» para las próximas organizaciones. Cada pantalla entra con una transición suave (`.transicion`) y empieza arriba; con `prefers-reduced-motion` no hay animaciones.
- Fondos de ambiente (`FondoPantalla` en `Ambiente.tsx`): el dibujo del lugar fijo detrás de la pantalla, quieto siempre, un poco desenfocado y velado al 85 % con #0E1320 (el texto secundario #9AA6BD queda al menos a 5:1 sobre lo más claro de cualquier dibujo). Inicio: casino; selección de run, nombre y preparativos: calle; guarida: escondite (solo fondo de pantalla, no es un `lugar` de escena); colección: el escondite detrás de su sección; duelo: el `lugar` de su escena (`DueloDeRun.lugar`), y el de prueba, el casino.
- Selección de run: una tarjeta por organización (`src/story/organizaciones.json`, en el orden de la tabla de épocas; las que tienen `run` se juegan, el resto sale como «Próximamente»). La run A muestra su época, su estado («Nueva» o «Completada», con sus medallas) y un aviso de que las demás organizaciones llegarán más adelante. Nombre y preparativos (mazos con lo que llevan y el Bolsillo secreto) siguen el mismo estilo.
- El duelo de prueba solo se ofrece en desarrollo (`import.meta.env.DEV`).
- Equilibrio de la run A: `src/story/equilibrio.test.ts` (solo con `npm run test:todo` o con la variable de entorno `EQUILIBRIO=1`; `EQUILIBRIO_PARTIDAS` cambia las 200 partidas) mide la IA con el mazo inicial contra cada rival, alternando quién empieza, y falla si algún caso se sale de su objetivo ± 8 puntos (con 200 partidas o más; el mensaje dice cuál). Objetivos: Toni 70 %, César 50 %, Giovanni 35 % y 50 % con 4 cartas de botín. También mide el mazo de Lucha, con sus valores medidos como objetivo (Toni 57 %, César 47 %, Giovanni 60 %, 56 % con botín). Última medida, con la IA que ya no malgasta The Boss's Way ni Imposter Oak's Revenge (diciembre de 2026): Psíquico 67,5 / 49,5 / 38,5 / 52,5 % y Lucha 56,5 / 45,5 / 58 / 52 %. El mazo de Lucha, sin Energía Incolora Doble, pierde contra todos (~35-40 %) y con ella gana más a Giovanni; es el mejor equilibrio que se encontró. Con el Bolsillo al nivel III (`BOLSILLO`, caso informativo sin objetivo, en lugar de Raticate, un Rattata y Nightly Garbage Run: Psíquico con Dark Kadabra, Dark Alakazam y The Boss's Way; Lucha con Switch, Imposter Oak's Revenge y otra Super Potion), diciembre de 2026: Psíquico 70 / 40,5 / 32 % y Lucha 57 / 48,5 / 57 % contra Toni, César y Giovanni. Lo juega la IA, que solo mira un paso adelante: no mide lo que el bolsillo aporta a una persona, solo que no rompe el equilibrio.

## Comandos

- `npm run dev`: servidor local
- `npm test`: tests rápidos (sin los largos)
- En los tests, `Math.random` es un generador con semilla fija (`src/setupTests.ts`, nuevo en cada test): la interfaz saca de él la semilla de cada run y duelo, así que un test juega siempre la misma partida. Un caso que dependa del azar se prueba con una semilla elegida (p. ej. `useRun.getState().empezar(def, nombre, {}, 8)`).
- `npm run test:todo`: todos los tests, también los largos (`vitest --mode todo`): partidas completas, IA contra IA, coherencia de `motivoAtaque` y equilibrio. Se marcan con `itLargo` y `describeLargo` de `src/testsLargos.ts`
- `npm run lint`: oxlint
- `npm run build`: comprobación de tipos y build de producción
- `npm run cartas`: regenera los catálogos de cada época (`data/era-original.json`, `data/era-ex.json`) y `data/traducciones-es.json` (conserva las traducciones `manual`) y muestra un resumen por serie

## Forma de trabajar

- Una fase por sesión. Antes de escribir código, proponer un plan corto y esperar confirmación.
- Ejecutar tests, lint y build antes de dar algo por terminado, y hacer commit con un mensaje descriptivo. Antes de un commit que toque el motor (`src/engine`), los efectos de carta (`src/cards`) o la IA (`src/ai`), pasar `npm run test:todo`.
- Primera run en desarrollo: A, Team Rocket de la era original (sus cartas son las más sencillas).
- Fases: 1 base (hecha) → 2 catálogo de la primera época (hecha) → 3 motor (hecha: núcleo, evolución, estados, efectos de ataque, decisiones, Entrenadores, Energía especial y Poderes Pokémon; los 69 Pokémon de base1 son jugables) → 4 duelo jugable (hecha: 4a vista por jugador, eventos fuera del estado, decisiones tipadas e IA; 4b pantalla de duelo contra la IA) → 5 primera run completa (5a hecha: registro de base5, mazos de la run A y su equilibrio; 5b hecha: estructura de la run con textos provisionales; 5c hecha: guion, nombre, objetivos secretos y colección) → 6 guarida y guardado (hecha: guardado de la run, reputación, mejoras, trofeos y progreso de historia) → 7 (7a hecha: aspecto nuevo de inicio, escenas, botín, final, guarida, selección de run, nombre, preparativos y editor de mazo; 7b hecha: duelo guiado, animaciones y tutorial) → resto de runs.
