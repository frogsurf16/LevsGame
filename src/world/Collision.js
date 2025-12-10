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
      const dx = x - tree.x;
      const dy = y - tree.z;
      const distSq = dx * dx + dy * dy;
      const trunkRadius = (tree.trunkRadius || 1.8) * 1.1;
      const allowed = radius + trunkRadius;
      if (distSq < allowed * allowed) {
        if (info) info.hitTree = true;
        return false;
      }
    }
  }

  return true;
}
