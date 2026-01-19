import Panda from "../entities/Panda.js";
export default class World {
  constructor(tileSize = 16) {
    // Global sizes
    this.tileSize = tileSize;
    this.chunkTileWidth = 64;
    this.chunkSize = this.chunkTileWidth * this.tileSize;

    // Data storage
    this.chunks = new Map();
    this.treePositions = [];
    this.magicForestTreePositions = []; // Сохраняем позиции деревьев MagicForest для спауна игрока
    this._magicForestTreeIds = new Set();
    this._nextTreeId = 1;

    // Terrain basics (ровный пол)
    this.expansionCount = 0;

    // Entities
    this.pandas = [];
    this.foxes = [];

    // Generate starting area (пустой мир)
    this.ensureChunksAround(0, 0, 1);
  }

  getBiomeAt(x, z) {
    // Пока биом один, возвращаем текущий, чтобы можно было проверить принадлежность точки MagicForest
    return this.currentBiome?.getName?.() || null;
  }

  getSpawnPosition() {
    return {
      x: 0,
      y: 0,
    };
  }

  getCenter() {
    return { x: 0, z: 0 };
  }

  getGateWorldPosition() {
    return {
      x: 0,
      z: 0,
    };
  }

  ensureChunksAround(px = 0, pz = 0, radius = 1) {
    const centerCx = Math.floor(px / this.chunkSize);
    const centerCz = Math.floor(pz / this.chunkSize);
    const expectedBiomeName = this.currentBiome?.getName?.();
    let changed = false;

    for (let dz = -radius; dz <= radius; dz += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        const cx = centerCx + dx;
        const cz = centerCz + dz;
        const key = this._chunkKey(cx, cz);
        const existing = this.chunks.get(key);
        // Не генерируем бесконечно: проверяем, входит ли чанк в границы текущего биома
        const insideCurrentBiome =
          expectedBiomeName && this.currentBiome?.isInsideBounds
            ? this.currentBiome.isInsideBounds(cx, cz, this.chunkSize)
            : true;
        if (!insideCurrentBiome) {
          if (existing) {
            const idsToRemove = new Set();
            existing.trees?.forEach((t) => idsToRemove.add(t.id));
            this.chunks.delete(key);
            if (idsToRemove.size) {
              this.treePositions = this.treePositions.filter((t) => !idsToRemove.has(t.id));
              this.magicForestTreePositions = this.magicForestTreePositions.filter((t) => !idsToRemove.has(t.id));
              idsToRemove.forEach((id) => this._magicForestTreeIds.delete(id));
            }
          }
          continue;
        }
        if (existing) {
          // Если чанк сгенерирован без нужного биома (например, до установки MagicForest) — пересоздаём его
          if (expectedBiomeName && existing.biomeType !== expectedBiomeName) {
            const idsToRemove = new Set();
            existing.trees?.forEach((t) => idsToRemove.add(t.id));
            if (idsToRemove.size) {
              this.treePositions = this.treePositions.filter((t) => !idsToRemove.has(t.id));
              this.magicForestTreePositions = this.magicForestTreePositions.filter((t) => !idsToRemove.has(t.id));
              idsToRemove.forEach((id) => this._magicForestTreeIds.delete(id));
            }
            const regenerated = this._generateChunk(cx, cz);
            regenerated.trees?.forEach((t) => (t.id = this._nextTreeId++));
            if (regenerated?.trees?.length) {
              this.treePositions.push(...regenerated.trees);
              if (regenerated.biomeType === "MagicForest") {
                regenerated.trees.forEach((t) => {
                  this.magicForestTreePositions.push(t);
                  this._magicForestTreeIds.add(t.id);
                });
              }
            }
            this.chunks.set(key, regenerated);
            changed = true;
          }
          continue;
        }

        const chunk = this._generateChunk(cx, cz);
        this.chunks.set(key, chunk);
        if (chunk?.trees?.length) {
          chunk.trees.forEach((t) => (t.id = this._nextTreeId++));
          this.treePositions.push(...chunk.trees);
          if (chunk.biomeType === "MagicForest") {
            chunk.trees.forEach((t) => {
              this.magicForestTreePositions.push(t);
              this._magicForestTreeIds.add(t.id);
            });
          }
        }
        changed = true;
      }
    }

