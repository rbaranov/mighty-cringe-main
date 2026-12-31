import assert from 'node:assert/strict';
import test from 'node:test';

import { exerciseSchema, exerciseNameIssue } from '@mighty-cringe/contracts';
import { catalog } from './catalog.js';

test('the global catalog has stable unique entries and only direct featured videos', () => {
  assert.equal(catalog.length, 78);
  assert.equal(new Set(catalog.map((exercise) => exercise.id)).size, catalog.length);
  const featuredVideoUrls = catalog.flatMap((exercise) =>
    (exercise.videos ?? []).map((video) => video.url),
  );
  assert.equal(new Set(featuredVideoUrls).size, featuredVideoUrls.length);
  for (const exercise of catalog) {
    assert.ok(exercise.nameRu.length <= 80);
    assert.ok(exercise.nameEn.length <= 80);
    assert.ok(exercise.primaryMuscles.length > 0);
    exerciseSchema.parse(exercise);
    assert.equal(exerciseNameIssue(exercise.nameRu), null);
    assert.equal(exerciseNameIssue(exercise.nameEn), null);
    if (Number(exercise.id.slice(-4)) <= 41) assert.equal(exercise.videos?.length, 1);
    for (const video of exercise.videos ?? []) {
      assert.match(
        video.url,
        /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/u,
        `${exercise.nameRu} needs a direct YouTube URL`,
      );
    }
  }
});
