# Sanctuary Game 3D

Small Three.js-based 3D prototype focused on a MagicForest biome with exploration, tree felling, simple crafting (wood blocks), and a scorpion boss.

## Features
- Procedural MagicForest biome with chunked terrain
- Player movement, health, and basic combat
- Tree felling + wood harvesting
- Placeable wood blocks
- Day/night cycle with dynamic lighting
- Simple UI (inventory + health)

## Tech Stack
- JavaScript (ES modules)
- Three.js
- Node dev server (`node dev-server.js`)

## Getting Started
1) Install deps:

```bash
npm install
```

2) Start dev server:

```bash
npm run dev
```

3) Open the local dev server in your browser.

## Controls
- Move: WASD or Arrow keys
- Attack: Space
- Right click: interact / place wood blocks (when wood is selected)

## Project Structure
- `index.html` app shell and UI overlays
- `src/main.js` app bootstrap
- `src/core/Game.js` main loop and orchestration
- `src/world/*` world logic, renderer, biomes
- `src/entities/*` player and animals
- `src/ui/*` DOM UI
- `docs/*` project notes and checklists

## Docs
- `docs/PROJECT_OVERVIEW.md`
- `docs/ARCHITECTURE.md`
- `docs/MECHANICS.md`
- `docs/ASSETS.md`
- `docs/TESTING.md`
- `docs/ENCODING.md`

## Known Issues
- Some UI strings/comments are garbled due to encoding mismatch. See `docs/ENCODING.md`.
- Fox/Panda GLB models are expected at `/models/fox.glb` and `/models/panda.glb` but are missing.

## License
TBD
