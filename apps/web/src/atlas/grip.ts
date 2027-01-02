import { BufferGeometry, Float32BufferAttribute, Vector3 as V, MathUtils } from 'three';

export const unilateral = (n: number) => [29, 30, 42, 56, 65, 75].includes(n);
export function gripKind(n: number, side: number) {
  if (side < 0 && unilateral(n)) return null;
  if ([2, 4, 10, 13, 20, 27, 31, 49, 55, 60, 64, 66, 68, 69, 73, 75, 76, 80].includes(n))
    return 'dumbbell';
  if ([6, 8, 15, 19, 22, 25, 29, 30, 32, 35, 42, 56, 65, 70].includes(n)) return 'cable';
  if ([14, 21, 24, 36, 46, 47, 48, 51, 52].includes(n)) return 'machine';
  if ([17, 28, 33, 37, 38, 50].includes(n)) return 'support';
  if ([3, 5, 7, 9, 18, 40, 53, 54, 62, 67, 71, 72, 74].includes(n)) return 'barbell';
  if ([1, 16, 26, 34, 44].includes(n)) return 'bar';
  if (n === 57 || n === 58) return 'parallel';
  if (n === 43 || n === 59) return 'plate';
  if (n === 63) return 'shared';
  return null;
}
export function gripRadius(n: number, side: number) {
  const kind = gripKind(n, side);
  if (!kind) return 0;
  if (kind === 'barbell') return 0.014;
  if (kind === 'dumbbell') return 0.015;
  if (kind === 'parallel') return n === 57 ? 0.024 : 0.017;
  if (kind === 'machine' || kind === 'cable') return 0.017;
  return 0.016;
}
const X = new V(1, 0, 0),
  Y = new V(0, 1, 0),
  Z = new V(0, 0, 1);

// Signed axis from the little finger toward the thumb on the left hand.
// A free weight follows forearm rotation, a rigid handle prescribes the wrist.
export function gripAxis(n: number, s: number, fore: V, t: number) {
  const kind = gripKind(n, s);
  if (!kind) return null;
  if (kind === 'support' && n !== 28) return X.clone().projectOnPlane(fore).normalize().negate();
  if (kind === 'parallel') return Z.clone().multiplyScalar(s);
  if ([8, 14, 29, 36, 43, 46, 47].includes(n)) return Y.clone().multiplyScalar(s);
  if (n === 59) return new V(0, fore.z, -fore.y).normalize().multiplyScalar(s);
  if ([2, 20, 30, 56, 64].includes(n))
    return Z.clone().projectOnPlane(fore).normalize().multiplyScalar(s);
  const transverse = X.clone().projectOnPlane(fore).normalize();
  if ([4, 69].includes(n)) {
    const turn = (t * Math.PI) / 2;
    return fore
      .clone()
      .cross(transverse)
      .multiplyScalar(s * Math.cos(turn))
      .addScaledVector(transverse, Math.sin(turn));
  }
  if ([10, 15, 22, 25, 31, 35, 42, 65, 66, 68, 70, 75, 76, 80].includes(n))
    return fore.clone().cross(transverse).multiplyScalar(s);
  if (kind === 'dumbbell') return transverse.multiplyScalar(n === 60 ? 1 : -1);
  return X.clone().multiplyScalar([21, 26, 32, 34, 40, 60, 67].includes(n) ? 1 : -1);
}

const fingerRadii = [0.0082, 0.0096, 0.0102, 0.0093];
const fingerX = [-0.031, -0.012, 0.008, 0.028];
const arc = [3.24, 3.72, 3.94, 3.67];
function fingerPoint(i: number, phase: number, radius: number) {
  const angle = phase * arc[i];
  const distance = radius + fingerRadii[i] + 0.0015 * Math.cos(angle * 4);
  return new V(
    fingerX[i] * (1 - 0.09 * phase),
    -Math.sin(angle) * distance,
    -Math.cos(angle) * distance,
  );
}
const thumbPath = (radius: number) => [
  new V(0.017, 0.055, -0.029),
  new V(0.033, 0.043, -0.017),
  new V(0.042, 0.032, 0.001),
  new V(0.038, 0.025, radius + 0.008),
  new V(0.028, 0.017, radius + 0.021),
  new V(0.009, 0.009, radius + 0.022),
];
function thumbPoint(t: number, path: V[]) {
  const f = t * (path.length - 1),
    i = Math.min(path.length - 2, Math.floor(f));
  return path[i].clone().lerp(path[i + 1], f - i);
}

