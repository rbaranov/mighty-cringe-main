import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { globalExerciseCatalog } from '@mighty-cringe/contracts';
import { guide } from './guide';
import { muscleMatches } from './rig';

it('resolves every primary and secondary muscle to labelled geometry in the packaged GLB', () => {
  const glb = readFileSync(new URL('../../public/ecorche.meshopt.glb', import.meta.url));
  // The first GLB chunk contains the glTF scene metadata, before the binary mesh data.
  expect(glb.toString('ascii', 16, 20)).toBe('JSON');
  const nodes = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12))).nodes as {
    mesh?: number;
    extras?: { name: string; layer: string; side: string };
  }[];
  const parts = nodes.filter((e) => e.mesh !== undefined);
  expect(parts).toHaveLength(634);
  const names = parts
    .filter((e) => e.extras?.layer.endsWith('muscles') && e.extras.side === 'left')
    .map((e) => e.extras!.name.toLowerCase());
  const missing: string[] = [];
  for (const exercise of globalExerciseCatalog) {
    const g = guide(exercise)!;
    for (const muscle of [...exercise.primaryMuscles, ...exercise.secondaryMuscles]) {
      if (!names.some((name) => muscleMatches(name, muscle, g.n)))
        missing.push(exercise.nameRu + ' / ' + muscle);
    }
  }
  expect(missing).toEqual([]);
});
