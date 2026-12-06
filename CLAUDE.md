# Golpe Maestro

Juego de cartas web (fan game no oficial, sin monetización) con las reglas de Pokémon TCG Pocket y cartas reales. El jugador es un ladrón que roba a las organizaciones villanas (Team Star, Team Skull, Fundación Æther, Equipo Galaxia, Team Rocket) y construye su mazo con las cartas robadas. Entre duelos hay diálogos cortos y decisiones.

## Stack

- Vite + React + TypeScript (modo estricto)
- Zustand para el estado de la interfaz
- Vitest para tests
- Datos de cartas de TCGdex (https://tcgdex.dev), en español, volcados a `data/cartas.json` con un script
- Despliegue estático en Vercel; sin backend; partida guardada en localStorage con número de versión

## Estructura

```
src/
  engine/   motor de reglas: TypeScript puro, sin React ni DOM
  cards/    registro de efectos de carta, indexado por id de TCGdex
  ai/       IA rival heurística
  story/    golpes y escenas en JSON
  ui/       pantallas: guarida, mapa, escena, duelo
data/       catálogo de cartas generado (no editar a mano)
scripts/    script de volcado desde TCGdex
```

## Reglas del proyecto

- El motor es puro: `aplicarAccion(estado, accion) => nuevoEstado`. Nada de React, fetch ni Math.random dentro de `src/engine`.
- Toda aleatoriedad (barajar, monedas) usa un RNG con semilla guardado en el estado, para que las partidas sean reproducibles en los tests.
- Solo cartas reales de Pokémon TCG Pocket. No inventar cartas ni modificar sus textos o números.
- Cada carta con efecto tiene su implementación en `src/cards/` y su test en el mismo cambio. Una carta sin efecto implementado no puede aparecer en ningún mazo (validarlo en un test).
- Los mazos son de 20 cartas, máximo 2 copias por nombre y al menos un Pokémon Básico.
- Los textos de la historia viven en `src/story/*.json`, nunca escritos dentro de componentes.
- Las imágenes de las cartas se cargan desde el CDN de TCGdex; no se guardan en el repositorio.
- Interfaz y comentarios del código en español.
- Mostrar en la web un aviso visible: proyecto de fans no oficial, sin relación con Nintendo, Creatures, GAME FREAK ni The Pokémon Company.

## Reglas de duelo (Pocket)

- Mano inicial de 5 cartas con al menos un Básico. 1 Activo y hasta 3 en Banca.
- Turno: robar (con el mazo vacío no se roba y no se pierde), la Zona de Energía genera 1 Energía de los tipos del mazo (el que empieza no la recibe en su primer turno), acciones, atacar (termina el turno).
- Acciones: unir 1 Energía, jugar Básicos, evolucionar (no en el primer turno ni el turno en que el Pokémon entra), Objetos sin límite, 1 Partidario por turno, 1 Herramienta por Pokémon, habilidades, retirada (descartar Energías según el coste).
- Debilidad +20. Sin Resistencia. Estados: Envenenado, Quemado, Dormido, Paralizado, Confundido.
- Victoria: 3 puntos (normal 1, ex 2, Mega ex 3) o el rival sin Pokémon en juego.
- Comprobar cada regla con el juego oficial antes de darla por buena.

## Comandos

- `npm run dev`: servidor local
- `npm test`: tests
- `npm run build`: build de producción
- `npm run cartas`: regenera `data/cartas.json` desde TCGdex

## Forma de trabajar

- Una fase por sesión. Antes de escribir código, proponer un plan corto y esperar confirmación.
- Ejecutar los tests antes de dar algo por terminado.
- Orden de fases: base del proyecto → catálogo → motor → duelo jugable → golpe 1 → guarida y guardado → resto de golpes.
