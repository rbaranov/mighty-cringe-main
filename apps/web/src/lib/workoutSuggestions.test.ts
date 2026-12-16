import { describe, expect, it } from 'vitest';

import type { Exercise, WorkoutExercise } from '@mighty-cringe/contracts';

import { fallbackCatalog } from './fallbackCatalog';
import { buildSuggestedPlan, samePlan } from './workoutSuggestions';

const muscles: Exercise['primaryMuscles'][number][] = [
  'back',
  'middle_delt',
  'chest',
  'biceps',
  'quadriceps',
  'triceps',
];

function exercise(id: string, primaryMuscles: Exercise['primaryMuscles']): Exercise {
  return { ...fallbackCatalog[0]!, id, nameRu: id, nameEn: id, primaryMuscles };
}

const catalog = muscles.flatMap((muscle) => [
  exercise(`${muscle}-familiar`, [muscle]),
  exercise(`${muscle}-alternative`, [muscle]),
]);

function plan(ids: string[]): WorkoutExercise[] {
  return ids.map((exerciseId, position) => ({
    id: `20000000-0000-4000-8000-${String(position + 1).padStart(12, '0')}`,
    exerciseId,
    position,
    supersetGroup: Math.floor(position / 2) + 1,
  }));
}

const a = 'back-familiar',
  b = 'chest-familiar',
  c = 'biceps-familiar';
function history(...days: string[][]) {
  const workouts = days.map((ids, i) => ({
    id: String(i),
    endedAt: new Date(i * 86400000).toISOString(),
    exercises: plan(ids),
  }));
  const sets = workouts.flatMap((w) =>
    w.exercises.map((item) => ({
      workoutId: w.id,
      exerciseId: item.exerciseId,
      performedAt: w.endedAt,
    })),
  );
  return { catalog, workouts, sets };
}
function ids(input: Parameters<typeof buildSuggestedPlan>[0]) {
  return buildSuggestedPlan(input).map((item) => item.exerciseId);
}
describe('history plans', () => {
  it('continues A B A in chronological order', () => {
    expect(ids(history([a], [b], [a]))).toEqual([b]);
  });
  it('continues a three day split across a replacement', () => {
    expect(ids(history([a], [b], [c], ['back-alternative']))).toEqual([b]);
  });
  it('uses the longest context when a day repeats', () => {
    expect(ids(history([a], [b], [c], [b], [a], [b]))).toEqual([c]);
  });
  it('falls back to the latest day when no pattern matches', () => {
    expect(ids(history([a], [b], [c]))).toEqual([c]);
  });
  it('keeps large plans, singles and groups with fresh identities', () => {
    const input = history(catalog.slice(0, 9).map((e) => e.id));
    const items = input.workouts[0].exercises;
    items[2].supersetGroup = 1;
    items[3].supersetGroup = null;
    const original = structuredClone(input);
    items.reverse();
    const result = buildSuggestedPlan(input);
    expect(result.map((item) => item.supersetGroup)).toEqual([1, 1, 1, null, 2, 2, 3, 3, null]);
    expect(result.map((item) => item.exerciseId)).toEqual(
      original.workouts[0].exercises.map((item) => item.exerciseId),
    );
    expect(result[0].id).not.toBe(items[8].id);
    expect(items[0].position).toBe(8);
  });
  it('ignores active, skipped, deleted and duplicate sets', () => {
    const input = history([a, b, c], [b]);
    expect(
      ids({
        ...input,
        workouts: [input.workouts[0], { ...input.workouts[1], endedAt: null }],
        sets: [input.sets[0], input.sets[0], { ...input.sets[1], deleted: true }, input.sets[3]],
      }),
    ).toEqual([a]);
  });
  it('filters dislikes and missing exercises and dissolves broken pairs', () => {
    const result = buildSuggestedPlan({
      ...history([a, b, c]),
      catalog: catalog.filter((e) => e.id !== c),
      preferences: new Map([[a, 'dislike']]),
    });
    expect(result).toMatchObject([{ exerciseId: b, supersetGroup: null }]);
  });
  it('recovers performed exercises absent from the plan', () => {
    const input = history([a, b]);
    input.workouts[0].exercises = [];
    expect(ids(input)).toEqual([a, b]);
  });
  it('cycles through unique options including different links', () => {
    const input = history([a, b], [a, b], [a, b]);
    input.workouts[0].exercises.forEach((item) => (item.supersetGroup = null));
    const first = buildSuggestedPlan(input);
    const second = buildSuggestedPlan({ ...input, previous: first });
    expect(samePlan(first, second)).toBe(false);
    expect(samePlan(first, buildSuggestedPlan({ ...input, previous: second }))).toBe(true);
  });
  it('uses stable singles without history and respects likes', () => {
    const input = { ...history(), preferences: new Map([[c, 'like' as const]]) };
    const first = buildSuggestedPlan(input);
    expect(first[0].exerciseId).toBe(c);
    expect(first.every((item) => item.supersetGroup === null)).toBe(true);
    expect(samePlan(first, buildSuggestedPlan(input))).toBe(true);
    expect(ids({ ...input, previous: first })).not.toContain(c);
  });
  it('returns an empty editable plan if nothing is allowed', () => {
    expect(ids({ ...history([a]), catalog: [] })).toEqual([]);
  });
});

describe('program structure and favorites', () => {
  it('continues a four day cycle even when another day is a favorite', () => {
    const fourth = 'triceps-familiar';
    const input = history([a], [b], [c], [fourth], [a], [b], [c]);
    expect(
      ids({ ...input, workouts: input.workouts.map((w, i) => ({ ...w, isFavorite: i === 0 })) }),
    ).toEqual([fourth]);
  });
  it('prefers recurring muscle groups and links after a short outlier', () => {
    const regular = [a, b, c, 'triceps-familiar'];
    const input = history(regular, regular, regular, ['quadriceps-familiar']);
    expect(ids(input)).toEqual(regular);
  });
  it('keeps a recurring triset intact', () => {
    const input = history([a, b, c], [a, b, c], [a, b, c], ['quadriceps-familiar']);
    for (const w of input.workouts.slice(0, 3)) w.exercises[2].supersetGroup = 1;
    expect(buildSuggestedPlan(input).map((item) => item.supersetGroup)).toEqual([1, 1, 1]);
  });
  it('breaks a tie in favor of a familiar favorite', () => {
    const input = history([a], [b], [c], ['triceps-familiar']);
    expect(ids(input)).toEqual([c]);
    expect(
      ids({ ...input, workouts: input.workouts.map((w, i) => ({ ...w, isFavorite: i === 1 })) }),
    ).toEqual([b]);
  });
  it('offers an older favorite as an alternative without changing the cycle', () => {
    const input = history([a, b], ...Array.from({ length: 12 }, () => [c]));
    const workouts = input.workouts.map((w, i) => ({ ...w, isFavorite: i === 0 }));
    const previous = buildSuggestedPlan({ ...input, workouts });
    expect(previous.map((item) => item.exerciseId)).toEqual([c]);
    expect(ids({ ...input, workouts, previous })).toEqual([a, b]);
  });
  it('preserves an unperformed favorite as a template and filters dislikes', () => {
    const input = history([a, b, c]);
    const result = buildSuggestedPlan({
      ...input,
      workouts: [{ ...input.workouts[0], isFavorite: true }],
      sets: [],
      preferences: new Map([[c, 'dislike']]),
    });
    expect(result.map((item) => item.exerciseId)).toEqual([a, b]);
    expect(result.map((item) => item.supersetGroup)).toEqual([1, 1]);
  });
});
