import type { Exercise, ExercisePreferenceValue, WorkoutExercise } from '@mighty-cringe/contracts';

import { copyWorkoutPlan, normalizeWorkoutPlan } from './workoutPlan';

type WorkoutHistoryItem = {
  id: string;
  endedAt: string | null;
  exercises: readonly WorkoutExercise[];
  isFavorite?: boolean;
};

type PerformedSet = {
  workoutId: string;
  exerciseId: string;
  deleted?: boolean;
  performedAt: string;
};

type Plan = WorkoutExercise[];

export function samePlan(a: Plan, b: Plan) {
  return (
    a.length === b.length &&
    a.every(
      (item, i) => item.exerciseId === b[i].exerciseId && item.supersetGroup === b[i].supersetGroup,
    )
  );
}

// Compare performed movements, allowing a substitution within the same muscle group.
function similar(a: Plan, b: Plan, catalog: Map<string, Exercise>) {
  const remaining = new Set(b.map((item) => item.exerciseId));
  const unmatched = a.filter((item) => !remaining.delete(item.exerciseId));
  let score = a.length - unmatched.length;
  for (const item of unmatched) {
    const muscle = catalog.get(item.exerciseId)?.primaryMuscles[0];
    if (!muscle) continue;
    const match = [...remaining].find((id) => catalog.get(id)?.primaryMuscles[0] === muscle);
    if (match) {
      remaining.delete(match);
      score += 0.75;
    }
  }
  const size = Math.max(a.length, b.length);
  // A shared muscle split alone does not establish a cycle of specific workouts.
  return score >= 0.7 * size && (size === 1 || a.length - unmatched.length >= size / 2);
}

// Newest first. Find the longest recent sequence seen before and take its successor.
function continuation(history: Plan[], catalog: Map<string, Exercise>) {
  let bestLength = 0;
  let next = 0;
  for (let offset = 1; offset < history.length; offset++) {
    let length = 0;
    while (
      offset + length < history.length &&
      similar(history[length], history[offset + length], catalog)
    )
      length++;
    if (length > bestLength) {
      bestLength = length;
      next = offset - 1;
    }
  }
  return bestLength ? history[next] : undefined;
}

function describePlan(plan: Plan, catalog: Map<string, Exercise>) {
  const groups = new Map<number | string, string[]>();
  const muscles = new Set<string>();
  for (const item of plan) {
    const muscle = catalog.get(item.exerciseId)?.primaryMuscles[0] ?? item.exerciseId;
    muscles.add(muscle);
    const key = item.supersetGroup ?? item.id;
    const group = groups.get(key) ?? [];
    group.push(muscle);
    groups.set(key, group);
  }
  return {
    exercises: new Set(plan.map((item) => item.exerciseId)),
    muscles,
    links: new Set([...groups.values()].map((group) => group.sort().join(','))),
    shape: [...groups.values()].map((group) => group.length).join(','),
  };
}

function overlap(a: Set<string>, b: Set<string>) {
  let common = 0;
  for (const id of a) if (b.has(id)) common++;
  return (2 * common) / (a.size + b.size);
}

// Keep real combinations intact. Prefer representative sessions and rotate movements
// from the last session when there are comparable alternatives.
function rankPlans(history: Plan[], favorites: Plan[], catalog: Map<string, Exercise>) {
  const recent = history.map((plan) => describePlan(plan, catalog));
  const templates = favorites.map((plan) => describePlan(plan, catalog));
  function score(plan: Plan) {
    const candidate = describePlan(plan, catalog);
    const typical =
      recent.reduce(
        (sum, day) =>
          sum +
          3 * overlap(candidate.muscles, day.muscles) +
          2 * overlap(candidate.exercises, day.exercises) +
          overlap(candidate.links, day.links) +
          Number(candidate.shape === day.shape),
        0,
      ) / recent.length;
    const favorite = templates.some(
      (t) => overlap(candidate.exercises, t.exercises) >= 0.7 && candidate.shape === t.shape,
    );
    return typical + (favorite ? 0.2 : 0) - overlap(candidate.exercises, recent[0].exercises);
  }
  return history
    .map((plan) => ({ plan, score: score(plan) }))
    .sort((a, b) => b.score - a.score)
    .map((item) => item.plan);
}

