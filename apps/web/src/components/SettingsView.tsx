import {
  Play,
  UserRound,
  CloudDownload,
  TriangleAlert,
  UsersRound,
  ContactRound,
  Bell,
  Mic,
  Languages,
  ChevronRight,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';

import type {
  CurrentUser,
  Exercise,
  ExercisePreferenceValue,
  SetRecord,
  WorkoutRecord,
  TrainerAthleteSummary,
} from '@mighty-cringe/contracts';
import { useLiveQuery } from 'dexie-react-hooks';

import { db, type SyncConflict } from '../lib/db';
import { getNotificationSettings } from '../lib/notifications';
import {
  exerciseName,
  formatSourceWeight,
  tr,
  updateProfilePreferences,
  usePreferences,
} from '../lib/preferences';
import { getTrainerRelationship } from '../lib/trainer';
import { hasAcceptedVoiceConsent, loadVoiceConfig } from '../lib/voice';
import { DataExportPanel } from './DataExportPanel';
import { JournalActivity } from './JournalActivity';
import { PushReminderSettings } from './PushReminderSettings';
import { ScreenNavigation } from './ScreenNavigation';
import { TrainerRelationshipCard } from './TrainerAccess';
import { VoiceCommandSettingsPanel, VoiceRecordingsPanel } from './VoicePanel';

type Section =
  'preferences' | 'notifications' | 'audio' | 'recordings' | 'coach' | 'data' | 'account';

export function SettingsView({
  user,
  conflicts,
  onLogout,
  onOpenTrainer,
  onResolveConflict,
  onUserUpdated,
  relationshipRefreshKey,
}: {
  user: CurrentUser;
  conflicts: SyncConflict[];
  onLogout: () => void;
  onOpenTrainer?: () => void;
  onResolveConflict: (conflict: SyncConflict, strategy: 'server' | 'mine') => void;
  onUserUpdated: (user: CurrentUser) => Promise<void>;
  relationshipRefreshKey: number;
}) {
  const { locale, unitSystem } = usePreferences();
  const [section, setSection] = useState<Section | null>(null);
  const [preferencesError, setPreferencesError] = useState<string | null>(null);
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean | null>(null);
  const [audioStatus, setAudioStatus] = useState<'ready' | 'consent' | 'unavailable' | 'loading'>(
    'loading',
  );
  const [coachName, setCoachName] = useState<string | null | undefined>(undefined);
  const recordingCount = useLiveQuery(() => db.voiceEntries.count(), [], 0);

  useEffect(() => {
    if (section !== null) return;
    void getNotificationSettings()
      .then((settings) => setNotificationsEnabled(settings.preferences.enabled))
      .catch(() => setNotificationsEnabled(null));
    void loadVoiceConfig()
      .then(async (config) => {
        if (!config?.enabled) {
          setAudioStatus('unavailable');
          return;
        }
        setAudioStatus(
          (await hasAcceptedVoiceConsent(config.consentVersion)) ? 'ready' : 'consent',
        );
      })
      .catch(() => setAudioStatus('unavailable'));
    void getTrainerRelationship()
      .then((result) => setCoachName(result.trainer?.displayName ?? null))
      .catch(() => setCoachName(null));
  }, [relationshipRefreshKey, section]);

  async function savePreferences(next: {
    locale: CurrentUser['locale'];
    unitSystem: CurrentUser['unitSystem'];
  }) {
    setPreferencesError(null);
    setSavingPreferences(true);
    try {
      const result = await updateProfilePreferences(next);
      await onUserUpdated(result.user);
    } catch (error) {
      setPreferencesError(
        error instanceof Error
          ? error.message
          : tr(locale, 'Не удалось сохранить настройки.', 'Could not save preferences.'),
      );
    } finally {
      setSavingPreferences(false);
    }
  }

  if (section !== null) {
    const backToAudio = section === 'recordings';
    return (
      <section className="screen screen-nested settings-detail-screen">
        <ScreenNavigation
          key={section}
          backLabel={
            backToAudio
              ? tr(locale, 'К аудиокомандам', 'Back to audio commands')
              : tr(locale, 'К настройкам', 'Back to settings')
          }
          onBack={() => setSection(backToAudio ? 'audio' : null)}
          title={
            backToAudio
              ? tr(locale, 'Аудиокоманды', 'Audio commands')
              : tr(locale, 'Настройки', 'Settings')
          }
        />
        {section === 'preferences' && (
          <PreferenceSettings
            error={preferencesError}
            locale={locale}
            onSave={savePreferences}
            saving={savingPreferences}
            unitSystem={unitSystem}
          />
        )}
        {section === 'notifications' && <PushReminderSettings />}
        {section === 'audio' && (
          <>
            <VoiceCommandSettingsPanel />
            <div className="audio-command-sections">
              <MenuItem
                description={tr(
                  locale,
                  'Прослушать или удалить сохранённое аудио',
                  'Play or delete saved audio',
                )}
                icon={<Play size={19} />}
                onClick={() => setSection('recordings')}
                status={`${recordingCount}`}
                title={tr(locale, 'Записи команд', 'Command recordings')}
              />
            </div>
          </>
        )}
        {section === 'recordings' && <VoiceRecordingsPanel />}
        {section === 'coach' && (
          <>
            <p className="eyebrow">{tr(locale, 'Доступ', 'Access')}</p>
            <h1>{tr(locale, 'Тренер', 'Coach')}</h1>
            <TrainerRelationshipCard refreshKey={relationshipRefreshKey} />
          </>
        )}
        {section === 'data' && (
          <>
            <p className="eyebrow">{tr(locale, 'Личные данные', 'Personal data')}</p>
            <h1>{tr(locale, 'Данные и экспорт', 'Data and export')}</h1>
            <p className="intro">
              {tr(
                locale,
                'Сохрани локальную копию журнала или разбери изменения, которые требуют выбора.',
                'Save a local copy of your journal or review changes that need your decision.',
              )}
            </p>
            <DataExportPanel />
            <JournalActivity />
            {conflicts.length > 0 && (
              <ConflictSettings conflicts={conflicts} onResolveConflict={onResolveConflict} />
            )}
          </>
        )}
        {section === 'account' && (
          <>
            <p className="eyebrow">{tr(locale, 'Профиль', 'Profile')}</p>
            <h1>{tr(locale, 'Аккаунт', 'Account')}</h1>
            <ProfileCard user={user} />
            <button className="button danger full" onClick={onLogout} type="button">
              {tr(locale, 'Выйти из аккаунта', 'Sign out')}
            </button>
          </>
        )}
      </section>
    );
  }

  return (
    <section className="screen settings-home">
      <div className="settings-home-heading">
        <div>
          <h1>{tr(locale, 'Настройки', 'Settings')}</h1>
        </div>
        <a
          className="settings-about-link"
          href="#about-mighty-cringe"
          onClick={(event) => {
            event.preventDefault();
            document.getElementById('about-mighty-cringe')?.scrollIntoView({
              behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                ? 'auto'
                : 'smooth',
              block: 'start',
            });
          }}
        >
          {tr(locale, 'О приложении ↓', 'About ↓')}
        </a>
      </div>
      <div className="settings-menu">
        <MenuItem
          description={user.email}
          icon={<UserRound size={19} />}
          onClick={() => setSection('account')}
          status={roleLabel(user.role, locale)}
          title={tr(locale, 'Аккаунт', 'Account')}
        />
        <MenuItem
          description={
            conflicts.length > 0
              ? tr(
                  locale,
                  'Есть изменения, которые требуют выбора',
                  'Some changes need your decision',
                )
              : tr(
                  locale,
                  'Локальная копия тренировок и замеров',
                  'Local copy of workouts and measurements',
                )
          }
          icon={conflicts.length > 0 ? <TriangleAlert size={19} /> : <CloudDownload size={19} />}
          onClick={() => setSection('data')}
          status={conflicts.length > 0 ? `${conflicts.length}` : 'JSON'}
          title={tr(locale, 'Данные и экспорт', 'Data and export')}
          urgent={conflicts.length > 0}
        />
        <MenuItem
          description={tr(
            locale,
            'Кто может смотреть и изменять твой журнал',
            'Who can view and edit your journal',
          )}
          icon={<UsersRound size={19} />}
          onClick={() => setSection('coach')}
          status={
            coachName === undefined
              ? tr(locale, 'Проверяем…', 'Checking…')
              : (coachName ?? tr(locale, 'Не подключён', 'Not connected'))
          }
          title={tr(locale, 'Тренер и доступ', 'Coach and access')}
        />
        {onOpenTrainer && (
          <MenuItem
            description={tr(
              locale,
              'Приглашения и ведение тренировок',
              'Invitations and training management',
            )}
            icon={<ContactRound size={19} />}
            onClick={onOpenTrainer}
            title={tr(locale, 'Подопечные', 'Athletes')}
          />
        )}
        <MenuItem
          description={tr(locale, 'Расписание и тихие часы', 'Schedule and quiet hours')}
          icon={<Bell size={19} />}
          onClick={() => setSection('notifications')}
          status={
            notificationsEnabled === null
              ? tr(locale, 'Проверяем…', 'Checking…')
              : notificationsEnabled
                ? tr(locale, 'Включены', 'On')
                : tr(locale, 'Выключены', 'Off')
          }
          title={tr(locale, 'Уведомления', 'Notifications')}
        />
        <MenuItem
          description={tr(
            locale,
            'Согласие, обработка и приватность',
            'Consent, processing, and privacy',
          )}
          icon={<Mic size={19} />}
          onClick={() => setSection('audio')}
          status={
            audioStatus === 'ready'
              ? tr(locale, 'Включены', 'On')
              : audioStatus === 'consent'
                ? tr(locale, 'Нужно согласие', 'Consent needed')
                : audioStatus === 'unavailable'
                  ? tr(locale, 'Недоступны', 'Unavailable')
                  : tr(locale, 'Проверяем…', 'Checking…')
          }
          title={tr(locale, 'Аудиокоманды', 'Audio commands')}
        />
        <MenuItem
          description={tr(
            locale,
            'Язык интерфейса и отображение веса',
            'Interface language and weight display',
          )}
          icon={<Languages size={19} />}
          onClick={() => setSection('preferences')}
          status={`${locale === 'ru' ? 'Русский' : 'English'} · ${
            unitSystem === 'metric' ? tr(locale, 'кг / см', 'kg / cm') : 'lb / in'
          }`}
          title={tr(locale, 'Язык и единицы измерения', 'Language and units')}
        />
      </div>
      <AboutMightyCringe />
    </section>
  );
}

export function AthleteJournalSettings({
  athlete,
  conflicts,
  onResolveConflict,
}: {
  athlete: TrainerAthleteSummary;
  conflicts: SyncConflict[];
  onResolveConflict: (conflict: SyncConflict, strategy: 'server' | 'mine') => void;
}) {
  const { locale } = usePreferences();
  return (
    <section className="screen settings-home">
      <p className="eyebrow">{tr(locale, 'Журнал подопечного', 'Athlete journal')}</p>
      <h1>{athlete.displayName}</h1>
      <p className="intro">
        {tr(
          locale,
          'Ты можешь вести тренировки, подходы, замеры, избранное и личный каталог. Доступом и аккаунтом управляет сам подопечный.',
          'You can manage workouts, sets, measurements, favorites and the personal catalog. Account and access settings belong to the athlete.',
        )}
      </p>
      {conflicts.length > 0 && (
        <ConflictSettings conflicts={conflicts} onResolveConflict={onResolveConflict} />
      )}
      <DataExportPanel />
      <JournalActivity />
    </section>
  );
}

function PreferenceSettings({
  error,
  locale,
  onSave,
  saving,
  unitSystem,
}: {
  error: string | null;
  locale: CurrentUser['locale'];
  onSave: (next: {
    locale: CurrentUser['locale'];
    unitSystem: CurrentUser['unitSystem'];
  }) => Promise<void>;
  saving: boolean;
  unitSystem: CurrentUser['unitSystem'];
}) {
  return (
    <>
      <p className="eyebrow">{tr(locale, 'Интерфейс', 'Interface')}</p>
      <h1>{tr(locale, 'Язык и единицы измерения', 'Language and units')}</h1>
      <fieldset className="settings-choice-group">
        <legend>{tr(locale, 'Язык', 'Language')}</legend>
        <div className="segmented-control">
          <Choice
            active={locale === 'ru'}
            disabled={saving}
            label="Русский"
            onClick={() => void onSave({ locale: 'ru', unitSystem })}
          />
          <Choice
            active={locale === 'en'}
            disabled={saving}
            label="English"
            onClick={() => void onSave({ locale: 'en', unitSystem })}
          />
        </div>
      </fieldset>
      <fieldset className="settings-choice-group">
        <legend>{tr(locale, 'Единицы измерения', 'Units')}</legend>
        <div className="segmented-control">
          <Choice
            active={unitSystem === 'metric'}
            disabled={saving}
            label={tr(locale, 'Килограммы · сантиметры', 'Kilograms · centimetres')}
            onClick={() => void onSave({ locale, unitSystem: 'metric' })}
          />
          <Choice
            active={unitSystem === 'imperial'}
            disabled={saving}
            label="Pounds · inches"
            onClick={() => void onSave({ locale, unitSystem: 'imperial' })}
          />
        </div>
      </fieldset>
      {error && <p className="auth-error">{error}</p>}
    </>
  );
}

function AboutMightyCringe() {
  const { locale } = usePreferences();
  return (
    <section className="about-mighty-cringe" id="about-mighty-cringe">
      <img
        alt={tr(
          locale,
          'Медоед MightyCringe с гантелями',
          'MightyCringe honey badger with dumbbells',
        )}
        src="/icon-512.png"
      />
      <div>
        <p className="eyebrow">{tr(locale, 'О приложении', 'About')}</p>
        <p>
          {tr(
            locale,
            'Приложение для интенсивных силовых тренировок и учёта прогресса. Здесь можно быстро записывать подходы, следить за весами, повторами, замерами и личными рекордами.',
            'An app for intense strength training and progress tracking. Quickly log sets and follow weights, reps, measurements, and personal records.',
          )}
        </p>
        <p>
          {tr(
            locale,
            'Главная идея проста: в зале приложение не должно мешать тренировке. Минимум лишних действий — максимум честно зафиксированной работы.',
            'The main idea is simple: an app should not get in the way at the gym. Fewer unnecessary actions — more honestly recorded work.',
          )}
        </p>
        <p>
          {tr(
            locale,
            'Всем известно, что все силовые упражнения можно поделить на «Эпичные» (⚡ Mighty) и «Унизительные» (😬 Cringe). Отсюда и название 😁',
            'Everyone knows that every strength exercise can be either “Epic” (⚡ Mighty) or “Humiliating” (😬 Cringe). That is where the name comes from 😁',
          )}
        </p>
        <p>
          {tr(
            locale,
            'MightyCringe создан для людей, которые относятся к тренировкам серьёзно, но не слишком серьёзно относятся к себе.',
            'MightyCringe is made for people who take training seriously, but do not take themselves too seriously.',
          )}
        </p>
        <p>
          {tr(
            locale,
            'На иконке приложения — медоед, потому что ',
            'The app icon features a honey badger because ',
          )}
          <a
            className="about-mighty-cringe-story-link"
            href={
              locale === 'ru'
                ? 'https://www.youtube.com/watch?v=K7w6b4gs2-E'
                : 'https://www.youtube.com/watch?v=4r7wHMg5Yjg'
            }
            rel="noreferrer"
            target="_blank"
          >
            {tr(locale, 'он крут и ему на всё пофиг', 'he is cool and does not give a damn')}
          </a>
          .
        </p>
        <p className="about-mighty-cringe-author">
          {tr(
            locale,
            'Автор — Роман Баранов. Связаться с автором:',
            'Author — Roman Baranov. Contact the author:',
          )}
        </p>
        <div className="about-mighty-cringe-links">
          <a href="https://t.me/rbaranov" rel="noreferrer" target="_blank">
            tg @rbaranov
          </a>
          <a href="mailto:rbaranov@me.com">rbaranov@me.com</a>
        </div>
      </div>
    </section>
  );
}

function Choice({
  active,
  disabled,
  label,
  onClick,
}: {
  active: boolean;
  disabled: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      aria-pressed={active}
      className={active ? 'active' : ''}
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}

function MenuItem({
  description,
  icon,
  onClick,
  status,
  title,
  urgent = false,
}: {
  description: string;
  icon: ReactNode;
  onClick: () => void;
  status?: string;
  title: string;
  urgent?: boolean;
}) {
  return (
    <button
      className={urgent ? 'settings-menu-item urgent' : 'settings-menu-item'}
      onClick={onClick}
      type="button"
    >
      <span aria-hidden="true" className="settings-menu-icon">
        {icon}
      </span>
      <span>
        <strong>{title}</strong>
        <small>{description}</small>
      </span>
      <span className="settings-menu-end">
        {status && <small>{status}</small>}
        <ChevronRight aria-hidden="true" size={16} />
      </span>
    </button>
  );
}

function ProfileCard({ user }: { user: CurrentUser }) {
  const { locale } = usePreferences();
  return (
    <div className="profile-card">
      {user.avatarUrl && <img alt="" referrerPolicy="no-referrer" src={user.avatarUrl} />}
      <div>
        <strong>{user.displayName}</strong>
        <small>{user.email}</small>
      </div>
      <span>{roleLabel(user.role, locale)}</span>
    </div>
  );
}

export function ConflictSettings({
  conflicts,
  onResolveConflict,
}: {
  conflicts: SyncConflict[];
  onResolveConflict: (conflict: SyncConflict, strategy: 'server' | 'mine') => void;
}) {
  const { locale, unitSystem } = usePreferences();
  const exercises = useLiveQuery(() => db.exercises.toArray(), [], []);
  const preferences = useLiveQuery(() => db.exercisePreferences.toArray(), [], []);
  const localSets = useLiveQuery(
    () =>
      db.sets.bulkGet(
        conflicts.filter((item) => item.entityType === 'set').map((item) => item.entityId),
      ),
    [conflicts],
    [],
  );
  const localWorkouts = useLiveQuery(
    () =>
      db.workouts.bulkGet(
        conflicts.filter((item) => item.entityType === 'workout').map((item) => item.entityId),
      ),
    [conflicts],
    [],
  );
  return (
    <section className="conflict-panel" aria-live="polite">
      <p className="eyebrow">{tr(locale, 'Нужен выбор', 'Choose a version')}</p>
      <h2>{tr(locale, 'Конфликты синхронизации', 'Sync conflicts')}</h2>
      <p className="intro">
        {tr(
          locale,
          'Ничего не перезаписано автоматически. Выбери версию для каждой записи.',
          'Nothing was overwritten automatically. Choose a version for each entry.',
        )}
      </p>
      {!conflicts.length && (
        <p className="detail-empty">
          {tr(locale, 'Конфликтов синхронизации нет.', 'There are no sync conflicts.')}
        </p>
      )}
      {conflicts.map((conflict) => (
        <article className="conflict-card" key={conflict.id}>
          <strong>{conflictLabel(conflict, exercises, locale)}</strong>
          <small>
            {conflict.current
              ? tr(
                  locale,
                  'Запись уже изменилась в журнале. Сравни варианты перед сохранением.',
                  'The journal entry has changed. Compare the versions before saving.',
                )
              : tr(
                  locale,
                  'Записи больше нет в журнале или сервер не смог принять изменение. Локальный вариант сохранён.',
                  'The entry is no longer in the journal or the server could not accept the change. Your local version is preserved.',
                )}
          </small>
          {conflictComparison(
            conflict,
            locale,
            unitSystem,
            localSets,
            localWorkouts,
            exercises,
          ).map(({ label, value }) => (
            <small key={label} style={{ overflowWrap: 'anywhere' }}>
              <b>{label}:</b> {value}
            </small>
          ))}
          {conflict.entityType === 'exercisePreference' && (
            <small>{preferenceConflictSummary(conflict, preferences, locale)}</small>
          )}
          <div>
            <button
              className="button ghost small"
              onClick={() => onResolveConflict(conflict, 'server')}
              type="button"
            >
              {conflict.current
                ? tr(locale, 'Оставить текущую', 'Keep current version')
                : tr(locale, 'Удалить локальную', 'Delete local version')}
            </button>
            <button
              className="button primary small"
              disabled={!canKeepMine(conflict)}
              onClick={() => onResolveConflict(conflict, 'mine')}
              type="button"
            >
              {tr(locale, 'Сохранить мою', 'Keep mine')}
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}

function conflictComparison(
  conflict: SyncConflict,
  locale: CurrentUser['locale'],
  unitSystem: CurrentUser['unitSystem'],
  localSets: Array<SetRecord | undefined>,
  localWorkouts: Array<Omit<WorkoutRecord, 'sets'> | undefined>,
  exercises: Exercise[],
): Array<{ label: string; value: string }> {
  const mutation = conflict.mutation;
  const absent = tr(locale, 'Записи нет', 'Entry is absent');
  let mine: string;
  let server: string;
  if (conflict.entityType === 'set') {
    const current = conflict.current && 'workoutId' in conflict.current ? conflict.current : null;
    const local = localSets.find((item) => item?.id === conflict.entityId);
    const proposed =
      mutation.type === 'set.create'
        ? mutation.payload.set
        : mutation.type === 'set.update'
          ? { ...(current ?? local), ...mutation.payload.changes }
          : local;
    mine =
      mutation.type === 'set.delete'
        ? tr(locale, 'Удалить подход', 'Delete this set')
        : proposed
          ? setConflictValue(proposed, locale, unitSystem)
          : tr(locale, 'Сохранённое изменение', 'Saved change');
    server = current ? setConflictValue(current, locale, unitSystem) : absent;
  } else if (conflict.entityType === 'workout') {
    const current = conflict.current && 'startedAt' in conflict.current ? conflict.current : null;
    const local = localWorkouts.find((item) => item?.id === conflict.entityId);
    const changedFields =
      mutation.type === 'workout.update' ? Object.keys(mutation.payload.changes) : null;
    const proposed =
      mutation.type === 'workout.create'
        ? mutation.payload
        : mutation.type === 'workout.update'
          ? { ...(current ?? local), ...mutation.payload.changes }
          : local;
    mine =
      mutation.type === 'workout.delete'
        ? tr(locale, 'Удалить тренировку', 'Delete this workout')
        : proposed
          ? workoutConflictValue(proposed, changedFields, locale, exercises)
          : tr(locale, 'Сохранённое изменение', 'Saved change');
    server = current ? workoutConflictValue(current, changedFields, locale, exercises) : absent;
  } else return [];
  return [
    { label: tr(locale, 'Мой вариант', 'My version'), value: mine },
    { label: tr(locale, 'Сейчас в журнале', 'Currently in the journal'), value: server },
  ];
}

function setConflictValue(
  value: Partial<SetRecord>,
  locale: CurrentUser['locale'],
  unitSystem: CurrentUser['unitSystem'],
) {
  const parts: string[] = [];
  if (value.weightKg !== undefined)
    parts.push(formatSourceWeight(value.weightKg, locale, unitSystem));
  if (value.reps !== undefined) parts.push(`× ${value.reps}`);
  if ('rir' in value) parts.push(`· RIR ${value.rir ?? '—'}`);
  if ('comment' in value)
    parts.push(
      `· ${tr(locale, 'Комментарий', 'Comment')}: ${value.comment || tr(locale, 'нет', 'none')}`,
    );
  return parts.join(' ') || tr(locale, 'Изменение подхода', 'Set change');
}

function workoutConflictValue(
  value: Partial<WorkoutRecord>,
  fields: string[] | null,
  locale: CurrentUser['locale'],
  exercises: Exercise[],
) {
  const parts: string[] = [];
  const includes = (...keys: string[]) => !fields || keys.some((key) => fields.includes(key));
  if (includes('notes') && 'notes' in value)
    parts.push(
      `${tr(locale, 'Комментарий', 'Notes')}: ${value.notes || tr(locale, 'нет', 'none')}`,
    );
  if (includes('isFavorite', 'favoriteName') && 'isFavorite' in value)
    parts.push(
      value.isFavorite
        ? tr(
            locale,
            `В избранном${value.favoriteName ? `: ${value.favoriteName}` : ''}`,
            `Favorite${value.favoriteName ? `: ${value.favoriteName}` : ''}`,
          )
        : tr(locale, 'Не в избранном', 'Not a favorite'),
    );
  if (includes('startedAt') && value.startedAt)
    parts.push(
      new Intl.DateTimeFormat(locale === 'ru' ? 'ru-RU' : 'en-US', {
        dateStyle: 'short',
        timeStyle: 'short',
      }).format(new Date(value.startedAt)),
    );
  if (includes('endedAt', 'durationSeconds', 'activeSegmentStartedAt', 'completionReason')) {
    if ('endedAt' in value)
      parts.push(
        value.endedAt
          ? tr(locale, 'Завершена', 'Finished')
          : tr(locale, 'Идёт тренировка', 'In progress'),
      );
    if (value.durationSeconds !== undefined)
      parts.push(
        tr(
          locale,
          `${Math.round(value.durationSeconds / 60)} мин`,
          `${Math.round(value.durationSeconds / 60)} min`,
        ),
      );
  }
  if (includes('exercises') && value.exercises) {
    const plan = [...value.exercises]
      .sort((left, right) => left.position - right.position)
      .map((item) => {
        const exercise = exercises.find((entry) => entry.id === item.exerciseId);
        const name = exercise
          ? exerciseName(exercise, locale)
          : tr(locale, 'Упражнение', 'Exercise');
        return item.supersetGroup
          ? `${name} (${tr(locale, 'суперсет', 'superset')} ${item.supersetGroup})`
          : name;
      })
      .join(' → ');
    parts.push(`${tr(locale, 'План', 'Plan')}: ${plan || tr(locale, 'пустой', 'empty')}`);
  }
  return parts.join(' · ') || tr(locale, 'Изменение тренировки', 'Workout change');
}

function conflictLabel(
  conflict: SyncConflict,
  exercises: Exercise[],
  locale: CurrentUser['locale'],
) {
  if (conflict.entityType === 'workout') return tr(locale, 'Тренировка', 'Workout');
  if (conflict.entityType === 'set') return tr(locale, 'Подход', 'Set');
  if (conflict.entityType === 'measurement') return tr(locale, 'Замер тела', 'Body measurement');
  const exercise = exercises.find((item) => item.id === conflict.entityId);
  return exercise
    ? tr(
        locale,
        `Отношение: ${exerciseName(exercise, locale)}`,
        `Preference: ${exerciseName(exercise, locale)}`,
      )
    : tr(locale, 'Отношение к упражнению', 'Exercise preference');
}

function preferenceConflictSummary(
  conflict: SyncConflict,
  preferences: Array<{ exerciseId: string; value: ExercisePreferenceValue | null }>,
  locale: CurrentUser['locale'],
) {
  const local = preferences.find((item) => item.exerciseId === conflict.entityId)?.value ?? null;
  const server =
    conflict.current && 'exerciseId' in conflict.current && !('workoutId' in conflict.current)
      ? conflict.current.value
      : null;
  return tr(
    locale,
    `На устройстве: ${preferenceValueLabel(local, locale)} · На сервере: ${preferenceValueLabel(server, locale)}`,
    `On device: ${preferenceValueLabel(local, locale)} · On server: ${preferenceValueLabel(server, locale)}`,
  );
}

function preferenceValueLabel(
  value: ExercisePreferenceValue | null,
  locale: CurrentUser['locale'],
) {
  if (value === 'like') return tr(locale, 'Нравится', 'Like');
  if (value === 'dislike') return tr(locale, 'Не нравится', 'Dislike');
  return tr(locale, 'Без отметки', 'Unmarked');
}

function roleLabel(role: CurrentUser['role'], locale: CurrentUser['locale']) {
  if (role === 'trainer') return tr(locale, 'Тренер', 'Coach');
  if (role === 'admin' || role === 'superadmin') return tr(locale, 'Администратор', 'Admin');
  return tr(locale, 'Спортсмен', 'Athlete');
}

function canKeepMine(conflict: SyncConflict) {
  return (
    conflict.mutation.type === 'workout.create' ||
    conflict.mutation.type === 'workout.update' ||
    conflict.mutation.type === 'workout.delete' ||
    conflict.mutation.type === 'set.update' ||
    conflict.mutation.type === 'measurement.update' ||
    conflict.mutation.type === 'exercise-preference.set' ||
    (conflict.mutation.type === 'set.delete' && conflict.current !== null) ||
    (conflict.mutation.type === 'measurement.delete' && conflict.current !== null)
  );
}
