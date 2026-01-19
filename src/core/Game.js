// Класс Game управляет сценой: камера, рендерер, ввод и главный цикл.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import InputHandler from "./InputHandler.js";
import World from "../world/World.js";
import Renderer from "../world/Renderer.js";
import Player from "../entities/Player.js";
import Fox from "../entities/Fox.js";
import Inventory from "./Inventory.js";
import InventoryUI from "../ui/InventoryUI.js";
import HealthUI from "../ui/HealthUI.js";
import Panda from "../entities/Panda.js";
import Scorpion from "../entities/Scorpion.js";
import { canMoveTo } from "../world/Collision.js";
import DayNightManager from "../world/DayNightManager.js";
import MagicForest from "../world/MagicForest.js";

export default class Game {
  constructor(container) {
    this.container = container;

    // Логика: мир, игрок, лисы, ввод
    this.world = new World();
    this.player = new Player(this.world.getSpawnPosition());
    this.foxes = this._spawnFoxes();
    this.pandas = this.world.pandas;
    // в игре должен быть только один босс-скорпион
    this.scorpionBoss = this._spawnScorpionBoss();
    this.world.foxes = this.foxes;
    this.world.pandas = this.pandas;
    this.world.scorpionBoss = this.scorpionBoss;
    this.inputHandler = new InputHandler();
    this.inventory = this._setupInventory();
    this.inventoryUI = new InventoryUI(this.inventory);
    this.healthUI = new HealthUI();
    // реагируем на изменение жизней: обновляем UI и при 0 возвращаем в лагерь
    this.player.setHealthChangeCallback((hp) => this._onHealthChange(hp));

    // 3D-сцена и камера
    this.scene = new THREE.Scene();
    this.playerHeight = null;
    this._setupCamera();
    this._setupRenderer();
    this._setupLights();

    // Менеджер дня/ночи и биом создаём до рендерера, чтобы он сразу знал о текущем биоме
    this.dayNightManager = new DayNightManager(this.scene, this.webglRenderer);
    this.world.setCurrentBiome(new MagicForest(this.scene, this.camera, this.dayNightManager));
    this.world.getCurrentBiome()?.init?.();
    this.world.ensureChunksAround(this.player.x, this.player.y, 1);

    // Рендерер сценических объектов (мир, забор, игрок, лисы, деревья)
    this.sceneRenderer = new Renderer(
      this.world,
      this.player,
      this.foxes,
      this.pandas,
      this.scorpionBoss ? [this.scorpionBoss] : [],
      this.scene,
      this.dayNightManager
    );
    this.sceneRenderer.rebuildTrees();
    this.playerHeight = this.sceneRenderer.getPlayerHeight();
    this._setupWoodBlocks();
    this._placePlayerNearTrees();
    this._setupControls();
    this._setupMouseClicks(); // новый простой обработчик кликов
    this._updateCameraFollow(true);
    this._biomeLabel = document.getElementById("biome-label");
    this._dayNightLabel = document.getElementById("daynight-label");

    this._onResize = this._onResize.bind(this);
    window.addEventListener("resize", this._onResize);

    this.clock = new THREE.Clock();
    this._loop = this._loop.bind(this);
    this._lastAttackTime = 0;
    this._fallingTrees = new Map();
    this.placedWoodBlocks = [];
    this._woodBlockGeometry = null;
    this._woodBlockMaterial = null;
    this._woodBlockSize = 0;
    this._woodBlockHeight = 0;
    this._woodBlockRadius = 0;

    // запоминаем тайл игрока, чтобы отслеживать выход через ворота
    this.previousPlayerTile = this.world.tileFromPixels(this.player.x, this.player.y);
  }

