import BiomeBase from "./BiomeBase.js";

// Биом MagicForest: розовая трава, пока без объектов и животных.
export default class MagicForest extends BiomeBase {
  constructor() {
    super("MagicForest");
    this.size = 2400; // игрок проходит биом примерно за 20 секунд при скорости ~120
    this.treeCount = 120;
  }

  getGroundColor() {
    return 0x2a1b2f; // тёмный грунт
  }

  getGrassPatchColor() {
    return 0xff77cc; // розовые пучки травы
  }

  getSize() {
    return this.size;
  }

  generateContent() {
    // генерация случайных деревьев: тёмный ствол, фиолетовая крона, не слишком густо
    const trees = [];
    const half = this.size / 2;
    for (let i = 0; i < this.treeCount; i += 1) {
      const x = (Math.random() - 0.5) * this.size;
      const z = (Math.random() - 0.5) * this.size;
      trees.push({
        x,
        z,
        trunkHeight: 8 + Math.random() * 12,
        trunkRadius: 0.8 + Math.random() * 0.6,
        canopyRadius: 3 + Math.random() * 4,
        canopyHeight: 5 + Math.random() * 6,
      });
    }
    return trees;
  }
}
