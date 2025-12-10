// Простой UI для отображения жизней игрока
export default class HealthUI {
  constructor() {
    this.el = document.createElement("div");
    this.el.style.position = "fixed";
    this.el.style.top = "10px";
    this.el.style.left = "10px";
    this.el.style.padding = "6px 10px";
    this.el.style.background = "rgba(0,0,0,0.4)";
    this.el.style.color = "#fff";
    this.el.style.fontFamily = "Arial, sans-serif";
    this.el.style.fontSize = "16px";
    this.el.style.borderRadius = "6px";
    this.el.style.zIndex = "9999";
    this.setHealth(10);
    // показываем количество жизней игрока на экране
    document.body.appendChild(this.el);
  }

  setHealth(value) {
    this.el.textContent = `Жизни: ${value}`;
  }
}
