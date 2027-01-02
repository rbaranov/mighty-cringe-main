import { Matrix4, Quaternion, MathUtils } from 'three';
import { joints, pelvis, V, jointCount, headIndex, handIndex } from './rig';
import { gripAxis, gripKind, gripRadius, unilateral as isUnilateral } from './grip';
import { shapeCount, shapeForSide } from './muscles';
import type { Guide } from './guide';

const rad = MathUtils.degToRad;
const X = new V(1, 0, 0),
  Y = new V(0, 1, 0),
  Z = new V(0, 0, 1);
const rot = (axis: V, a: number) => new Quaternion().setFromAxisAngle(axis, rad(a));
const map = (from: V, to: V, q: Quaternion) =>
  new Matrix4()
    .makeRotationFromQuaternion(q)
    .setPosition(to.clone().sub(from.clone().applyQuaternion(q)));
const axis = (a: number, spread = 0) =>
  new V(0, -1, 0).applyAxisAngle(X, -rad(a)).applyAxisAngle(Z, rad(spread));
const hinge = (from: V, to: V) =>
  new Quaternion().setFromUnitVectors(from.clone().normalize(), to.clone().normalize());
const position = (joint: V, m: Matrix4) => joint.clone().applyMatrix4(m);
// Find the elbow or knee in the plane of the target and the bend direction.
// Stay slightly inside the reach limit so a straight limb has a stable bend.
function solveLimb(origin: V, target: V, pole: V, a: number, b: number) {
  const direction = target.clone().sub(origin);
  const distance = MathUtils.clamp(direction.length(), Math.abs(a - b) + 0.001, a + b - 0.001);
  direction.normalize();
  const along = (a * a - b * b + distance * distance) / (2 * distance);
  const bend = pole
    .clone()
    .projectOnPlane(direction)
    .setLength(Math.sqrt(Math.max(0, a * a - along * along)));
  const first = direction.clone().multiplyScalar(along).add(bend);
  return [first, direction.multiplyScalar(distance).sub(first)];
}
export type Prop = {
  kind: 'bar' | 'iron' | 'disc' | 'cable' | 'roller' | 'pad' | 'plate';
  a: V;
  b: V;
  radius: number;
};
export type Pose = ReturnType<typeof pose>;

// Loads accelerate out of the turn and settle under control. The raising and
// lowering phases have separate durations. The slider still spans one full cycle.
export function excursion(u: number, turn: number, hold = 0.025) {
  const phase = MathUtils.clamp(u, 0, 1);
  const f = phase < turn ? phase / turn : (1 - phase) / (1 - turn - hold);
  return MathUtils.smootherstep(f, 0, 1);
}
export function cycleSeconds(g: Guide | null) {
  if (!g) return 1;
  if (g.n === 55) return 3.8;
  if (g.motion === 'press') return 2.55;
  if (g.motion === 'curl' || g.motion === 'row') return 2.85;
  if (['deadlift', 'squat', 'split', 'muscleup'].includes(g.motion)) return 4;
  return 3.25;
}

