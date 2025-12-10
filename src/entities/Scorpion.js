// Скорпион наследует Animal: бродит и убегает по тем же правилам.
import Animal from "./Animal.js";

export default class Scorpion extends Animal {
  constructor(x, z, speed = 32) {
    super(x, z, { speed, fleeRadius: 90 });
    // здоровье скорпиона (от 0 до 1000)
    this.maxHealth = 1000;
    this.health = 1000;
    this.isDead = false;
    this.collisionRadius = 16;
  }

  // Разрешён любой биом, поэтому возвращаем null.
  getAllowedBiome() {
    return null;
  }

  getHealthPercent() {
    return (this.health / this.maxHealth) * 100;
  }

  takeDamage(amount = 0) {
    if (this.isDead) return false;
    this.health = Math.max(0, this.health - amount);
    if (this.health <= 0) {
      this.isDead = true;
      return true;
    }
    return false;
  }
}
