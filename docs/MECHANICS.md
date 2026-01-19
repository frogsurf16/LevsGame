# Mechanics

## Controls
- Move: WASD or arrow keys
- Attack: Space
- Right click: interact / place wood blocks (if wood is selected)

## Player
- Movement uses a forward/right basis (can be camera-relative or player-facing).
- Health is reduced by collisions (trees) and hazards.

## Trees
- Right click to start a tree fall.
- Fallen trees can be harvested with an axe.
- Harvesting adds wood to inventory.

## Building
- Select wood in inventory.
- Right click to place a block on ground or adjacent to another block.

## Boss
- Scorpion boss spawns outside the sanctuary gate area.
- Attacks are directional; must face the boss to hit it.

## Day/Night
- Cycle controlled by `DayNightManager`.
- Updates sun position, ambient light, and sky color.
