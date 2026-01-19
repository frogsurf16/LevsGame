// Базовый класс для биомов; каждый биом отвечает за землю и своё небо
export default class BaseBiome {
  constructor(id, name, scene, camera, dayNightManager) {
    this.id = id;
    this.name = name;
    this.scene = scene;
    this.camera = camera;
    this.dayNightManager = dayNightManager;

    this.skyMesh = null;
    this.sunLight = null;
    this.sunMesh = null;
  }

  getName() {
    return this.name;
  }

  init() {
    // биом создаёт своё небо/солнце/землю
  }

  update(deltaTime) {
    this.updateSky(deltaTime);
  }

  updateSky(deltaTime) {} // биомы реализуют самостоятельно

  applyTerrainColors(terrainMesh) {} // биомы реализуют самостоятельно
}
