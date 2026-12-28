import type {
  GeneratedClassWithSubject,
  GeneratedSchedule,
  Schedule,
} from '@root/modules/planning/domain/models';

import {
  frameHeight,
  galleryAcronyms,
  galleryFrame,
  galleryLabel,
  miniature,
} from '../steps/ResultsStep/miniature';

const at = (week_day: number, start: number, end: number): Schedule => ({
  week_day,
  start_time_in_minutes: start,
  end_time_in_minutes: end,
});

const placed = (
  name: string,
  schedules: Schedule[],
): GeneratedClassWithSubject => ({
  id: '1',
  name,
  type: 'REGULAR',
  subject_id: name,
  teachers: [],
  vacancies_amount: 10,
  schedules,
  subject: {
    id: name,
    name,
    type: 'MANDATORY',
    credits: 4,
    total_workload: 60,
    prerequisites: [],
    allow_conflict: false,
  },
});

const generated = (
  schedule: GeneratedClassWithSubject[],
): GeneratedSchedule => ({
  hash: schedule.map(item => item.name).join(),
  schedule,
  total_credits: 8,
  total_workload: 120,
  total_gaps_in_minutes: 0,
  total_week_days: new Set(
    schedule.flatMap(item => item.schedules.map(meeting => meeting.week_day)),
  ).size,
});

const MORNING = generated([
  placed('Compiladores', [at(0, 420, 520), at(2, 420, 520)]),
]);
const NIGHT = generated([
  placed('Compiladores', [at(1, 1080, 1180), at(5, 530, 630)]),
]);

describe('galleryFrame', () => {
  it('goes from the first to the last hour of any schedule, with the days in use', () => {
    expect(galleryFrame([MORNING, NIGHT])).toEqual({
      from: 420,
      to: 1180,
      days: [0, 1, 2, 3, 4, 5],
    });
    expect(galleryFrame([MORNING]).days).toEqual([0, 1, 2, 3, 4]);
  });

  it('keeps the drawing within a readable height', () => {
    // só à noite, a janela é curta; de manhã à noite, longa
    expect(frameHeight({ from: 1080, to: 1300, days: [] })).toBe(96);
    expect(frameHeight({ from: 420, to: 1320, days: [] })).toBe(164);
    expect(frameHeight({ from: 420, to: 1120, days: [] })).toBe(133);
    // turmas sem horário: nada para medir
    expect(frameHeight(galleryFrame([generated([])]))).toBe(96);
  });
});

describe('miniature', () => {
  const frame = { from: 420, to: 1220, days: [0, 1, 2, 3, 4] };
  const size = { width: 147, height: 160, scale: 1 };
  const draw = (
    grade: GeneratedClassWithSubject[],
    over: Partial<typeof size> = {},
  ) =>
    miniature(
      grade,
      frame,
      new Map([
        ['Compiladores', 'C'],
        ['Mobile', 'DDM'],
        ['Longa', 'IDENPC'],
      ]),
      { ...size, ...over },
    );

  it('places each class by day and hour, in the colour of its shift', () => {
    const { columns, blocks } = draw([
      placed('Compiladores', [at(1, 820, 920)]),
    ]);
    expect(columns.map(column => column.free)).toEqual([
      true,
      false,
      true,
      true,
      true,
    ]);
    expect(columns[4].x + columns[4].width).toBeCloseTo(147);
    expect(blocks).toEqual([
      expect.objectContaining({
        x: columns[1].x,
        y: 80,
        height: 18.5,
        shift: 'afternoon',
        label: 'C',
        labelSize: 10.5,
      }),
    ]);
  });

  it('joins the classes of the same subject, one right after the other', () => {
    expect(
      draw([placed('Compiladores', [at(1, 470, 520), at(1, 530, 580)])]).blocks,
    ).toHaveLength(1);
  });

  it('never leaves the acronym out of the block', () => {
    const label = (name: string, width: number) => {
      const [block] = draw([placed(name, [at(0, 420, 520)])], {
        width,
      }).blocks;
      return [block.label, block.labelSize];
    };
    expect(label('Mobile', 180)).toEqual(['DDM', 10.5]);
    // coluna estreita: primeiro a letra diminui, depois a sigla encurta
    expect(label('Mobile', 147)).toEqual(['DDM', expect.closeTo(10.1, 1)]);
    expect(label('Mobile', 130)).toEqual(['DDM', expect.closeTo(8.7, 1)]);
    expect(label('Mobile', 104)[0]).toBe('DD');
    expect(label('Longa', 147)[0]).toBe('IDEN');
  });

  it('leaves a block too low for the letters without them', () => {
    const [block] = draw([placed('Compiladores', [at(0, 420, 470)])], {
      height: 96,
    }).blocks;
    expect(block.labelSize).toBe(0);
  });

  it('does not call a Saturday without classes a free day', () => {
    const { columns } = miniature(
      MORNING.schedule,
      galleryFrame([MORNING, NIGHT]),
      new Map(),
      size,
    );
    expect(columns.map(({ day, free }) => [day, free])).toEqual([
      [0, false],
      [1, true],
      [2, false],
      [3, true],
      [4, true],
      [5, false],
    ]);
  });
});

it('gives each subject the same acronym in every schedule', () => {
  expect(
    galleryAcronyms([
      generated([placed('Computação Gráfica', []), placed('Cálculo I', [])]),
      generated([placed('Cálculo Geral', []), placed('Cálculo I', [])]),
    ]),
  ).toEqual(
    new Map([
      ['Cálculo Geral', 'CG'],
      ['Cálculo I', 'CI'],
      ['Computação Gráfica', 'CG2'],
    ]),
  );
});

it('says in words what the drawing shows', () => {
  expect(galleryLabel('Grade 1', MORNING)).toBe(
    'Grade 1. 2 dias com aula, terça, quinta e sexta livres. Compiladores: Seg e Qua · M1–M2 · 7:00–8:40',
  );
  expect(
    galleryLabel(
      'Grade 2',
      generated([
        placed('Compiladores', [
          at(0, 420, 520),
          at(1, 420, 520),
          at(2, 420, 520),
          at(3, 420, 520),
          at(4, 420, 520),
        ]),
      ]),
    ),
  ).toBe(
    'Grade 2. 5 dias com aula. Compiladores: Seg, Ter, Qua, Qui e Sex · M1–M2 · 7:00–8:40',
  );
});
