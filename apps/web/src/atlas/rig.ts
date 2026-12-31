import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { Muscle } from './guide';
import type { Exercise } from '@mighty-cringe/contracts';

const regions: Record<Muscle, RegExp> = {
  chest: /pectoralis major/,
  back: /latissimus|rhomboid|transverse part of .*trapezius|teres major/,
  front_delt: /clavicular part of .*deltoid/,
  middle_delt: /acromial part of .*deltoid/,
  rear_delt: /spinal part of .*deltoid/,
  biceps: /biceps brachii|\bbrachialis/,
  triceps: /triceps brachii/,
  quadriceps: /vastus|rectus femoris/,
  glutes: /gluteus maximus/,
  hamstrings: /semitendinosus|semimembranosus|biceps femoris/,
  adductors: /adductor (magnus|longus|brevis)|pectineus|gracilis/,
  calves: /gastrocnemius|soleus/,
  core: /rectus abdominis|external oblique/,
  rotator_cuff: /infraspinatus|teres minor|subscapularis/,
};
export function muscleMatches(name: string, m: Muscle, n: number) {
  if (m === 'rotator_cuff')
    return (n === 42 ? /subscapularis/ : /infraspinatus|teres minor/).test(name);
  if (m === 'back' && [7, 23, 61, 71, 72].includes(n))
    return /longissimus thoracis|iliocostalis (lumborum|thoracis)|spinalis thoracis|multifidus lumborum/.test(
      name,
    );
  if (m === 'back' && [1, 16, 19, 26, 34, 58, 63].includes(n))
    return /latissimus|teres major/.test(name);
  if (m === 'back' && [20, 22, 36].includes(n))
    return /rhomboid|transverse part of .*trapezius/.test(name);
  if (m === 'glutes' && n === 37) return /gluteus (medius|minimus)|tensor fasciae/.test(name);
  if (m === 'biceps' && n === 68) return /\bbrachialis|brachioradialis|biceps brachii/.test(name);
  if (m === 'core' && [39, 41, 70].includes(n)) return /rectus abdominis/.test(name);
  return regions[m]?.test(name);
}
export type V = T.Vector3;
export const V = T.Vector3;
export const joints = (sign: number) => ({
  shoulder: new V(0.16 * sign, 1.39, -0.005),
  elbow: new V(0.212 * sign, 1.115, -0.008),
  wrist: new V(0.25 * sign, 0.889, 0.037),
  grip: new V(0.263 * sign, 0.812, 0.082),
  hip: new V(0.093 * sign, 0.889, 0),
  knee: new V(0.079 * sign, 0.449, -0.002),
  ankle: new V(0.073 * sign, 0.076, -0.003),
});
export const pelvis = new V(0, 0.889, 0);
export const jointCount = 5; // Upper arm, forearm, thigh, shin, foot, per side.
export const headIndex = 1 + jointCount * 2;
export const handIndex = (s: number) => headIndex + (s === 1 ? 1 : 2);
export const boneCount = headIndex + 3;
const smooth = T.MathUtils.smoothstep;
let original: Promise<T.Group> | undefined;
export function loadAtlas() {
  if (!original)
    original = new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .loadAsync('/ecorche.meshopt.glb')
      .then((model) => {
        model.scene.updateMatrixWorld(true);
        return model.scene;
      })
      .catch((error) => {
        original = undefined;
        throw error;
      });
  return original;
}

