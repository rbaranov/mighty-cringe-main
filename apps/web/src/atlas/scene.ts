import * as T from 'three';
import { loadAtlas, makeRig, V } from './rig';
import { cycleSeconds, pose, type Prop } from './pose';
import { guide } from './guide';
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
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 25);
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
  // Envelope of the main muscle on the near side throughout the movement.
  const closePoints = samples.flatMap(({ matrices }) =>
    rig.landmarks.map(({ p, b1, b2, t }) =>
      p.clone().applyMatrix4(matrices[b1]).lerp(p.clone().applyMatrix4(matrices[b2]), t),
    ),
  );
  let framing = points;
  const bounds = new T.Box3().setFromPoints(points);
  const center = bounds.getCenter(new V());
  const startingAngle =
    n === 55
      ? 0.91
      : [3, 13, 18, 31, 49, 53, 63, 66].includes(n)
        ? 1.04
        : exercise.primaryMuscles[0] === 'back' || [20, 22, 30, 36, 65, 37].includes(n)
          ? 2.54
          : [5, 7, 10, 17, 23, 28, 33, 39, 41, 45, 50, 61, 62, 70, 71, 74, 77, 78, 79, 80].includes(
                n,
              )
            ? 1.11
            : 0.55;
  const startTilt = [3, 13, 18, 31, 49, 53, 63, 66].includes(n) ? 0.43 : 0.1;
  let yaw = startingAngle,
    elevation = startTilt,
    zoom = 1,
    frame = 0,
    focus = center.clone(),
    isolated = false;
  const target = new V();
  function fit() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (w < 1 || h < 1) return;
    renderer.setSize(w, h, false);
    const ratio = w / h;
    const axis = new V(
      Math.sin(yaw) * Math.cos(elevation),
      Math.sin(elevation),
      Math.cos(yaw) * Math.cos(elevation),
    );
    camera.position.copy(focus).addScaledVector(axis, 5);
    camera.lookAt(focus);
    camera.updateMatrixWorld();
    const all = new T.Box3().setFromPoints(
      framing.map((p) => p.clone().applyMatrix4(camera.matrixWorldInverse)),
    );
    // The projected centre can shift with the angle. Preserve the user's pan.
    const mid = all
      .getCenter(new V())
      .sub(
        new T.Box3()
          .setFromPoints(framing)
          .getCenter(new V())
          .applyMatrix4(camera.matrixWorldInverse),
      );
    const pad =
      framing !== points
        ? 0.118
        : [17, 50].includes(n)
          ? 0.23
          : [3, 5, 9, 18, 53, 54, 61, 62, 71, 72, 74].includes(n)
            ? 0.193
            : 0.131;
    const size =
      Math.max((all.max.x - all.min.x + 2 * pad) / ratio, all.max.y - all.min.y + 2 * pad) /
      (2 * zoom);
    camera.left = mid.x - size * ratio;
    camera.right = mid.x + size * ratio;
    camera.top = mid.y + size;
    camera.bottom = mid.y - size;
    camera.updateProjectionMatrix();
    key.position.set(-3, 4, 3).applyAxisAngle(up, yaw);
    rim.position.set(2, 2, -3).applyAxisAngle(up, yaw);
  }
  function render(progress = frame) {
    frame = progress;
    const movement = pose(g, progress);
    rig.bones.forEach((bone, i) => {
      bone.matrix.copy(movement.matrices[i]);
      bone.matrixWorldNeedsUpdate = true;
    });
    rig.shape.set(movement.shape);
    movement.props.forEach(place);
    renderer.render(scene, camera);
  }
  function resize() {
    fit();
    render();
  }
  const watch = new ResizeObserver(resize);
  watch.observe(canvas);
  resize();
  function dispose() {
    watch.disconnect();
    removeRig();
    for (const resource of [metal, rubber, rope, cylinder, disc, pad, renderer]) resource.dispose();
  }
  signal.addEventListener('abort', dispose, { once: true });
  return {
    render,
    seconds: cycleSeconds(g),
    rotate(dx: number, dy: number) {
      yaw -= dx * 0.014;
      elevation = T.MathUtils.clamp(elevation + dy * 0.009, -1.25, 1.25);
      resize();
    },
    focusMuscle() {
      if (!closePoints.length) return;
      framing = closePoints;
      focus.copy(new T.Box3().setFromPoints(framing).getCenter(new V()));
      const muscle = exercise.primaryMuscles[0];
      yaw =
        muscle === 'biceps'
          ? 1.2
          : muscle === 'triceps'
            ? 2.05
            : ['hamstrings', 'calves', 'glutes'].includes(muscle)
              ? 2.4
              : startingAngle;
      elevation = startTilt;
      zoom = 1;
      resize();
    },
    view(angle: number, scale = 1, offset = 0) {
      framing = points;
      yaw = angle;
      elevation = 0.08;
      zoom = scale;
      focus.copy(center);
      focus.y += offset;
      resize();
    },
    zoom(factor: number) {
      zoom = T.MathUtils.clamp(
        zoom * factor,
        framing === points ? 0.8 : 0.25,
        framing === points ? 6 : 3.5,
      );
      resize();
    },
    pan(dx: number, dy: number) {
      target
        .set(-dx, dy, 0)
        .multiplyScalar((camera.top - camera.bottom) / canvas.clientHeight)
        .applyQuaternion(camera.quaternion);
      focus.add(target);
      camera.position.add(target);
      render();
    },
    reset() {
      framing = points;
      yaw = startingAngle;
      elevation = startTilt;
      zoom = 1;
      focus.copy(center);
      resize();
    },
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
