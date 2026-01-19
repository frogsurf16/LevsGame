# Architecture

## High-Level Flow
- `src/main.js` -> `Game` (core loop).
- `Game` owns World, Player, Renderer, InputHandler, Inventory, and UI.
- The render loop updates entities and renders via `Renderer`.

## Core Modules
- `src/core/Game.js`
  - Initializes Three.js scene/camera/renderer.
  - Spawns player and entities.
  - Handles input, combat, tree felling, and block placement.
  - Runs the main update/render loop.
- `src/world/World.js`
  - Chunk management and tree storage.
  - Delegates biome generation to current biome.
- `src/world/MagicForest.js`
  - Biome-specific chunk generation and sky behavior.
- `src/world/Renderer.js`
  - Builds meshes (player, trees, animals, boss, ground).
  - Loads GLB models for animals/boss.
- `src/world/Collision.js`
  - Tile and tree collision checks.
- `src/entities/*.js`
  - Entity logic (Player, Animal, Fox, Panda, Scorpion).
- `src/core/InputHandler.js`
  - Maps keys to actions.
- `src/core/Inventory.js`
  - Item storage and selection.
- `src/ui/*.js`
  - DOM UI for inventory and health.

## Data Flow
- Input -> `InputHandler` -> `Player.update`.
- Player/world positions -> `Renderer` updates meshes.
- World owns authoritative tree list; renderer mirrors it for visuals.

## Biomes
- `MagicForest` is the active biome. `biomes.js` defines other biome data but is not currently used by `World`.
