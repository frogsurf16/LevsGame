// Renderer отвечает за построение сцены: земля, деревья, игрок, лисы, панды и босс-скорпион.
// Восстановленная версия с загрузкой 3D модели скорпиона (glTF) и базовыми примитивами для остальных сущностей.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import AnimalModelManager from "./AnimalModelManager.js";

export default class Renderer {
  constructor(world, player, foxes, pandas, scorpions, scene, dayNightManager = null) {
    this.world = world;
    this.player = player;
    this.foxes = foxes || [];
    this.pandas = pandas || [];
    this.scorpions = scorpions || [];
    this.scene = scene;
    this.dayNightManager = dayNightManager;

    this.gltfLoader = new GLTFLoader();
    this.materials = this._createMaterials();

    this.playerMesh = null;
    this.playerHeight = null;
    this.playerModel = null;
    this.foxMeshes = new Map(); // Fox -> { mesh, height, bottomOffset, mixer, actions }
    this.pandaMeshes = new Map(); // Panda -> { mesh, height, bottomOffset, mixer, actions }
    this.treeMeshes = new Map(); // treeId -> { mesh, size }
    this.treeGroup = new THREE.Group();
    this.scorpionGroup = new THREE.Group();
    this.scorpionMeshes = new Map(); // Scorpion -> { mesh, height, bottomOffset }
    this.scorpionMixers = new Map(); // Scorpion -> AnimationMixer
    this.scorpionTemplate = null;
    this.scorpionSize = null;
    this.scorpionMinY = 0;
    this.scorpionCenter = null;
    this.scorpionAnimations = [];
    this.scorpionBaseScale = 1;
    this.groundMesh = null;
    this.animalMixers = new Set();
    this.animalModelManager = new AnimalModelManager(this.gltfLoader);
    this.ghostCube = null; // зелёный куб, летящий над MagicForest
    this._ghostNextPickTime = 0;
    this._ghostNextDamageTime = 0;
    this._ghostHpMax = 10;
    this._ghostHp = 10;
    this._ghostHitCooldownMs = 300;
    this._ghostTarget = null;

    // Построение сцены
    this._buildWorldMeshes();
    this._buildPlayerMesh();
    this._measurePlayerHeight();
    this._buildTrees();
    // сначала рисуем животных с запасными моделями, затем обновляем после загрузки glTF
    this._buildFoxes();
    this._buildPandas();
    this.animalModelManager.loadAll().then(() => {
      this._buildFoxes();
      this._buildPandas();
    });
    if (this.scorpions?.length) {
      this._loadScorpionModel();
    }
    const biome = this.world.getCurrentBiome?.();
    if (biome?.getName && biome.getName() === "MagicForest") {
      this._buildGhostCube();
    }
  }

  // ---------- Материалы ----------
  _createMaterials() {
    const biome = this.world.getCurrentBiome?.();
    const biomeColor = biome?.getGroundColor?.() || 0x7ac36a;
    const usePinkTexture = biome?.getName && biome.getName() === "MagicForest";
    const grassTexture = usePinkTexture ? null : this._createPinkGrassTexture(biomeColor);
    if (grassTexture) {
      grassTexture.wrapS = THREE.RepeatWrapping;
      grassTexture.wrapT = THREE.RepeatWrapping;
      grassTexture.repeat.set(200, 200);
      grassTexture.anisotropy = 4;
    }
    return {
      grass: new THREE.MeshLambertMaterial({
        color: biomeColor,
        map: grassTexture || null,
      }),
      trunk: new THREE.MeshLambertMaterial({ color: 0x8b6a4f }),
      leaves: new THREE.MeshLambertMaterial({ color: 0x5fa45a }),
      cactus: new THREE.MeshLambertMaterial({ color: 0x2f8f4f }),
      bamboo: new THREE.MeshLambertMaterial({ color: 0x7fbf50 }),
      foxOrange: new THREE.MeshLambertMaterial({ color: 0xffa64d }),
      foxWhite: new THREE.MeshLambertMaterial({ color: 0xf5f2e9 }),
      foxBlack: new THREE.MeshLambertMaterial({ color: 0x2b2b2b }),
      pandaWhite: new THREE.MeshLambertMaterial({ color: 0xf5f5f5 }),
      pandaBlack: new THREE.MeshLambertMaterial({ color: 0x2c2c2c }),
      scorpionBody: new THREE.MeshLambertMaterial({ color: 0x803030 }),
      playerBody: new THREE.MeshLambertMaterial({ color: 0x2ecc71 }),
      playerHead: new THREE.MeshLambertMaterial({ color: 0xf5deb3 }),
    };
  }

