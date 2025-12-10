import * as THREE from "three";

// timeOfDay от 0 до 1 — фаза суток
// полный цикл 40 секунд (20 сек день + 20 сек ночь)
export default class DayNightManager {
  constructor(scene, renderer = null) {
    this.scene = scene;
    this.renderer = renderer;
    this.timeOfDay = 0.05; // при старте игры ставим время суток на утро
    this.DAY_DURATION_SECONDS = 20; // 20 секунд
    this.NIGHT_DURATION_SECONDS = 20; // 20 секунд
    this.totalCycleSeconds = this.DAY_DURATION_SECONDS + this.NIGHT_DURATION_SECONDS; // 40 секунд
    this.dayPortion = this.DAY_DURATION_SECONDS / this.totalCycleSeconds; // часть суток, когда солнце над горизонтом

    this.sunPivot = new THREE.Object3D();
    this.sunLight = new THREE.DirectionalLight(0xffffff, 1);
    this.sunLight.castShadow = false;
    this.sunPivot.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // солнце: источник света + шарик на небе
    const sunGeo = new THREE.SphereGeometry(16, 24, 24);
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xffa733, transparent: true });
    this.horizonPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); // горизонт y=0
    sunMat.clippingPlanes = [this.horizonPlane];
    this.sunMesh = new THREE.Mesh(sunGeo, sunMat);
    this.sunPivot.add(this.sunMesh);

    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.5);

    this.scene.add(this.sunPivot);
    this.scene.add(this.ambientLight);
    this._applyLighting(0);
  }

  update(deltaSeconds, renderer) {
    this.renderer = renderer || this.renderer;
    this.timeOfDay += (deltaSeconds || 0) / this.totalCycleSeconds;
    if (this.timeOfDay >= 1) this.timeOfDay -= 1;
    this._applyLighting(deltaSeconds || 0);
  }

  _applyLighting() {
    const t = this.timeOfDay;
    const isDay = t < this.dayPortion;
    const dayT = isDay ? t / this.dayPortion : 0; // 0..1 внутри дневной фазы
    const sunRadius = 800;
    let sunX = 0;
    let sunY = -sunRadius;
    let sunZ = 0;

    if (isDay) {
      // плавно поднимаем солнце из горизонта утром и опускаем вечером
      // утро = первые 30% дня, закат = последние 20% дня
      const angle = dayT * Math.PI - Math.PI / 2; // -90 в начале дня, +90 в конце дня
      sunY = Math.sin(angle) * sunRadius;
      sunX = Math.cos(angle) * sunRadius * 0.7;
      sunZ = Math.cos(angle) * sunRadius * 0.3;
    }

    this.sunLight.position.set(sunX, sunY, sunZ);
    this.sunLight.target.position.set(0, 0, 0);
    this.sunLight.target.updateMatrixWorld();

    const sunFactor = isDay ? Math.max(0, Math.sin(dayT * Math.PI)) : 0;
    // позиция солнца; часть ниже y=0 будет скрыта клиппингом
    this.sunMesh.position.set(sunX, sunY, sunZ);
    this.sunMesh.visible = isDay;

    this.sunLight.intensity = 1.0 * sunFactor;

    // ambient: днём ярче, ночью темнее
    const ambientIntensity = 0.05 + sunFactor * 0.55;
    this.ambientLight.intensity = ambientIntensity;
    const ambientColor = new THREE.Color().setHSL(0.6, 0.2, 0.35 + sunFactor * 0.2);
    this.ambientLight.color.copy(ambientColor);

    // плавно меняем цвет неба и освещение в зависимости от времени суток
    const skyColor = this._lerpSkyColor(t, sunFactor);
    if (this.renderer) {
      this.renderer.localClippingEnabled = true;
      this.renderer.setClearColor(skyColor, 1);
    }
  }

  _lerpSkyColor(t, sunFactor) {
    // простая палитра: ночь -> рассвет -> день -> закат
    const night = new THREE.Color(0x070b18); // очень темное небо ночью
    const dawn = new THREE.Color(0x5c6aa8); // светлеет
    const day = new THREE.Color(0x87ceeb); // светло-синее небо
    const dusk = new THREE.Color(0xe4a3ff); // светло розово-фиолетовое на закате

    if (t < this.dayPortion) {
      const dayT = t / this.dayPortion; // 0..1 в дневной фазе
      if (dayT < 0.3) {
        const k = dayT / 0.3; // утро
        return night.clone().lerp(dawn, k);
      }
      if (dayT < 0.8) {
        const k = (dayT - 0.3) / 0.5; // день
        return dawn.clone().lerp(day, k);
      }
      const k = (dayT - 0.8) / 0.2; // закат
      return day.clone().lerp(dusk, k);
    }
    // ночь
    const nightK = Math.min(1, (t - this.dayPortion) / (1 - this.dayPortion));
    return dusk.clone().lerp(night, nightK);
  }
}
