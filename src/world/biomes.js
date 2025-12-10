// Базовый класс биома: хранит все характеристики (растительность, цвет земли и т.д.)
export class BaseBiome {
  constructor({ name, vegetationType, groundColor, treeCountRange, description }) {
    this.name = name;
    this.vegetationType = vegetationType; // trees | bamboo | cactus
    this.groundColor = groundColor;
    this.treeCountRange = treeCountRange; // { min, max }
    this.description = description || "";
  }

  // Сколько "растений" ставить в чанке для этого биома
  getTreeCount(rand) {
    const min = this.treeCountRange?.min ?? 0;
    const max = this.treeCountRange?.max ?? min;
    return Math.floor(min + rand() * (max - min));
  }
}

export class ForestBiome extends BaseBiome {
  constructor() {
    super({
      name: "forest",
      vegetationType: "trees",
      groundColor: 0x4f7f4f,
      treeCountRange: { min: 60, max: 80 },
      description: "Лес с ёлками",
    });
  }
}

export class BambooBiome extends BaseBiome {
  constructor() {
    super({
      name: "bamboo_forest",
      vegetationType: "bamboo",
      groundColor: 0x7fbf5f,
      treeCountRange: { min: 70, max: 90 },
      description: "Бамбуковый лес",
    });
  }
}

export class DesertBiome extends BaseBiome {
  constructor() {
    super({
      name: "desert",
      vegetationType: "cactus",
      groundColor: 0xe0c27a,
      treeCountRange: { min: 20, max: 35 },
      description: "Пустыня с песком и кактусами",
    });
  }
}

// Готовые экземпляры биомов
export const BIOMES = {
  forest: new ForestBiome(),
  bamboo_forest: new BambooBiome(),
  desert: new DesertBiome(),
};

export function getBiomeByName(name) {
  return BIOMES[name] || BIOMES.forest;
}
