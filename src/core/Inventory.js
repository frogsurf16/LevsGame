// Класс Inventory хранит предметы игрока и выбранный активный предмет.
export default class Inventory {
  constructor() {
    this.items = new Map(); // ключ — тип предмета, значение — количество
    this.currentItemType = null; // выбранный предмет
  }

  addItem(type, amount = 1) {
    const existing = this.items.get(type) || 0;
    this.items.set(type, existing + amount);
    if (!this.currentItemType) {
      this.currentItemType = type; // первый предмет сразу выбираем
    }
  }

  hasItem(type) {
    return (this.items.get(type) || 0) > 0;
  }

  consumeItem(type, amount = 1) {
    const existing = this.items.get(type) || 0;
    if (existing < amount) return false;
    const remaining = existing - amount;
    if (remaining > 0) {
      this.items.set(type, remaining);
      return true;
    }
    this.items.delete(type);
    if (this.currentItemType === type) {
      const next = this.items.keys().next();
      this.currentItemType = next.done ? null : next.value;
    }
    return true;
  }

  setCurrentItem(type) {
    if (this.hasItem(type)) {
      this.currentItemType = type;
    }
  }

  getCurrentItem() {
    return this.currentItemType;
  }

  getItems() {
    return this.items;
  }
}
