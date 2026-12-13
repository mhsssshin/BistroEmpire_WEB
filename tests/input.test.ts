// T05: InputManager with fake window/surface events (no DOM in Node).
import { test, eq, assert } from './harness';
import { InputManager } from '../src/core/InputManager';
import { balance } from '../src/data/balance';

class Surface extends EventTarget {
  captured: number[] = [];
  getBoundingClientRect() { return { left: 100, top: 50, width: 640, height: 360 }; } // CSS scale 0.5
  setPointerCapture(id: number) { this.captured.push(id); }
}
function setup(mobile = false) {
  const win = new EventTarget(), surface = new Surface();
  const input = new InputManager(win, surface, mobile);
  const key = (type: string, code: string, key = '') => {
    const e = Object.assign(new Event(type, { cancelable: true }), { code, key });
    win.dispatchEvent(e);
    return e.defaultPrevented;
  };
  const ptr = (target: EventTarget, type: string, o: Record<string, unknown>) =>
    target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { pointerId: 1, button: 0, pointerType: 'mouse', ...o }));
  return { win, surface, input, key, ptr };
}

test('input: event.code drives movement (AZERTY Z/Q/S/D report KeyW/KeyA/KeyS/KeyD); key labels are ignored', () => {
  const { input, key } = setup();
  key('keydown', 'KeyW', 'z');
  eq(input.intent().y, -1, 'physical W position (AZERTY Z) = up');
  key('keyup', 'KeyW', 'z');
  key('keydown', 'KeyA', 'q');
  eq(input.intent().x, -1, 'AZERTY Q = left');
  key('keyup', 'KeyA', 'q');
  key('keydown', 'KeyZ', 'w');
  eq(input.intent().x, 0); eq(input.intent().y, 0, 'KeyZ (AZERTY W label) is not bound');
});

test('input: arrows, Space and Tab are prevented; Escape is neither bound nor prevented', () => {
  const { input, key } = setup();
  for (const c of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']) eq(key('keydown', c), true, c);
  for (const c of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']) key('keyup', c);
  eq(key('keydown', 'Escape'), false, 'Escape not prevented');
  eq(input.intent().x, 0); eq(input.intent().y, 0, 'Escape moves nothing');
  eq(key('keydown', 'KeyW'), false, 'letters are not prevented');
});

test('input: diagonal keys are normalized; blur drops held keys; inactive gives no intent', () => {
  const { input, key, win } = setup();
  key('keydown', 'KeyD'); key('keydown', 'ArrowDown');
  const i = input.intent();
  assert(Math.abs(Math.hypot(i.x, i.y) - 1) < 2e-3 && i.x > 0 && i.y > 0, `diag ${i.x},${i.y}`);
  input.active = false;
  eq(input.intent().x, 0, 'inactive');
  input.active = true;
  win.dispatchEvent(new Event('blur'));
  eq(input.intent().x, 0, 'blur clears keys');
});

test('input: mouse drag moves toward the pointer relative to the press point, with a dead zone', () => {
  const { input, surface, win, ptr } = setup();
  ptr(surface, 'pointerdown', { clientX: 420, clientY: 230 }); // logical (640, 360)
  eq(input.joystick.active, true);
  eq(input.joystick.visible, false, 'no joystick on desktop for a mouse');
  ptr(win, 'pointermove', { clientX: 420 + 2, clientY: 230 }); // 4 logical px < dead zone
  eq(input.intent().x, 0, 'inside dead zone');
  ptr(win, 'pointermove', { clientX: 420 + balance.input.joystickRadius, clientY: 230 }); // 2R logical px
  eq(input.intent().x, 1, 'full speed past the radius');
  ptr(win, 'pointermove', { clientX: 420, clientY: 230 + balance.input.joystickRadius / 4 }); // R/2 down
  const half = input.intent();
  assert(half.y > 0.35 && half.y < 0.6 && half.x === 0, `half ${half.y}`);
  ptr(win, 'pointerup', {});
  eq(input.joystick.active, false); eq(input.intent().y, 0, 'released');
});

test('input: desktop has no joystick until a real touch event; mobile device type has it from the start', () => {
  const d = setup(false);
  eq(d.input.joystickEnabled, false);
  d.ptr(d.surface, 'pointerdown', { pointerType: 'mouse', clientX: 200, clientY: 200 });
  d.ptr(d.win, 'pointerup', {});
  eq(d.input.joystickEnabled, false, 'mouse does not enable it');
  d.ptr(d.surface, 'pointerdown', { pointerType: 'touch', pointerId: 7, clientX: 200, clientY: 200 });
  eq(d.input.joystickEnabled, true, 'first touch enables it');
  eq(d.input.joystick.visible, true);
  d.ptr(d.surface, 'pointerdown', { pointerType: 'touch', pointerId: 8, clientX: 400, clientY: 300 });
  eq(d.input.joystick.ox, 200, 'second finger does not move the joystick');
  d.ptr(d.win, 'pointerup', { pointerId: 7 });
  eq(d.input.joystick.visible, false);
  eq(setup(true).input.joystickEnabled, true, 'mobile');
});

test('input: keys win over a drag; right mouse button and context menu do nothing', () => {
  const { input, surface, win, key, ptr } = setup();
  ptr(surface, 'pointerdown', { button: 2, clientX: 200, clientY: 200 });
  eq(input.joystick.active, false, 'right button ignored');
  const cm = new Event('contextmenu', { cancelable: true });
  surface.dispatchEvent(cm);
  eq(cm.defaultPrevented, true, 'context menu suppressed');
  ptr(surface, 'pointerdown', { clientX: 200, clientY: 200 });
  ptr(win, 'pointermove', { clientX: 300, clientY: 200 });
  key('keydown', 'KeyA');
  eq(input.intent().x, -1, 'keys first');
});