  _placePlayerNearTrees() {
    const pickTree = () => {
      const magicTrees = this.world.getMagicForestTrees?.() || [];
      if (magicTrees.length) {
        const index = Math.floor(Math.random() * magicTrees.length);
        return magicTrees[index];
      }
      const trees = this.world.treePositions || [];
      if (!trees.length) return null;
      const index = Math.floor(Math.random() * trees.length);
      return trees[index];
    };

    let targetTree = pickTree();
    // если деревьев ещё нет — создаём чанки рядом с центром и пробуем снова
    if (!targetTree) {
      const half = (this.world.chunkSize || 1024) * 0.5;
      const rx = (Math.random() - 0.5) * half;
      const rz = (Math.random() - 0.5) * half;
      this.world.ensureChunksAround(rx, rz, 1);
      this.sceneRenderer?.rebuildTrees?.();
      targetTree = pickTree();
    }

    if (!targetTree) {
      console.warn("Нет деревьев MagicForest для спауна игрока");
      return;
    }

    const isMagicForest = (x, z) => {
      const biomeName = this.world.getBiomeAt?.(x, z);
      if (!biomeName) {
        return this.world.getCurrentBiome?.()?.getName?.() === "MagicForest";
      }
      return biomeName === "MagicForest" || biomeName === "magic_forest";
    };

    // Спаун игрока только в MagicForest, рядом с деревьями
    // Игрок не может появиться в пустом месте без леса
    const attempts = 20;
    for (let i = 0; i < attempts; i += 1) {
      const tree = i === 0 ? targetTree : pickTree() || targetTree;
      if (!tree) break;

      // выбираем точку на небольшом расстоянии от дерева, чтобы не застрять в стволе
      const dist = 8 + Math.random() * 4; // 8–12 единиц: близко к лесу, но безопасно
      const angle = Math.random() * Math.PI * 2;
      const x = tree.x + Math.cos(angle) * dist;
      const z = tree.z + Math.sin(angle) * dist;
      if (!isMagicForest(x, z)) continue;

      const info = {};
      if (!canMoveTo(this.world, x, z, this.player.radius, info)) continue;

      this.player.x = x;
      this.player.y = z;
      this.previousPlayerTile = this.world.tileFromPixels(this.player.x, this.player.y);
      this._updateCameraFollow(true);
      this.world.ensureChunksAround(this.player.x, this.player.y, 1);
      this.sceneRenderer?.rebuildTrees?.();
      return;
    }

    // запасной вариант: если все попытки не сработали, ставим возле первого дерева подальше
    const fallbackDist = 30 + Math.random() * 20;
    const fallbackAngle = Math.random() * Math.PI * 2;
    this.player.x = targetTree.x + Math.cos(fallbackAngle) * fallbackDist;
    this.player.y = targetTree.z + Math.sin(fallbackAngle) * fallbackDist;
    this.previousPlayerTile = this.world.tileFromPixels(this.player.x, this.player.y);
    this._updateCameraFollow(true);
    this.world.ensureChunksAround(this.player.x, this.player.y, 1);
    this.sceneRenderer?.rebuildTrees?.();
  }

  start() {
    this.clock.start();
    this.lastTime = this.clock.getElapsedTime();
    requestAnimationFrame(this._loop);
  }

  _loop() {
    const deltaTime = this.clock.getDelta();
    this.update(deltaTime);
    this._updateCameraFollow(false);
    if (this.controls) {
      this.controls.update();
    }
    this.render(deltaTime);
    requestAnimationFrame(this._loop);
  }

  update(deltaTime) {
    const prevTile = this.previousPlayerTile;
    const movementBasis = this.player.getMovementBasis();
    this.player.update(deltaTime, this.world, this.inputHandler, movementBasis);
    const currentTile = this.world.tileFromPixels(this.player.x, this.player.y);

    // Подгружаем чанки вокруг игрока
    const added = this.world.ensureChunksAround(this.player.x, this.player.y, 1);
    if (added) {
      this.sceneRenderer.rebuildTrees();
    }

    // обновляем лис (их логика внутри Fox)
    this.foxes.forEach((fox) => fox.update(deltaTime, this.world, this.player));
    // обновляем панд (передаём игрока, чтобы они могли бояться)
    this.pandas.forEach((panda) => panda.update(deltaTime, this.world, this.player));
    if (this.scorpionBoss && !this.scorpionBoss.isDead) {
      this.scorpionBoss.update(deltaTime, this.world, this.player);
    }

    this._handlePlayerAttack();
    this._updateFallingTrees(deltaTime);

    this._checkSanctuaryExit(prevTile, currentTile);
    this.previousPlayerTile = currentTile;
  }

