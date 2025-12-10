// Panda наследует Animal и неспешно бродит в бамбуковом лесу.
import Animal from "./Animal.js";

export default class Panda extends Animal {
  constructor(x, z, isRare = false, speed = 25) {
    super(x, z, { speed, fleeRadius: 110 });
    this.isRare = isRare; // у редких панд зелёные глаза
    this.direction = Math.random() * Math.PI * 2;
    this.changeDirTimer = 0;
    this.collisionRadius = 6;
  }

  // Панда живёт только в бамбуковом лесу
  getAllowedBiome() {
    return "bamboo_forest";
  }

  update(deltaTime, world, player) {
    // используем стандартное поведение Animal
    super.update(deltaTime, world, player);
  }
}
