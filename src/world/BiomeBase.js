// Базовый класс для биомов; конкретные биомы можно будет реализовать позже.
export default class BiomeBase {
  constructor(name = "base") {
    this.name = name;
  }

  getName() {
    return this.name;
  }

  // Возвращает высоту для указанной точки. По умолчанию — 0.
  getHeightAt(x, z) {
    return 0;
  }

  // Хук для инициализации объектов биома (деревья, декор и т.д.)
  generateContent() {
    return [];
  }
}
