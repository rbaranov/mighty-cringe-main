import type { ScreenPoint } from './orbit';

type Controls = {
  rotate(dx: number, dy: number): void;
  zoom(factor: number, at?: ScreenPoint): void;
  toggle(at?: ScreenPoint): void;
  reset(): void;
};

const distance = (a: ScreenPoint, b: ScreenPoint) => Math.hypot(a.x - b.x, a.y - b.y);

export function bindGestures(canvas: HTMLCanvasElement, controls: Controls, signal: AbortSignal) {
  const pointers = new Map<number, ScreenPoint>();
  let start: ScreenPoint | undefined;
  let lastTap: ScreenPoint | undefined;
  let pressedAt = 0,
    tappedAt = 0;

  function local(e: MouseEvent) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || pointers.size >= 2) return;
    canvas.setPointerCapture(e.pointerId);
    const position = local(e);
    pointers.set(e.pointerId, position);
    pressedAt = e.timeStamp;
    start = pointers.size === 1 ? position : undefined;
    if (!start) lastTap = undefined;
  }
  function move(e: PointerEvent) {
    const previous = pointers.get(e.pointerId);
    if (!previous) return;
    const next = local(e);
    if (pointers.size === 2) {
      const [a, b] = pointers.values();
      const other = previous === a ? b : a;
      const before = distance(previous, other),
        after = distance(next, other);
      if (before > 8 && after > 8)
        controls.zoom(after / before, { x: (next.x + other.x) / 2, y: (next.y + other.y) / 2 });
    } else {
      if (start && distance(start, next) < 4) return;
      start = lastTap = undefined;
      controls.rotate(next.x - previous.x, next.y - previous.y);
    }
    pointers.set(e.pointerId, next);
  }
  function end(e: PointerEvent) {
    if (!pointers.delete(e.pointerId)) return;
    if (
      start &&
      e.type === 'pointerup' &&
      e.timeStamp - pressedAt < 320 &&
      distance(start, local(e)) < 10
    ) {
      if (lastTap && e.timeStamp - tappedAt < 340 && distance(start, lastTap) < 32) {
        controls.toggle(start);
        lastTap = undefined;
      } else {
        lastTap = start;
        tappedAt = e.timeStamp;
      }
    } else lastTap = undefined;
    start = undefined;
  }
  function wheel(e: WheelEvent) {
    e.preventDefault();
    const delta = e.deltaY * (e.deltaMode === 0 ? 1 : 16);
    controls.zoom(
      Math.exp(-Math.max(-0.6, Math.min(0.6, delta * (e.ctrlKey ? 0.01 : 0.003)))),
      local(e),
    );
  }
  function key(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => controls.rotate(-16, 0),
      ArrowRight: () => controls.rotate(16, 0),
      ArrowUp: () => controls.rotate(0, -16),
      ArrowDown: () => controls.rotate(0, 16),
      '+': () => controls.zoom(1.25),
      '=': () => controls.zoom(1.25),
      '-': () => controls.zoom(0.8),
      Enter: () => controls.toggle(),
      Home: controls.reset,
      '0': controls.reset,
    };
    if (Object.hasOwn(actions, e.key)) {
      e.preventDefault();
      actions[e.key]();
    }
  }
  canvas.addEventListener('pointerdown', down, { signal });
  canvas.addEventListener('pointermove', move, { signal });
  canvas.addEventListener('pointerup', end, { signal });
  canvas.addEventListener('pointercancel', end, { signal });
  canvas.addEventListener('lostpointercapture', end, { signal });
  canvas.addEventListener('wheel', wheel, { signal, passive: false });
  canvas.addEventListener('keydown', key, { signal });
}
