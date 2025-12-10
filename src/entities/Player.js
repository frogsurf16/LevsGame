// Класс Player отвечает за перемещение героя и обработку столкновений.
import { canMoveTo } from "../world/Collision.js";

export default class Player {
  constructor(spawnPosition, speed = 120, radius = 6) {
    this.x = spawnPosition.x;
    this.y = spawnPosition.y; // в игре это "плоскость" (используем как Z в 3D)
    this.radius = radius;
    this.speed = speed;
    this.height = 14; // базовая визуальная высота в 3D
    this.shirtColor = "#4a90e2";
    // направление вперёд: смотрим вдоль +Z (вправо от камеры)
    this.facingAngle = Math.PI / 2;
    // здоровье игрока
    this.health = 10;
    this.maxHealth = 10;
    this._lastDamageTime = 0;
    this._lastScorpionDamageTime = 0;
    this.onHealthChange = null;
  }

  update(deltaTime, world, inputHandler, movementBasis = null) {
    let moveX = 0;
    let moveY = 0;

    // собираем ввод
    if (inputHandler.isActionActive("up")) moveY += 1;
    if (inputHandler.isActionActive("down")) moveY -= 1;
    if (inputHandler.isActionActive("left")) moveX += 1;
    if (inputHandler.isActionActive("right")) moveX -= 1;

    const swampStatus = world.terrain?.getSwampStatus(this.x, this.y);

    if (moveX === 0 && moveY === 0) {
      this._updateSwampTimers(deltaTime, swampStatus);
      return;
    }

    // нормализуем направление движения
    const length = Math.hypot(moveX, moveY);
    moveX /= length;
    moveY /= length;

    // перевод в мировые координаты
    const basis = movementBasis || this.getMovementBasis();
    const forward = basis.forward || { x: 0, y: -1 };
    const right = basis.right || { x: 1, y: 0 };

    const worldMoveX = right.x * moveX + forward.x * moveY;
    const worldMoveY = right.y * moveX + forward.y * moveY;

    const speedFactor = swampStatus?.inSwamp ? 1 / 3 : 1;
    const step = this.speed * speedFactor * deltaTime;
    const targetX = this.x + worldMoveX * step;
    const targetY = this.y + worldMoveY * step;

    // поочерёдно пытаемся двигаться по X и Y, учитываем деревья/животных
    let hitTree = false;
    const infoX = {};
    if (canMoveTo(world, targetX, this.y, this.radius, infoX)) {
      this.x = targetX;
    } else if (infoX.hitTree) {
      hitTree = true;
    }
    const infoY = {};
    if (canMoveTo(world, this.x, targetY, this.radius, infoY)) {
      this.y = targetY;
    } else if (infoY.hitTree) {
      hitTree = true;
    }

    // урон от дерева (старое поведение)
    if (hitTree) {
      this.takeDamage(1);
    }

    this._updateSwampTimers(deltaTime, swampStatus);
  }

  getForwardVector() {
    return {
      x: Math.cos(this.facingAngle),
      y: Math.sin(this.facingAngle),
    };
  }

  getMovementBasis() {
    const forward = this.getForwardVector();
    const right = { x: forward.y, y: -forward.x }; // вектор вправо относительно взгляда
    return { forward, right };
  }

  setHealthChangeCallback(cb) {
    this.onHealthChange = cb;
  }

  takeDamage(amount) {
    const now = performance.now();
    // небольшой кулдаун, чтобы спам урона не срабатывал слишком часто
    if (now - this._lastDamageTime < 300) return;
    this._lastDamageTime = now;
    this.health = Math.max(0, this.health - amount);
    if (this.onHealthChange) {
      this.onHealthChange(this.health);
    }
  }

  _updateSwampTimers(deltaTime, swampStatus) {
    const inSwamp = swampStatus?.inSwamp;
    if (!inSwamp) {
      this.timeInSwamp = 0;
      this.timeSinceLastSwampDamage = 0;
      return;
    }
    this.timeInSwamp = (this.timeInSwamp || 0) + deltaTime;
    if (this.timeInSwamp < 10) {
      this.timeSinceLastSwampDamage = 0;
      return;
    }
    this.timeSinceLastSwampDamage = (this.timeSinceLastSwampDamage || 0) + deltaTime;
    if (this.timeSinceLastSwampDamage >= 1) {
      this.takeDamage(1);
      this.timeSinceLastSwampDamage = 0;
    }
  }
}
