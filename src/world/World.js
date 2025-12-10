import Panda from "../entities/Panda.js";
import MagicForest from "./MagicForest.js";
export default class World {
  constructor(tileSize = 16) {
    // Global sizes
    this.tileSize = tileSize;
    this.chunkTileWidth = 64;
    this.chunkSize = this.chunkTileWidth * this.tileSize;

    // Data storage
    this.chunks = new Map();
    this.treePositions = [];
    this._nextTreeId = 1;

    // Terrain basics (ровный пол)
    this.expansionCount = 0;

    // Entities
    this.pandas = [];
    this.foxes = [];

    // Current biome (в будущем добавим другие)
    this.currentBiome = new MagicForest();

    // Generate starting area (пустой мир)
    this.ensureChunksAround(0, 0, 1);
  }

  getBiomeAt(x, z) {
    return null; // биомы будут добавлены позже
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

  ensureChunksAround() {
    return false; // временно ничего не генерируем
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

  setTreeState(id, state) {
    return false;
  }
}
