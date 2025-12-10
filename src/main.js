import Game from "./core/Game.js";

// Точка входа: создаём игру и запускаем цикл
window.addEventListener("DOMContentLoaded", () => {
  const container = document.getElementById("app");
  const game = new Game(container);
  game.start();
});
