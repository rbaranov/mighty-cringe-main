import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Exercise } from '@mighty-cringe/contracts';
import {
  Expand,
  Scan,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Layers2,
  Move,
  Orbit,
} from 'lucide-react';
import { tr, usePreferences } from '../lib/preferences';
import { guide } from './guide';
import type { scene } from './scene';

export function Anatomy({ exercise }: { exercise: Exercise }) {
  const { locale } = usePreferences();
  const canvas = useRef<HTMLCanvasElement>(null),
    range = useRef<HTMLInputElement>(null);
  const viewer = useRef<Awaited<ReturnType<typeof scene>>>(undefined);
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, retry] = useState(0);
  const g = guide(exercise);
  const [playing, play] = useState(() =>
    Boolean(g && !window.matchMedia('(prefers-reduced-motion: reduce)').matches),
  );
  const [wide, expand] = useState(false),
    [pan, move] = useState(false),
    [deep, isolate] = useState(false);
  const [speed, setSpeed] = useState(1);
  const phase = useRef(0.16);
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const label = (ru: string, en: string) => tr(locale, ru, en);
  useEffect(() => {
    const controller = new AbortController();
    const element = canvas.current!;
    const fail = () => {
      controller.abort();
      viewer.current = undefined;
      setStatus('failed');
    };
    element.addEventListener('webglcontextlost', fail);
    setStatus('loading');
    import('./scene')
      .then(({ scene }) => scene(element, exercise, controller.signal))
      .then((api) => {
        if (!api || controller.signal.aborted) return;
        viewer.current = api;
        api.render(phase.current);
        setStatus('ready');
      })
      .catch(() => {
        if (!controller.signal.aborted) fail();
      });
    return () => {
      element.removeEventListener('webglcontextlost', fail);
      controller.abort();
      viewer.current = undefined;
    };
  }, [exercise.id, attempt]);
  useEffect(() => {
    if (status === 'ready') viewer.current?.isolate(deep);
  }, [deep, status]);
  useEffect(() => {
    if (!playing || status !== 'ready') return;
    let last = 0,
      raf = 0;
    const draw = (time: number) => {
      if (time - last > 32) {
        phase.current =
          (phase.current +
            (Math.min(time - last, 120) * speed) / ((viewer.current?.seconds ?? 3) * 1000)) %
          1;
        last = time;
        viewer.current?.render(phase.current);
        if (range.current) range.current.value = String(Math.round(phase.current * 1000));
      }
      raf = requestAnimationFrame(draw);
    };
    const watch = new IntersectionObserver((entries) => {
      cancelAnimationFrame(raf);
      if (entries[0].isIntersecting) raf = requestAnimationFrame(draw);
    });
    watch.observe(canvas.current!);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [playing, status, speed]);
  useLayoutEffect(() => {
    const el = dialog.current!;
    if (wide) el.showModal();
    else el.show();
    return () => el.close();
  }, [wide]);
  // Long exercise names, the keyboard and safe areas all change the space
  // above the action button. Keep the playback controls in the visible area.
  useLayoutEffect(() => {
    const el = dialog.current!;
    const page = el.closest<HTMLElement>('.app-content');
    if (!page || wide) return;
    const fit = () => {
      const top =
        el.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop;
      const player = el.querySelector<HTMLElement>('.atlas-player')?.offsetHeight ?? 60;
      el.style.setProperty(
        '--stage-room',
        Math.floor(page.clientHeight - top - player - 10) + 'px',
      );
    };
    const observer = new ResizeObserver(fit);
    observer.observe(page);
    page
      .querySelectorAll('.exercise-detail-title,.exercise-detail-meta,.exercise-segments')
      .forEach((e) => observer.observe(e));
    fit();
    return () => observer.disconnect();
  }, [wide, status]);
  const controls = status === 'ready';
  const full = label(wide ? 'Свернуть' : 'На весь экран', wide ? 'Collapse' : 'Full screen');
  return (
    <dialog
      className={'anatomy' + (wide ? ' expanded' : '')}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        expand(false);
      }}
      aria-label={label('Анатомия упражнения', 'Exercise anatomy')}
    >
      <div className="atlas-stage">
        <canvas
          ref={canvas}
          aria-label={label(
            'Модель тела. Проведите пальцем для вращения.',
            'Body model. Drag to rotate.',
          )}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
          }}
          onPointerMove={(e) => {
            const last = drag.current;
            if (!last || last.id !== e.pointerId) return;
            const dx = e.clientX - last.x,
              dy = e.clientY - last.y;
            if (pan) viewer.current?.pan(dx, dy);
            else viewer.current?.rotate(dx, wide ? dy : 0);
            last.x = e.clientX;
            last.y = e.clientY;
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
        />
        {status === 'loading' && <span role="status">{label('Загружаем 3D', 'Loading 3D')}</span>}
        {status === 'failed' && (
          <div className="atlas-error" role="status">
            {label(
              '3D недоступно. Проверь подключение и поддержку WebGL.',
              '3D unavailable. Check your connection and WebGL support.',
            )}
            <button onClick={() => retry((a) => a + 1)}>{label('Повторить', 'Retry')}</button>
          </div>
        )}
        {controls && (
          <div className="atlas-tools">
            <button
              aria-label={label('Увеличить', 'Zoom in')}
              onClick={() => viewer.current?.zoom(1.28)}
            >
              <ZoomIn />
            </button>
            <button
              aria-label={label('Уменьшить', 'Zoom out')}
              onClick={() => viewer.current?.zoom(1 / 1.28)}
            >
              <ZoomOut />
            </button>
            <button
              aria-pressed={pan}
              aria-label={label('Перемещать вместо вращения', 'Pan instead of rotating')}
              onClick={() => move(!pan)}
            >
              {pan ? <Move /> : <Orbit />}
            </button>
            <button
              aria-label={label('Исходный ракурс', 'Reset view')}
              onClick={() => {
                move(false);
                viewer.current?.reset();
              }}
            >
              <RotateCcw />
            </button>
          </div>
        )}
        {(controls || wide) && (
          <button
            className="atlas-expand"
            aria-label={full}
            onClick={() => {
              expand(!wide);
            }}
          >
            {wide ? <Minimize2 /> : <Expand />}
          </button>
        )}
        {controls && wide && (
          <button
            className="atlas-focus"
            onClick={() => {
              move(false);
              viewer.current?.focusMuscle();
            }}
          >
            <Scan />
            {label('К мышце', 'Focus muscle')}
          </button>
        )}
        {controls && (
          <button className="atlas-isolate" aria-pressed={deep} onClick={() => isolate(!deep)}>
            <Layers2 />
            {deep ? label('Все мышцы', 'All muscles') : label('Только рабочие', 'Isolate')}
          </button>
        )}
      </div>
      {g && controls && (
        <div className="atlas-player">
          <button
            aria-label={playing ? label('Пауза', 'Pause') : label('Воспроизвести', 'Play')}
            onClick={() => play(!playing)}
          >
            {playing ? <Pause /> : <Play />}
          </button>
          <input
            aria-label={label('Фаза повторения', 'Repetition phase')}
            ref={range}
            type="range"
            min={0}
            max={1000}
            defaultValue={phase.current * 1000}
            onChange={(e) => {
              play(false);
              phase.current = Number(e.target.value) / 1000;
              viewer.current?.render(phase.current);
            }}
          />
          <button
            onClick={() => setSpeed(speed === 1 ? 0.5 : 1)}
            aria-label={label('Скорость', 'Speed')}
          >
            {speed}×
          </button>
        </div>
      )}
    </dialog>
  );
}