    // Unload far chunks
    const unloadDistance = this.chunkSize * (radius + 2);
    const unloadDistSq = unloadDistance * unloadDistance;
    const keysToRemove = [];
    this.chunks.forEach((chunk, key) => {
      const cxCenter = chunk.chunkX * this.chunkSize + this.chunkSize / 2;
      const czCenter = chunk.chunkZ * this.chunkSize + this.chunkSize / 2;
      const dx = cxCenter - px;
      const dz = czCenter - pz;
      if (dx * dx + dz * dz > unloadDistSq) {
        keysToRemove.push(key);
      }
    });
    if (keysToRemove.length) {
      const idsToRemove = new Set();
      keysToRemove.forEach((key) => {
        const chunk = this.chunks.get(key);
        chunk?.trees?.forEach((t) => idsToRemove.add(t.id));
        this.chunks.delete(key);
      });
      if (idsToRemove.size) {
        this.treePositions = this.treePositions.filter((t) => !idsToRemove.has(t.id));
        this.magicForestTreePositions = this.magicForestTreePositions.filter((t) => !idsToRemove.has(t.id));
        idsToRemove.forEach((id) => this._magicForestTreeIds.delete(id));
      }
      changed = true;
    }

    return changed;
  }

  tileFromPixels(x, y) {
    return {
      x: Math.floor(x / this.tileSize),
      y: Math.floor(y / this.tileSize),
    };
  }

  getTile(tileX, tileY) {
    return {
      type: "empty",
      passable: true,
    };
  }

  isTilePassable(tileX, tileY) {
    return true;
  }

  isGateTile(tileX, tileY) {
    return false;
  }

  isInsideSanctuaryBounds() {
    return false;
  }

  isInsideSanctuaryInner() {
    return false;
  }

  isInsideSanctuaryPixels() {
    return false;
  }

  isWithinPixelBounds() {
    return true; // без границ
  }

  getHeightAt(x, z) {
    return 0; // ровный пол
  }

  getCurrentBiome() {
    return this.currentBiome;
  }

  setCurrentBiome(biome) {
    this.currentBiome = biome;
  }

  getBiomeSize() {
    return this.currentBiome?.getSize?.() || this.chunkSize;
  }

  // Animals
  getRandomFoxSpawnPosition() {
    return null; // в MagicForest пока нет лис
  }

  _spawnPandasOnce() {
    this.pandas = []; // в MagicForest пока нет панд
  }

  findTreeById(id) {
    return this.treePositions.find((t) => t.id === id);
  }

  removeTreeById(id) {
    if (id === undefined || id === null) return false;
    let removed = false;
    if (this.treePositions?.length) {
      const before = this.treePositions.length;
      this.treePositions = this.treePositions.filter((t) => t.id !== id);
      removed = removed || this.treePositions.length !== before;
    }
    if (this.magicForestTreePositions?.length) {
      const before = this.magicForestTreePositions.length;
      this.magicForestTreePositions = this.magicForestTreePositions.filter((t) => t.id !== id);
      removed = removed || this.magicForestTreePositions.length !== before;
    }
    if (this._magicForestTreeIds?.has(id)) {
      this._magicForestTreeIds.delete(id);
    }
    if (this.chunks?.size) {
      this.chunks.forEach((chunk) => {
        if (!chunk?.trees?.length) return;
        const before = chunk.trees.length;
        chunk.trees = chunk.trees.filter((t) => t.id !== id);
        if (chunk.trees.length !== before) {
          removed = true;
        }
      });
    }
    return removed;
  }

  getMagicForestTrees() {
    return this.magicForestTreePositions;
  }

  setTreeState(id, state) {
    return false;
  }

  _chunkKey(cx, cz) {
    return `${cx},${cz}`;
  }

  _generateChunk(cx, cz) {
    const biome = this.currentBiome;
    if (biome?.generateChunk) {
      return biome.generateChunk(cx, cz, this.chunkSize, this._rngFromChunk(cx, cz));
    }
    return { chunkX: cx, chunkZ: cz, trees: [] };
  }

  _rngFromChunk(cx, cz) {
    let seed = (cx * 73856093) ^ (cz * 19349663);
    return () => {
      seed ^= seed << 13;
      seed ^= seed >> 17;
      seed ^= seed << 5;
      return (seed >>> 0) / 4294967295;
    };
  }
}
