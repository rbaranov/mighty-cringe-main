import { readFileSync } from 'node:fs';
import { globalExerciseCatalog } from '@mighty-cringe/contracts';
import { Matrix4, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { expect, it } from 'vitest';
import { guide } from './guide';
import { makeOrbit, muscleCenter } from './orbit';
import { pose } from './pose';
import { makeRig, type MuscleTarget } from './rig';

const sample = (x: number): MuscleTarget => ({
  channel: 1,
  samples: [{ p: new Vector3(x, 1.5, 0), offset: new Vector3(0, 0, 0.1), b1: 0, b2: 1, t: 0.6 }],
});
const frame = {
  matrices: [new Matrix4(), new Matrix4().makeTranslation(0, 0.2, 0)],
  shape: new Float32Array([0, 0.8]),
};
const points = [new Vector3(-0.6, 0, 0), new Vector3(0.6, 2, 0)];

it('tracks the deformed muscle after both bone transforms', () => {
  const center = muscleCenter(sample(0.2), frame, new Vector3());
  expect(center.x).toBeCloseTo(0.2);
  expect(center.y).toBeCloseTo(1.62);
  expect(center.z).toBeCloseTo(0.08);
});

it('selects a side at the pinch, keeps it through a full orbit and releases it on zoom out', () => {
  const left = sample(-0.23),
    right = sample(0.23);
  const orbit = makeOrbit(points, [left, right], 0.1, 0, 0);
  orbit.fit(400, 400);
  orbit.follow(frame);
  const full = orbit.camera.top;
  const projected = (target: MuscleTarget) => {
    orbit.follow(frame);
    const p = muscleCenter(target, frame, new Vector3()).project(orbit.camera);
    return Math.hypot(p.x, p.y);
  };
  orbit.scale(3, frame, { x: 158, y: 88 });
  for (let step = 0; step < 40; step++) {
    orbit.rotate(14, step < 20 ? 2 : -2);
    expect(projected(left)).toBeLessThan(1e-6);
    expect(orbit.camera.top).toBeCloseTo(full / 3);
  }
  orbit.scale(0.01, frame);
  expect(projected(left)).toBeGreaterThan(0.2);
  orbit.reset();
  orbit.follow(frame);
  orbit.toggle(frame, { x: 242, y: 88 });
  expect(projected(right)).toBeLessThan(1e-6);
  orbit.toggle(frame);
  expect(orbit.camera.top).toBeCloseTo(full);
  expect(projected(right)).toBeGreaterThan(0.2);
});

it('keeps the same highlighted muscle centred through motion, resize and rotation with the packaged model', async () => {
  const bytes = readFileSync(new URL('../../public/ecorche.meshopt.glb', import.meta.url));
  const gltf = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(new Uint8Array(bytes).buffer, '');
  gltf.scene.updateMatrixWorld(true);
  for (const n of [2, 3, 5, 29, 42, 55, 71, 76]) {
    const exercise = globalExerciseCatalog.find((ex) => Number(ex.id.slice(-4)) === n)!;
    const g = guide(exercise);
    const rig = makeRig(gltf.scene, exercise, n, true);
    try {
      expect(rig.targets.length).toBeGreaterThan(0);
      if (n === 29 || n === 42) expect(rig.targets).toHaveLength(1);
      const start = pose(g, 0);
      const orbit = makeOrbit(start.points, rig.targets, 0.13, 0.9, 0.1);
      orbit.fit(360, 280);
      orbit.follow(start);
      orbit.scale(3, start);
      orbit.follow(start);
      const chosen = rig.targets.find((t) => {
        const p = muscleCenter(t, start, new Vector3()).project(orbit.camera);
        return Math.hypot(p.x, p.y) < 1e-6;
      });
      expect(chosen, exercise.nameRu).toBeDefined();
      for (let i = 0; i <= 20; i++) {
        const current = pose(g, i / 20);
        if (i === 8) orbit.fit(390, 780);
        if (i === 16) orbit.fit(844, 326);
        orbit.rotate(10, 3);
        orbit.follow(current);
        const p = muscleCenter(chosen!, current, new Vector3()).project(orbit.camera);
        expect(Math.hypot(p.x, p.y), exercise.nameRu).toBeLessThan(1e-6);
        expect(Math.abs(p.z)).toBeLessThan(1);
      }
    } finally {
      rig.dispose();
    }
  }
});
