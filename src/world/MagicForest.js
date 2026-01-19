import * as THREE from "three";
import BaseBiome from "./BiomeBase.js";

// Биом MagicForest: земля + небо + деревья
export default class MagicForest extends BaseBiome {
  constructor(scene, camera, dayNightManager) {
    super("magic_forest", "MagicForest", scene, camera, dayNightManager);
    // Случайный размер биома, но ограниченный, чтобы он не был слишком большим
    this.size = 1400 + Math.random() * 800; // ~1400..2200
    this.treeCount = 120;
    this.treeSpacing = 50; // Раскладываем деревья по плотной сетке, чтобы не было пустых полян
    this.SKY_RADIUS = 1200; // меньше, чем дальняя плоскость камеры, чтобы купол было видно
  }

  getGroundColor() {
    return 0x3a2340; // чуть светлее тёмный грунт
  }

  getGrassPatchColor() {
    return 0xff77cc; // розовые пучки травы
  }

  getSize() {
    return this.size;
  }

  // Проверяем, попадает ли центр чанка в границы биома (для остановки бесконечной генерации)
  isInsideBounds(cx, cz, chunkSize) {
    const half = (this.size || chunkSize) * 0.5;
    const halfChunk = chunkSize * 0.5;
    // Проверяем пересечение круга биома и квадратного чанка
    const dx = Math.max(Math.abs(cx * chunkSize) - halfChunk, 0);
    const dz = Math.max(Math.abs(cz * chunkSize) - halfChunk, 0);
    return dx * dx + dz * dz <= half * half;
  }

  init() {
    this._createSky();
  }

  _createSky() {
    const geo = new THREE.SphereGeometry(this.SKY_RADIUS, 32, 32);
    const mat = new THREE.MeshBasicMaterial({ color: 0x6633aa, side: THREE.BackSide, depthWrite: false }); // заметный цвет неба для дебага
    this.skyMesh = new THREE.Mesh(geo, mat);
    this.skyMesh.name = "MagicForestSky";
    this.scene.add(this.skyMesh);

    // солнце: источник света + шарик на небе
    // сами меш и свет создаёт DayNightManager, здесь только переносим pivot в небо
    if (this.dayNightManager?.setSunParent) {
      this.dayNightManager.setSunParent(this.skyMesh);
    }
  }

  update(deltaTime) {
    super.update(deltaTime);
  }

  updateSky(deltaTime) {
    if (!this.skyMesh || !this.dayNightManager) return;
    if (this.camera) {
      this.skyMesh.position.copy(this.camera.position);
    }

    const t = this.dayNightManager.timeOfDay || 0;
    const dayPortion = this.dayNightManager.dayPortion || 0.5;
    const isDay = t < dayPortion;
    const tDay = isDay ? t / dayPortion : 0;

    // двигаем солнце по дуге (утро низко, день высоко, вечер низко)
    const angle = (tDay * Math.PI) - Math.PI / 2; // -90..+90 в дневной фазе
    const radius = this.SKY_RADIUS * 0.8;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    const z = 0;
    if (this.dayNightManager?.sunMesh && this.dayNightManager?.sunLight && this.camera) {
      const center = this.camera.position;
      this.dayNightManager.sunMesh.position.set(center.x + x, center.y + y, center.z + z);
      this.dayNightManager.sunLight.position.copy(this.dayNightManager.sunMesh.position);
      this.dayNightManager.sunLight.target.position.copy(center);
      this.dayNightManager.sunLight.target.updateMatrixWorld();
      this.dayNightManager.sunMesh.visible = isDay;
      this.dayNightManager.sunLight.intensity = isDay ? Math.sin(Math.PI * tDay) : 0;
    }

    // цвет неба по времени суток
    const night = new THREE.Color(0x02091a);
    const dawn = new THREE.Color(0x5c6aa8);
    const day = new THREE.Color(0x87ceeb);
    const dusk = new THREE.Color(0xe4a3ff);
    let skyColor = day.clone();
    if (isDay) {
      if (tDay < 0.3) {
        const k = tDay / 0.3;
        skyColor = night.clone().lerp(dawn, k);
      } else if (tDay < 0.8) {
        const k = (tDay - 0.3) / 0.5;
        skyColor = dawn.clone().lerp(day, k);
      } else {
        const k = (tDay - 0.8) / 0.2;
        skyColor = day.clone().lerp(dusk, k);
      }
    } else {
      const nightK = Math.min(1, (t - dayPortion) / (1 - dayPortion));
      skyColor = dusk.clone().lerp(night, nightK);
    }
    if (this.skyMesh?.material) {
      this.skyMesh.material.color.copy(skyColor);
    }
  }

