import { AthleteContextLabel, useAthleteContext } from './AthleteContext';
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';

import type { Exercise } from '@mighty-cringe/contracts';

import type { LocalSet } from '../lib/db';
import {
  displayWeight,
  exerciseName,
  formatWeight,
  tr,
  usePreferences,
  weightUnit,
} from '../lib/preferences';
import {
  formatNumericInput,
  canonicalSetWeight,
  parseDecimalInput,
  parseIntegerInput,
  stepNumericInput,
} from './setSheetNumbers';

type Props = {
  exercise: Exercise | null;
  initial: LocalSet | null;
  defaults: LocalSet | null;
  useLatest?: boolean;
  setNumber?: number;
  previousSets?: LocalSet[];
  currentSets?: LocalSet[];
  useCurrentWeight?: boolean;
  previousWorkoutDate?: string | null;
  onClose: () => void;
  onDelete: (() => void) | null;
  onExplain: () => void;
  onSave: (input: {
    weightKg: number;
    reps: number;
    rir: number | null;
    comment: string | null;
  }) => void | Promise<void>;
};

export const setWeightStep = 1;
const softwareKeyboardThreshold = 80;
const historyExpandedKey = 'mighty-cringe:set-history-expanded';

export function SetSheet({
  exercise,
  initial,
  defaults,
  useLatest = false,
  setNumber = 1,
  previousSets = [],
  currentSets = [],
  useCurrentWeight = false,
  previousWorkoutDate = null,
  onClose,
  onDelete,
  onExplain,
  onSave,
}: Props) {
  const { locale, unitSystem } = usePreferences();
  const athlete = useAthleteContext();
  const explainLabel = athlete
    ? tr(locale, 'Написать подход', 'Type a set')
    : tr(locale, 'Сказать или написать', 'Speak or type');
  const [historyExpanded, setHistoryExpanded] = useState(() => {
    try {
      return window.localStorage.getItem(historyExpandedKey) !== 'false';
    } catch {
      return false;
    }
  });
  const source = initial ?? defaults;
  const [weight, setWeight] = useState(() =>
    source ? formatNumericInput(displayWeight(source.weightKg, unitSystem), locale) : '',
  );
  const [weightEdited, setWeightEdited] = useState(false);
  const [reps, setReps] = useState(() => (source ? String(source.reps) : ''));
  const [rir, setRir] = useState(() => (source?.rir == null ? '' : String(source.rir)));
  const [comment, setComment] = useState(initial?.comment ?? '');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const weightRef = useRef<HTMLInputElement>(null);
  const repsRef = useRef<HTMLInputElement>(null);
  const rirRef = useRef<HTMLInputElement>(null);
  const commentRef = useRef<HTMLInputElement>(null);
  const viewportStyle = useKeyboardViewport(Boolean(exercise), sheetRef);
  const maximumDisplayWeight = displayWeight(1000, unitSystem);
  const weightValue = parseDecimalInput(weight);
  const repsValue = parseIntegerInput(reps);
  const rirValue = rir === '' ? null : parseIntegerInput(rir);
  const canonicalWeightValue = canonicalSetWeight(
    weight,
    weightEdited ? null : (source?.weightKg ?? null),
    unitSystem,
  );
  const canSave =
    canonicalWeightValue !== null &&
    canonicalWeightValue >= 0 &&
    canonicalWeightValue <= 1000 &&
    repsValue !== null &&
    repsValue >= 1 &&
    repsValue <= 100 &&
    (rirValue === null || (rirValue >= 0 && rirValue <= 20));

  useEffect(() => {
    const source = initial ?? defaults;
    setWeight(source ? formatNumericInput(displayWeight(source.weightKg, unitSystem), locale) : '');
    setWeightEdited(false);
    setReps(source ? String(source.reps) : '');
    setRir(source?.rir === null || source?.rir === undefined ? '' : String(source.rir));
    setComment(initial?.comment ?? '');
    savingRef.current = false;
    setSaving(false);
  }, [exercise?.id, initial?.id, initial?.updatedAt, unitSystem]);

  useEffect(() => {
    if (!exercise) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [exercise]);

  if (!exercise) return null;

  function save() {
    if (
      !canSave ||
      canonicalWeightValue === null ||
      repsValue === null ||
      !claimSetSubmission(savingRef)
    ) {
      return;
    }
    setSaving(true);
    void Promise.resolve(
      onSave({
        weightKg: canonicalWeightValue,
        reps: repsValue,
        rir: rirValue,
        comment: comment.trim() || null,
      }),
    ).catch(() => {
      savingRef.current = false;
      setSaving(false);
    });
  }

  return (
    <div
      className="sheet-backdrop keyboard-aware-sheet-backdrop"
      role="presentation"
      style={viewportStyle}
      onMouseDown={onClose}
    >
      <section
        className="sheet set-sheet set-entry-sheet"
        aria-modal="true"
        aria-label={`${initial ? tr(locale, 'Изменить', 'Edit') : tr(locale, 'Новый', 'New')} ${tr(locale, 'подход', 'set')}: ${exerciseName(exercise, locale)}`}
        role="dialog"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="set-sheet-content" ref={sheetRef}>
          <div className="sheet-handle" />
          <AthleteContextLabel />
          <div className="set-entry-heading">
            <div>
              <p className="eyebrow">
                {initial
                  ? tr(locale, 'Изменить подход', 'Edit set')
                  : tr(locale, `Подход №${setNumber}`, `Set #${setNumber}`)}
              </p>
              <h2>{exerciseName(exercise, locale)}</h2>
            </div>
            <div className="set-entry-heading-actions">
              <button
                className="set-entry-close"
                aria-label={tr(locale, 'Отмена', 'Cancel')}
                disabled={saving}
                onClick={onClose}
                type="button"
              >
                ×
              </button>
            </div>
          </div>
          {!initial && (
            <button
              className="set-entry-microphone"
              onClick={onExplain}
              type="button"
              aria-label={explainLabel}
              title={explainLabel}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {athlete ? (
                  <path d="M4 5h16M12 5v14M8 19h8" />
                ) : (
                  <>
                    <rect x="9" y="2" width="6" height="12" rx="3" />
                    <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8" />
                  </>
                )}
              </svg>
              <span>{explainLabel}</span>
            </button>
          )}
          {currentSets.length > 0 && (
            <div className="set-history set-history-current">
              <p className="set-history-heading">
                {tr(locale, 'Текущая тренировка', 'Current workout')}
              </p>
              <ol>
                {currentSets.map((set, index) => (
                  <li
                    className={index + 1 === currentSets.length ? 'current-set' : undefined}
                    key={set.id}
                  >
                    <span>№{index + 1}</span>
                    <span>
                      {formatWeight(set.weightKg, locale, unitSystem)} × {set.reps}
                    </span>
                    <span>{set.rir === null ? 'RIR —' : `RIR ${set.rir}`}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {previousWorkoutDate ? (
            <div className="set-history">
              <details
                open={historyExpanded}
                onToggle={(event) => {
                  const expanded = event.currentTarget.open;
                  setHistoryExpanded(expanded);
                  try {
                    window.localStorage.setItem(historyExpandedKey, String(expanded));
                  } catch {
                    // Keep the choice for this session when browser storage is unavailable.
                  }
                }}
              >
                <summary>
                  {tr(locale, 'Последняя тренировка', 'Last workout')} ·{' '}
                  {new Date(previousWorkoutDate).toLocaleDateString(
                    locale === 'ru' ? 'ru-RU' : 'en-US',
                  )}
                </summary>
                <ol>
                  {previousSets.map((set, index) => (
                    <li
                      key={set.id}
                      className={index + 1 === setNumber ? 'matching-set' : undefined}
                    >
                      <span>№{index + 1}</span>
                      <span>
                        {formatWeight(set.weightKg, locale, unitSystem)} × {set.reps}
                      </span>
                      <span>{set.rir === null ? 'RIR —' : `RIR ${set.rir}`}</span>
                    </li>
                  ))}
                </ol>
              </details>
            </div>
          ) : (
            <p className="set-history-empty">
              {tr(
                locale,
                'Прошлых подходов этого упражнения пока нет.',
                'No previous sets for this exercise yet.',
              )}
            </p>
          )}
          {!initial && defaults && (
            <p className="set-entry-source">
              {useCurrentWeight
                ? `${tr(locale, 'Вес из текущей тренировки', 'Weight from this workout')} · ${tr(locale, `повторения из прошлого подхода №${setNumber}`, `reps from previous set #${setNumber}`)}`
                : useLatest
                  ? tr(locale, 'Последний результат', 'Latest result')
                  : tr(locale, `Прошлый подход №${setNumber}`, `Previous set #${setNumber}`)}
              : {formatWeight(defaults.weightKg, locale, unitSystem)} × {defaults.reps}
              {defaults.rir === null ? '' : ` · RIR ${defaults.rir}`}
            </p>
          )}
          <div className="form-grid">
            <NumericStepper
              allowDecimal
              decrementDisabled={weightValue !== null && weightValue <= 0}
              incrementDisabled={weightValue !== null && weightValue >= maximumDisplayWeight}
              inputLabel={`${tr(locale, 'Вес', 'Weight')}, ${weightUnit(unitSystem, locale)}`}
              label={
                <>
                  {tr(locale, 'Вес', 'Weight')}, {weightUnit(unitSystem, locale)}
                </>
              }
              locale={locale}
              maximum={maximumDisplayWeight}
              minimum={0}
              onChange={(value) => {
                setWeightEdited(true);
                setWeight(value);
              }}
              onEnter={() => focusAndReveal(sheetRef, repsRef)}
              placeholder="—"
              inputRef={weightRef}
              sheetRef={sheetRef}
              step={setWeightStep}
              value={weight}
            />
            <NumericStepper
              decrementDisabled={repsValue !== null && repsValue <= 1}
              incrementDisabled={repsValue !== null && repsValue >= 100}
              inputLabel={tr(locale, 'Повторы', 'Reps')}
              label={tr(locale, 'Повторы', 'Reps')}
              locale={locale}
              maximum={100}
              minimum={1}
              onChange={setReps}
              onEnter={() => focusAndReveal(sheetRef, rirRef)}
              placeholder="—"
              inputRef={repsRef}
              sheetRef={sheetRef}
              step={1}
              value={reps}
            />
            <NumericStepper
              decrementDisabled={rirValue !== null && rirValue <= 0}
              incrementDisabled={rirValue !== null && rirValue >= 20}
              inputLabel="RIR"
              label={
                <>
                  RIR
                  <span className="rir-help">
                    <button
                      aria-describedby="rir-tooltip"
                      aria-label={tr(locale, 'Что такое RIR?', 'What is RIR?')}
                      type="button"
                    >
                      ?
                    </button>
                    <span id="rir-tooltip" role="tooltip">
                      {tr(
                        locale,
                        'RIR — сколько повторов осталось бы в запасе до отказа. 0 — ни одного, 2 — ещё примерно два.',
                        'RIR means reps left in reserve before failure. 0 means none; 2 means about two more.',
                      )}
                    </span>
                  </span>
                </>
              }
              locale={locale}
              maximum={20}
              minimum={0}
              onChange={setRir}
              onEnter={() => focusAndReveal(sheetRef, commentRef)}
              placeholder="—"
              inputRef={rirRef}
              sheetRef={sheetRef}
              step={1}
              value={rir}
            />
          </div>
          <div className="set-entry-extras">
            <div className="form-grid">
              <label className="wide">
                {tr(locale, 'Комментарий', 'Comment')}
                <input
                  enterKeyHint="done"
                  maxLength={1000}
                  onChange={(event) => setComment(event.target.value)}
                  onFocus={(event) => revealInput(sheetRef, event.currentTarget)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return;
                    event.preventDefault();
                    save();
                  }}
                  placeholder={tr(locale, 'Как ощущалось?', 'How did it feel?')}
                  ref={commentRef}
                  value={comment}
                />
              </label>
            </div>
            {initial && onDelete && (
              <button
                className="button ghost set-entry-delete"
                disabled={saving}
                onClick={onDelete}
                type="button"
              >
                {tr(locale, 'Удалить подход', 'Delete set')}
              </button>
            )}
          </div>
        </div>
        <div className="set-sheet-actions">
          <button
            className="button primary full"
            disabled={!canSave || saving}
            onClick={save}
            type="button"
          >
            {saving
              ? tr(locale, 'Сохраняю…', 'Saving…')
              : initial
                ? tr(locale, 'Сохранить изменения', 'Save changes')
                : tr(locale, 'Сохранить подход', 'Save set')}
          </button>
        </div>
      </section>
    </div>
  );
}

function NumericStepper({
  allowDecimal = false,
  decrementDisabled,
  incrementDisabled,
  inputLabel,
  label,
  locale,
  maximum,
  minimum,
  onChange,
  onEnter,
  placeholder,
  inputRef,
  sheetRef,
  step,
  value,
}: {
  allowDecimal?: boolean;
  decrementDisabled: boolean;
  incrementDisabled: boolean;
  inputLabel: string;
  label: ReactNode;
  locale: 'ru' | 'en';
  maximum: number;
  minimum: number;
  onChange: (value: string) => void;
  onEnter: () => void;
  placeholder: string;
  inputRef: Ref<HTMLInputElement>;
  sheetRef: RefObject<HTMLElement | null>;
  step: number;
  value: string;
}) {
  return (
    <div className="set-stepper-field">
      <div className="set-stepper-label">{label}</div>
      <div
        className="set-stepper-control"
        onMouseDown={(event) => {
          if (
            event.target instanceof HTMLButtonElement &&
            sheetRef.current?.contains(document.activeElement) &&
            document.activeElement instanceof HTMLInputElement
          ) {
            event.preventDefault();
          }
        }}
      >
        <button
          aria-label={tr(locale, `Уменьшить: ${inputLabel}`, `Decrease: ${inputLabel}`)}
          disabled={decrementDisabled}
          onClick={() => onChange(stepNumericInput(value, -1, step, minimum, maximum, locale))}
          type="button"
        >
          −
        </button>
        <input
          aria-label={inputLabel}
          enterKeyHint="next"
          inputMode={allowDecimal ? 'decimal' : 'numeric'}
          onChange={(event) => onChange(event.target.value)}
          onFocus={(event) => revealInput(sheetRef, event.currentTarget)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            onEnter();
          }}
          pattern={allowDecimal ? '[0-9]*[.,]?[0-9]*' : '[0-9]*'}
          placeholder={placeholder}
          ref={inputRef}
          type="text"
          value={value}
        />
        <button
          aria-label={tr(locale, `Увеличить: ${inputLabel}`, `Increase: ${inputLabel}`)}
          disabled={incrementDisabled}
          onClick={() => onChange(stepNumericInput(value, 1, step, minimum, maximum, locale))}
          type="button"
        >
          +
        </button>
        {allowDecimal && (
          <button
            className="set-stepper-half"
            aria-label={tr(locale, `Прибавить 0,5: ${inputLabel}`, `Add 0.5: ${inputLabel}`)}
            disabled={incrementDisabled}
            onClick={() =>
              onChange(stepNumericInput(value || '0', 1, 0.5, minimum, maximum, locale))
            }
            type="button"
          >
            +{formatNumericInput(0.5, locale)}
          </button>
        )}
      </div>
    </div>
  );
}

function focusAndReveal(
  sheetRef: RefObject<HTMLElement | null>,
  ref: RefObject<HTMLInputElement | null>,
) {
  const input = ref.current;
  if (!input) return;
  input.focus({ preventScroll: true });
  revealInput(sheetRef, input);
}

function revealInput(sheetRef: RefObject<HTMLElement | null>, input: HTMLElement) {
  window.requestAnimationFrame(() => {
    const sheet = sheetRef.current;
    if (!sheet || !sheet.contains(input)) return;
    const sheetRect = sheet.getBoundingClientRect();
    const actionsRect = sheet
      .querySelector<HTMLElement>('.set-sheet-actions')
      ?.getBoundingClientRect();
    const control = input.closest('.set-stepper-control') ?? input;
    const inputRect = control.getBoundingClientRect();
    const delta = revealScrollDelta({
      fieldBottom: inputRect.bottom,
      fieldTop: inputRect.top,
      visibleBottom: Math.min(sheetRect.bottom, actionsRect?.top ?? sheetRect.bottom) - 16,
      visibleTop: sheetRect.top + 16,
    });
    if (delta !== 0) sheet.scrollTop += delta;
  });
}

export function useKeyboardViewport(
  active: boolean,
  sheetRef: RefObject<HTMLElement | null>,
): CSSProperties | undefined {
  const [style, setStyle] = useState<CSSProperties>();

  useEffect(() => {
    if (!active || !window.visualViewport) {
      setStyle(undefined);
      return;
    }
    const viewport = window.visualViewport;
    let deferredSync = 0;
    const sync = () => {
      const focused = document.activeElement;
      const focusedInput =
        (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) &&
        Boolean(sheetRef.current?.contains(focused));
      const nextStyle = keyboardViewportStyle({
        focusedInput,
        layoutHeight: window.innerHeight,
        viewportHeight: viewport.height,
        viewportOffsetTop: viewport.offsetTop,
      });
      setStyle(nextStyle);
      if (focusedInput && focused instanceof HTMLElement) revealInput(sheetRef, focused);
    };
    const syncAfterFocusChange = () => window.requestAnimationFrame(sync);
    const syncAfterOrientationChange = () => {
      setStyle(undefined);
      window.clearTimeout(deferredSync);
      deferredSync = window.setTimeout(sync, 250);
    };
    sync();
    viewport.addEventListener('resize', sync);
    viewport.addEventListener('scroll', sync);
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', syncAfterOrientationChange);
    window.addEventListener('pageshow', sync);
    document.addEventListener('focusin', syncAfterFocusChange);
    document.addEventListener('focusout', syncAfterFocusChange);
    return () => {
      window.clearTimeout(deferredSync);
      viewport.removeEventListener('resize', sync);
      viewport.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', syncAfterOrientationChange);
      window.removeEventListener('pageshow', sync);
      document.removeEventListener('focusin', syncAfterFocusChange);
      document.removeEventListener('focusout', syncAfterFocusChange);
    };
  }, [active, sheetRef]);

  return style;
}

export function keyboardViewportStyle({
  focusedInput,
  layoutHeight,
  viewportHeight,
  viewportOffsetTop,
}: {
  focusedInput: boolean;
  layoutHeight: number;
  viewportHeight: number;
  viewportOffsetTop: number;
}): CSSProperties | undefined {
  const occludedHeight = layoutHeight - viewportHeight;
  if (!focusedInput || occludedHeight < softwareKeyboardThreshold) return undefined;
  return {
    top: `${viewportOffsetTop}px`,
    bottom: 'auto',
    height: `${viewportHeight}px`,
  };
}

export function claimSetSubmission(lock: { current: boolean }) {
  if (lock.current) return false;
  lock.current = true;
  return true;
}

export function revealScrollDelta({
  fieldBottom,
  fieldTop,
  visibleBottom,
  visibleTop,
}: {
  fieldBottom: number;
  fieldTop: number;
  visibleBottom: number;
  visibleTop: number;
}) {
  if (fieldTop < visibleTop) return fieldTop - visibleTop;
  if (fieldBottom > visibleBottom) return fieldBottom - visibleBottom;
  return 0;
}