// Bend the original phalanges inside the same grasp used for the surface.
// The proximal wrist stays in the scanned pose.
export function bendHand(grip: V, radius: number, side: number, name: string) {
  const thumb = /thumb|pollicis|first metacarpal/.test(name);
  const path = thumbPath(radius);
  return (p: V) => {
    if (p.y >= 0.88) return;
    const y = p.y,
      x = p.x * side;
    const i = x < 0.236 ? 0 : x < 0.26 ? 1 : x < 0.287 ? 2 : 3;
    const d = MathUtils.clamp((0.811 - y) / [0.055, 0.068, 0.079, 0.071][i], 0, 1);
    const point = thumb
      ? thumbPoint(MathUtils.clamp((0.87 - y) / 0.073, 0, 1), path)
      : fingerPoint(i, d, radius);
    if (!thumb) {
      point.y += Math.max(0, y - 0.811);
      point.x += MathUtils.clamp((x - 0.263 - fingerX[i]) * 0.35, -0.005, 0.005);
      const depth = 0.004 * Math.tanh((p.z - 0.05 - 0.056 * d) / 0.009);
      point.z += depth * Math.cos(d * arc[i]);
      point.y += depth * Math.sin(d * arc[i]);
    } else point.x += 0.005 * Math.tanh((x - 0.31) / 0.007);
    point.x *= side;
    p.lerp(point.add(grip), 1 - MathUtils.smoothstep(y, 0.827, 0.88));
  };
}

// The atlas contains exposed finger bones. Add a continuous contact surface
// around them, with a separately opposed thumb. One static mesh per grasp.
export function handGeometry(grip: V, radius: number, side: number) {
  const positions: number[] = [],
    indices: number[] = [],
    colors: number[] = [];
  const sections = 24;
  function tube(points: V[], radii: number[], widths = radii, axis = X) {
    const first = positions.length / 3;
    let lateral = axis.clone();
    points.forEach((center, i) => {
      const tangent = points[Math.min(i + 1, points.length - 1)]
        .clone()
        .sub(points[Math.max(i - 1, 0)])
        .normalize();
      lateral.projectOnPlane(tangent).normalize();
      const depth = tangent.clone().cross(lateral);
      for (let j = 0; j < sections; j++) {
        const angle = (j * 2 * Math.PI) / sections;
        const p = center
          .clone()
          .addScaledVector(lateral, widths[i] * Math.cos(angle))
          .addScaledVector(depth, radii[i] * Math.sin(angle));
        if (first === 0) {
          // Tendon relief continues over the back of the hand to the knuckles.
          const ridge = Math.max(
            ...fingerX.map((x) =>
              Math.exp(-(((p.x - x * (1 - 7 * p.y) + p.y * 0.15) / 0.006) ** 2)),
            ),
          );
          const back = MathUtils.smoothstep(-p.z, radius + 0.009, radius + 0.022);
          const taper = 1 - MathUtils.smoothstep(p.y, 0.012, 0.073);
          p.z -= ridge * back * taper * 0.0038;
          p.y += (0.012 * Math.abs(p.x / 0.044) ** 2 + 0.003 * Math.sin(65 * p.x)) * taper;
        }
        p.x *= side;
        positions.push(...p.add(grip).toArray());
        const occlusion =
          i === 0 || i === points.length - 1
            ? 0.64
            : first === 0
              ? 0.91
              : 0.95 - 0.22 * Math.abs(Math.cos(angle)) ** 6;
        colors.push(0.286 * occlusion, 0.352 * occlusion, 0.423 * occlusion);
        if (i === 0) continue;
        const a = first + (i - 1) * sections + j,
          b = first + (i - 1) * sections + ((j + 1) % sections);
        const c = a + sections,
          d = b + sections;
        if (side === 1) indices.push(a, b, c, b, d, c);
        else indices.push(a, c, b, b, c, d);
      }
    });
  }
  tube(
    [
      new V(-0.013, 0.09, -0.047),
      new V(-0.013, 0.078, -0.044),
      new V(-0.009, 0.059, -0.038),
      new V(-0.004, 0.04, -radius - 0.014),
      new V(0, 0.019, -radius - 0.014),
      new V(0, 0.004, -radius - 0.011),
      new V(0, -0.006, -radius - 0.01),
      new V(0, -0.01, -radius - 0.01),
    ],
    [0.002, 0.017, 0.021, 0.018, 0.014, 0.011, 0.006, 0.0001],
    [0.004, 0.027, 0.034, 0.04, 0.043, 0.042, 0.036, 0.002],
  );
  fingerRadii.forEach((r, i) => {
    const samples = [0, 0.04, 0.16, 0.28, 0.34, 0.39, 0.5, 0.62, 0.68, 0.74, 0.84, 0.92, 0.97, 1];
    const sizes = [1.15, 1.12, 1, 0.96, 0.92, 1.04, 0.96, 0.91, 0.87, 0.96, 0.91, 0.83, 0.59, 0.04];
    tube(
      [
        new V(fingerX[i] * 0.79 - 0.005, 0.042, -radius - 0.021),
        new V(fingerX[i] * 0.94, 0.019, -radius - 0.02),
        new V(fingerX[i], 0.009, -radius - 0.015),
        ...samples.map((t) => fingerPoint(i, t, radius)),
      ],
      [0.003, 0.008, 0.011, ...sizes.map((k) => r * k)],
    );
  });
  const path = thumbPath(radius);
  tube(
    [0, 0.1, 0.2, 0.32, 0.4, 0.48, 0.59, 0.72, 0.8, 0.9, 0.965, 1].map((t) => thumbPoint(t, path)),
    [0.014, 0.016, 0.016, 0.014, 0.013, 0.012, 0.011, 0.0105, 0.011, 0.01, 0.007, 0.0001],
    undefined,
    Z,
  );
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
