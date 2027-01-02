import * as T from 'three';
import { loadAtlas, makeRig, V } from './rig';
import { cycleSeconds, pose, type Prop } from './pose';
import { guide } from './guide';
import { makeOrbit } from './orbit';
import { bindGestures } from './gestures';
import type { Exercise } from '@mighty-cringe/contracts';

export async function scene(canvas: HTMLCanvasElement, exercise: Exercise, signal: AbortSignal) {
  const source = await loadAtlas();
  if (signal.aborted) return;
  const g = guide(exercise),
    n = g?.n ?? 0;
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'low-power',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new T.Scene();
  const sky = new T.HemisphereLight(0xffffff, 0xd3e1ff, 1.24);
  const key = new T.DirectionalLight(0xfff7eb, 2.24);
  key.position.set(-3, 4, 3);
  const rim = new T.DirectionalLight(0xcceaff, 2.63);
  rim.position.set(2, 2, -3);
  scene.add(sky, key, rim);
  let rig = makeRig(source, exercise, n, false);
  scene.add(rig.model);
  const removeRig = () => {
    scene.remove(rig.model);
    rig.dispose();
  };
  const metal = new T.MeshStandardMaterial({ color: 0x93a5b3, roughness: 0.3, metalness: 0.45 });
  const rubber = new T.MeshStandardMaterial({ color: 0x283546, roughness: 0.68 });
  const rope = new T.MeshStandardMaterial({ color: 0x5c849a });
  const cylinder = new T.CylinderGeometry(1, 1, 1, 32);
  // Bevelled rubber rim and recessed hub. The same unit profile is reused
  // for both ends of a dumbbell and for full-size plates.
  const disc = new T.LatheGeometry(
    [
      [0, -0.43],
      [0.24, -0.43],
      [0.29, -0.38],
      [0.72, -0.38],
      [0.76, -0.48],
      [0.91, -0.5],
      [0.98, -0.43],
      [1, -0.33],
      [1, 0.33],
      [0.98, 0.43],
      [0.91, 0.5],
      [0.76, 0.48],
      [0.72, 0.38],
      [0.29, 0.38],
      [0.24, 0.43],
      [0, 0.43],
    ].map(([x, y]) => new T.Vector2(x, y)),
    48,
  );
  const pad = new T.BoxGeometry(2, 1, 0.48);
  const kit: T.Mesh[] = [];
  const up = new V(0, 1, 0);
  function place(p: Prop, i: number) {
    if (!kit[i]) {
      kit[i] = new T.Mesh(
        p.kind === 'pad' ? pad : p.kind === 'disc' || p.kind === 'plate' ? disc : cylinder,
        p.kind === 'cable' ? rope : ['iron', 'bar'].includes(p.kind) ? metal : rubber,
      );
      scene.add(kit[i]);
    }
    const obj = kit[i],
      axis = p.b.clone().sub(p.a);
    obj.position.copy(p.a).lerp(p.b, 0.5);
    obj.scale.set(p.radius, axis.length(), p.radius);
    obj.quaternion.setFromUnitVectors(up, axis.normalize());
  }
  // Fit a complete repetition once. The camera must not jump as the athlete moves.
  const samples = Array.from({ length: 11 }, (_, i) => pose(g, i / 10));
  const points = samples.flatMap((sample) => sample.points);
  const primary = exercise.primaryMuscles[0];
  const supine = [3, 13, 18, 31, 39, 49, 53, 63, 66].includes(n);
  function initialYaw() {
    if (supine) return 1.04;
    if (['back', 'rear_delt', 'glutes', 'calves', 'hamstrings'].includes(primary) || n === 65)
      return 2.54;
    if (primary === 'triceps') return 2.03;
    if (primary === 'middle_delt' || n === 55) return 0.92;
    if ([5, 10, 17, 33, 41, 45, 50, 61, 62, 70, 77, 78, 80].includes(n)) return 1.11;
    return 0.55;
  }
  const startTilt = supine ? 0.43 : 0.1;
  const padding = [17, 50].includes(n)
    ? 0.23
    : [3, 5, 9, 18, 53, 54, 61, 62, 71, 72, 74].includes(n)
      ? 0.193
      : 0.131;
  const orbit = makeOrbit(points, rig.targets, padding, initialYaw(), startTilt);
  let movement = samples[0],
    isolated = false;
  let pending = 0;
  function draw() {
    if (pending) cancelAnimationFrame(pending);
    pending = 0;
    orbit.follow(movement);
    rig.reveal(orbit.channel, orbit.tracking);
    renderer.render(scene, orbit.camera);
  }
  // Both fingers can move within a single display frame.
  function requestDraw() {
    if (!pending) pending = requestAnimationFrame(draw);
  }
  function light() {
    key.position.set(-3, 4, 3).applyAxisAngle(up, orbit.yaw);
    rim.position.set(2, 2, -3).applyAxisAngle(up, orbit.yaw);
  }
  bindGestures(
    canvas,
    {
      zoom(factor, at) {
        orbit.scale(factor, movement, at);
        requestDraw();
      },
      rotate(dx, dy) {
        orbit.rotate(dx, dy);
        light();
        requestDraw();
      },
      toggle(at) {
        orbit.toggle(movement, at);
        light();
        requestDraw();
      },
      reset() {
        orbit.reset();
        light();
        requestDraw();
      },
    },
    signal,
  );
  function render(progress?: number) {
    if (progress !== undefined) movement = pose(g, progress);
    rig.bones.forEach((bone, i) => {
      bone.matrix.copy(movement.matrices[i]);
      bone.matrixWorldNeedsUpdate = true;
    });
    rig.shape.set(movement.shape);
    movement.props.forEach(place);
    draw();
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (w < 1 || h < 1) return;
    renderer.setSize(w, h, false);
    orbit.fit(w, h);
    draw();
  }
  light();
  const watch = new ResizeObserver(resize);
  watch.observe(canvas);
  resize();
  function dispose() {
    cancelAnimationFrame(pending);
    watch.disconnect();
    removeRig();
    for (const resource of [metal, rubber, rope, cylinder, disc, pad, renderer]) resource.dispose();
  }
  signal.addEventListener('abort', dispose, { once: true });
  return {
    render,
    seconds: cycleSeconds(g),
    isolate(on: boolean) {
      if (on !== isolated) {
        removeRig();
        rig = makeRig(source, exercise, n, on);
        scene.add(rig.model);
        isolated = on;
        render();
      }
    },
  };
}
