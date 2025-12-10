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

    // Рендерер сценических объектов (мир, забор, игрок, лисы, деревья)
    this.sceneRenderer = new Renderer(
      this.world,
      this.player,
      this.foxes,
      this.pandas,
      this.scorpionBoss ? [this.scorpionBoss] : [],
      this.scene
    );
    this.playerHeight = this.sceneRenderer.getPlayerHeight();
    this.dayNightManager = new DayNightManager(this.scene, this.webglRenderer);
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

    // запоминаем тайл игрока, чтобы отслеживать выход через ворота
    this.previousPlayerTile = this.world.tileFromPixels(this.player.x, this.player.y);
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

    this._checkSanctuaryExit(prevTile, currentTile);
    this.previousPlayerTile = currentTile;
  }

  render(deltaTime) {
    if (this.dayNightManager) {
      this.dayNightManager.update(deltaTime, this.webglRenderer);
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
    // фон сцены — голубое небо
    this.webglRenderer.setClearColor(0x87ceeb, 1);
    this.scene.background = new THREE.Color(0x87ceeb);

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
      if (event.button !== 2) return; // реагируем только на правую кнопку
      event.preventDefault();
      this._onRightClick(event);
    });
  }

  _onRightClick(event) {
    // строим луч из камеры через точку клика и ищем деревья
    const rect = this.webglRenderer.domElement.getBoundingClientRect();
    this.mouseNDC.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouseNDC.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.mouseNDC, this.camera);
    const treeMeshes = this.sceneRenderer.getTreeObjects();
    const intersects = this.raycaster.intersectObjects(treeMeshes, false);

    if (!intersects.length) return;

    // берём первое попадание по стоящему дереву
    const hit = intersects.find(
      (i) => i.object.userData?.type === "tree" && i.object.userData.state === "tree"
    );
    if (!hit) return;

    const id = hit.object.userData.id;
    this.world.setTreeState(id, "log");
    this.sceneRenderer.updateTreeState(id, "log");
    console.log("tree fell to log", id);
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
