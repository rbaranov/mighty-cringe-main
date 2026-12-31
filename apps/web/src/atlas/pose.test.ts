import { describe, expect, it } from 'vitest';
import { globalExerciseCatalog } from '@mighty-cringe/contracts';
import { guide } from './guide';
import { pose, cycleSeconds, type Pose } from './pose';
import { jointCount, joints, boneCount, handIndex } from './rig';

const forNumber = (n: number) =>
  guide(globalExerciseCatalog.find((e) => Number(e.id.slice(-4)) === n)!)!;
const grip = (p: Pose, s = 1) =>
  joints(s).grip.applyMatrix4(p.matrices[s === 1 ? 2 : 2 + jointCount]);

describe('exercise atlas', () => {
  it('offers a full looping movement with rigid segments for every standard exercise', () => {
    for (const ex of globalExerciseCatalog) {
      const g = guide(ex);
      expect(g, ex.nameRu).toBeTruthy();
      expect(cycleSeconds(g)).toBeGreaterThan(1);
      const start = pose(g, 0);
      let displacement = 0;
      for (const u of [0.2, 0.4, 0.6, 0.8, 1]) {
        const frame = pose(g, u);
        expect(frame.matrices.length).toBe(boneCount);
        frame.matrices.forEach((matrix, i) => {
          expect(matrix.determinant(), ex.nameRu).toBeCloseTo(1);
          matrix.elements.forEach((value, k) => {
            const diff = Math.abs(value - start.matrices[i].elements[k]);
            displacement = Math.max(displacement, diff);
            if (u === 1 && !(diff < 1e-6)) throw Error(ex.nameRu + ' has a discontinuous loop');
          });
        });
        const points = frame.points.concat(frame.props.flatMap((p) => [p.a, p.b]));
        expect(
          points.every((p) => Number.isFinite(p.lengthSq())),
          ex.nameRu,
        ).toBe(true);
      }
      expect(displacement, ex.nameRu).toBeGreaterThan(0.01);
    }
  });
  it('keeps the bar level and moves down longer than up on bench press', () => {
    const g = forNumber(3);
    const top = grip(pose(g, 0)),
      bottom = grip(pose(g, 0.56));
    expect(top.y - bottom.y).toBeGreaterThan(0.3);
    expect(bottom.z).toBeGreaterThan(top.z);
    expect(grip(pose(g, 0.25)).y).toBeGreaterThan(grip(pose(g, 0.75)).y);
    for (let i = 0; i <= 20; i++) {
      const sample = pose(g, i / 20);
      const a = grip(sample),
        b = grip(sample, -1);
      expect(a.x).toBeCloseTo(top.x, 5);
      expect(b.x).toBeCloseTo(-top.x, 5);
      expect(a.y).toBeCloseTo(b.y, 5);
      expect(a.z).toBeCloseTo(b.z, 5);
    }
  });
  it('alternates front raises and keeps a hand near the thigh during the other lift', () => {
    const g = forNumber(55);
    for (const s of [1, -1]) {
      const raised = pose(g, s === 1 ? 0.2 : 0.7);
      expect(grip(raised, s).y).toBeGreaterThan(1.4);
      expect(grip(raised, -s).y).toBeLessThan(1);
    }
  });
  it('keeps pull-up grips on the bar', () => {
    for (const n of [16, 34, 58]) {
      const g = forNumber(n);
      const start = grip(pose(g, 0));
      for (const u of [0.2, 0.4, 0.6, 0.8])
        expect(grip(pose(g, u)).distanceTo(start)).toBeLessThan(0.001);
    }
  });
  it('keeps hands and feet on their supports', () => {
    for (const u of [0, 0.12, 0.25, 0.43, 0.52, 0.61, 0.78, 1]) {
      const push = pose(forNumber(77), u);
      const bridge = pose(forNumber(79), u);
      const pullover = pose(forNumber(63), u);
      const split = pose(forNumber(10), u);
      for (const s of [1, -1]) {
        const wrist = joints(s).wrist.applyMatrix4(push.matrices[handIndex(s)]);
        expect(wrist.y).toBeCloseTo(0.079, 4);
        const foot = joints(s).ankle.applyMatrix4(bridge.matrices[s === 1 ? 5 : 5 + jointCount]);
        expect(foot.y).toBeCloseTo(0.076, 4);
        expect(foot.z).toBeCloseTo(0.45, 4);
        expect(grip(pullover, s).x).toBeCloseTo(s * 0.05, 4);
      }
      expect(joints(-1).ankle.applyMatrix4(split.matrices[5 + jointCount]).y).toBeCloseTo(0.385, 4);
    }
  });
  it('does not assign a movement to a personal exercise with a similar id', () => {
    expect(
      guide({
        ...globalExerciseCatalog[0],
        id: '90000000-0000-4000-8000-000000000055',
        scope: 'user',
      }),
    ).toBeNull();
  });
});
