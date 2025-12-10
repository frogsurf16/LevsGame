import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";

// менеджер, который загружает модели животных и создаёт их экземпляры
export default class AnimalModelManager {
  constructor(loader = null) {
    this.loader = loader || new GLTFLoader();
    this.templates = {
      fox: null,
      panda: null,
    };
    this._warned = { fox: false, panda: false };
  }

  async loadAll() {
    await Promise.all([this._loadFox(), this._loadPanda()]);
  }

  async _loadFox() {
    const gltf = await this._loadModel("/models/fox.glb", "fox");
    if (!gltf) return;
    this.templates.fox = this._prepareTemplate(gltf);
  }

  async _loadPanda() {
    const gltf = await this._loadModel("/models/panda.glb", "panda");
    if (!gltf) return;
    this.templates.panda = this._prepareTemplate(gltf);
  }

  async _loadModel(path, label) {
    return new Promise((resolve) => {
      this.loader.load(
        path,
        (gltf) => resolve(gltf),
        undefined,
        (err) => {
          this._warnOnce(label, `TODO: добавить модель ${label} в ${path}`);
          resolve(null);
        }
      );
    });
  }

  _prepareTemplate(gltf) {
    const scene = gltf.scene;
    const animations = gltf.animations || [];
    this._applyShadow(scene);
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    return { scene, animations, size, box };
  }

  _applyShadow(object) {
    object.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  }

  createFoxInstance(desiredHeight) {
    if (this.templates.fox) {
      return this._createInstance(this.templates.fox, desiredHeight);
    }
    // fallback, если нет glTF модели
    const fallback = this._createFallbackFox(desiredHeight);
    this._warnOnce("fox", "TODO: добавить public/models/fox.glb для реалистичной лисы (используется временный макет)");
    return fallback;
  }

  createPandaInstance(desiredHeight) {
    if (this.templates.panda) {
      return this._createInstance(this.templates.panda, desiredHeight);
    }
    // fallback, если нет glTF модели
    const fallback = this._createFallbackPanda(desiredHeight);
    this._warnOnce("panda", "TODO: добавить public/models/panda.glb для реалистичной панды (используется временный макет)");
    return fallback;
  }

  _createInstance(template, desiredHeight) {
    const instance = SkeletonUtils.clone(template.scene);
    const originalHeight = Math.max(0.001, template.size?.y || 1);
    const scale = desiredHeight ? desiredHeight / originalHeight : 1;
    instance.scale.setScalar(scale);
    this._applyShadow(instance);

    const { height, bottomOffset } = this._measureModelDimensions(instance);
    const mixer = template.animations?.length ? new THREE.AnimationMixer(instance) : null;
    const actions = mixer ? this._buildActions(mixer, template.animations) : null;
    if (actions?.idle) {
      actions.idle.reset().play();
    } else if (actions?.walk) {
      actions.walk.reset().play();
    }
    return { object: instance, mixer, actions, height, bottomOffset };
  }

  _measureModelDimensions(object3d) {
    const box = new THREE.Box3().setFromObject(object3d);
    const size = box.getSize(new THREE.Vector3());
    return { height: size.y, bottomOffset: -box.min.y };
  }

  _buildActions(mixer, animations) {
    const findClip = (nameMatch) =>
      animations.find((clip) => clip.name && clip.name.toLowerCase().includes(nameMatch));
    const idleClip = findClip("idle") || animations[0];
    const walkClip = findClip("walk") || animations.find((clip) => clip.name?.toLowerCase().includes("run"));
    return {
      idle: idleClip ? mixer.clipAction(idleClip) : null,
      walk: walkClip ? mixer.clipAction(walkClip) : null,
    };
  }

  _scaleFallback(object, desiredHeight) {
    if (!desiredHeight) return { height: this._measureModelDimensions(object).height, bottomOffset: 0 };
    const { height } = this._measureModelDimensions(object);
    const scale = height > 0 ? desiredHeight / height : 1;
    object.scale.setScalar(scale);
    const dims = this._measureModelDimensions(object);
    return { scale, ...dims };
  }

