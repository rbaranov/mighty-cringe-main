import { Box3, Euler, MathUtils, OrthographicCamera, Vector3 } from 'three';
import type { Pose } from './pose';
import type { MuscleTarget } from './rig';

type Frame = Pick<Pose, 'matrices' | 'shape'>;
export type ScreenPoint = { x: number; y: number };

// Same displacement, then the same two bone weights as the vertex shader.
// A centroid moves continuously even when two vertices trade places at an extremum.
export function muscleCenter(target: MuscleTarget, frame: Frame, out: Vector3) {
  const a = new Vector3(),
    b = new Vector3();
  out.setScalar(0);
  for (const { p, offset, b1, b2, t } of target.samples) {
    a.copy(p).addScaledVector(offset, frame.shape[target.channel]);
    b.copy(a).applyMatrix4(frame.matrices[b2]);
    out.add(a.applyMatrix4(frame.matrices[b1]).lerp(b, t));
  }
  return out.divideScalar(target.samples.length);
}

export function makeOrbit(
  points: Vector3[],
  targets: MuscleTarget[],
  padding: number,
  startYaw: number,
  startPitch: number,
) {
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 25);
  const overview = new Vector3();
  const center = new Vector3();
  const point = new Vector3();
  let yaw = startYaw,
    pitch = startPitch;
  let width = 1,
    height = 1,
    overviewSpan = 1,
    lockedSpan = 1,
    zoom = 1;
  let target: MuscleTarget | undefined;

  // Fit the whole repetition only on resize or rotation. Once zoomed in, keep
  // the world scale fixed even if a bar swings from side-on to end-on.
  function fit(w = width, h = height) {
    width = w;
    height = h;
    camera.quaternion.setFromEuler(new Euler(-pitch, yaw, 0, 'YXZ'));
    const inverse = camera.quaternion.clone().invert();
    const box = new Box3();
    for (const p of points) box.expandByPoint(point.copy(p).applyQuaternion(inverse));
    box.getCenter(overview).applyQuaternion(camera.quaternion);
    box.getSize(point);
    overviewSpan =
      Math.max((point.x + 2 * padding) / w, (point.y + 2 * padding) / h) * Math.min(w, h);
    project();
  }
  function project() {
    const span = MathUtils.lerp(overviewSpan, lockedSpan, weight()) / zoom;
    const unit = span / (2 * Math.min(width, height));
    camera.right = width * unit;
    camera.left = -camera.right;
    camera.top = height * unit;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
  }
  function weight() {
    return MathUtils.smoothstep(zoom, 1, 1.85);
  }
  function follow(frame: Frame) {
    center.copy(overview);
    if (target) center.lerp(muscleCenter(target, frame, point), weight());
    camera.position.set(0, 0, 5).applyQuaternion(camera.quaternion).add(center);
    camera.updateMatrixWorld();
  }
  // Choose once, at the start of zoom. Never hop to the other shoulder
  // halfway through a repetition or while orbiting across the midline.
  function pick(frame: Frame, at: ScreenPoint) {
    let best = Infinity;
    const inverse = camera.quaternion.clone().invert();
    for (const candidate of targets) {
      muscleCenter(candidate, frame, point).sub(camera.position).applyQuaternion(inverse);
      const dx = point.x - ((at.x * 2) / width - 1) * camera.right;
      const dy = point.y - (1 - (at.y * 2) / height) * camera.top;
      const score = dx * dx + dy * dy - 0.16 * point.z;
      if (score < best) {
        best = score;
        target = candidate;
      }
    }
  }
  function scale(factor: number, frame: Frame, at = { x: width / 2, y: height / 2 }) {
    if (zoom === 1 && factor > 1) {
      lockedSpan = overviewSpan;
      pick(frame, at);
    }
    zoom = MathUtils.clamp(zoom * factor, 1, Math.max(2, lockedSpan / 0.12));
    if (zoom === 1) target = undefined;
    project();
  }
  function reset() {
    target = undefined;
    yaw = startYaw;
    pitch = startPitch;
    zoom = 1;
    fit();
  }
  function toggle(frame: Frame, at?: ScreenPoint) {
    if (zoom > 1) return reset();
    scale(2, frame, at);
    const size = target
      ? new Box3()
          .setFromPoints(target.samples.map((s) => s.p))
          .getSize(point)
          .length()
      : 0.3;
    scale(Math.max(1, lockedSpan / (zoom * MathUtils.clamp(size * 1.5, 0.28, 0.85))), frame);
  }
  function rotate(dx: number, dy: number) {
    yaw -= dx * 0.012;
    pitch = MathUtils.clamp(pitch + dy * 0.009, -1.4, 1.4);
    fit();
  }
  return {
    camera,
    fit,
    follow,
    scale,
    toggle,
    rotate,
    reset,
    get channel() {
      return target?.channel ?? 0;
    },
    get tracking() {
      return weight();
    },
    get yaw() {
      return yaw;
    },
  };
}
