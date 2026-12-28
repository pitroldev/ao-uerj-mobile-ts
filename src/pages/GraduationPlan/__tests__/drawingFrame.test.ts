import {
  axisLabels,
  columnX,
  deadlineLabel,
  drawingFrame,
  nearestStop,
  nowLabel,
  nowLeader,
  stackTop,
  type DrawingInput,
  type DrawingLabel,
} from '../drawingFrame';

const CURRENT = '2026.2';
const input = (rest: Partial<DrawingInput> = {}): DrawingInput => ({
  width: 350,
  scale: 1,
  past: [5, 6, 5, 5, 4, 5, 6, 5],
  now: 5,
  plans: [[6], [3, 3], [2, 2, 2]],
  deadline: 4,
  ...rest,
});
const texts = (labels: DrawingLabel[]) =>
  [...labels].sort((a, b) => a.x - b.x).map(label => label.text);
/** Os calouros e quem está no fim, em celulares e letras de tamanhos diferentes. */
const CASES: [string, Partial<DrawingInput>][] = [
  ['close to the end', {}],
  ['a deadline ten periods away', { deadline: 10 }],
  [
    'a freshman',
    {
      past: [],
      plans: [Array(8).fill(6), Array(12).fill(4), Array(16).fill(3)],
      deadline: 17,
    },
  ],
  [
    'one period behind',
    { past: [5], now: 8, plans: [Array(10).fill(3)], deadline: 14 },
  ],
  ['fifteen periods behind', { past: Array(15).fill(4), deadline: 8 }],
  ['no deadline', { deadline: null }],
  ['a plan past the deadline', { deadline: 2 }],
  ['a deadline already over', { deadline: -1 }],
];

it('gives a close deadline a column for each period until it', () => {
  const frame = drawingFrame(input());
  expect([frame.first, frame.last]).toEqual([-8, 4]);
  expect(frame.deadline).toMatchObject({ cut: null, index: 4, inside: false });
  expect(frame.deadline!.x).toBeCloseTo(columnX(frame, 4) + frame.pitch / 2);
  expect(texts(axisLabels(frame, CURRENT).years)).toEqual([
    '2023',
    '2024',
    '2025',
    '2026',
    '2027',
    '2028',
  ]);
});

it('jumps to a distant deadline instead of squeezing the periods that matter', () => {
  const close = drawingFrame(input({ deadline: 4 }));
  for (const deadline of [10, 15, 30]) {
    const frame = drawingFrame(input({ deadline }));
    // as colunas vão só até a última formatura possível, e continuam largas
    expect(frame.last).toBe(3);
    expect(frame.pitch).toBeGreaterThanOrEqual(close.pitch);
    // o corte fica entre ela e a coluna do prazo, no canto
    const end = columnX(frame, 3) + frame.pitch / 2;
    expect(frame.deadline!.x).toBe(349);
    expect(frame.deadline!.cut).toBeGreaterThan(end);
    expect(frame.deadline!.cut).toBeLessThan(frame.deadline!.column - 12);
  }
  // 2026.2 e mais dez períodos
  const { semesters, years } = axisLabels(
    drawingFrame(input({ deadline: 10 })),
    CURRENT,
  );
  expect(texts(years).at(-1)).toBe('2031');
  expect(texts(semesters).at(-1)).toBe('2');
});

it('draws every period until a distant deadline when they still fit', () => {
  const frame = drawingFrame(input({ past: [5], deadline: 10 }));
  expect(frame.last).toBe(10);
  expect(frame.deadline!.cut).toBeNull();
});

it('cuts the oldest periods, never the ones of the plan', () => {
  const frame = drawingFrame(
    input({
      width: 280,
      past: Array(20).fill(4),
      plans: [[4, 4, 4], Array(6).fill(2)],
      deadline: 6,
    }),
  );
  expect(frame.hidden).toBeGreaterThan(0);
  expect(-frame.first + frame.hidden).toBe(20);
  expect(frame.last).toBe(6);
  expect(frame.left).toBeGreaterThan(0);
  expect(frame.pitch).toBeGreaterThanOrEqual(12.9);
});