  render(deltaTime) {
    if (this.dayNightManager) {
      this.dayNightManager.update(deltaTime, this.webglRenderer);
    }
    if (this.world.getCurrentBiome?.()) {
      this.world.getCurrentBiome().update(deltaTime);
    }
    this.sceneRenderer.render(this.webglRenderer, this.camera, deltaTime);
    // синхронизируем предмет в руке с текущим выбором инвентаря
    const currentItem = this.inventory.getCurrentItem();
    this.sceneRenderer.updateHeldItem(currentItem);
    // показываем текущий биом под игроком
    if (this._biomeLabel) {
      const biomeName =
        this.world.getCurrentBiome?.()?.getName?.() ||
        this.world.getBiomeAt(this.player.x, this.player.y) ||
        "Unknown";
      this._biomeLabel.textContent = `Biome: ${biomeName}`;
    }
    if (this._dayNightLabel && this.dayNightManager) {
      const status = this.dayNightManager.timeOfDay < this.dayNightManager.dayPortion ? "Day" : "Night";
      const remainingPortion =
        status === "Day"
          ? this.dayNightManager.dayPortion - this.dayNightManager.timeOfDay
          : 1 - this.dayNightManager.timeOfDay;
      const remainingSeconds = Math.max(0, Math.round(remainingPortion * this.dayNightManager.totalCycleSeconds));
      const mm = String(Math.floor(remainingSeconds / 60)).padStart(2, "0");
      const ss = String(remainingSeconds % 60).padStart(2, "0");
      const targetPhase = status === "Day" ? "до ночи" : "до утра";
      this._dayNightLabel.textContent = `${status} — ${targetPhase}: ${mm}:${ss}`;
    }
    this._updateScorpionUI();
  }

  _setupCamera() {
    const aspect = window.innerWidth / window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(50, aspect, 0.1, 2000);
    const center = this.world.getCenter();
    this.camera.position.set(center.x, 260, center.z + 520);
    this.camera.lookAt(center.x, 0, center.z);
  }

  _setupRenderer() {
    this.webglRenderer = new THREE.WebGLRenderer({ antialias: true });
    this.webglRenderer.setPixelRatio(window.devicePixelRatio || 1);
    this.webglRenderer.setSize(window.innerWidth, window.innerHeight);
    // фон сцены теперь тёмный, чтобы было видно купол неба биома
    this.webglRenderer.setClearColor(0x000000, 1);
    this.scene.background = new THREE.Color(0x000000);

    this.container.innerHTML = "";
    this.container.appendChild(this.webglRenderer.domElement);
  }

  _setupControls() {
    this.controls = new OrbitControls(this.camera, this.webglRenderer.domElement);
    this.controls.minPolarAngle = Math.PI / 6; // позволяем видеть горизонт ближе к центру
    this.controls.maxPolarAngle = Math.PI / 2.05;
    const baseHeight = this.playerHeight || 18;
    this.controls.minDistance = baseHeight * 1.6;
    this.controls.maxDistance = baseHeight * 9.0;
    this.controls.enablePan = false;
  }

  _setupMouseClicks() {
    // простой обработчик правого клика по дереву через Raycaster
    this.raycaster = new THREE.Raycaster();
    this.mouseNDC = new THREE.Vector2();

    const canvas = this.webglRenderer.domElement;
    canvas.addEventListener("contextmenu", (event) => event.preventDefault());
    canvas.addEventListener("mousedown", (event) => {
      console.log("mousedown event", event.button);
      if (event.button === 2) {
        event.preventDefault();
        this._onRightClick(event);
        return;
      }
      if (event.button === 0) {
        this._onLeftClick(event);
      }
    });
  }

  _onRightClick(event) {
    // строим луч из камеры через точку клика и ищем деревья
    const rect = this.webglRenderer.domElement.getBoundingClientRect();
    this.mouseNDC.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouseNDC.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.mouseNDC, this.camera);
    if (this._isHoldingWood()) {
      this._tryPlaceWoodBlock();
      return;
    }
    const treeMeshes = this.sceneRenderer.getTreeObjects();
    const intersects = this.raycaster.intersectObjects(treeMeshes, true);

