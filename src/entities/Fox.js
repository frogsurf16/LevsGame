// Лиса наследует Animal и уходит при приближении игрока.
import Animal from "./Animal.js";

export default class Fox extends Animal {
  constructor(spawnPosition, speed = 40, isRare = false) {
    super(spawnPosition.x, spawnPosition.y, { speed, fleeRadius: 120 });
    this.height = 8;
    this.isRare = isRare; // редкая лиса (для окраса хвоста)
    this.collisionRadius = 5;
  }

  // Лиса живёт только в лесу
  getAllowedBiome() {
    return "forest";
  }
}