export function buildSuggestedPlan({
  catalog,
  workouts,
  sets,
  preferences = new Map(),
  previous,
}: {
  catalog: readonly Exercise[];
  workouts: readonly WorkoutHistoryItem[];
  sets: readonly PerformedSet[];
  preferences?: ReadonlyMap<string, ExercisePreferenceValue | null | undefined>;
  previous?: Plan;
}): Plan {
  const allowed = new Map(
    catalog
      .filter((exercise) => !exercise.deletedAt && preferences.get(exercise.id) !== 'dislike')
      .map((exercise) => [exercise.id, exercise]),
  );
  const performed = new Map<string, Map<string, string>>();
  for (const set of sets) {
    if (set.deleted || !allowed.has(set.exerciseId)) continue;
    const movements = performed.get(set.workoutId) ?? new Map<string, string>();
    const first = movements.get(set.exerciseId);
    if (!first || set.performedAt < first) movements.set(set.exerciseId, set.performedAt);
    performed.set(set.workoutId, movements);
  }
  const history: Plan[] = [];
  const completed = workouts
    .filter((w) => w.endedAt && performed.has(w.id))
    .sort((a, b) => b.endedAt!.localeCompare(a.endedAt!) || a.id.localeCompare(b.id));
  for (const workout of completed.slice(0, 12)) {
    const remaining = new Map(performed.get(workout.id));
    const plan = [...workout.exercises]
      .sort((a, b) => a.position - b.position)
      .filter((item) => remaining.delete(item.exerciseId));
    // Sets can outlive their plan entry. Recover these as standalone movements.
    for (const [exerciseId] of [...remaining].sort(
      (a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]),
    )) {
      if (plan.length >= 100) break;
      plan.push({ id: exerciseId, exerciseId, position: plan.length, supersetGroup: null });
    }
    history.push(normalizeWorkoutPlan(plan));
  }

  const favorites = workouts
    .filter((w) => w.isFavorite && w.endedAt)
    .sort((a, b) => b.endedAt!.localeCompare(a.endedAt!))
    .map((w) => {
      const seen = new Set<string>();
      return normalizeWorkoutPlan(
        [...w.exercises]
          .sort((a, b) => a.position - b.position)
          .filter((item) => {
            if (!allowed.has(item.exerciseId) || seen.has(item.exerciseId)) return false;
            seen.add(item.exerciseId);
            return true;
          }),
      );
    })
    .filter((plan) => plan.length);

  if (history.length || favorites.length) {
    const next = continuation(history, allowed);
    const ranked = history.length >= 4 ? rankPlans(history, favorites, allowed) : history;
    const options: Plan[] = [];
    for (const plan of [next, ...ranked, ...favorites]) {
      if (plan && !options.some((option) => samePlan(option, plan))) options.push(plan);
    }
    const index = previous ? options.findIndex((plan) => samePlan(plan, previous)) : -1;
    return copyWorkoutPlan(options[(index + 1) % options.length]);
  }

  const rank = (id: string) => Number(preferences.get(id) === 'like');
  const choices = [...allowed.keys()].sort((a, b) => rank(b) - rank(a) || a.localeCompare(b));
  const start = previous?.length ? choices.indexOf(previous[0].exerciseId) + 1 : 0;
  const ids = choices.length > 4 ? [...choices.slice(start), ...choices.slice(0, start)] : choices;
  return ids.slice(0, 4).map((exerciseId, position) => ({
    id: crypto.randomUUID(),
    exerciseId,
    position,
    supersetGroup: null,
  }));
}