    if (!intersects.length) return;

    // берём первое попадание по стоящему дереву
    let targetTree = null;
    for (const hit of intersects) {
      const root = this._findTreeRoot(hit.object);
      if (root) {
        targetTree = root;
        break;
      }
    }
    if (!targetTree) return;

    console.log("Tree clicked", targetTree.userData?.id ?? "");
    const treeId = targetTree.userData?.id;
    const treeData = treeId !== undefined ? this.world.findTreeById(treeId) : null;
    const isFallen = Boolean(treeData?.isFallen ?? targetTree.userData?.isFallen);
    const isHarvested = Boolean(treeData?.isHarvested ?? targetTree.userData?.isHarvested);

    if (isFallen) {
      if (!this._isHoldingAxe()) {
        console.log("Need axe");
        return;
      }
      if (isHarvested) {
        console.log("Tree already harvested");
        return;
      }
      let collected = false;
      if (this.inventory?.addItem) {
        this.inventory.addItem("wood", 1);
        collected = true;
      }
      if (collected) {
        if (this.inventoryUI?.render) {
          this.inventoryUI.render();
        }
        if (treeData) {
          treeData.isHarvested = true;
        }
        targetTree.userData.isHarvested = true;
        console.log("Wood collected");
        // После добычи древесины дерево удаляется из мира (как будто его распилили на ресурсы)
        const removeId = treeId ?? targetTree.userData?.id;
        this.world?.removeTreeById?.(removeId);
        this.sceneRenderer?.removeTreeById?.(removeId);
        const fallKey = removeId ?? targetTree.uuid;
        this._fallingTrees.delete(fallKey);
      }
      return;
    }