// Joint angles are in degrees. Both endpoints use the same segment lengths as the atlas.
// The parameter u is progress within a complete repetition, including the return.
export function pose(g: Guide | null, u: number) {
  const n = g?.n ?? 0,
    m = g?.motion;
  const lowerFirst = [
    'press',
    'machinePress',
    'squat',
    'split',
    'dip',
    'pushup',
    'legpress',
    'triceps',
    'fly',
    'hinge',
  ].includes(m ?? '');
  const t = excursion(u, lowerFirst ? 0.555 : 0.398);
  const left = excursion(u * 2, 0.39),
    right = excursion(u * 2 - 1, 0.39);
  const seated = [
    1, 8, 14, 21, 24, 26, 29, 33, 36, 37, 38, 41, 46, 47, 48, 50, 51, 52, 54, 60, 64, 67, 69, 73,
    75,
  ].includes(n);
  const lying = [3, 13, 18, 31, 49, 53, 63, 66].includes(n);
  let pitch = lying ? ([18, 49, 53].includes(n) ? -60 : -90) : 0;
  let hip = new V(0, seated || lying ? 0.49 : 0.889, 0);
  let thigh = seated || lying ? 90 : 0,
    shin = 0,
    spread = seated ? 10 : 4,
    foot = 0;
  let upper = 0,
    lower = 0,
    out = 8,
    elbowOut = 0;
  let anchor = true;
  const unilateral = isUnilateral(n);
  const shape = new Float32Array(shapeCount);
  const props: Prop[] = [];
  const line = (kind: Prop['kind'], a: V, b: V, radius = 0.014) =>
    props.push({ kind, a, b, radius });
  const across = (kind: Prop['kind'], center: V, length: number, radius: number, dir = X) =>
    line(
      kind,
      center.clone().addScaledVector(dir, -length / 2),
      center.clone().addScaledVector(dir, length / 2),
      radius,
    );
  const bar = (c: V, w = 0.68) => {
    across('bar', c, 2 * w, gripRadius(n, 1) || 0.014);
    for (const s of [1, -1]) {
      across('disc', c.clone().addScaledVector(X, s * (w - 0.1)), 0.061, w > 0.6 ? 0.153 : 0.102);
      across('iron', c.clone().addScaledVector(X, s * (w - 0.1)), 0.074, 0.046);
    }
  };
  const shoulderPress = [9, 27, 48, 54].includes(n);
  const pull = m === 'pullup' || m === 'pulldown';
  const row = [8, 29].includes(n);
  if (row) {
    shin = 62;
    foot = -49;
    spread = 3;
    anchor = false;
    hip.y = 0.36;
  }
  if (n === 51) pitch = -34;
  if (n === 55) pitch = -3 * (left + right);
  if (row) pitch = 6 - 11 * t;
  if (n === 1 || n === 26) pitch = -4 - 7 * t;
  if (n === 20) pitch = 55;
  if (n === 30) {
    pitch = 60;
    thigh = 23;
    shin = -13;
  }
  if (n === 28) {
    pitch = 90;
    thigh = -90;
    shin = -90 - 98 * t;
    foot = 90 + 98 * t;
    anchor = false;
    hip.y = 0.58;
  }
  if (n === 33) {
    shin = 83 * t;
    foot = -shin;
    anchor = false;
    hip.y = 0.5;
  }
  if (n === 37 || n === 38) spread = 6 + 37 * (n === 37 ? t : 1 - t);
  if (m === 'legpress') {
    pitch = n === 17 ? -46 : -12;
    thigh = 122 + 38 * t;
    shin = 118 - 51 * t;
    foot = -134;
    hip.y = 0.6;
    anchor = false;
  }
  if (m === 'squat') {
    thigh = 5 + 73 * t;
    shin = -4 - 25 * t;
    pitch = n === 45 ? -18 : n === 62 ? 0 : 5 + 26 * t;
    spread = 11;
  }
  if (m === 'hinge' || m === 'barrow') {
    pitch = m === 'hinge' ? 6 + 59 * t : 56;
    thigh = 11 + 16 * (m === 'hinge' ? t : 1);
    shin = -10;
  }
  if (m === 'deadlift') {
    thigh = 6 + (n === 72 ? 57 : 62) * (1 - t);
    shin = -5 - 18 * (1 - t);
    spread = n === 72 ? 36 : 9;
    pitch = 4 + (n === 72 ? 27 : 39) * (1 - t);
  }
  if (m === 'calf') foot = 29 * t;
  if (m === 'split') {
    thigh = n === 80 ? 4 + 72 * t : 22 + 54 * t;
    shin = n === 80 ? -3 - 11 * t : 4 - 18 * t;
    pitch = 7 + 9 * t;
  }
  if (n === 23) {
    pitch = 41 + 59 * (1 - t);
    thigh = -41;
    shin = -41;
    foot = 41;
  }
  if (n === 39) {
    pitch = -105 + 31 * t;
    thigh = 62;
    shin = 2;
    hip.y = 0.47;
    anchor = false;
  }
  if (n === 41) pitch = 3 + 32 * t;
  if (n === 70) {
    pitch = 32 + 40 * t;
    thigh = 9;
    shin = -92;
    hip.y = 0.53;
    anchor = false;
  }
  if (n === 77) {
    pitch = 71.5 + 12.5 * t;
    thigh = -pitch;
    shin = -pitch;
    hip.y = 0.143 + 0.814 * Math.cos(rad(pitch));
    anchor = false;
    foot = 84;
  }
  if (n === 79) {
    hip.y = 0.121 + 0.18 * t;
    pitch = -90 - MathUtils.radToDeg(Math.asin((hip.y - 0.121) / 0.5));
    hip.z = -0.5 * (1 + Math.sin(rad(pitch)));
    spread = 0;
    anchor = false;
  }
  if (n === 57) {
    pitch = 10 + 13 * t;
    hip.y = 0.56 - 0.243 * t;
    shin = -36;
    anchor = false;
  }
  if (m === 'muscleup') {
    const transition = MathUtils.smootherstep(t, 0.45, 0.8);
    pitch = -12 + 39 * transition - 20 * MathUtils.smootherstep(t, 0.82, 1);
    hip.y = 1.035 + 1.007 * t;
    hip.z = -0.084 * Math.sin(t * Math.PI) + 0.024 * transition;
    anchor = false;
  }
  if (m === 'pullup') {
    pitch = -8;
    hip.y = 1.02 + 0.434 * t;
    shin = -25;
    anchor = false;
  }

  if (n === 50 || n === 17) {
    spread = 4;
  }
  const sides = [1, -1].map((s) => {
    const j = joints(s);

    const wide = n === 37 || n === 38 || n === 72;
    const hipRot = rot(Y, s * spread)
      .multiply(rot(X, -thigh))
      .multiply(rot(Z, s * (wide ? 0 : spread)));
    const kneeRot = rot(Y, s * spread)
      .multiply(rot(X, -shin))
      .multiply(rot(Z, s * (wide ? 0 : spread)));
    const footRot = rot(Y, s * spread).multiply(rot(X, foot));
    const thighMatrix = map(j.hip, j.hip.clone().sub(pelvis).add(hip), hipRot);
    const kneePos = position(j.knee, thighMatrix);
    const shinMatrix = map(j.knee, kneePos, kneeRot);
    const ankle = position(j.ankle, shinMatrix);
    const sole = ankle.clone().add(new V(0, -0.076, 0.14).applyQuaternion(footRot));
    return { s, j, kneePos, ankle, sole, thighMatrix, shinMatrix, footRot };
  });
  const offset = anchor ? -sides[0].sole.y : 0;
  const shift = ['squat', 'hinge', 'split', 'deadlift'].includes(m ?? '') ? -sides[0].ankle.z : 0;
  hip.z += shift;
  for (const side of sides) {
    side.thighMatrix.elements[14] += shift;
    side.shinMatrix.elements[14] += shift;
    for (const p of [side.ankle, side.kneePos, side.sole]) p.z += shift;
  }
  hip.y += offset;
  const trunk = rot(Y, 3.2 * (left - right) * Number(n === 55)).multiply(rot(X, pitch));
  const body = map(pelvis, hip, trunk);
  const matrices = [body];
  const neck = new V(0, 1.467, 0);
  matrices[headIndex] = n === 79 ? map(neck, position(neck, body), rot(X, -90 + 6 * t)) : body;
  const head = position(new V(0, 1.71, 0.018), matrices[headIndex]);
  const points = [head, hip];
  const hands: V[] = [];
  for (const { s, j, kneePos, ankle, sole, thighMatrix, shinMatrix, footRot } of sides) {
    const base = s === 1 ? 1 : jointCount + 1;
    thighMatrix.elements[13] += offset;
    shinMatrix.elements[13] += offset;
    ankle.y += offset;
    kneePos.y += offset;
    sole.y += offset;
    if (n === 79 || (m === 'split' && s === -1)) {
      // Feet stay on the floor or rear pad, even as the pelvis moves.
      const root = j.hip.clone().sub(pelvis).add(hip);
      const step = MathUtils.smootherstep(t, 0, 0.76);
      const angle = n === 80 ? step * 76 : n === 10 ? 70 : 0;
      footRot.copy(rot(X, angle));
      const toe = new V(0, -0.076, 0.14).applyQuaternion(footRot);
      const target =
        n === 79
          ? new V(s * 0.12, 0.076, 0.45)
          : n === 10
            ? new V(-0.123, 0.385, -0.625)
            : new V(-0.13, -toe.y + 0.072 * Math.sin(Math.PI * step), -0.752 * step);
      const [femur, tibia] = solveLimb(
        root,
        target,
        n === 79 ? Y : new V(0, -1, 1),
        j.knee.distanceTo(j.hip),
        j.ankle.distanceTo(j.knee),
      );
      kneePos.copy(root).add(femur);
      ankle.copy(kneePos).add(tibia);
      sole.copy(ankle).add(toe);
      thighMatrix.copy(map(j.hip, root, hinge(j.knee.clone().sub(j.hip), femur)));
      shinMatrix.copy(map(j.knee, kneePos, hinge(j.ankle.clone().sub(j.knee), tibia)));
    }
    matrices[base + 2] = thighMatrix;
    matrices[base + 3] = shinMatrix;
    matrices[base + 4] = map(j.ankle, ankle, footRot);
    points.push(sole, kneePos, ankle);
    const shoulder = position(j.shoulder, body);
    const active = !unilateral || s === 1;
    const armT = n === 55 ? (s === 1 ? left : right) : t;
    if (active) {
      if (m === 'front' || m === 'lateral') shoulder.add(new V(0, 0.028 * armT, 0.022 * armT));
      if (m === 'overhead') shoulder.y += 0.037 * t;
      if (m === 'row' || m === 'barrow') {
        shoulder.z += 0.025 - 0.048 * t;
        shoulder.y += 0.009 * t;
      }
      if (m === 'pulldown' || m === 'pullup') shoulder.y += 0.025 * (1 - t);
    }
    let up: V | undefined, fore: V | undefined;
    upper = 0;
    lower = 3;
    out = 9;
    elbowOut = 0;
    if (active) {
      if (pull || shoulderPress) {
        const reach = pull ? 1 - t : t;
        const narrow = n === 26;
        up = new V(
          s * (narrow ? 0.15 : 0.81) * (1 - reach) + s * 0.25,
          (pull ? -0.3 : -0.04) + reach * 1.03,
          (narrow ? 0.61 : 0.31) * (1 - reach) + 0.065,
        ).normalize();
        fore = new V(s * (narrow ? -0.14 : -0.03), 1, 0.12 - 0.13 * reach).normalize();
      } else if (m === 'row' || m === 'barrow') {
        upper = m === 'barrow' ? 5 - 65 * t : 91 - 115 * t;
        lower = m === 'barrow' ? 8 - 8 * t : 87 - 18 * t;
        out = 7 + 9 * t;
        elbowOut = -10 - 10 * t;
      } else if (m === 'curl' || m === 'preacher' || m === 'pushdown') {
        upper = m === 'preacher' ? 42 : 5 + (m === 'curl' ? 7 * t * t : 0);
        lower = upper + (m === 'pushdown' ? 93 - 90 * t : 5 + (m === 'preacher' ? 101 : 120) * t);
        out = 8;
        elbowOut = -3;
      } else if (m === 'triceps') {
        upper = n === 31 ? 187 : 168;
        lower = upper + 99 * t;
        out = 7;
        elbowOut = 1;
      } else if (m === 'lateral' || m === 'reverse' || m === 'fly') {
        const a = m === 'fly' ? 2 + 76 * t : m === 'reverse' ? 6 + 75 * t : 8 + 78 * t;
        const axisAngle = m === 'reverse' ? 90 - pitch : m === 'fly' ? (n === 66 ? 92 : 90) : 0;
        const dir = (angle: number) =>
          new V(
            s * Math.sin(rad(angle)),
            n === 66 ? Math.cos(rad(angle)) : -Math.cos(rad(angle)),
            m === 'lateral' ? 0.16 : 0,
          )
            .applyAxisAngle(X, rad(n === 66 ? 0 : -axisAngle))
            .normalize();
        up = dir(a);
        fore = dir(m === 'fly' ? a - 24 : m === 'reverse' ? a - 17 : a - 10);
      } else if (m === 'front') {
        upper = 9 + (n === 55 ? 108 : 77) * armT;
        lower = upper + 9;
        out = 0;
        elbowOut = n === 59 ? -5 : 0;
      } else if (m === 'pullover' && n !== 63) {
        upper = 86 - 74 * t;
        lower = upper + 12;
        out = 0;
        elbowOut = 0;
      } else if (m === 'face') {
        up = new V(s * (0.22 + 0.85 * t), -0.1, 1 - 1.25 * t);
        fore = new V(-s * 0.28, 0.14 + 0.54 * t, 1 - 0.73 * t);
      } else if (m === 'rotation') {
        upper = 0;
        out = 8;
        fore = new V(n === 42 ? -0.62 * t : 0.82 * t, 0, 1 - 0.43 * t);
      } else if (n === 5 || n === 62) {
        out = 58;
        upper = -64;
        lower = 175;
      } else if (n === 61) {
        upper = 57;
        lower = 167;
        out = 6;
        elbowOut = -23;
      } else if (n === 78 || n === 45) {
        upper = 58;
        lower = 119;
        out = 15;
        elbowOut = -24;
      } else if (n === 23 || (m === 'crunch' && n !== 70)) {
        upper = 39 - pitch;
        lower = 153 - pitch;
        out = 12;
        elbowOut = -19;
      } else if (n === 70) {
        upper = 77 - pitch;
        lower = 192 - pitch;
      } else if (n === 7 || m === 'deadlift') {
        upper = 10;
        lower = 8;
        out = n === 72 ? 1 : 10;
      } else if (n === 79) {
        up = new V(0.29 * s, -0.2, 1);
        fore = new V(0.12 * s, -0.11, 1);
      }
    }
    // Fixed bars require a two-link inverse solution, otherwise hands slide off the bar.
    const incline = [18, 49, 53].includes(n);
    const bench = [3, 13, 18, 49, 53].includes(n);
    const dumbbell = n === 13 || n === 49;
    const endHeight = incline ? 0.179 : 0.154;
    const haloAngle = 2 * Math.PI * u;
    let fixed: V | null = null;
    let pole = new V(s * (n === 16 ? 0.98 : 0.3), -1, n === 34 ? 0.38 : -0.73);
    if (m === 'pullup') fixed = new V(s * (n === 16 ? 0.337 : 0.213), 2.062, 0.128);
    if (n === 57) fixed = new V(s * 0.275, 0.501, 0.115);
    if (n === 44) {
      fixed = new V(s * 0.28, 2.026, 0.168);
      pole = new V(1.15 * s, -0.42, -0.82);
    }
    if (n === 5 || n === 62) {
      fixed = position(new V(s * 0.372, 1.397, -0.093), body);
      pole = new V(s * 0.46, -1, -0.63).applyQuaternion(trunk);
    }
    if (bench) {
      // The hands keep their grip width on a bar. Dumbbells can converge.
      const width = dumbbell ? 0.185 + 0.178 * t : 0.385;
      fixed = shoulder
        .clone()
        .add(
          new V(
            width * s - shoulder.x,
            (dumbbell ? 0.562 : 0.523) * (1 - t) + endHeight * t,
            0.02 + (incline ? 0.056 : 0.125) * t,
          ),
        );
      pole = new V(0.7 * s, -1, 0.36);
    }
    if (m === 'machinePress') {
      fixed = shoulder.clone().add(new V(s * 0.138, 0.017, 0.55 - 0.38 * t).applyQuaternion(trunk));
      pole = new V(s * 0.77, -0.5, -1).applyQuaternion(trunk);
    }
    if (n === 63) {
      const arc = rad(78 * t);
      fixed = new V(
        s * 0.05,
        shoulder.y + 0.554 * Math.cos(arc),
        shoulder.z - 0.554 * Math.sin(arc),
      );
      pole = new V(0.88 * s, -Math.sin(arc), -Math.cos(arc));
    }
    if (n === 73 || n === 35) {
      fixed = new V(
        s * (0.312 - 0.128 * t),
        shoulder.y - 0.558 + 0.525 * t,
        0.169 + 0.065 * Math.sin(Math.PI * t),
      );
      pole = new V(s, 0.53, -0.28);
    }
    if (n === 17 || n === 50 || n === 33 || n === 37 || n === 38) {
      fixed = hip.clone().add(new V(s * 0.248, 0.068, 0.017));
      pole = new V(s * 0.24, -0.85, -0.67);
    }
    if (n === 28) {
      fixed = shoulder.clone().add(new V(0.08 * s, -0.12, 0.38));
      pole = new V(s, -0.81, -0.3);
    }
    if (n === 77) {
      fixed = new V(s * 0.305, 0.079, 0.503);
      pole = new V(s * 0.8, 1, -0.73);
    }
    if (n === 59) {
      fixed = shoulder
        .clone()
        .add(new V(-s * 0.021, 0, 0))
        .addScaledVector(axis(14 + 77 * t), 0.588);
      pole = new V(s * 0.16, -1, -1);
    }
    if (n === 43) {
      fixed = head
        .clone()
        .add(
          new V(
            0.234 * Math.sin(haloAngle) + s * 0.139 * Math.cos(haloAngle),
            -0.101 + 0.065 * Math.sin(haloAngle) ** 2,
            0.23 * Math.cos(haloAngle) - s * 0.139 * Math.sin(haloAngle),
          ),
        );
      pole = new V(s, -0.2, 0.25);
    }
    if (n === 1 || n === 26) {
      fixed = shoulder
        .clone()
        .add(new V(s * (n === 26 ? 0.036 : 0.231), 0.494 - 0.58 * t, 0.141 + 0.07 * t));
      pole = new V(s * (n === 26 ? 0.12 : 0.92), -1, -0.28);
    }
    if (n === 9 || n === 54) {
      fixed = shoulder
        .clone()
        .add(new V(s * 0.142, 0.03 + 0.52 * t, 0.166 * (1 - t) + 0.057 * Math.sin(t * Math.PI)));
      pole = new V(0.61 * s, -1, 0.11);
    }
    if (n === 71 || n === 72 || n === 7) {
      const x = s * (n === 72 ? 0.152 : 0.273),
        z = 0.125;
      const length = j.elbow.distanceTo(j.shoulder) + j.grip.distanceTo(j.elbow) - 0.006;
      fixed = new V(
        x,
        shoulder.y -
          Math.sqrt(Math.max(0, length ** 2 - (shoulder.x - x) ** 2 - (z - shoulder.z) ** 2)),
        z,
      );
      pole = new V(s * 0.28, 0, -1);
    }
    const endpoint = n === 77 ? j.wrist : j.grip;
    // Leave a few millimetres for the wrist angle at full extension.
    const radius = gripRadius(n, s);
    const reach = endpoint.distanceTo(j.elbow) - (radius ? 0.0045 : 0);
    if (fixed) {
      [up, fore] = solveLimb(shoulder, fixed, pole, j.elbow.distanceTo(j.shoulder), reach);
    }
    const armDir = (up ?? axis(upper, s * out)).normalize();
    const foreDir = (fore ?? axis(lower, s * elbowOut)).normalize();
    const upperLength = j.elbow.distanceTo(j.shoulder);
    const elbow = shoulder.clone().addScaledVector(armDir, upperLength);
    const kind = gripKind(n, s);
    const dir = gripAxis(n, s, foreDir, armT);
    const restFore = endpoint.clone().sub(j.elbow).normalize();
    const q2 = hinge(restFore, foreDir);
    // Rotate about the forearm to keep the knuckles parallel to the handle.
    if (dir) {
      const from = X.clone().applyQuaternion(q2).projectOnPlane(foreDir).normalize();
      const to = dir.clone().projectOnPlane(foreDir).normalize();
      const angle = Math.atan2(foreDir.dot(from.clone().cross(to)), from.dot(to));
      q2.premultiply(new Quaternion().setFromAxisAngle(foreDir, angle));
    } else q2.premultiply(rot(foreDir, 85 * s));
    let lowerMatrix = map(j.elbow, elbow, q2);
    let palm = lowerMatrix;
    if (dir) {
      // Align the hand around its contact centre. A small residual wrist angle
      // compensates for the offset of the grip from the forearm in the scan.
      const wrist = hinge(X.clone().applyQuaternion(q2), dir).multiply(q2);
      palm = map(j.grip, elbow.clone().addScaledVector(foreDir, reach), wrist);
      // Solve again at the actual wrist. Using the centre of the handle as
      // the end of a rigid forearm leaves a gap when the wrist bends.
      const target = position(j.wrist, palm);
      const original = j.wrist.clone().sub(j.elbow);
      const bendPole = fixed ? pole : armDir.clone().sub(foreDir);
      const [humerus, ulna] = solveLimb(shoulder, target, bendPole, upperLength, original.length());
      elbow.copy(shoulder).add(humerus);
      armDir.copy(humerus).normalize();
      foreDir.copy(ulna).normalize();
      const adjusted = hinge(original.applyQuaternion(q2), foreDir).multiply(q2);
      lowerMatrix = map(j.elbow, elbow, adjusted);
    } else if (n === 77) {
      palm = map(j.wrist, position(j.wrist, lowerMatrix), rot(Y, 180).multiply(rot(X, 90)));
    }
    // Start from a lateral pose for overhead movements to avoid the 180
    // degree singularity of rotating a downward arm straight upwards.
    const restArm = j.elbow.clone().sub(j.shoulder);
    const reference = [25, 31, 43, 44, 75].includes(n) ? rot(Z, s * 80) : new Quaternion();
    const q1 = hinge(restArm.applyQuaternion(reference), armDir).multiply(reference);
    const upperMatrix = map(j.shoulder, shoulder, q1);
    if (g && active) {
      const thighDir = j.knee.clone().sub(j.hip).transformDirection(thighMatrix);
      const shinDir = j.ankle.clone().sub(j.knee).transformDirection(shinMatrix);
      shapeForSide(shape, {
        guide: g,
        side: s,
        t: armT,
        elbow: armDir.angleTo(foreDir),
        knee: thighDir.angleTo(shinDir),
        elevation: armDir.angleTo(new V(0, -1, 0).applyQuaternion(trunk)),
      });
    }
    matrices[handIndex(s)] = palm;
    const hand = position(j.grip, palm);
    matrices[base] = upperMatrix;
    matrices[base + 1] = lowerMatrix;
    hands.push(hand);
    points.push(hand, elbow, shoulder);
    if (!active) continue;
    if (kind === 'dumbbell' && dir) {
      across('bar', hand, 0.29, radius, dir);
      for (const d of [-1, 1])
        across('disc', hand.clone().addScaledVector(dir, d * 0.112), 0.064, 0.077, dir);
    }
    if (kind === 'cable' && dir) {
      const a =
        n === 25
          ? new V(0, 0.7, -0.96)
          : [42, 65].includes(n)
            ? new V(n === 42 ? 0.87 : -0.63, 1.115, 0.24)
            : new V(
                n === 15 ? s * 0.99 : n === 56 || n === 30 ? -0.39 : s * 0.1,
                [1, 6, 19, 25, 26, 70].includes(n)
                  ? 2.05
                  : [30, 32, 35, 56].includes(n)
                    ? 0.05
                    : n === 22
                      ? 1.56
                      : hand.y,
                [25, 70].includes(n) ? -0.46 : n === 15 ? -0.45 : n === 32 ? 0.31 : 1.19,
              );
      // Anchor the cable beyond the palm, with a yoke instead of a line
      // emerging through the middle of the hand.
      const mount = row
        ? new V(unilateral ? hand.x : 0, hand.y, hand.z + 0.125)
        : hand.clone().lerp(a, Math.min(1, 0.111 / hand.distanceTo(a)));
      across('iron', hand, 0.144, radius, dir);
      for (const d of [-1, 1])
        line('iron', hand.clone().addScaledVector(dir, d * 0.069), mount, 0.007);
      if (!row || s === 1)
        line('cable', mount, row ? new V(0, 0.21, 1.31) : a, n === 42 || n === 65 ? 0.009 : 0.005);
    }
    if (kind === 'machine' && dir) {
      across('iron', hand, 0.18, radius, dir);
      line(
        'iron',
        hand.clone().addScaledVector(dir, -0.08),
        new V(0.47 * s, 0.39, [46, 47, 36].includes(n) ? 0.89 : -0.27),
        0.018,
      );
    }
    if (kind === 'support' && dir) across('iron', hand, 0.225, radius, dir);
    if (n === 57) across('bar', new V(s * 0.275, 0.501, 0), 0.85, radius, Z);
    if (n === 58) across('bar', new V(s * 0.213, 2.062, 0.128), 0.39, radius, Z);
    if (kind === 'plate' && dir) {
      const inward = new V(-s, 0, 0).applyAxisAngle(Y, n === 43 ? haloAngle : 0);
      across('iron', hand, 0.15, radius, dir);
      for (const d of [-1, 1]) {
        const edge = hand.clone().addScaledVector(dir, d * 0.071);
        line('iron', edge, edge.clone().addScaledVector(inward, 0.085), 0.013);
      }
    }
    if ([37, 38].includes(n))
      across(
        'roller',
        kneePos.clone().addScaledVector(X, s * (n === 37 ? 0.13 : -0.11)),
        0.235,
        0.055,
        Y,
      );
  }
  const c = hands[0].clone().lerp(hands[1], 0.5);
  if (n === 1 || n === 26) {
    across('iron', c, 1.05, 0.016);
    line('cable', c, new V(0, 2.15, c.z), 0.006);
  }
  if ([3, 7, 9, 18, 40, 53, 54, 67, 71, 72, 74].includes(n))
    bar(c, n === 40 || n === 67 ? 0.49 : 0.72);
  if (n === 5 || n === 62 || n === 61)
    bar(
      n === 61
        ? position(joints(1).elbow, matrices[1]).setX(0)
        : position(new V(0, 1.397, -0.093), body),
    );
  if (n === 43 || n === 59) {
    const normal = n === 43 ? Z.clone().applyAxisAngle(Y, 2 * Math.PI * u) : axis(14 + 77 * t);
    across('plate', c, 0.035, 0.098, normal);
    across('iron', c, 0.04, 0.032, normal);
  }
  if (n === 63) {
    across('bar', c, 0.37, gripRadius(n, 1));
    for (const dx of [-0.145, 0.145])
      across('disc', c.clone().addScaledVector(X, dx), 0.067, 0.102);
  }
  if ([16, 34, 44].includes(n))
    across('bar', n === 44 ? new V(0, 2.026, 0.168) : new V(0, 2.062, 0.128), 1.06, 0.016);
  if (seated || lying || n === 39 || n === 28 || n === 17) {
    const seat = hip.clone().add(new V(0, -0.108, 0));
    line('pad', seat.clone().addScaledVector(Z, -0.1), seat.clone().addScaledVector(Z, 0.28), 0.17);
    if (row) {
      line('iron', new V(0, 0.026, -0.15), new V(0, 0.026, 1.15), 0.038);
      line('iron', seat, new V(0, 0.026, 0), 0.046);
      for (const side of sides) {
        const pad = side.ankle.clone().add(new V(0, -0.102, 0.064).applyQuaternion(side.footRot));
        across('pad', pad, 0.28, 0.085, Z.clone().applyQuaternion(side.footRot));
      }
    } else line('iron', seat, new V(0, 0, 0), 0.036);
    if (lying || [17, 24, 41, 48, 50, 51, 52, 54, 39, 28].includes(n)) {
      const support = n === 39 ? map(pelvis, hip, rot(X, -105)) : body;
      line(
        'pad',
        position(new V(0, 0.91, n === 28 ? 0.17 : -0.132), support),
        position(new V(0, 1.68, n === 28 ? 0.17 : -0.132), support),
        0.149,
      );
    }
  }
  if (n === 45) {
    const padAt = hip.clone().add(new V(0, 0.31, -0.21));
    across('pad', padAt, 0.72, 0.19, axis(198));
    line('iron', new V(0, 0.12, -0.259), new V(0, 1.6, -0.74), 0.03);
  }
  if (n === 20) line('pad', new V(0, 0.86, 0.19), new V(0, 1.26, 0.76), 0.165);
  if (n === 23 || n === 10 || m === 'preacher') {
    const a =
      n === 23
        ? hip.clone().add(new V(0, -0.128, 0.01))
        : n === 10
          ? new V(0, 0.29, -0.635)
          : new V(0, 0.72, 0.23);
    across('roller', a, 0.57, 0.09);
    line('iron', a, a.clone().setY(0), 0.035);
  }
  if (n === 33 || n === 28)
    across(
      'roller',
      sides[0].ankle
        .clone()
        .setX(0)
        .add(new V(0, 0, n === 33 ? 0.068 : -0.068).applyAxisAngle(X, -rad(shin))),
      0.47,
      0.061,
    );
  if (n === 23) {
    const heel = sides[0].ankle.clone().setX(0);
    across('roller', heel.clone().add(new V(0, 0.046, -0.06)), 0.45, 0.056);
    line('iron', heel, hip.clone().add(new V(0, -0.129, 0)), 0.028);
  }
  if (n === 17 || n === 50) {
    const center = sides[0].ankle
      .clone()
      .add(new V(0, -0.14, 0.063).applyAxisAngle(X, rad(foot)))
      .setX(0);
    across('pad', center, 0.48, 0.275, Z.clone().applyAxisAngle(X, rad(foot)));
  }
  for (const p of props) if (p.kind !== 'cable') points.push(p.a, p.b);
  return { matrices, props, points, shape };
}