  applyTerrainColors(terrainMesh) {
    // пока ничего не делаем; земля настраивается в Renderer по getGroundColor
  }

  // генерация случайных деревьев: тёмный ствол, фиолетовая крона, не слишком густо
  generateChunk(cx, cz, chunkSize, rng) {
    const trees = [];
    const halfChunk = chunkSize / 2;
    const chunkMinX = cx * chunkSize - halfChunk;
    const chunkMinZ = cz * chunkSize - halfChunk;
    const biomeRadius = (this.size || chunkSize) * 0.5;
    const isInsideBiome = (x, z) => x * x + z * z <= biomeRadius * biomeRadius;

    // Случайно раскладываем деревья по биому без жёсткой сетки, проверяя принадлежность круговой области
    const spacing = this.treeSpacing || 40;
    const area = chunkSize * chunkSize;
    const minTrees = 20; // минимум деревьев на чанк
    const targetCount = Math.max(minTrees, Math.floor(area / (spacing * spacing)));
    const maxAttempts = targetCount * 40; // больше попыток, чтобы не оставлять чанк с 1 деревом

    let attempts = 0;
    while (trees.length < targetCount && attempts < maxAttempts) {
      attempts += 1;
      const x = chunkMinX + rng() * chunkSize;
      const z = chunkMinZ + rng() * chunkSize;
      if (!isInsideBiome(x, z)) continue;

      trees.push({
        x,
        z,
        trunkHeight: 8 + rng() * 12,
        trunkRadius: 0.8 + rng() * 0.6,
        canopyRadius: 3 + rng() * 4,
        canopyHeight: 5 + rng() * 6,
        biomeType: "MagicForest",
        state: "tree",
      });
    }

    // Гарантируем минимум деревьев в чанке, даже на краях биома
    while (trees.length < minTrees) {
      let placed = false;
      for (let tries = 0; tries < 30 && !placed; tries += 1) {
        attempts += 1;
        const x = chunkMinX + rng() * chunkSize;
        const z = chunkMinZ + rng() * chunkSize;
        if (!isInsideBiome(x, z)) continue;
        trees.push({
          x,
          z,
          trunkHeight: 8 + rng() * 12,
          trunkRadius: 0.8 + rng() * 0.6,
          canopyRadius: 3 + rng() * 4,
          canopyHeight: 5 + rng() * 6,
          biomeType: "MagicForest",
          state: "tree",
        });
        placed = true;
      }
      if (!placed || attempts > maxAttempts * 2) break; // избегаем бесконечного цикла
    }

    // Если вдруг ничего не поставилось, добавляем одно дерево в центре чанка
    if (!trees.length && isInsideBiome(chunkMinX + halfChunk, chunkMinZ + halfChunk)) {
      const x = chunkMinX + halfChunk;
      const z = chunkMinZ + halfChunk;
      trees.push({
        x,
        z,
        trunkHeight: 10,
        trunkRadius: 1.1,
        canopyRadius: 4.5,
        canopyHeight: 7,
        biomeType: "MagicForest",
        state: "tree",
      });
    }
    return { chunkX: cx, chunkZ: cz, biomeType: "MagicForest", trees };
  }
}