    const durationMultiplier = this._isHoldingAxe() ? 1 : 2;
    this._startTreeFall(targetTree, durationMultiplier);
  }

  _setupWoodBlocks() {
    if (this._woodBlockGeometry && this._woodBlockMaterial) return;
    const baseHeight = this.playerHeight || 18;
    const blockSize = Math.max(2, baseHeight * 0.25);
    this._woodBlockSize = blockSize;
    this._woodBlockHeight = blockSize;
    this._woodBlockRadius = blockSize * 0.5;
    this._woodBlockGeometry = new THREE.BoxGeometry(blockSize, blockSize, blockSize);
    this._woodBlockMaterial = new THREE.MeshLambertMaterial({ color: 0x6b4b2a });
  }

  _tryPlaceWoodBlock() {
    if (!this.inventory?.hasItem || !this.inventory.hasItem("wood")) return false;
    this._setupWoodBlocks();

    const targets = [];
    const groundMesh = this.sceneRenderer?.groundMesh || null;
    if (groundMesh) targets.push(groundMesh);
    const treeMeshes = this.sceneRenderer?.getTreeObjects ? this.sceneRenderer.getTreeObjects() : [];
    if (treeMeshes?.length) targets.push(...treeMeshes);
    if (this.placedWoodBlocks?.length) targets.push(...this.placedWoodBlocks);

    if (!targets.length) return false;
    const intersects = this.raycaster.intersectObjects(targets, true);
    if (!intersects.length) return false;

    let hitType = null;
    let hitPoint = null;
    let hitBlock = null;
    let hitNormal = null;
    for (const hit of intersects) {
      const obj = hit.object;
      if (obj.userData?.type === "woodBlock") {
        hitType = "woodBlock";
        hitPoint = hit.point;
        hitBlock = obj;
        hitNormal = hit.face?.normal ? hit.face.normal.clone() : null;
        break;
      }
      const treeRoot = this._findTreeRoot(obj);
      if (treeRoot) {
        hitType = "tree";
        hitPoint = hit.point;
        break;
      }
      if (groundMesh && obj === groundMesh) {
        hitType = "ground";
        hitPoint = hit.point;
        break;
      }
    }

    if (!hitType || !hitPoint) return false;

    const blockSize = this._woodBlockSize || this._woodBlockHeight || 2;
    const halfSize = blockSize * 0.5;
    let placeX = hitPoint.x;
    let placeZ = hitPoint.z;
    let placeY = 0;
    if (hitType === "woodBlock" && hitBlock) {
      if (!hitNormal) return false;
      // Определяем сторону блока по нормали поверхности, куда кликнул игрок
      const normal = hitNormal.transformDirection(hitBlock.matrixWorld);
      const absX = Math.abs(normal.x);
      const absY = Math.abs(normal.y);
      const absZ = Math.abs(normal.z);
      let dir = new THREE.Vector3();
      if (absY >= absX && absY >= absZ) {
        if (normal.y < 0) return false;
        dir.set(0, 1, 0);
      } else if (absX >= absZ) {
        dir.set(Math.sign(normal.x) || 1, 0, 0);
      } else {
        dir.set(0, 0, Math.sign(normal.z) || 1);
      }
      placeX = hitBlock.position.x + dir.x * blockSize;
      placeY = hitBlock.position.y + dir.y * blockSize;
      placeZ = hitBlock.position.z + dir.z * blockSize;
    } else {
      placeX = this._snapToGrid(placeX, blockSize);
      placeZ = this._snapToGrid(placeZ, blockSize);
      const groundY = this.world.getHeightAt(placeX, placeZ);
      placeY = groundY + halfSize;
    }

    const minDist = (this.player.radius || 6) + halfSize;
    const dx = placeX - this.player.x;
    const dz = placeZ - this.player.y;
    const dist = Math.hypot(dx, dz);
    if (dist < minDist) {
      if (hitType === "woodBlock") return false;
      const forward = this.player.getForwardVector();
      placeX = this.player.x + forward.x * minDist;
      placeZ = this.player.y + forward.y * minDist;
      placeX = this._snapToGrid(placeX, blockSize);
      placeZ = this._snapToGrid(placeZ, blockSize);
      const groundY = this.world.getHeightAt(placeX, placeZ);
      placeY = groundY + halfSize;
      const dx2 = placeX - this.player.x;
      const dz2 = placeZ - this.player.y;
      if (Math.hypot(dx2, dz2) < minDist) return false;
    }

    // Не ставим блок, если клетка уже занята
    if (this._isWoodBlockOccupied(placeX, placeY, placeZ, blockSize * 0.1)) return false;

    const consumed = this.inventory?.consumeItem ? this.inventory.consumeItem("wood", 1) : false;
    if (!consumed) return false;

    if (this.inventoryUI?.render) {
      this.inventoryUI.render();
    }

    const block = new THREE.Mesh(this._woodBlockGeometry, this._woodBlockMaterial);
    block.position.set(placeX, placeY, placeZ);
    block.userData = { type: "woodBlock" };
    this.scene.add(block);
    this.placedWoodBlocks.push(block);
    return true;
  }

  _isWoodBlockOccupied(x, y, z, epsilon = 0.1) {
    if (!this.placedWoodBlocks?.length) return false;
    for (const block of this.placedWoodBlocks) {
      if (!block?.position) continue;
      if (
        Math.abs(block.position.x - x) <= epsilon &&
        Math.abs(block.position.y - y) <= epsilon &&
        Math.abs(block.position.z - z) <= epsilon
      ) {
        return true;
      }
    }
    return false;
  }

  _snapToGrid(value, size) {
    if (!size) return value;
    return Math.round(value / size) * size;
  }

  _findTreeRoot(object) {
    let current = object;
    while (current) {
      if (current.userData?.type === "tree") return current;
      current = current.parent;
    }
    return null;
  }

  _startTreeFall(treeRoot, durationMultiplier = 1) {
    if (!treeRoot || treeRoot.userData?.isFallen) return;
    const treeId = treeRoot.userData?.id;
    const treeData = treeId !== undefined ? this.world.findTreeById(treeId) : null;
    const baseX = treeData?.x ?? treeRoot.position.x;
    const baseZ = treeData?.z ?? treeRoot.position.z;

    const fallVector = new THREE.Vector3(baseX - this.player.x, 0, baseZ - this.player.y);
    if (fallVector.lengthSq() < 0.0001) {
      fallVector.set(1, 0, 0);
    }
    fallVector.normalize();

    const fallDir = { x: fallVector.x, z: fallVector.z };
    if (treeData) {
      treeData.isFallen = true;
      treeData.fallDir = fallDir;
    }
    treeRoot.userData.isFallen = true;
    treeRoot.userData.fallDir = fallDir;

    const startQuat = treeRoot.quaternion.clone();
    const currentUp = new THREE.Vector3(0, 1, 0).applyQuaternion(startQuat).normalize();
    const endQuat = new THREE.Quaternion().setFromUnitVectors(currentUp, fallVector).multiply(startQuat);

    const groundY = this.world.getHeightAt(baseX, baseZ);
    const trunkRadius = treeData?.trunkRadius ?? 1.8;
    const scaleY = treeRoot.scale?.y ?? 1;
    const startY = treeRoot.position.y;
    const endY = groundY + trunkRadius * scaleY;

    const key = treeId ?? treeRoot.uuid;
    if (this._fallingTrees.has(key)) return;
    const baseDuration = 0.45;
    this._fallingTrees.set(key, {
      id: treeId ?? treeRoot.uuid,
      mesh: treeRoot,
      startQuat,
      endQuat,
      startY,
      endY,
      elapsed: 0,
      duration: baseDuration * durationMultiplier,
    });
  }

  _onLeftClick(event) {
    // Удар мечом по привидению
    if (!this._isHoldingSword()) return;
    const ghost = this.sceneRenderer.getGhostObject ? this.sceneRenderer.getGhostObject() : null;
    if (!ghost) return;

    const rect = this.webglRenderer.domElement.getBoundingClientRect();
    this.mouseNDC.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouseNDC.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.mouseNDC, this.camera);
    const intersects = this.raycaster.intersectObject(ghost, false);
    if (!intersects.length) return;

    if (this.sceneRenderer.damageGhost) {
      this.sceneRenderer.damageGhost(5); // -5 HP за удар мечом
    }
  }

  _updateFallingTrees(deltaTime) {
    if (!this._fallingTrees.size) return;
    const completed = [];
    this._fallingTrees.forEach((entry, key) => {
      if (!entry.mesh || !entry.mesh.parent) {
        completed.push(key);
        return;
      }
      entry.elapsed += deltaTime;
      const t = entry.duration > 0 ? Math.min(1, entry.elapsed / entry.duration) : 1;
      entry.mesh.quaternion.copy(entry.startQuat).slerp(entry.endQuat, t);
      entry.mesh.position.y = entry.startY + (entry.endY - entry.startY) * t;
      if (t >= 1) {
        console.log("Tree fell", entry.id ?? "");
        completed.push(key);
      }
    });
    completed.forEach((key) => this._fallingTrees.delete(key));
  }

  _updateCameraFollow(forceReset) {
    if (!this.controls) return;
    const baseHeight = this.playerHeight || 18;
    const playerPos = new THREE.Vector3(this.player.x, baseHeight * 0.5, this.player.y);
    const forward = this.player.getForwardVector();
    const backDist = baseHeight * 7.5;
    const height = baseHeight * 3.0;
    // Камера ставится позади героя по его взгляду, чтобы он появлялся спиной к нам
    const offset = new THREE.Vector3(-forward.x * backDist, height, -forward.y * backDist);

    const newTarget = playerPos;
    if (forceReset) {
      this.camera.position.copy(newTarget.clone().add(offset));
    } else {
      const delta = newTarget.clone().sub(this.controls.target);
      this.camera.position.add(delta);
    }
    this.controls.target.copy(newTarget);
  }

  _setupLights() {
    // освещение управляется DayNightManager
  }

  _onResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.webglRenderer.setSize(width, height);
  }

  _checkSanctuaryExit(prevTile, currentTile) {
    const wasInside = this.world.isInsideSanctuaryBounds(prevTile.x, prevTile.y);
    const isInside = this.world.isInsideSanctuaryBounds(currentTile.x, currentTile.y);
    const usedGate =
      this.world.isGateTile(prevTile.x, prevTile.y) || this.world.isGateTile(currentTile.x, currentTile.y);

    if (wasInside && !isInside && usedGate) {
      this.onSanctuaryExit();
    }
  }

  onSanctuaryExit() {
    // здесь позже будет логика генерации биома
    console.log("Игрок вышел из заповедника во внешний мир через дверь.");
  }

  // если жизни изменились — обновляем UI и при 0 возвращаем в лагерь
  _onHealthChange(hp) {
    if (this.healthUI) {
      this.healthUI.setHealth(hp);
    }
    if (hp <= 0) {
      this._resetPlayerToCamp();
    }
  }

  // телепортируем игрока обратно в лагерь (заповедник)
  _resetPlayerToCamp() {
    const spawn = this.world.getSpawnPosition();
    this.player.x = spawn.x;
    this.player.y = spawn.y;
    this.player.facingAngle = Math.PI / 2;
    // при рестарте сбрасываем жизни и состояние игрока, как в начале игры
    this.player.health = this.player.maxHealth;
    if (this.healthUI) {
      this.healthUI.setHealth(this.player.health);
    }
    this.previousPlayerTile = this.world.tileFromPixels(this.player.x, this.player.y);
    this._updateCameraFollow(true);
  }

  _spawnFoxes() {
    // В MagicForest пока нет лис
    return [];
  }

  _spawnScorpionBoss() {
    const tile = this.world.tileSize;
    const gate = this.world.getGateWorldPosition();

    const nearGate = this._findValidScorpionSpot(gate.x, gate.z + tile * 8, tile * 4);
    if (nearGate) {
      return new Scorpion(nearGate.x, nearGate.z, 30);
    }

    const fallback =
      this._findValidScorpionSpot(gate.x, gate.z + tile * 3, tile * 5) ||
      this._findValidScorpionSpot(this.world.getCenter().x, this.world.getCenter().z, this.world.chunkSize);
    return fallback ? new Scorpion(fallback.x, fallback.z, 30) : null;
  }

  _findValidScorpionSpot(cx, cz, spread) {
    const tries = 60;
    for (let i = 0; i < tries; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * spread;
      const x = cx + Math.cos(angle) * dist;
      const z = cz + Math.sin(angle) * dist;
      if (this.world.isInsideSanctuaryPixels(x, z, 2)) continue;
      if (!canMoveTo(this.world, x, z, 4)) continue;
      return { x, z };
    }
    return null;
  }

  _handlePlayerAttack() {
    if (!this.inputHandler.isActionActive("attack")) return;
    const now = performance.now();
    if (now - this._lastAttackTime < 250) return;
    if (!this._isHoldingSword()) return;

    const target = this._findScorpionInFront();
    if (!target) return;

    const died = target.takeDamage(3);
    this._lastAttackTime = now;
    if (died) {
      this._removeScorpion(target);
    }
  }

  _isHoldingSword() {
    return this.inventory?.getCurrentItem && this.inventory.getCurrentItem() === "sword";
  }

  _isHoldingAxe() {
    return this.inventory?.getCurrentItem && this.inventory.getCurrentItem() === "axe";
  }

  _isHoldingWood() {
    return this.inventory?.getCurrentItem && this.inventory.getCurrentItem() === "wood";
  }

  _findScorpionInFront() {
    const scorpion = this.scorpionBoss;
    if (!scorpion || scorpion.isDead) return null;
    const attackRange = 60;
    const forward = this.player.getForwardVector();
    const dx = scorpion.x - this.player.x;
    const dz = scorpion.y - this.player.y;
    const dist = Math.hypot(dx, dz);
    if (dist > attackRange) return null;
    const dirLen = dist || 1;
    const dirX = dx / dirLen;
    const dirZ = dz / dirLen;
    const dot = dirX * forward.x + dirZ * forward.y;
    if (dot < 0.4) return null; // должен примерно смотреть на цель
    return scorpion;
  }

  _removeScorpion(scorpion) {
    if (!scorpion) return;
    if (scorpion === this.scorpionBoss) {
      this.scorpionBoss = null;
      this.world.scorpionBoss = null;
    }
    if (this.sceneRenderer?.removeScorpion) {
      this.sceneRenderer.removeScorpion(scorpion);
      this.sceneRenderer.scorpions = [];
    }
  }

  _createScorpionUI() {
    this._scorpionBarRoot = document.createElement("div");
    this._scorpionBarRoot.className = "scorpion-bar";
    this._scorpionBarRoot.style.position = "absolute";
    this._scorpionBarRoot.style.transform = "translate(-50%, -50%)";
    this._scorpionBarRoot.style.pointerEvents = "none";
    this._scorpionBarRoot.style.display = "none";
    const barBg = document.createElement("div");
    barBg.style.width = "180px";
    barBg.style.height = "12px";
    barBg.style.background = "rgba(0,0,0,0.35)";
    barBg.style.borderRadius = "6px";
    barBg.style.overflow = "hidden";
    barBg.style.border = "1px solid rgba(255,255,255,0.6)";
    const barFill = document.createElement("div");
    barFill.style.height = "100%";
    barFill.style.width = "100%";
    barFill.style.background = "linear-gradient(90deg, #ff4444, #ffbb55)";
    barFill.style.transition = "width 0.12s linear";
    barBg.appendChild(barFill);
    const text = document.createElement("div");
    text.style.position = "absolute";
    text.style.top = "-18px";
    text.style.left = "50%";
    text.style.transform = "translateX(-50%)";
    text.style.color = "#fff";
    text.style.textShadow = "0 1px 3px rgba(0,0,0,0.7)";
    text.style.fontFamily = "Arial, sans-serif";
    text.style.fontSize = "14px";
    text.style.fontWeight = "600";
    text.textContent = "Boss 100%";
    this._scorpionBarFill = barFill;
    this._scorpionBarText = text;
    this._scorpionBarRoot.appendChild(barBg);
    this._scorpionBarRoot.appendChild(text);
    document.body.appendChild(this._scorpionBarRoot);
  }

  _updateScorpionUI() {
    if (!this._scorpionBarRoot) return;
    const boss = this.scorpionBoss;
    if (!boss || boss.isDead) {
      this._scorpionBarRoot.style.display = "none";
      return;
    }
    const percent = Math.max(0, Math.min(100, Math.round(boss.getHealthPercent())));
    this._scorpionBarFill.style.width = `${percent}%`;
    this._scorpionBarText.textContent = `Скорпион ${percent}%`;

    const headPos = this.sceneRenderer.getScorpionHeadPosition
      ? this.sceneRenderer.getScorpionHeadPosition(boss)
      : null;
    if (!headPos) {
      this._scorpionBarRoot.style.display = "none";
      return;
    }
    const projected = headPos.clone().project(this.camera);
    if (projected.z < -1 || projected.z > 1) {
      this._scorpionBarRoot.style.display = "none";
      return;
    }
    const halfW = this.webglRenderer.domElement.clientWidth / 2;
    const halfH = this.webglRenderer.domElement.clientHeight / 2;
    const screenX = projected.x * halfW + halfW;
    const screenY = -projected.y * halfH + halfH - 30;
    this._scorpionBarRoot.style.left = `${screenX}px`;
    this._scorpionBarRoot.style.top = `${screenY}px`;
    this._scorpionBarRoot.style.display = "block";
  }

  _setupInventory() {
    // Стартовый инвентарь: кирка, топор, меч
    const inv = new Inventory();
    inv.addItem("pickaxe", 1);
    inv.addItem("axe", 1);
    inv.addItem("sword", 1);
    inv.setCurrentItem("axe");
    return inv;
  }
  _getCameraMoveBasis() {
    // ????? ??????????? ??????, ????? ???????? ??? ? ???????? ???????????
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() === 0) {
      forward.set(0, 0, -1);
    } else {
      forward.normalize();
    }
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
    return {
      forward: { x: forward.x, y: forward.z },
      right: { x: right.x, y: right.z },
    };
  }
}