  _createPinkGrassTexture(baseColor) {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 64;
      const ctx = canvas.getContext("2d");
      const colorA = baseColor || 0xff77cc;
      const colorB = 0xffa3e0;
      const toHex = (c) => "#" + c.toString(16).padStart(6, "0");
      // base fill
      ctx.fillStyle = toHex(colorA);
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // noise speckles
      for (let i = 0; i < 1200; i += 1) {
        const x = Math.random() * canvas.width;
        const y = Math.random() * canvas.height;
        const alpha = 0.08 + Math.random() * 0.12;
        ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
        ctx.fillRect(x, y, 1, 1);
      }
      // darker strokes
      ctx.strokeStyle = toHex(colorB);
      ctx.lineWidth = 1;
      for (let i = 0; i < 80; i += 1) {
        const x = Math.random() * canvas.width;
        const y = Math.random() * canvas.height;
        const len = 2 + Math.random() * 3;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(i) * len, y + Math.sin(i) * len);
        ctx.stroke();
      }
      return new THREE.CanvasTexture(canvas);
    } catch (e) {
      console.warn("Failed to create pink grass texture", e);
      return null;
    }
  }

  // ---------- Земля ----------
  _buildWorldMeshes() {
    // плоский пол биома (MagicForest)
    const biome = this.world.getCurrentBiome?.();
    const biomeSize = biome?.getSize ? biome.getSize() : null;
    const baseSize = this.world.chunkSize || 1024;
    const isMagicForest = biome?.getName && biome.getName() === "MagicForest";

    if (isMagicForest) {
      // Случайная форма пола MagicForest: неровный многоугольник, чтобы пол не был идеальным квадратом
      const radius = (biomeSize || baseSize) * 0.5;
      const wobble = radius * 0.25;
      const segments = 24;
      const shape = new THREE.Shape();
      for (let i = 0; i <= segments; i += 1) {
        const t = (i / segments) * Math.PI * 2;
        // Не уменьшаем радиус: пол всегда накрывает всю область с деревьями
        const r = radius + Math.random() * wobble;
        const x = Math.cos(t) * r;
        const y = Math.sin(t) * r;
        if (i === 0) {
          shape.moveTo(x, y);
        } else {
          shape.lineTo(x, y);
        }
      }
      const geo = new THREE.ShapeGeometry(shape);
      geo.rotateX(-Math.PI / 2);
      this.groundMesh = new THREE.Mesh(geo, this.materials.grass);
      this.scene.add(this.groundMesh);
      this._spawnMagicForestGrassPatches(radius * 2, biome);
      return;
    }

    // Для остальных биомов — прежний крупный квадрат
    const size = baseSize * 6; // крупный пол на несколько чанков вокруг
    const geo = new THREE.PlaneGeometry(size, size);
    geo.rotateX(-Math.PI / 2);
    this.groundMesh = new THREE.Mesh(geo, this.materials.grass);
    this.scene.add(this.groundMesh);

    if (biome?.getName && biome.getName() === "MagicForest") {
      this._spawnMagicForestGrassPatches(size, biome);
      return;
    }
    // высокая розовая трава (по колено игроку) для остальных биомов при необходимости
    const bladeHeight = (this.getPlayerHeight() || 18) * 0.35;
    const bladeWidth = 1.2;
    const bladeGeo = new THREE.PlaneGeometry(bladeWidth, bladeHeight);
    const bladeMat = new THREE.MeshLambertMaterial({
      color: this.materials.grass.color,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
    });
    const instancesPerSide = Math.max(10, Math.floor(size / 50));
    const totalInstances = instancesPerSide * instancesPerSide;
    const blades = new THREE.InstancedMesh(bladeGeo, bladeMat, totalInstances);
    const dummy = new THREE.Object3D();
    let index = 0;
    const step = size / instancesPerSide;
    const half = size / 2;
    for (let i = 0; i < instancesPerSide; i += 1) {
      for (let j = 0; j < instancesPerSide; j += 1) {
        const x = -half + i * step + (Math.random() - 0.5) * step * 0.6;
        const z = -half + j * step + (Math.random() - 0.5) * step * 0.6;
        dummy.position.set(x, 0, z);
        dummy.rotation.y = Math.random() * Math.PI;
        dummy.updateMatrix();
        blades.setMatrixAt(index, dummy.matrix);
        index += 1;
      }
    }
    blades.instanceMatrix.needsUpdate = true;
    this.scene.add(blades);
  }

  // разбросать розовые пучки травы по полу Magic Forest
  _spawnMagicForestGrassPatches(size, biome) {
    if (this.magicGrassGroup) {
      this.scene.remove(this.magicGrassGroup);
    }
    this.magicGrassGroup = new THREE.Group();
    const patchColor = biome.getGrassPatchColor ? biome.getGrassPatchColor() : 0xff77cc;
    const bladeCount = 600; // меньше объектов, чтобы не лагало
    const half = size / 2;
    const bladeHeight = (this.getPlayerHeight() || 18) * 0.3;
    const bladeWidth = 1.1;
    const bladeGeo = new THREE.PlaneGeometry(bladeWidth, bladeHeight);
    const bladeMat = new THREE.MeshLambertMaterial({
      color: patchColor,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const blades = new THREE.InstancedMesh(bladeGeo, bladeMat, bladeCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < bladeCount; i += 1) {
      const x = -half + Math.random() * size;
      const z = -half + Math.random() * size;
      const groundY = this.world.getHeightAt(x, z);
      dummy.position.set(x, groundY, z);
      dummy.rotation.y = Math.random() * Math.PI * 2;
      const s = 0.6 + Math.random() * 0.6;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      blades.setMatrixAt(i, dummy.matrix);
    }
    blades.instanceMatrix.needsUpdate = true;
    this.magicGrassGroup.add(blades);
    this.scene.add(this.magicGrassGroup);
  }

  // простой пучок розовой травы для Magic Forest
  _createPinkGrassPatch(color) {
    const group = new THREE.Group();
    const bladeCount = 5 + Math.floor(Math.random() * 5);
    for (let i = 0; i < bladeCount; i += 1) {
      const width = 0.8 + Math.random() * 0.6;
      const height = (this.getPlayerHeight() || 18) * (0.15 + Math.random() * 0.15);
      const geo = new THREE.PlaneGeometry(width, height);
      const mat = new THREE.MeshLambertMaterial({
        color,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
      });
      const blade = new THREE.Mesh(geo, mat);
      blade.position.set((Math.random() - 0.5) * 2, height / 2, (Math.random() - 0.5) * 2);
      blade.rotation.y = Math.random() * Math.PI;
      group.add(blade);
    }
    return group;
  }

  // ---------- Игрок ----------
  _buildPlayerMesh() {
    const group = new THREE.Group();

    const legHeight = 7;
    const legGeo = new THREE.BoxGeometry(3, legHeight, 3);
    const leftLeg = new THREE.Mesh(legGeo, this.materials.playerBody);
    const rightLeg = new THREE.Mesh(legGeo, this.materials.playerBody);
    leftLeg.position.set(-2, legHeight / 2, 0);
    rightLeg.position.set(2, legHeight / 2, 0);

    const bodyHeight = 10;
    const bodyGeo = new THREE.BoxGeometry(9, bodyHeight, 5);
    const body = new THREE.Mesh(bodyGeo, this.materials.playerBody);
    body.position.set(0, legHeight + bodyHeight / 2, 0);

    const headSize = 5;
    const headGeo = new THREE.BoxGeometry(headSize, headSize, headSize);
    const head = new THREE.Mesh(headGeo, this.materials.playerHead);
    head.position.set(0, legHeight + bodyHeight + headSize / 2, 0);

    group.add(leftLeg, rightLeg, body, head);

    this.playerModel = { group };
    this.playerMesh = group;
    this.scene.add(group);
    this._syncPlayerMesh();
  }

  _measurePlayerHeight() {
    if (!this.playerMesh) return;
    const box = new THREE.Box3().setFromObject(this.playerMesh);
    this.playerHeight = box.max.y - box.min.y;
  }

  getPlayerHeight() {
    return this.playerHeight || 18;
  }

  _syncPlayerMesh() {
    if (!this.playerMesh) return;
    const groundY = this.world.getHeightAt(this.player.x, this.player.y);
    this.playerMesh.position.set(this.player.x, groundY, this.player.y);
    const forward = this.player.getForwardVector();
    const angle = Math.atan2(forward.x, forward.y);
    this.playerMesh.rotation.y = angle;
  }

  // ---------- Деревья ----------
  _calcTreeSize(pos, basePlayerHeight) {
    if (pos.biomeType === "desert" || pos.state === "cactus") {
      const totalTreeHeight = pos.scale || basePlayerHeight * 0.6;
      const trunkRadius = pos.trunkRadius || 1.0;
      return { totalTreeHeight, trunkRadius, trunkHeight: totalTreeHeight };
    }
    const totalTreeHeight = basePlayerHeight * 2.4 * (pos.scale || 1);
    const trunkHeight = totalTreeHeight * 0.55;
    const trunkRadius = (pos.trunkRadius || 1.9) * (pos.scale || 1);
    const canopyHeight = totalTreeHeight * 0.45;
    const canopyRadius = 6 * (pos.scale || 1);
    return {
      totalTreeHeight,
      trunkHeight,
      trunkRadius,
      canopyHeight,
      canopyRadius,
    };
  }

  _createTreeMesh(pos, size) {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(size.trunkRadius, size.trunkRadius, size.trunkHeight, 8),
      this.materials.trunk
    );
    trunk.position.set(0, size.trunkHeight / 2, 0);
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(size.canopyRadius, size.canopyHeight, 8),
      this.materials.leaves
    );
    canopy.position.set(0, size.trunkHeight + size.canopyHeight / 2, 0);
    const group = new THREE.Group();
    group.add(trunk, canopy);
    const groundY = this.world.getHeightAt(pos.x, pos.z);
    group.position.set(pos.x, groundY, pos.z);
    return group;
  }

  _createLogMesh(pos, size) {
    const log = new THREE.Mesh(
      new THREE.CylinderGeometry(size.trunkRadius, size.trunkRadius, size.trunkHeight, 8),
      this.materials.trunk
    );
    log.rotation.z = Math.PI / 2;
    const groundY = this.world.getHeightAt(pos.x, pos.z);
    log.position.set(pos.x, groundY + size.trunkRadius, pos.z);
    return log;
  }

  _createCactusMesh(pos, size) {
    const mainHeight = size.totalTreeHeight;
    const mainRadius = size.trunkRadius || 1;
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(mainRadius * 0.8, mainRadius * 0.9, mainHeight, 8),
      this.materials.cactus
    );
    body.position.set(0, mainHeight / 2, 0);
    group.add(body);
    const groundY = this.world.getHeightAt(pos.x, pos.z);
    group.position.set(pos.x, groundY, pos.z);
    return group;
  }

  _createBambooMesh(pos, size) {
    const totalHeight = size.totalTreeHeight * 0.9;
    const segments = 6;
    const segmentHeight = totalHeight / segments;
    const radius = size.trunkRadius * 0.55;
    const bamboo = new THREE.Group();
    for (let i = 0; i < segments; i += 1) {
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, segmentHeight * 0.95, 8),
        this.materials.bamboo
      );
      stem.position.set(0, segmentHeight * (i + 0.5), 0);
      bamboo.add(stem);
    }
    const groundY = this.world.getHeightAt(pos.x, pos.z);
    bamboo.position.set(pos.x, groundY, pos.z);
    return bamboo;
  }

  _buildTrees() {
    const biome = this.world.getCurrentBiome?.();
    this.treeGroup.clear();
    this.treeMeshes.clear();
    if (biome?.getName && biome.getName() === "MagicForest") {
      const MAGIC_FOREST_TREE_SCALE = 2; // Делаем дерево в Magic Forest примерно в 2 раза больше
      const content = this.world.treePositions || [];
      const trunkMaterial = new THREE.MeshLambertMaterial({ color: 0x2b1a12 });
      const canopyMaterial = new THREE.MeshLambertMaterial({ color: 0x7a4fff });
      content.forEach((tree, index) => {
        const group = this._createMagicForestTree(tree, trunkMaterial, canopyMaterial);
        group.scale.set(MAGIC_FOREST_TREE_SCALE, MAGIC_FOREST_TREE_SCALE, MAGIC_FOREST_TREE_SCALE);
        const groundY = this.world.getHeightAt(tree.x, tree.z);
        group.position.set(tree.x, groundY, tree.z);
        const treeId = tree.id ?? index;
        group.userData = {
          type: "tree",
          id: treeId,
          state: "tree",
          isFallen: Boolean(tree.isFallen),
          isHarvested: Boolean(tree.isHarvested),
          fallDir: tree.fallDir || null,
        };
        if (tree.isFallen) {
          this._applyFallenTreeTransform(group, tree);
        }
        this.treeGroup.add(group);
        this.treeMeshes.set(treeId, { mesh: group, size: null });
      });
      this.scene.add(this.treeGroup);
      return;
    }
    // fallback: ничего не строим
  }

  _applyFallenTreeTransform(treeMesh, treeData) {
    if (!treeMesh || !treeData) return;
    const dirData = treeData.fallDir || {};
    let dirX = dirData.x ?? 1;
    let dirZ = dirData.z ?? 0;
    let len = Math.hypot(dirX, dirZ);
    if (len < 0.0001) {
      dirX = 1;
      dirZ = 0;
      len = 1;
    }
    dirX /= len;
    dirZ /= len;

    const fallVector = new THREE.Vector3(dirX, 0, dirZ);
    const startQuat = treeMesh.quaternion.clone();
    const currentUp = new THREE.Vector3(0, 1, 0).applyQuaternion(startQuat).normalize();
    const targetQuat = new THREE.Quaternion().setFromUnitVectors(currentUp, fallVector).multiply(startQuat);
    treeMesh.quaternion.copy(targetQuat);

    const groundY = this.world.getHeightAt(treeData.x, treeData.z);
    const trunkRadius = treeData.trunkRadius ?? 1.8;
    const scaleY = treeMesh.scale?.y ?? 1;
    treeMesh.position.y = groundY + trunkRadius * scaleY;
  }

  _createMagicForestTree(tree, trunkMaterial, canopyMaterial) {
    // собираем ствол из нескольких сегментов
    const trunkGroup = new THREE.Group();
    const segmentCount = 5 + Math.floor(Math.random() * 5); // 5-9 сегментов
    const totalHeight = tree.trunkHeight;
    const baseRadius = tree.trunkRadius;
    const segmentHeight = totalHeight / segmentCount;

    // случайно выбираем тип ствола: закрученный, кривой или прямой
    const roll = Math.random();
    let trunkType = "twisted";
    if (roll > 0.7) {
      trunkType = "bent";
    }
    if (roll > 0.9) {
      trunkType = "straight";
    }

    const maxLean = totalHeight * 0.35; // ограничиваем наклон, чтобы дерево не улетало вбок
    let currentOffset = new THREE.Vector3(0, 0, 0);
    let currentRotation = new THREE.Euler(0, 0, 0);

    for (let i = 0; i < segmentCount; i += 1) {
      const radius = baseRadius * (1 - i / (segmentCount * 1.6)) * (0.9 + Math.random() * 0.2);
      const geo = new THREE.CylinderGeometry(radius, radius * 0.9, segmentHeight, 8);
      const segment = new THREE.Mesh(geo, trunkMaterial);

      const holder = new THREE.Object3D();
      holder.position.copy(currentOffset);
      holder.rotation.copy(currentRotation);

      segment.position.set(0, segmentHeight / 2, 0);
      holder.add(segment);
      holder.position.y += segmentHeight * i;
      trunkGroup.add(holder);

      // обновляем оффсет/углы для следующего сегмента
      if (trunkType === "straight") {
        // минимальный шум
        currentRotation.x += THREE.MathUtils.degToRad((Math.random() - 0.5) * 1);
        currentRotation.z += THREE.MathUtils.degToRad((Math.random() - 0.5) * 1);
      } else if (trunkType === "bent") {
        // задаём небольшое отклонение в одну сторону
        currentRotation.x += THREE.MathUtils.degToRad((Math.random() - 0.5) * 6);
        currentRotation.z += THREE.MathUtils.degToRad((Math.random() - 0.5) * 6);
      } else if (trunkType === "twisted") {
        // для закрученного ствола каждый сегмент немного поворачиваем по Y, создавая спираль
        currentRotation.y += THREE.MathUtils.degToRad(8 + Math.random() * 10);
        currentRotation.x += THREE.MathUtils.degToRad((Math.random() - 0.5) * 4);
        currentRotation.z += THREE.MathUtils.degToRad((Math.random() - 0.5) * 4);
      }

      // ограничиваем наклон, чтобы дерево не улетало вбок
      const tentative = currentOffset.clone();
      tentative.x += Math.sin(currentRotation.z) * segmentHeight;
      tentative.z += Math.sin(currentRotation.x) * segmentHeight;
      if (tentative.length() > maxLean) {
        currentRotation.x *= 0.5;
        currentRotation.z *= 0.5;
      } else {
        currentOffset.copy(tentative);
      }
    }

    // крона дерева сидит на вершине ствола, независимо от его формы
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(tree.canopyRadius, 10, 8), canopyMaterial);
    canopy.scale.y = tree.canopyHeight / (tree.canopyRadius * 2);
    const topMarker = new THREE.Object3D();
    topMarker.position.set(currentOffset.x, segmentCount * segmentHeight, currentOffset.z);
    canopy.position.set(0, tree.canopyHeight * 0.5, 0);
    topMarker.add(canopy);
    trunkGroup.add(topMarker);

    return trunkGroup;
  }

  rebuildTrees() {
    this._buildTrees();
  }

  updateTreeState(id, state) {
    const entry = this.treeMeshes.get(id);
    if (!entry) return;
    this.treeGroup.remove(entry.mesh);
    this.scene.remove(entry.mesh);
    const pos = this.world.findTreeById(id);
    if (!pos) return;
    pos.state = state;
    const size = this._calcTreeSize(pos, this.getPlayerHeight());
    let mesh = null;
    if (state === "log") {
      mesh = this._createLogMesh(pos, size);
    } else {
      mesh = this._createTreeMesh(pos, size);
    }
    mesh.userData = { type: "tree", id, state };
    this.treeGroup.add(mesh);
    this.treeMeshes.set(id, { mesh, size });
  }

  removeTreeById(id) {
    if (id === undefined || id === null) return;
    const entry = this.treeMeshes.get(id);
    if (!entry) return;
    this.treeGroup.remove(entry.mesh);
    this.scene.remove(entry.mesh);
    this.treeMeshes.delete(id);
  }

  getTreeObjects() {
    return Array.from(this.treeMeshes.values()).map((entry) => entry.mesh);
  }

  // ---------- Животные ----------
  _buildFoxes() {
    if (!this.foxes?.length) return;
    this.foxMeshes.forEach((entry) => {
      if (entry?.mesh) this.scene.remove(entry.mesh);
      if (entry?.mixer) this.animalMixers.delete(entry.mixer);
    });
    this.foxMeshes.clear();
    const desiredHeight = this._getDesiredFoxHeight();
    this.foxes.forEach((fox) => {
      // используем реалистичную модель вместо конструкторской
      const instance = this.animalModelManager.createFoxInstance(desiredHeight);
      if (!instance) {
        console.warn("TODO: добавить public/models/fox.glb для реалистичной лисы");
        return;
      }
      const { object, mixer, actions, height, bottomOffset } = instance;
      const groundY = this.world.getHeightAt(fox.x, fox.y);
      object.position.set(fox.x, groundY + bottomOffset, fox.y);
      this.scene.add(object);
      if (mixer) this.animalMixers.add(mixer);
      this.foxMeshes.set(fox, { mesh: object, height, bottomOffset, mixer, actions, currentAnim: null });
    });
  }

  _buildPandas() {
    if (!this.pandas?.length) return;
    this.pandaMeshes.forEach((entry) => {
      if (entry?.mesh) this.scene.remove(entry.mesh);
      if (entry?.mixer) this.animalMixers.delete(entry.mixer);
    });
    this.pandaMeshes.clear();
    const desiredHeight = this._getDesiredPandaHeight();
    this.pandas.forEach((panda) => {
      // используем реалистичную модель вместо конструкторской
      const instance = this.animalModelManager.createPandaInstance(desiredHeight);
      if (!instance) {
        console.warn("TODO: добавить public/models/panda.glb для реалистичной панды");
        return;
      }
      const { object, mixer, actions, height, bottomOffset } = instance;
      const groundY = this.world.getHeightAt(panda.x, panda.y);
      object.position.set(panda.x, groundY + bottomOffset, panda.y);
      this.scene.add(object);
      if (mixer) this.animalMixers.add(mixer);
      this.pandaMeshes.set(panda, { mesh: object, height, bottomOffset, mixer, actions, currentAnim: null });
    });
  }

  _syncAnimals() {
    this.foxMeshes.forEach((entry, fox) => {
      const groundY = this.world.getHeightAt(fox.x, fox.y);
      const offset = entry.bottomOffset ?? entry.height / 2 ?? 0;
      entry.mesh.position.set(fox.x, groundY + offset, fox.y);
      this._updateAnimalAnimation(entry, fox.vx, fox.vy);
    });
    this.pandaMeshes.forEach((entry, panda) => {
      const groundY = this.world.getHeightAt(panda.x, panda.y);
      const offset = entry.bottomOffset ?? entry.height / 2 ?? 0;
      entry.mesh.position.set(panda.x, groundY + offset, panda.y);
      this._updateAnimalAnimation(entry, panda.vx, panda.vy);
    });
  }

  _updateGroundColor() {
    if (!this.materials?.grass) return;
    const biome = this.world.getCurrentBiome?.();
    if (!biome || biome.getName?.() !== "MagicForest" || !this.dayNightManager) return;
    const baseColor = new THREE.Color(biome.getGroundColor ? biome.getGroundColor() : 0x3a2340);
    const t = this.dayNightManager.timeOfDay || 0;
    const dayPortion = this.dayNightManager.dayPortion || 0.5;
    let targetColor = baseColor.clone();
    if (t < dayPortion) {
      const dayT = t / dayPortion; // 0..1 внутри дня
      const lighten = 0.1 * Math.sin(Math.PI * dayT); // мягкое осветление в середине дня
      targetColor.offsetHSL(0, 0, lighten);
    }
    this.materials.grass.color.copy(targetColor);
  }

  _updateGroundPosition() {
    if (!this.groundMesh) return;
    const center = this.world.getCenter ? this.world.getCenter() : { x: 0, z: 0 };
    this.groundMesh.position.set(center.x, 0, center.z); // пол остаётся под всеми деревьями, а не привязан к игроку
    // Двигаем розовую траву MagicForest вместе с полом, чтобы она оставалась внутри биома
    if (this.magicGrassGroup) {
      this.magicGrassGroup.position.set(center.x, 0, center.z);
    }
  }

  _getDesiredFoxHeight() {
    return this.getPlayerHeight() * 0.55; // подгоняем размер животного под рост игрока
  }

  _getDesiredPandaHeight() {
    return this.getPlayerHeight() * 1.05; // подгоняем размер животного под рост игрока
  }

  _updateAnimalAnimation(entry, vx, vy) {
    if (!entry?.actions) return;
    const speed = Math.hypot(vx || 0, vy || 0);
    const target = speed > 0.5 ? "walk" : "idle";
    if (entry.currentAnim === target) return;
    if (target === "walk") {
      if (entry.actions.walk) {
        entry.actions.idle?.stop();
        entry.actions.walk.reset().play();
        entry.currentAnim = target;
      } else if (entry.actions.idle && entry.currentAnim !== "idle") {
        entry.actions.idle.reset().play();
        entry.currentAnim = "idle";
      }
    } else {
      entry.actions.walk?.stop();
      if (entry.actions.idle) {
        entry.actions.idle.reset().play();
        entry.currentAnim = target;
      }
    }
  }

  // ---------- Скорпион (грузим glTF) ----------
  _loadScorpionModel() {
    if (!this.scorpions?.length) return;
    const biome = this.world.getCurrentBiome?.();
    if (biome?.getName && biome.getName() === "MagicForest") {
      return; // в MagicForest скорпион не рендерится
    }
    this.gltfLoader.load(
      "src/3dmodels/scorpion.glb",
      (gltf) => {
        this.scorpionTemplate = gltf.scene;
        this.scorpionAnimations = gltf.animations || [];
        this.scorpionTemplate.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        const box = new THREE.Box3().setFromObject(this.scorpionTemplate);
        this.scorpionSize = box.getSize(new THREE.Vector3());
        this.scorpionCenter = box.getCenter(new THREE.Vector3());
        this.scorpionMinY = box.min.y;
        const scorpionOriginalHeight = Math.max(0.001, this.scorpionSize.y);
        const playerHeight = this.getPlayerHeight();
        this.scorpionBaseScale = (playerHeight * 3) / scorpionOriginalHeight;
        this.scorpionTemplate.scale.setScalar(this.scorpionBaseScale);
        this._buildScorpions();
      },
      undefined,
      (err) => {
        console.error("Failed to load scorpion model", err);
        // fallback: всё равно построим примитив
        this._buildScorpions(true);
      }
    );
  }

  _createScorpionMesh(scorpion, useFallback = false) {
    let model = null;
    let baseHeight = 12;
    let scale = 1;
    if (!useFallback && this.scorpionTemplate && this.scorpionSize) {
      model = SkeletonUtils.clone(this.scorpionTemplate);
      const templateBox = this.scorpionSize;
      baseHeight = Math.max(0.001, templateBox.y);
      scale = this.scorpionBaseScale || ((this.getPlayerHeight() * 3) / baseHeight);
      model.scale.setScalar(scale);
      model.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
    } else {
      model = new THREE.Mesh(new THREE.SphereGeometry(6, 12, 12), this.materials.scorpionBody);
      baseHeight = 12;
      scale = 1;
    }

    const groundY = this.world.getHeightAt(scorpion.x, scorpion.y);
    const bottomOffset = -(this.scorpionMinY || 0) * scale;
    model.position.set(scorpion.x, groundY + bottomOffset, scorpion.y);

    // collision proxy data
    const width = this.scorpionSize ? Math.max(this.scorpionSize.x, this.scorpionSize.z) * scale : 12;
    scorpion.collisionRadius = Math.max(8, (width * 0.5) * 0.8);
    const center = this.scorpionCenter || new THREE.Vector3();
    scorpion.collisionCenter = {
      x: scorpion.x + center.x * scale,
      y: scorpion.y + center.z * scale + (this.scorpionSize ? this.scorpionSize.z * scale * 0.5 : 0),
    };

    let mixer = null;
    if (!useFallback && this.scorpionAnimations.length) {
      mixer = new THREE.AnimationMixer(model);
      const clip = this.scorpionAnimations[0];
      const action = mixer.clipAction(clip);
      action.play();
      mixer.setTime(Math.random() * (clip.duration || 1));
    }

    const height = baseHeight * scale;
    return { mesh: model, height, bottomOffset, mixer };
  }

  _buildScorpions(useFallback = false) {
    if (!this.scorpions?.length) return;
    this.scorpionGroup.clear();
    this.scorpionMeshes.clear();
    this.scorpionMixers.forEach((mixer) => mixer.stopAllAction());
    this.scorpionMixers.clear();
    this.scorpions.forEach((scorpion) => {
      const created = this._createScorpionMesh(scorpion, useFallback);
      if (!created) return;
      created.mesh.userData = { type: "scorpion" };
      this.scorpionGroup.add(created.mesh);
      this.scorpionMeshes.set(scorpion, created);
      if (created.mixer) {
        this.scorpionMixers.set(scorpion, created.mixer);
      }
    });
    this.scene.add(this.scorpionGroup);
  }

  removeScorpion(scorpion) {
    const entry = this.scorpionMeshes.get(scorpion);
    if (!entry) return;
    this.scorpionGroup.remove(entry.mesh);
    this.scene.remove(entry.mesh);
    this.scorpionMeshes.delete(scorpion);
    const mixer = this.scorpionMixers.get(scorpion);
    if (mixer) {
      mixer.stopAllAction();
      this.scorpionMixers.delete(scorpion);
    }
  }

  getScorpionHeadPosition(scorpion) {
    const entry = this.scorpionMeshes.get(scorpion);
    if (!entry) return null;
    const groundY = this.world.getHeightAt(scorpion.x, scorpion.y);
    return new THREE.Vector3(scorpion.x, groundY + entry.height, scorpion.y);
  }

  _buildGhostCube() {
    if (this.ghostCube) return;
    const geom = new THREE.BoxGeometry(4, 4, 4);
    const mat = new THREE.MeshBasicMaterial({ color: 0x00ff00 });
    this.ghostCube = new THREE.Mesh(geom, mat);
    this.ghostCube.name = "MagicForestGhost";
    this.scene.add(this.ghostCube);
    this._pickGhostTarget(true);
  }

  _pickGhostTarget(force = false) {
    const biome = this.world.getCurrentBiome?.();
    if (!biome?.getSize) return;
    const center = this.world.getCenter ? this.world.getCenter() : { x: 0, z: 0 };
    // стартуем примерно из центра биома, на высоте
    const baseHeight = 40;
    const jitterHeight = 10;
    const x = center.x + (Math.random() - 0.5) * biome.getSize() * 0.4;
    const z = center.z + (Math.random() - 0.5) * biome.getSize() * 0.4;
    const y = baseHeight + Math.random() * jitterHeight;
    this._ghostTarget = new THREE.Vector3(x, y, z);
    this._ghostNextPickTime = performance.now() + 1000; // быстро переключимся на игрока
    if (force && this.ghostCube) {
      this.ghostCube.position.set(x, y, z);
    }
  }

  getGhostObject() {
    return this.ghostCube;
  }

  damageGhost(amount = 0) {
    if (!this.ghostCube) return false;
    const now = performance.now();
    if (now < this._ghostNextDamageTime) return false;
    this._ghostHp = Math.max(0, (this._ghostHp || this._ghostHpMax) - amount);
    this._ghostNextDamageTime = now + this._ghostHitCooldownMs;
    if (this._ghostHp <= 0) {
      this.scene.remove(this.ghostCube);
      this.ghostCube = null;
      this._ghostTarget = null;
      return true;
    }
    return false;
  }

  _updateGhostCube(deltaTime) {
    if (!this.ghostCube || !this.player) return;
    const biome = this.world.getCurrentBiome?.();
    if (!biome || biome.getName?.() !== "MagicForest") {
      this.ghostCube.visible = false;
      return;
    }
    this.ghostCube.visible = true;

    // цель — игрок
    const hoverHeight = 30;
    const bob = Math.sin(performance.now() * 0.003) * 1.5;
    const target = new THREE.Vector3(this.player.x, hoverHeight + bob, this.player.y);

    const pos = this.ghostCube.position.clone();
    const toTarget = target.clone().sub(pos);
    const dist = toTarget.length();
    const moveSpeed = 12;
    if (dist > 0.001) {
      const step = Math.min(dist, moveSpeed * deltaTime);
      toTarget.normalize().multiplyScalar(step);
      pos.add(toTarget);
    }
    pos.y = target.y;
    this.ghostCube.position.copy(pos);

    // Урон игроку при контакте
    const dx = this.player.x - this.ghostCube.position.x;
    const dz = this.player.y - this.ghostCube.position.z;
    const hitDist = (this.player.radius || 6) + 2;
    if (dx * dx + dz * dz <= hitDist * hitDist) {
      const now = performance.now();
      if (now >= this._ghostNextDamageTime) {
        if (this.player.takeDamage) {
          this.player.takeDamage(2); // -2 жизни
        }
        this._ghostNextDamageTime = now + 700; // кд 0.7с
      }
    }
  }

  // ---------- Обновление/рендер ----------
  updateHeldItem() {
    // визуал предмета в руке опущен для простоты
  }

  render(webglRenderer, camera, deltaTime = 0) {
    this._syncPlayerMesh();
    this._syncAnimals();
    this._updateGroundColor();
    this._updateGroundPosition();
    this._updateGhostCube(deltaTime);
    if (deltaTime) {
      if (this.animalMixers.size) {
        this.animalMixers.forEach((mixer) => mixer.update(deltaTime));
      }
      if (this.scorpionMixers.size) {
        this.scorpionMixers.forEach((mixer) => mixer.update(deltaTime));
      }
    }
    // обновляем высоту скорпионов (с учётом рельефа)
    this.scorpionMeshes.forEach((entry, scorpion) => {
      const groundY = this.world.getHeightAt(scorpion.x, scorpion.y);
      entry.mesh.position.set(scorpion.x, groundY + entry.bottomOffset, scorpion.y);
      if (scorpion.vx || scorpion.vy) {
        entry.mesh.rotation.y = Math.atan2(scorpion.vx, scorpion.vy);
      }
    });
    webglRenderer.render(this.scene, camera);
  }
}
