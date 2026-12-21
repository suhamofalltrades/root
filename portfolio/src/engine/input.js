const motionKeys = {
  KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'brake', KeyX: 'descend', ShiftLeft: 'run', ShiftRight: 'run',
};
const shortcuts = { KeyV: 'garage', KeyT: 'appearance', KeyF: 'walk', KeyQ: 'quality', KeyB: 'journal', KeyE: 'inspect', KeyR: 'reset', KeyM: 'map', KeyG: 'activities' };

export class InputController {
  constructor(callbacks) {
    this.keys = new Set();
    this.stick = { throttle: 0, steer: 0 };
    this.paused = false;
    this.run = false;
    this.brake = false;
    this.descend = false;
    window.addEventListener('keydown', event => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.defaultPrevented) return;
      if (event.key === 'Escape') return callbacks.escape();
      if (this.paused || event.target.closest?.('input,textarea,select,[contenteditable]')) return;
      if (event.code === 'Space' && event.target.closest?.('button,a,summary')) return;
      if (motionKeys[event.code]) {
        event.preventDefault();
        this.keys.add(event.code);
      } else if (!event.repeat && shortcuts[event.code]) {
        event.preventDefault();
        callbacks[shortcuts[event.code]]();
      }
    });
    window.addEventListener('keyup', event => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.clear());
    this.bindTouch();
  }

  clear() {
    this.keys.clear();
    this.resetStick?.();
    this.run = this.brake = this.descend = false;
  }

  getState() {
    const active = new Set([...this.keys].map(key => motionKeys[key]));
    return {
      throttle: this.stick.throttle || Number(active.has('forward')) - Number(active.has('back')),
      steer: this.stick.steer || Number(active.has('right')) - Number(active.has('left')),
      brake: this.brake || active.has('brake'),
      boost: this.run || active.has('run'),
      descend: this.descend || active.has('descend'),
    };
  }

  bindTouch() {
    const base = document.querySelector('#touch-joystick');
    const knob = document.querySelector('#touch-knob');
    let pointer = null;
    const update = event => {
      const box = base.getBoundingClientRect();
      const dx = event.clientX - box.left - box.width / 2;
      const dy = event.clientY - box.top - box.height / 2;
      const radius = (box.width - knob.offsetWidth) / 2;
      const scale = Math.max(radius, Math.hypot(dx, dy), 1);
      this.stick = { throttle: -dy / scale, steer: dx / scale };
      knob.style.transform = `translate(${dx / scale * radius}px, ${dy / scale * radius}px)`;
    };
    this.resetStick = () => {
      pointer = null;
      this.stick = { throttle: 0, steer: 0 };
      knob.style.transform = '';
    };
    base.addEventListener('pointerdown', event => {
      if (this.paused || pointer !== null) return;
      pointer = event.pointerId;
      base.setPointerCapture(pointer);
      update(event);
    });
    base.addEventListener('pointermove', event => {
      if (event.pointerId === pointer) update(event);
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      base.addEventListener(name, event => {
        if (event.pointerId === pointer) this.resetStick();
      });
    }
    const action = document.querySelector('#touch-action');
    action.addEventListener('pointerdown', event => {
      action.setPointerCapture(event.pointerId);
      if (action.dataset.mode !== 'drive') this.run = true;
      else this.brake = true;
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      action.addEventListener(name, () => { this.run = this.brake = false; });
    }
    const descend = document.querySelector('#touch-descend');
    descend.addEventListener('pointerdown', event => {
      descend.setPointerCapture(event.pointerId);
      this.descend = true;
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      descend.addEventListener(name, () => { this.descend = false; });
    }
  }
}
