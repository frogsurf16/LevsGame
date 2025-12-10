// Базовый класс Animal: бродит и убегает от игрока. Используется лисами/пандами/скорпионом.
import { canMoveTo } from "../world/Collision.js";

export default class Animal {
  constructor(x, z, { speed = 40, fleeRadius = 120 } = {}) {
    this.x = x;
    this.y = z; // Y — это плоскость игры (фактически Z в 3D)
    this.speed = speed;
    this.fleeRadius = fleeRadius;
    this.vx = 0;
    this.vy = 0;
    this.wanderTimer = 0;
  }

  // Ограничиваем биом, если нужно
  getAllowedBiome() {
    return null;
  }

  update(deltaTime, world, player) {
    if (!deltaTime) return;
    const { flee, dx, dy, dist } = this._checkFlee(player);
    if (flee) {
      this._fleeFromPlayer(deltaTime, world, dx, dy, dist);
    } else {
      this._wander(deltaTime, world);
    }
  }

  _checkFlee(player) {
    const dx = this.x - player.x;
    const dy = this.y - player.y;
    const dist = Math.hypot(dx, dy);
    return { flee: dist < this.fleeRadius, dx, dy, dist };
  }

  _fleeFromPlayer(deltaTime, world, dx, dy, dist) {
    const speed = this.speed * 1.2;
    if (dist > 0.001) {
      this.vx = (dx / dist) * speed;
      this.vy = (dy / dist) * speed;
    }
    this._move(deltaTime, world);
  }

  _wander(deltaTime, world) {
    if (this.wanderTimer <= 0) {
      const angle = Math.random() * Math.PI * 2;
      const wanderSpeed = this.speed * 0.35;
      this.vx = Math.cos(angle) * wanderSpeed;
      this.vy = Math.sin(angle) * wanderSpeed;
      this.wanderTimer = 1.5 + Math.random() * 2.0;
    } else {
      this.wanderTimer -= deltaTime;
    }
    this._move(deltaTime, world);
  }

  _canEnter(world, nx, ny, self = null) {
    const allowedBiome = this.getAllowedBiome();
    if (allowedBiome) {
      const biome = world.getBiomeAt(nx, ny);
      if (biome !== allowedBiome) return false;
    }
    return canMoveTo(world, nx, ny, 4, { self });
  }

  _move(deltaTime, world) {
    const stepX = this.vx * deltaTime;
    const stepY = this.vy * deltaTime;
    const nextX = this.x + stepX;
    const nextY = this.y + stepY;

    if (this._canEnter(world, nextX, this.y, this)) {
      this.x = nextX;
    } else {
      this.vx = 0;
    }
    if (this._canEnter(world, this.x, nextY, this)) {
      this.y = nextY;
    } else {
      this.vy = 0;
    }
  }
}