// Bone 0 is the trunk. Bind in world metres. Blend soft tissue across joints,
// but keep each solid bone on its own segment. Each side has five transforms.
export function makeRig(source: T.Group, exercise: Exercise, n: number, isolate: boolean) {
  const bones = Array.from({ length: boneCount }, () => new T.Bone());
  const geometry = new T.BufferGeometry();
  const parts: T.Mesh[] = [];
  let count = 0,
    indices = 0;
  source.traverse((obj) => {
    if (!(obj instanceof T.Mesh)) return;
    parts.push(obj);
    count += obj.geometry.attributes.position.count;
    indices += obj.geometry.index!.count;
  });
  const xyz = new Float32Array(count * 3),
    normal = new Float32Array(count * 3),
    colors = new Float32Array(count * 3);
  const weights = new Float32Array(count * 4),
    bind = new Uint8Array(count * 4),
    idx = new Uint32Array(indices);
  const p = new V(),
    v = new V(),
    tint = new T.Color();
  let offset = 0,
    k = 0;
  const names = new Set<string>();
  for (const mesh of parts) {
    const a = mesh.geometry.attributes;
    const name = String(mesh.userData.name).toLowerCase();
    const side = mesh.userData.side;
    const working = ![29, 30, 42, 56, 65, 75].includes(n) || side === 'left';
    const primary = working && exercise.primaryMuscles.some((m) => muscleMatches(name, m, n));
    const secondary = working && exercise.secondaryMuscles.some((m) => muscleMatches(name, m, n));
    const bone = mesh.userData.layer === 'skeleton';

    const box = mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld);
    const middle = box.getCenter(new V());
    const start = middle.x < 0 ? 1 + jointCount : 1;
    const arm =
      (Math.abs(middle.x) > 0.17 && middle.y > 0.7 && middle.y < 1.38) ||
      /deltoid|brachii|brachialis|humerus|coracobrachialis/.test(name);
    const leg =
      (middle.y < 0.85 || /gluteus|tensor fasciae|adductor|psoas major|iliacus/.test(name)) &&
      !arm &&
      !/sacrum|coccyx|hip bone/.test(name);
    const attach =
      /pectoralis major|latissimus|teres (minor|major)|subscapularis|infraspinatus|supraspinatus/.test(
        name,
      );
    const upper = /humerus|brachialis|brachii|deltoid/.test(name);
    if (primary || secondary) names.add(name);
    // An isolation view keeps the skeleton as a landmark and reveals deep muscles.
    if (isolate && !bone && !primary && !secondary) continue;
    tint.set(primary ? 0xff4826 : secondary ? 0xffb839 : bone ? 0xe2e7ec : 0x91a0ae);
    for (let j = 0; j < a.position.count; j++) {
      const index = offset + j;
      p.fromBufferAttribute(a.position, j)
        .applyMatrix4(mesh.matrixWorld)
        .toArray(xyz, index * 3);
      v.fromBufferAttribute(a.normal, j)
        .transformDirection(mesh.matrixWorld)
        .toArray(normal, index * 3);
      const lum = a.color ? Math.min(1, Math.sqrt(a.color.getX(j)) * 1.18) : 1;
      v.set(tint.r, tint.g, tint.b)
        .multiplyScalar(lum)
        .toArray(colors, index * 3);
      const x = Math.abs(p.x),
        y = p.y;
      // Curl the distal phalanges around the handle instead of leaving an open palm.
      if (arm && n && ![77, 78, 79, 37, 38, 28, 33].includes(n) && y < 0.812) {
        const d = 0.812 - y;
        // Strip the resting curve of the fingers before bending them around the grip.
        const angle = Math.min(d / 0.022, 3.55);
        const r = 0.082 - p.z + 0.021 * smooth(d, 0, 0.052) + 0.024 * smooth(d, 0.038, 0.08);
        p.y = 0.812 - r * Math.sin(angle);
        p.z = 0.082 - r * Math.cos(angle);
        if (/thumb|pollicis/.test(name)) p.x -= Math.sign(p.x) * d * 0.85;
        p.toArray(xyz, index * 3);
      }
      let b1 = 0,
        b2 = 0,
        t = 0;
      if (y > 1.44 && !arm && !attach) {
        b2 = headIndex;
        t = bone ? Number(middle.y > 1.475) : smooth(y, 1.445, 1.545);
      } else if (arm) {
        b1 = start;
        b2 = start + 1;
        t = bone ? Number(!upper) : 1 - smooth(y, 1.065, 1.153);
        if (n === 77 && y < 0.919) {
          b1 = start + 1;
          b2 = handIndex(middle.x > 0 ? 1 : -1);
          t = bone ? Number(!/ulna|radius/.test(name)) : 1 - smooth(y, 0.86, 0.918);
        }
        if (!bone && y > 1.26) {
          b1 = 0;
          b2 = start;
          t = smooth(x, 0.109, 0.185) * (1 - smooth(y, 1.36, 1.446) * 0.55);
        }
      } else if (!leg && !bone && !attach && y < 0.938 && !/hand|finger/.test(name)) {
        b2 = start + 2;
        t = 0.58 * (1 - smooth(y, 0.78, 0.936));
      } else if (attach) {
        b2 = start;
        t = smooth(x, 0.135, 0.187) * smooth(y, 1.26, 1.34);
      } else if (leg) {
        if (y > 0.72) {
          b2 = start + 2;
          t = bone ? 1 : 1 - smooth(y, 0.748, 0.966);
        } else if (y > 0.21) {
          b1 = start + 2;
          b2 = start + 3;
          t = bone ? Number(!/femur|patella/.test(name)) : 1 - smooth(y, 0.396, 0.5);
        } else {
          b1 = start + 3;
          b2 = start + 4;
          t = bone ? Number(!/tibia|fibula/.test(name)) : 1 - smooth(y, 0.042, 0.119);
        }
      }
      bind[index * 4] = b1;
      bind[index * 4 + 1] = b2;
      weights[index * 4] = 1 - t;
      weights[index * 4 + 1] = t;
    }
    const src = mesh.geometry.index!;
    for (let j = 0; j < src.count; j++) idx[k++] = offset + src.getX(j);
    offset += a.position.count;
  }
  geometry.setIndex(new T.BufferAttribute(idx.subarray(0, k), 1));
  geometry.setAttribute('position', new T.BufferAttribute(xyz, 3));
  geometry.setAttribute('normal', new T.BufferAttribute(normal, 3));
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
  geometry.setAttribute('skinIndex', new T.BufferAttribute(bind, 4));
  geometry.setAttribute('skinWeight', new T.BufferAttribute(weights, 4));
  const model = new T.SkinnedMesh(
    geometry,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }),
  );
  bones.forEach((b) => {
    model.add(b);
    b.matrixAutoUpdate = false;
  });
  model.bind(new T.Skeleton(bones));
  model.frustumCulled = false;
  return { model, bones, names };
}
