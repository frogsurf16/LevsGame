# Project Overview

Sanctuary Game is a small Three.js-based 3D prototype. The current focus is a MagicForest biome with exploration, tree felling, simple crafting (wood blocks), and a scorpion boss.

## Tech Stack
- JavaScript (ES modules)
- Three.js
- Simple Node dev server (`node dev-server.js`)

## Entry Points
- `index.html` loads the app container and UI overlays.
- `src/main.js` bootstraps `Game`.
- `src/core/Game.js` wires world, player, renderer, input, and UI.

## Current State
- World: chunked terrain with MagicForest generator.
- Entities: Player, Fox (unused), Panda (unused), Scorpion boss.
- UI: inventory bar and HP label.
- Day/night cycle: directional light + sky color changes.

## Known Issues
- Text strings and comments are mojibake (likely encoding mismatch). See `docs/ENCODING.md`.
- Fox/Panda GLB models expected at `/models/fox.glb` and `/models/panda.glb` are not in the repo.

## How To Run
- `npm install`
- `npm run dev`
- Open the local dev server in a browser
