// Простые тесты логики мира: размеры, заповедник, забор и ворота.
import World, { TILE_TYPES } from "../src/world/World.js";

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function testWorldSize() {
  const world = new World(50, 50);
  assert(world.width === 50 && world.height === 50, "Мир создаётся нужного размера");
}

function testSanctuaryCentered() {
  const world = new World(50, 50, 16, 20, 20);
  const expectedX = Math.floor((50 - 20) / 2);
  const expectedY = Math.floor((50 - 20) / 2);
  assert(world.sanctuaryBounds.x === expectedX, "Заповедник по центру по X");
  assert(world.sanctuaryBounds.y === expectedY, "Заповедник по центру по Y");
  assert(world.sanctuaryBounds.width === 20, "Ширина заповедника верная");
  assert(world.sanctuaryBounds.height === 20, "Высота заповедника верная");
}

function testGatePosition() {
  const world = new World(50, 50, 16, 20, 20);
  const gateX = world.sanctuaryBounds.x + Math.floor(world.sanctuaryBounds.width / 2);
  const gateY = world.sanctuaryBounds.y + world.sanctuaryBounds.height - 1;
  assert(world.gateTile.x === gateX && world.gateTile.y === gateY, "Ворота стоят в центре нижней стороны");
  const gateTile = world.getTile(gateX, gateY);
  assert(gateTile.type === TILE_TYPES.GATE, "Тайл ворот имеет тип GATE");
}

function testNoFenceInsideSanctuary() {
  const world = new World(50, 50, 16, 20, 20);
  const { x, y, width, height } = world.sanctuaryBounds;
  for (let ty = y + 1; ty < y + height - 1; ty += 1) {
    for (let tx = x + 1; tx < x + width - 1; tx += 1) {
      const tile = world.getTile(tx, ty);
      assert(tile.type !== TILE_TYPES.FENCE, "Внутри заповедника нет забора");
    }
  }
}

function testFenceOnPerimeterWithGate() {
  const world = new World(50, 50, 16, 20, 20);
  const { x, y, width, height } = world.sanctuaryBounds;
  const endX = x + width - 1;
  const endY = y + height - 1;
  const gate = world.gateTile;

  for (let tx = x; tx <= endX; tx += 1) {
    const top = world.getTile(tx, y);
    assert(top.type === TILE_TYPES.FENCE || top.type === TILE_TYPES.GATE, "Сверху забор или ворота");
    if (tx === gate.x && y === gate.y) {
      assert(top.type === TILE_TYPES.GATE, "Ворота на верхней стороне если там стоят");
    } else {
      assert(top.type === TILE_TYPES.FENCE, "Верхняя сторона забора есть");
    }

    const bottom = world.getTile(tx, endY);
    if (tx === gate.x && endY === gate.y) {
      assert(bottom.type === TILE_TYPES.GATE, "На нижней стороне есть ворота");
    } else {
      assert(bottom.type === TILE_TYPES.FENCE, "Нижняя сторона забора есть");
    }
  }

  for (let ty = y; ty <= endY; ty += 1) {
    const left = world.getTile(x, ty);
    const right = world.getTile(endX, ty);
    if (x === gate.x && ty === gate.y) {
      assert(left.type === TILE_TYPES.GATE, "Ворота могут быть на левой стороне");
    } else {
      assert(left.type === TILE_TYPES.FENCE, "Левая сторона забора есть");
    }

    if (endX === gate.x && ty === gate.y) {
      assert(right.type === TILE_TYPES.GATE, "Ворота могут быть на правой стороне");
    } else {
      assert(right.type === TILE_TYPES.FENCE, "Правая сторона забора есть");
    }
  }
}

function testPassability() {
  const world = new World(50, 50, 16, 20, 20);
  const { x, y } = world.sanctuaryBounds;
  const fenceTile = world.getTile(x, y);
  assert(fenceTile.type === TILE_TYPES.FENCE, "Это точно забор");
  assert(fenceTile.passable === false, "Забор непроходимый");
  assert(world.isTilePassable(x, y) === false, "Метод isTilePassable тоже возвращает false");

  const gate = world.gateTile;
  const gateTile = world.getTile(gate.x, gate.y);
  assert(gateTile.type === TILE_TYPES.GATE, "Это точно ворота");
  assert(gateTile.passable === true, "Через ворота можно пройти");
  assert(world.isTilePassable(gate.x, gate.y) === true, "Метод isTilePassable даёт true для ворот");
}

export function runTests() {
  try {
    testWorldSize();
    testSanctuaryCentered();
    testGatePosition();
    testNoFenceInsideSanctuary();
    testFenceOnPerimeterWithGate();
    testPassability();
    console.log("✅ Tests passed");
  } catch (error) {
    console.error("❌ Test failed:", error.message);
  }
}
