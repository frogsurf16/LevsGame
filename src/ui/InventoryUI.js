// Простой UI инвентаря: показывает предметы и позволяет выбрать активный.
export default class InventoryUI {
  constructor(inventory) {
    this.inventory = inventory;
    this.root = null;
    this.listEl = null;
    this._buildUI();
    this.render();
  }

  _buildUI() {
    const root = document.createElement("div");
    root.className = "inventory-ui";

    const title = document.createElement("div");
    title.className = "inventory-title";
    title.textContent = "Инвентарь";
    root.appendChild(title);

    this.listEl = document.createElement("div");
    this.listEl.className = "inventory-items";
    root.appendChild(this.listEl);

    document.body.appendChild(root);
    this.root = root;
  }

  render() {
    this.listEl.innerHTML = "";
    this.inventory.getItems().forEach((amount, type) => {
      const btn = document.createElement("button");
      btn.className = "inventory-item";
      if (this.inventory.getCurrentItem() === type) {
        btn.classList.add("active");
      }
      btn.textContent = `${this._label(type)} (${amount})`;
      btn.addEventListener("click", () => {
        this.inventory.setCurrentItem(type);
        this.render();
      });
      this.listEl.appendChild(btn);
    });
  }

  _label(type) {
    switch (type) {
      case "axe":
        return "Топор";
      case "pickaxe":
        return "Кирка";
      case "sword":
        return "Меч";
      case "wood":
        return "Древесина";
      default:
        return type;
    }
  }
}