it('puts the deadline between the columns when the plan passes it', () => {
  const frame = drawingFrame(input({ plans: [[5, 4, 3]], deadline: 2 }));
  expect(frame.deadline).toMatchObject({ inside: true, cut: null });
  expect(frame.deadline!.x).toBeCloseTo(columnX(frame, 2) + frame.pitch / 2);
  expect(deadlineLabel(frame)!.y).toBeLessThan(frame.deadline!.top);
});

it('shrinks the squares of a very tall pile instead of the whole drawing', () => {
  const frame = drawingFrame(input({ plans: [[40]] }));
  expect(stackTop(frame, 40)).toBeGreaterThan(frame.cap);
  expect(frame.box.height).toBeGreaterThan(2);
  expect(frame.height).toBeLessThan(260);
});

describe.each(CASES)('%s', (_name, rest) => {
  it.each([
    [280, 1],
    [350, 1],
    [350, 1.4],
    [700, 1],
  ])('fits in %i dp with letters at %f', (width, scale) => {
    const data = input({ ...rest, width, scale });
    const frame = drawingFrame(data);
    const { semesters, years } = axisLabels(frame, CURRENT);
    const now = nowLabel(frame, data);
    const deadline = deadlineLabel(frame);
    // tudo dentro do desenho
    for (const label of [...years, now, ...(deadline ? [deadline] : [])]) {
      expect(label.from).toBeGreaterThanOrEqual(-1);
      expect(label.to).toBeLessThanOrEqual(width + 1);
      expect(label.y).toBeGreaterThan(frame.cap);
      expect(label.y).toBeLessThan(frame.height);
    }
    // nenhum rótulo em cima do outro
    for (const row of [semesters, years]) {
      const sorted = [...row].sort((a, b) => a.from - b.from);
      sorted.slice(1).forEach((label, index) => {
        expect(label.from).toBeGreaterThan(sorted[index].to);
      });
    }
    // "agora" não encosta em nenhuma pilha das colunas que ela cobre
    const covered = [...data.past.slice(frame.hidden), data.now].filter(
      (_squares, index) => {
        const x = columnX(frame, frame.first + index);
        return x + frame.box.width / 2 > now.from && x < now.to;
      },
    );
    expect(now.y).toBeLessThan(stackTop(frame, Math.max(...covered)));
  });
});

it('ties "agora" to its column only when the word had to go up', () => {
  const close = input();
  const closeFrame = drawingFrame(close);
  expect(
    nowLeader(closeFrame, close.now, nowLabel(closeFrame, close)),
  ).toBeNull();

  // letra grande e um período só para trás: a palavra passa por cima do plano
  const far = input({
    past: [5],
    plans: [[11, 11], Array(10).fill(3)],
    deadline: 14,
    scale: 1.4,
    width: 312,
  });
  const frame = drawingFrame(far);
  const label = nowLabel(frame, far);
  const leader = nowLeader(frame, far.now, label)!;
  expect(leader.x).toBe(columnX(frame, 0));
  expect(leader.x).toBeGreaterThan(label.from);
  expect(leader.x).toBeLessThan(label.to);
  expect(leader.from).toBeGreaterThan(label.y);
  expect(leader.to).toBeLessThan(stackTop(frame, far.now));
});

it('numbers the periods when the current one is unknown', () => {
  const frame = drawingFrame(input({ past: [], deadline: 9 }));
  const { semesters, years } = axisLabels(frame, null);
  expect(texts(semesters)).toEqual([
    '1',
    '2',
    '3',
    '4',
    '5',
    '6',
    '7',
    '8',
    '9',
  ]);
  expect(years).toEqual([]);
});

it('finds the graduation closest to the finger', () => {
  const stops = [100, 130, 220];
  expect(nearestStop(stops, 0)).toBe(0);
  expect(nearestStop(stops, 118)).toBe(1);
  expect(nearestStop(stops, 174)).toBe(1);
  expect(nearestStop(stops, 176)).toBe(2);
  expect(nearestStop(stops, 900)).toBe(2);
});
