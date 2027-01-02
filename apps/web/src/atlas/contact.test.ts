import { describe, expect, it } from 'vitest';
import { Box3, Line3, Vector3 as V } from 'three';
import { globalExerciseCatalog } from '@mighty-cringe/contracts';
import { guide } from './guide';
import { pose } from './pose';
import { handIndex, joints, jointCount } from './rig';
import { gripRadius, handGeometry } from './grip';
import { slot, muscleShape } from './muscles';

const byNumber = (n: number) =>
  guide(globalExerciseCatalog.find((e) => Number(e.id.slice(-4)) === n)!)!;
describe('muscle shape and equipment contact', () => {
  it('keeps both hands on their own handles with fingers running across the shaft', () => {
    const misses = new Set<string>();
    for (const ex of globalExerciseCatalog) {
      const g = guide(ex)!;
      for (let i = 0; i <= 100; i++) {
        const p = pose(g, i / 100);
        for (const side of [1, -1]) {
          const radius = gripRadius(g.n, side);
          if (!radius) continue;
          const palm = p.matrices[handIndex(side)];
          const center = joints(side).grip.applyMatrix4(palm);
          const axis = new V(1, 0, 0).transformDirection(palm);
          const attached = p.props.some(({ kind, a, b, radius: r }) => {
            if (!['bar', 'iron'].includes(kind) || r !== radius) return false;
            const line = new Line3(a, b);
            return [-0.04, 0.04].every((dx) => {
              const edge = center.clone().addScaledVector(axis, dx);
              return line.closestPointToPoint(edge, true, new V()).distanceTo(edge) < 0.001;
            });
          });
          const forearm = p.matrices[side === 1 ? 2 : 2 + jointCount];
          const gap = joints(side)
            .wrist.applyMatrix4(palm)
            .distanceTo(joints(side).wrist.applyMatrix4(forearm));
          if (!attached || gap > 0.001) misses.add(ex.nameRu);
        }
      }
    }
    expect([...misses]).toEqual([]);
  });
  it('rotates a free dumbbell with the forearm and keeps the supporting hand free', () => {
    for (const n of [4, 68, 69]) {
      const g = byNumber(n);
      for (let i = 0; i < 25; i++) {
        const { matrices } = pose(g, i / 25);
        const point = joints(1).grip.applyMatrix4(matrices[handIndex(1)]);
        const elbow = joints(1).elbow.applyMatrix4(matrices[1]);
        const shaft = new V(1, 0, 0).transformDirection(matrices[handIndex(1)]);
        expect(Math.abs(shaft.dot(point.sub(elbow).normalize()))).toBeLessThan(
          Math.sin(Math.PI / 36),
        );
      }
    }
    expect(gripRadius(75, -1)).toBe(0);
    expect(gripRadius(77, 1)).toBe(0);
    expect(gripRadius(61, 1)).toBe(0);
  });
  it('wraps four fingers on both sides of a thin bar and thick parallel bars', () => {
    for (const radius of [0.014, 0.024])
      for (const side of [1, -1]) {
        const geo = handGeometry(new V(), radius, side);
        const vertices = geo.getAttribute('position');
        const front = new Set<number>(),
          back = new Set<number>();
        for (let i = 0; i < vertices.count; i++) {
          const { x, y, z } = new V().fromBufferAttribute(vertices, i);
          if (y < 0 && Math.abs(z) > radius)
            (z > 0 ? front : back).add(Math.round((x * side) / 0.02));
        }
        expect(front.size).toBeGreaterThanOrEqual(4);
        expect(back.size).toBeGreaterThanOrEqual(4);
        geo.dispose();
      }
  });
  it('shortens the belly and increases its depth while leaving both ends alone', () => {
    const shape = muscleShape(
      'biceps',
      new Box3(new V(-0.026, -0.15, -0.02), new V(0.026, 0.15, 0.02)),
      1,
    );
    for (const y of [-0.15, 0.15])
      expect(shape(new V(0, y, 0.02), new V()).length()).toBeLessThan(1e-6);
    expect(shape(new V(0, 0.04, 0.02), new V()).y).toBeLessThan(0);
    expect(shape(new V(0, -0.04, 0.02), new V()).y).toBeGreaterThan(0);
    expect(shape(new V(0, 0, 0.02), new V()).z).toBeGreaterThan(0.01);
  });
  it('changes antagonists in opposite directions and separates alternating shoulders', () => {
    const open = pose(byNumber(4), 0).shape,
      closed = pose(byNumber(4), 0.4).shape;
    expect(open[slot(1, 'biceps')]).toBeLessThan(0);
    expect(closed[slot(1, 'biceps')]).toBeGreaterThan(0.8);
    expect(closed[slot(1, 'triceps')]).toBeLessThan(open[slot(1, 'triceps')]);
    for (const s of [1, -1]) {
      const frame = pose(byNumber(55), s === 1 ? 0.2 : 0.7);
      expect(frame.shape[slot(s, 'front_delt')]).toBeGreaterThan(0.9);
      expect(frame.shape[slot(-s, 'front_delt')]).toBeLessThan(0);
    }
    expect(pose(byNumber(3), 0.56).shape[slot(1, 'chest')]).toBeLessThan(0);
    expect(pose(byNumber(33), 0.4).shape[slot(1, 'quadriceps')]).toBeGreaterThan(0.8);
  });
  it('moves every primary muscle across a continuous cycle', () => {
    const stationary: string[] = [];
    for (const ex of globalExerciseCatalog) {
      const g = guide(ex)!;
      const phases = Array.from({ length: 21 }, (_, i) => pose(g, i / 20).shape);
      expect(phases[0]).toEqual(phases[20]);
      for (const muscle of ex.primaryMuscles) {
        const activity = phases.map((p) => p[slot(1, muscle)]);
        if (!(Math.max(...activity) - Math.min(...activity) > 0.1))
          stationary.push(ex.nameRu + ' ' + muscle);
      }
    }
    expect(stationary).toEqual([]);
  });
});
