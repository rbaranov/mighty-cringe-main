import type { Exercise } from '@mighty-cringe/contracts';
import { globalExerciseCatalog } from '@mighty-cringe/contracts';

export type Muscle = Exercise['primaryMuscles'][number];
const cues = {
  pulldown: [
    'Направляй локти вниз к бокам. Возвращай рукоять вверх плавно, сохраняя наклон корпуса.',
    'Draw elbows down to your sides. Return slowly without changing your torso angle.',
  ],
  lateral: [
    'Веди руки в стороны и чуть вперёд до уровня плеч. Оставь локти слегка согнутыми.',
    'Lift slightly forward of your sides to shoulder height. Keep elbows soft.',
  ],
  press: [
    'Сведи лопатки на опоре. Опусти вес к груди, удерживая кисти над локтями, затем выжми вверх.',
    'Set your shoulder blades on the pad. Lower to your chest with wrists over elbows and press up.',
  ],
  curl: [
    'Удерживай локти у корпуса. Согни руки и плавно опусти вес без раскачки.',
    'Keep elbows near your sides. Curl and lower the load without swinging.',
  ],
  squat: [
    'Сгибай колени и тазобедренные суставы вместе. Сохраняй опору на всю стопу, колени направляй вдоль носков.',
    'Bend hips and knees together, keeping feet planted and knees aligned with toes.',
  ],
  pushdown: [
    'Прижми локти к бокам. Разогни руки и плавно верни рукоять, сохраняя положение плеч.',
    'Keep elbows by your sides. Extend and return without moving your upper arms.',
  ],
  hinge: [
    'Отводи таз назад, веди гриф вдоль ног. Разогнись в тазобедренных суставах, сохраняя спину ровной.',
    'Hinge at the hips with the bar close to your legs. Stand up, keeping a neutral spine.',
  ],
  row: [
    'Потяни рукоять к нижним рёбрам, направляя локти назад. Верни руки вперёд без раскачки.',
    'Pull toward the lower ribs, leading with the elbows. Reach forward without swinging.',
  ],
  overhead: [
    'Начни с кистями над локтями. Выжми вес над плечами, сохраняя устойчивое положение корпуса.',
    'Start with wrists over elbows. Press overhead and keep your torso steady.',
  ],
  split: [
    'Сохраняй опору на передней стопе. Опускай заднее колено вниз и вставай за счёт передней ноги.',
    'Keep the front foot planted. Lower your back knee and drive up through your front leg.',
  ],
  fly: [
    'Сведи руки перед грудью по дуге. Сохраняй небольшой сгиб в локтях и контролируй разведение.',
    'Bring your hands together in an arc in front of your chest. Keep the elbow bend steady.',
  ],
  pullup: [
    'Из виса подтяни грудь к перекладине, направляя локти вниз. Опустись без рывка.',
    'From a hang, pull your chest toward the bar, elbows down. Lower under control.',
  ],
  legpress: [
    'Прижми таз к спинке. Опусти платформу до комфортной глубины и оттолкни её всей стопой.',
    'Keep your hips on the pad. Lower within your range and press through the whole foot.',
  ],
  pullover: [
    'Веди руки по дуге за счёт движения в плечах. Сохраняй угол в локтях и положение рёбер.',
    'Sweep from the shoulders with a steady elbow bend and stable ribs.',
  ],
  reverse: [
    'Разведи руки в стороны, сохраняя опору корпуса и мягкие локти. Плавно верни руки перед собой.',
    'Open the arms with a steady torso and soft elbows, then return under control.',
  ],
  preacher: [
    'Упрись плечами в подушку. Согни руки, затем медленно опусти вес, сохраняя контакт с опорой.',
    'Rest the upper arms on the pad. Curl and lower slowly while keeping contact.',
  ],
  face: [
    'Подтяни канат к лицу, разводя кисти по сторонам головы и направляя локти в стороны.',
    'Pull toward the face, separating the rope ends beside your head with elbows out.',
  ],
  extension: [
    'Расположи опору под тазом. Наклонись в тазобедренных суставах и верни корпус на линию ног.',
    'Hinge over the hip pad, then extend until your trunk lines up with your legs.',
  ],
  machinePress: [
    'Сохраняй контакт спины с опорой. Выжми рукояти вперёд от груди и плавно верни их назад.',
    'Maintain back support. Press the handles away from your chest and return slowly.',
  ],
  triceps: [
    'Удерживай плечи на месте. Согни руки в локтях, опуская вес за голову, затем разогни их.',
    'Keep upper arms steady. Bend the elbows to lower the load behind the head, then extend.',
  ],
  legcurl: [
    'Согласуй ось тренажёра с коленями. Согни ноги, направляя пятки к ягодицам, и плавно опусти валик.',
    'Align your knees with the pivot. Curl heels toward your glutes and slowly lower the pad.',
  ],
  upright: [
    'Веди локти в стороны, удерживая вес близко к себе. Остановись в комфортном диапазоне.',
    'Lead out with the elbows, keeping the load close. Stop within a comfortable range.',
  ],
  legextension: [
    'Совмести колени с осью тренажёра. Разогни ноги, удерживая бёдра на сиденье, и плавно опусти валик.',
    'Align knees with the pivot. Extend while keeping thighs on the seat, then lower slowly.',
  ],
  hips: [
    'Сохраняй таз на сиденье. Двигай бёдра против сопротивления подушек и контролируй возврат.',
    'Keep your hips on the seat. Move the thighs against the pads and control the return.',
  ],
  crunch: [
    'Приблизь нижние рёбра к тазу, плавно сгибая корпус. Вернись без рывка.',
    'Curl the lower ribs toward the pelvis and return under control.',
  ],
  rotation: [
    'Согни локоть под прямым углом и держи его у бока. Поворачивай плечо против натяжения ленты.',
    'Hold your elbow at your side at a right angle. Rotate your shoulder against the band.',
  ],
  halo: [
    'Проведи блин вокруг головы, сохраняя корпус неподвижным. Повтори в другую сторону.',
    'Circle the plate around your head with a steady torso. Reverse direction.',
  ],
  muscleup: [
    'Подтянись высоко, переведи плечи над перекладиной и выйди в упор, разгибая руки.',
    'Pull high, transition shoulders above the bar and press to support.',
  ],
  alternating: [
    'Подними одну гантель перед собой по дуге. Опусти её к бедру, затем смени руку. Выбирай комфортную высоту подъёма.',
    'Raise one dumbbell in a forward arc. Lower it toward your thigh before switching sides. Use a comfortable range.',
  ],
  front: [
    'Подними вес перед собой до уровня плеч без раскачки. Плавно опусти.',
    'Raise to shoulder height without swinging. Lower slowly.',
  ],
  dip: [
    'Из упора плавно согни руки, слегка наклонив корпус вперёд. Оттолкнись от брусьев, разгибая локти.',
    'Bend elbows with a slight forward lean, then push through both bars to extend.',
  ],
  deadlift: [
    'Расположи гриф над серединой стопы. Разогни ноги и таз, удерживая гриф близко к телу.',
    'Start with the bar over midfoot. Extend knees and hips together, keeping the bar close.',
  ],
  barrow: [
    'Зафиксируй наклон корпуса. Подтяни гриф к поясу и опусти его, разгибая руки.',
    'Hold the hip hinge. Row toward the waist and extend the arms to lower.',
  ],
  calf: [
    'Поднимись на носки, удерживая равновесие. Плавно опусти пятки.',
    'Rise onto the balls of your feet and slowly lower your heels.',
  ],
  pushup: [
    'Сохраняй прямую линию от плеч до стоп. Приблизь грудь к полу, затем оттолкнись ладонями.',
    'Keep shoulders, hips and feet in line. Lower your chest, then push through your palms.',
  ],
  bridge: [
    'Упрись стопами в пол, подними таз до прямой линии от плеч до колен и плавно опусти.',
    'Press through both feet, lift hips in line with shoulders and knees, then lower slowly.',
  ],
} as const;
export type Motion = keyof typeof cues;
const motions: Record<number, Motion> = {
  1: 'pulldown',
  2: 'lateral',
  3: 'press',
  4: 'curl',
  5: 'squat',
  6: 'pushdown',
  7: 'hinge',
  8: 'row',
  9: 'overhead',
  10: 'split',
  13: 'press',
  14: 'fly',
  15: 'fly',
  16: 'pullup',
  17: 'legpress',
  18: 'press',
  19: 'pullover',
  20: 'reverse',
  21: 'preacher',
  22: 'face',
  23: 'extension',
  24: 'machinePress',
  25: 'triceps',
  26: 'pulldown',
  27: 'overhead',
  28: 'legcurl',
  29: 'row',
  30: 'reverse',
  31: 'triceps',
  32: 'curl',
  33: 'legextension',
  34: 'pullup',
  35: 'upright',
  36: 'reverse',
  37: 'hips',
  38: 'hips',
  39: 'crunch',
  40: 'curl',
  41: 'crunch',
  42: 'rotation',
  43: 'halo',
  44: 'muscleup',
  45: 'squat',
  46: 'row',
  47: 'row',
  48: 'overhead',
  49: 'press',
  50: 'legpress',
  51: 'machinePress',
  52: 'machinePress',
  53: 'press',
  54: 'overhead',
  55: 'front',
  56: 'lateral',
  57: 'dip',
  58: 'pullup',
  59: 'front',
  60: 'preacher',
  61: 'squat',
  62: 'squat',
  63: 'pullover',
  64: 'lateral',
  65: 'rotation',
  66: 'fly',
  67: 'preacher',
  68: 'curl',
  69: 'curl',
  70: 'crunch',
  71: 'deadlift',
  72: 'deadlift',
  73: 'upright',
  74: 'barrow',
  75: 'triceps',
  76: 'calf',
  77: 'pushup',
  78: 'squat',
  79: 'bridge',
  80: 'split',
};
export function guide(exercise: Exercise) {
  const n = Number(exercise.id.slice(-4));
  if (!motions[n] || !globalExerciseCatalog.some((e) => e.id === exercise.id)) return null;
  const motion = motions[n];
  return { n, motion, cue: n === 55 ? cues.alternating : cues[motion] };
}
export type Guide = NonNullable<ReturnType<typeof guide>>;

const equipment: Record<string, string> = {
  barbell: 'Штанга',
  rack: 'Стойки',
  bench: 'Скамья',
  'incline bench': 'Наклонная скамья',
  dumbbells: 'Гантели',
  'cable machine': 'Блочный тренажёр',
  machine: 'Тренажёр',
  'pull-up bar': 'Турник',
  rope: 'Канат',
  'roman chair': 'Римский стул',
  'resistance band': 'Лента',
  plate: 'Блин',
  'hack squat machine': 'Гакк-машина',
  'lever machine': 'Рычажный тренажёр',
  'leg press': 'Платформа',
  'smith machine': 'Тренажёр Смита',
  'parallel bars': 'Брусья',
  'preacher bench': 'Скамья Скотта',
  'EZ bar': 'EZ-гриф',
};
export const equipmentName = (item: string, locale: string) =>
  locale === 'ru' ? (equipment[item] ?? item) : item;
