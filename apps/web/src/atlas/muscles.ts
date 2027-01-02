import { muscleGroups } from '@mighty-cringe/contracts';
import { Box3, MathUtils, Vector3 as V } from 'three';
import type { Guide, Muscle } from './guide';

// Slot zero is shared by bones, equipment and structures that do not change shape.
export const shapeCount = 1 + 2 * muscleGroups.length;
export const slot = (side: number, group: Muscle) =>
  1 + muscleGroups.indexOf(group) + (side < 0 ? muscleGroups.length : 0);

type Phase = {
  guide: Guide;
  side: number;
  t: number;
  elbow: number;
  knee: number;
  elevation: number;
};

// Signed changes relative to the resting mesh, not strength or EMG. The length
// of an antagonist can change even when it is absent from the exercise legend.
export function shapeForSide(
  values: Float32Array,
  { guide, side, t, elbow, knee, elevation }: Phase,
) {
  const { motion: m, n } = guide;
  const set = (name: Muscle, short: number, gain = 1) => {
    values[slot(side, name)] = (MathUtils.clamp(short, 0, 1) * 1.3 - 0.34) * gain;
  };
  const flex = MathUtils.radToDeg(elbow) / 125;
  const bend = MathUtils.radToDeg(knee) / 110;
  const push = ['press', 'pushup', 'machinePress', 'dip', 'fly'].includes(m);
  const row = ['row', 'barrow', 'reverse', 'face'].includes(m);
  const pull = ['pullup', 'pulldown'].includes(m);
  const legs = ['squat', 'split', 'legpress', 'deadlift', 'legextension', 'legcurl'].includes(m);
  const curl = m === 'preacher' || m === 'curl';
  const hip = m === 'deadlift' || m === 'bridge' || m === 'extension' ? t : 1 - t;
  set('biceps', flex, curl || pull || row ? 1 : 0.56);
  set(
    'triceps',
    1 - flex,
    push || ['overhead', 'triceps', 'pushdown', 'muscleup'].includes(m) ? 1 : 0.52,
  );
  if (push) {
    set('chest', 1 - t);
    set('front_delt', 1 - t, 0.72);
    set('rear_delt', t, 0.36);
  }
  if (row || pull) {
    set('back', t);
    set('rear_delt', t);
    set('chest', 1 - t, 0.33);
  }
  if (m === 'muscleup') {
    set('back', Math.sin(Math.PI * t));
    set('chest', MathUtils.smoothstep(t, 0.52, 1));
  }
  if (m === 'pullover') {
    set('chest', n === 63 ? 1 - t : t);
    set('back', n === 63 ? 1 - t : t);
  }
  if (m === 'front' || m === 'overhead' || m === 'halo' || m === 'upright') {
    set('front_delt', m === 'halo' ? MathUtils.radToDeg(elevation) / 155 : t);
    set('middle_delt', MathUtils.radToDeg(elevation) / 115, m === 'front' ? 0.42 : 1);
  }
  if (m === 'lateral' || m === 'upright') set('middle_delt', t);
  if (m === 'rotation' || m === 'face') set('rotator_cuff', t);
  if (legs || m === 'hinge' || m === 'bridge' || m === 'extension') {
    set('quadriceps', 1 - bend, m === 'hinge' ? 0.35 : 1);
    if (m !== 'legextension' && m !== 'legcurl') {
      set('glutes', hip);
      set('hamstrings', 0.67 * hip + 0.33 * bend);
    } else set('hamstrings', bend);
    if (m === 'deadlift' || m === 'squat') set('adductors', hip, 0.65);
    if (['extension', 'hinge', 'deadlift'].includes(m)) set('back', hip, 0.45);
  }
  if (m === 'hips') {
    set('glutes', n === 37 ? t : 1 - t);
    set('adductors', n === 38 ? t : 1 - t);
  }
  if (m === 'calf') set('calves', t);
  if (m === 'crunch') set('core', t);
}

// The longitudinal envelope vanishes at the ends. In the belly, shorten along
// the fascicle direction and expand preferentially away from the underlying bone.
export function muscleShape(group: Muscle, box: Box3, side: number) {
  const middle = box.getCenter(new V());
  const size = box.getSize(new V());
  const chest = group === 'chest',
    cuff = group === 'rotator_cuff';
  const lateral = group === 'middle_delt';
  const arm = group === 'biceps' || group === 'triceps';
  const reversed = [
    'back',
    'triceps',
    'hamstrings',
    'glutes',
    'calves',
    'rear_delt',
    'rotator_cuff',
  ].includes(group);
  const outward = lateral
    ? new V(side, 0, 0)
    : group === 'adductors'
      ? new V(-side, 0, 0)
      : new V(0, 0, reversed ? -1 : 1);
  const across = chest || cuff;
  const length = across ? size.x : size.y;
  const long = across ? new V(1, 0, 0) : new V(0, 1, 0);
  const width = long.clone().cross(outward);
  const bulge = Math.min(group === 'biceps' ? 0.022 : 0.015, length * 0.074);
  const relative = new V();
  return (p: V, delta: V) => {
    relative.subVectors(p, middle);
    const along = relative.dot(long);
    const phase = length > 0 ? MathUtils.clamp(0.5 + along / length, 0, 1) : 0;
    const envelope = Math.sin(Math.PI * phase) ** 2;
    const depth = relative.dot(outward);
    const surface = MathUtils.smoothstep(depth, -0.026, 0.026);
    const transverse = relative.dot(width);
    // Keep the inner boundary close to the bone; tapered ends stay anchored.
    return delta
      .copy(long)
      .multiplyScalar(-along * (arm ? 0.39 : 0.21))
      .addScaledVector(width, transverse * (arm ? 0.16 : 0.065))
      .addScaledVector(outward, bulge * (0.24 + 0.88 * surface))
      .multiplyScalar(envelope);
  };
}
