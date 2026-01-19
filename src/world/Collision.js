// Проверяет, можно ли пройти в точку (x, y) с радиусом игрока/сущности.
// Сейчас учитываем только границы мира и деревья — животные не блокируют движение.
export function canMoveTo(world, x, y, radius, info = null) {
  if (!world.isWithinPixelBounds(x, y, radius)) {
    return false;
  }

  const ts = world.tileSize;
  const minTileX = Math.floor((x - radius) / ts);
  const maxTileX = Math.floor((x + radius) / ts);
  const minTileY = Math.floor((y - radius) / ts);
  const maxTileY = Math.floor((y + radius) / ts);

  for (let ty = minTileY; ty <= maxTileY; ty += 1) {
    for (let tx = minTileX; tx <= maxTileX; tx += 1) {
      if (!world.isTilePassable(tx, ty)) {
        return false;
      }
    }
  }

  // Деревья (как было)
  if (world.treePositions) {
    for (const tree of world.treePositions) {
      const trunkRadius = (tree.trunkRadius || 1.8) * 1.1;
      const allowed = radius + trunkRadius;
      if (tree.isFallen && tree.fallDir) {
        let dirX = tree.fallDir.x ?? 1;
        let dirZ = tree.fallDir.z ?? 0;
        let len = Math.hypot(dirX, dirZ);
        if (len < 0.0001) {
          dirX = 1;
          dirZ = 0;
          len = 1;
        }
        dirX /= len;
        dirZ /= len;

        const trunkLength = tree.trunkHeight || 12;
        const startX = tree.x;
        const startZ = tree.z;
        const endX = startX + dirX * trunkLength;
        const endZ = startZ + dirZ * trunkLength;

        const segX = endX - startX;
        const segZ = endZ - startZ;
        const segLenSq = segX * segX + segZ * segZ;
        let t = 0;
        if (segLenSq > 0) {
          t = ((x - startX) * segX + (y - startZ) * segZ) / segLenSq;
          if (t < 0) t = 0;
          else if (t > 1) t = 1;
        }
        const closestX = startX + segX * t;
        const closestZ = startZ + segZ * t;
        const dx = x - closestX;
        const dz = y - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < allowed * allowed) {
          if (info) info.hitTree = true;
          return false;
        }
        continue;
      }

      const dx = x - tree.x;
      const dz = y - tree.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < allowed * allowed) {
        if (info) info.hitTree = true;
        return false;
      }
    }
  }

  return true;
}
