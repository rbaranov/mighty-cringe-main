import { expect, it, vi } from 'vitest';
import { bindGestures } from './gestures';

function setup() {
  const canvas = Object.assign(new EventTarget(), {
    setPointerCapture: vi.fn(),
    getBoundingClientRect: () => ({ left: 10, top: 20 }),
  });
  const controls = { zoom: vi.fn(), rotate: vi.fn(), toggle: vi.fn(), reset: vi.fn() };
  const controller = new AbortController();
  bindGestures(canvas as unknown as HTMLCanvasElement, controls, controller.signal);
  function send(type: string, pointerId: number, clientX: number, clientY: number) {
    canvas.dispatchEvent(
      Object.assign(new Event(type), { button: 0, pointerId, clientX, clientY }),
    );
  }
  return { controls, send, controller };
}

it('switches from orbit to pinch and back without jumping when a finger is lifted', () => {
  const { controls, send } = setup();
  send('pointerdown', 1, 100, 100);
  send('pointermove', 1, 105, 110);
  send('pointerdown', 2, 155, 110);
  send('pointermove', 2, 205, 110);
  expect(controls.zoom).toHaveBeenCalledTimes(1);
  expect(controls.zoom).toHaveBeenCalledWith(2, { x: 145, y: 90 });
  send('pointerup', 1, 105, 110);
  send('lostpointercapture', 1, 105, 110);
  send('pointermove', 2, 202, 108);
  expect(controls.rotate.mock.calls).toEqual([
    [5, 10],
    [-3, -2],
  ]);
  send('pointercancel', 2, 202, 108);
  send('pointermove', 2, 10, 10);
  expect(controls.rotate).toHaveBeenCalledTimes(2);
  expect(controls.toggle).not.toHaveBeenCalled();
});

it('accepts double taps with slight jitter but never treats a drag or a cancelled touch as a tap', () => {
  const { controls, send, controller } = setup();
  const tap = () => {
    send('pointerdown', 1, 90, 100);
    send('pointermove', 1, 91, 101);
    send('pointerup', 1, 91, 101);
  };
  tap();
  send('pointerdown', 1, 90, 100);
  send('pointermove', 1, 130, 105);
  send('pointerup', 1, 90, 100);
  tap();
  send('pointerdown', 1, 90, 100);
  send('pointercancel', 1, 90, 100);
  tap();
  expect(controls.toggle).not.toHaveBeenCalled();
  tap();
  expect(controls.toggle).toHaveBeenCalledWith({ x: 80, y: 80 });
  controller.abort();
  tap();
  tap();
  expect(controls.toggle).toHaveBeenCalledTimes(1);
});
