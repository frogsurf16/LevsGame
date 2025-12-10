// Класс InputHandler слушает клавиатуру и запоминает, какие направления нажаты.
const KEY_TO_ACTION = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ' ': 'attack',
  Spacebar: 'attack',
  Space: 'attack',
  w: 'up',
  W: 'up',
  s: 'down',
  S: 'down',
  a: 'left',
  A: 'left',
  d: 'right',
  D: 'right',
};

export default class InputHandler {
  constructor() {
    this.activeActions = new Set();

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
  }

  _onKeyDown(event) {
    const action = KEY_TO_ACTION[event.key];
    if (action) {
      // Не даём странице прокручивать при управлении
      event.preventDefault();
      this.activeActions.add(action);
    }
  }

  _onKeyUp(event) {
    const action = KEY_TO_ACTION[event.key];
    if (action) {
      event.preventDefault();
      this.activeActions.delete(action);
    }
  }

  isActionActive(actionName) {
    return this.activeActions.has(actionName);
  }
}