  _createFallbackFox(desiredHeight) {
    // упрощенный макет лисы
    const fox = new THREE.Group();
    const legHeight = 1.6;
    const legRadius = 0.55;
    const legGeo = new THREE.CylinderGeometry(legRadius, legRadius * 0.9, legHeight, 8);
    const legPositions = [
      [-1.4, legHeight / 2, -2.6],
      [1.4, legHeight / 2, -2.6],
      [-1.4, legHeight / 2, 2.6],
      [1.4, legHeight / 2, 2.6],
    ];
    legPositions.forEach(([x, y, z]) => {
      const leg = new THREE.Mesh(legGeo, new THREE.MeshLambertMaterial({ color: 0x2b2b2b }));
      leg.position.set(x, y, z);
      fox.add(leg);
    });

    const bodyHeight = 3.2;
    const bodyDepth = 8.5;
    const bodyWidth = 3.4;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(bodyWidth, bodyHeight, bodyDepth),
      new THREE.MeshLambertMaterial({ color: 0xffa64d })
    );
    body.position.set(0, legHeight + bodyHeight / 2, 0);
    fox.add(body);

    const headWidth = 2.8;
    const headHeight = 2.4;
    const headDepth = 2.6;
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(headWidth, headHeight, headDepth),
      new THREE.MeshLambertMaterial({ color: 0xffa64d })
    );
    head.position.set(0, legHeight + bodyHeight + headHeight / 2 - 0.1, bodyDepth / 2 + headDepth / 2 - 0.4);
    fox.add(head);

    const muzzleDepth = 1.6;
    const muzzle = new THREE.Mesh(
      new THREE.BoxGeometry(headWidth * 0.55, headHeight * 0.55, muzzleDepth),
      new THREE.MeshLambertMaterial({ color: 0xf5f2e9 })
    );
    muzzle.position.set(
      0,
      head.position.y - headHeight * 0.15,
      head.position.z + headDepth / 2 + muzzleDepth / 2 - 0.05
    );
    fox.add(muzzle);

    const earWidth = 0.9;
    const earHeight = 1.0;
    const earDepth = 0.5;
    const earOffsetY = headHeight / 2 + earHeight / 2;
    const earOffsetZ = headDepth / 2 - 0.3;
    const leftEar = new THREE.Mesh(
      new THREE.BoxGeometry(earWidth, earHeight, earDepth),
      new THREE.MeshLambertMaterial({ color: 0x2b2b2b })
    );
    leftEar.position.set(-headWidth * 0.35, head.position.y + earOffsetY, head.position.z - earOffsetZ);
    const rightEar = leftEar.clone();
    rightEar.position.set(headWidth * 0.35, head.position.y + earOffsetY, head.position.z - earOffsetZ);
    fox.add(leftEar, rightEar);

    const tailLength = 3.5;
    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 1.0, tailLength),
      new THREE.MeshLambertMaterial({ color: 0xffa64d })
    );
    tail.position.set(0, legHeight + 0.9, -bodyDepth / 2 - tailLength / 2 + 0.4);
    tail.rotation.x = -Math.PI / 9;
    fox.add(tail);

    const tailTipLength = 1.2;
    const tailTip = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 0.9, tailTipLength),
      new THREE.MeshLambertMaterial({ color: 0xf5f2e9 })
    );
    tailTip.position.set(
      tail.position.x,
      tail.position.y + 0.1,
      tail.position.z - tailLength / 2 - tailTipLength / 2 + 0.05
    );
    tailTip.rotation.x = tail.rotation.x;
    fox.add(tailTip);

    const dims = this._scaleFallback(fox, desiredHeight);
    return { object: fox, mixer: null, actions: null, height: dims.height, bottomOffset: dims.bottomOffset };
  }

  _createFallbackPanda(desiredHeight) {
    // упрощенный макет панды
    const panda = new THREE.Group();
    const legHeight = 2.2;
    const legRadius = 0.9;
    const legGeo = new THREE.CylinderGeometry(legRadius * 0.95, legRadius, legHeight, 10);
    const legPositions = [
      [-1.9, legHeight / 2, -2.2],
      [1.9, legHeight / 2, -2.2],
      [-1.9, legHeight / 2, 2.2],
      [1.9, legHeight / 2, 2.2],
    ];
    legPositions.forEach(([x, y, z]) => {
      const leg = new THREE.Mesh(legGeo, new THREE.MeshLambertMaterial({ color: 0x2c2c2c }));
      leg.position.set(x, y, z);
      panda.add(leg);
    });

    const bodyWidth = 6.2;
    const bodyHeight = 8.0;
    const bodyDepth = 5.2;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(bodyWidth, bodyHeight, bodyDepth),
      new THREE.MeshLambertMaterial({ color: 0xf5f5f5 })
    );
    body.position.set(0, legHeight + bodyHeight / 2, 0);
    panda.add(body);

    const torsoBand = new THREE.Mesh(
      new THREE.BoxGeometry(bodyWidth * 1.02, bodyHeight * 0.38, bodyDepth * 1.05),
      new THREE.MeshLambertMaterial({ color: 0x2c2c2c })
    );
    torsoBand.position.set(0, legHeight + bodyHeight * 0.55, 0);
    panda.add(torsoBand);

    const headRadius = 2.6;
    const head = new THREE.Mesh(new THREE.SphereGeometry(headRadius, 18, 14), new THREE.MeshLambertMaterial({ color: 0xf5f5f5 }));
    head.position.set(0, legHeight + bodyHeight + headRadius - 0.3, bodyDepth * 0.35);
    panda.add(head);

    const earGeo = new THREE.CylinderGeometry(0.85, 0.85, 0.6, 10);
    const earZ = head.position.z - 0.4;
    const leftEar = new THREE.Mesh(earGeo, new THREE.MeshLambertMaterial({ color: 0x2c2c2c }));
    leftEar.position.set(-headRadius * 0.6, head.position.y + headRadius + 0.1, earZ);
    const rightEar = leftEar.clone();
    rightEar.position.set(headRadius * 0.6, head.position.y + headRadius + 0.1, earZ);
    panda.add(leftEar, rightEar);

    const patchGeo = new THREE.BoxGeometry(0.9, 1.1, 0.35);
    const leftPatch = new THREE.Mesh(patchGeo, new THREE.MeshLambertMaterial({ color: 0x2c2c2c }));
    leftPatch.position.set(-headRadius * 0.5, head.position.y + 0.4, head.position.z + headRadius - 0.5);
    const rightPatch = leftPatch.clone();
    rightPatch.position.set(headRadius * 0.5, head.position.y + 0.4, head.position.z + headRadius - 0.5);
    panda.add(leftPatch, rightPatch);

    const snout = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 1.0), new THREE.MeshLambertMaterial({ color: 0xf5f5f5 }));
    snout.position.set(0, head.position.y - 0.2, head.position.z + headRadius + 0.2);
    panda.add(snout);

    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.35), new THREE.MeshLambertMaterial({ color: 0x2c2c2c }));
    nose.position.set(0, snout.position.y + 0.35, snout.position.z + 0.65);
    panda.add(nose);

    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), new THREE.MeshLambertMaterial({ color: 0x2c2c2c }));
    tail.position.set(0, legHeight + bodyHeight * 0.4, -bodyDepth / 2 - 0.6);
    panda.add(tail);

    const dims = this._scaleFallback(panda, desiredHeight);
    return { object: panda, mixer: null, actions: null, height: dims.height, bottomOffset: dims.bottomOffset };
  }

  _warnOnce(key, message) {
    if (this._warned[key]) return;
    this._warned[key] = true;
    console.warn(message);
  }
}
