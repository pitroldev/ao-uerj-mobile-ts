import type {
  CurriculumSubject,
  SubjectsTaken,
  UniversalSubject,
} from '../../models';
import { knownSubjects, searchSubjects, typedCode } from '../subjectSearch';

const course = (
  id: string,
  name: string,
  extra: Partial<CurriculumSubject> = {},
): CurriculumSubject => ({
  id,
  name,
  type: 'MANDATORY',
  period: 1,
  credits: 4,
  workload: 60,
  minimum_credits: null,
  alreadyTaken: false,
  ...extra,
});

const universal = (id: string, name: string): UniversalSubject => ({
  id,
  name,
  type: 'UNIVERSAL',
  credits: 2,
  workload: 30,
});

const taken = (
  id: string,
  name: string,
  extra: Partial<SubjectsTaken> = {},
): SubjectsTaken => ({
  id,
  name,
  period: '2025.2',
  credits: 4,
  workload: 60,
  type: 'MANDATORY',
  frequency: 100,
  grade: 8.8,
  status: 'APPROVED',
  ...extra,
});

const CURRICULUM = [
  course('IME01-10012', 'Cálculo Diferencial e Integral I'),
  course('IME01-10022', 'Cálculo Diferencial e Integral II', { period: 2 }),
  course('IME01-10041', 'Cálculo Diferencial e Integral III', { period: 3 }),
  course('IME02-10880', 'Computação Gráfica', { period: 6 }),
  course('IME02-10905', 'Ética e Computação', { period: 7 }),
  course('IME02-11032', 'Computação em Nuvem', {
    period: null,
    type: 'RESTRICTED',
  }),
];

const names = (
  query: string,
  subjects = knownSubjects({ curriculum: CURRICULUM }),
) => searchSubjects(subjects, query).map(({ subject }) => subject.name);

describe('knownSubjects', () => {
  it('tells what the student takes, still has to take and already took', () => {
    const subjects = knownSubjects({
      curriculum: CURRICULUM,
      universal: [universal('ILE01-10322', 'Leitura e Produção de Textos')],
      history: [
        taken('IME01-10012', 'Cálculo Diferencial e Integral I'),
        taken('IME01-10022', 'Cálculo Diferencial e Integral II', {
          grade: null,
          status: 'EXEMPT',
          period: 'Isento',
        }),
        taken('IME01-10041', 'Cálculo Diferencial e Integral III', {
          grade: 3,
          status: 'FAILED_BY_GRADE',
        }),
        taken('DIR01-02001', 'Direito Digital', { grade: 10 }),
      ],
      schedule: ['10905'],
    });
    expect(
      subjects.map(({ id, source, standing }) => [id, source, standing]),
    ).toEqual([
      ['IME02-10905', 'course', { kind: 'taking' }],
      // reprovada continua faltando
      ['IME01-10041', 'course', { kind: 'missing' }],
      ['IME02-10880', 'course', { kind: 'missing' }],
      ['IME02-11032', 'course', { kind: 'elective' }],
      ['ILE01-10322', 'universal', { kind: 'open' }],
      ['IME01-10012', 'course', { kind: 'done', grade: 8.8, exempt: false }],
      ['IME01-10022', 'course', { kind: 'done', grade: null, exempt: true }],
      // de outro curso: só o histórico a conhece
      ['DIR01-02001', 'history', { kind: 'done', grade: 10, exempt: false }],
    ]);
  });

  it('trusts what the curriculum says is done, even without the grade', () => {
    const [subject] = knownSubjects({
      curriculum: [course('IME01-10012', 'Cálculo I', { alreadyTaken: true })],
    });
    expect(subject.standing).toEqual({
      kind: 'done',
      grade: null,
      exempt: false,
    });
  });

  it('takes the current subjects from the history without the schedule', () => {
    const inProgress = { grade: null, status: 'IN_PROGRESS' } as const;
    const subjects = knownSubjects({
      curriculum: CURRICULUM.slice(3, 5),
      history: [
        taken('IME02-10905', 'Ética e Computação', {
          ...inProgress,
          period: '2026.2',
        }),
        // o portal nunca fechou esta, de um período que já passou
        taken('IME02-10880', 'Computação Gráfica', {
          ...inProgress,
          period: '2024.1',
        }),
      ],
    });
    expect(subjects.map(({ standing }) => standing.kind)).toEqual([
      'taking',
      'missing',
    ]);
  });

  it('lists each subject once, with universals of the course among them', () => {
    const subjects = knownSubjects({
      curriculum: [
        course('ILE01-10322', 'Leitura e Produção de Textos', {
          type: 'UNIVERSAL',
          period: null,
        }),
      ],
      universal: [universal('ILE01-10322', 'Leitura e Produção de Textos')],
    });
    expect(subjects).toHaveLength(1);
    expect(subjects[0]).toMatchObject({
      source: 'universal',
      standing: { kind: 'open' },
    });
  });
});

describe('searchSubjects', () => {
  it('ignores accents and capital letters', () => {
    expect(names('computacao')).toEqual([
      'Computação Gráfica',
      'Ética e Computação',
      'Computação em Nuvem',
    ]);
    expect(names('ÉTICA')).toEqual(['Ética e Computação']);
    expect(names('  ')).toEqual([]);
    expect(names('química')).toEqual([]);
  });

  it('needs every word, in any order and with words in between', () => {
    expect(names('integral calculo')).toHaveLength(3);
    expect(names('computacao grafica')).toEqual(['Computação Gráfica']);
    expect(names('computacao quantica')).toEqual([]);
  });

  it('finds the roman number by the digit', () => {
    expect(names('calculo 3')).toEqual(['Cálculo Diferencial e Integral III']);
    expect(names('calculo 1')).toEqual(['Cálculo Diferencial e Integral I']);
    // pelo algarismo que o nome já tem
    expect(
      names(
        'fisica 2',
        knownSubjects({ curriculum: [course('FIS01-10120', 'Física 2')] }),
      ),
    ).toEqual(['Física 2']);
  });

  it('finds by the code, whole or in part', () => {
    expect(names('IME01-10041')).toEqual([
      'Cálculo Diferencial e Integral III',
    ]);
    expect(names('10041')).toHaveLength(1);
    expect(names('ime01')).toHaveLength(3);
    expect(names('ime01 calculo 2')).toHaveLength(1);
    // dois algarismos casariam com quase todo código
    expect(names('10')).toEqual([]);
    expect(names('me0')).toHaveLength(6);
  });

  it('says where each match is, to highlight it', () => {
    const subjects = knownSubjects({ curriculum: CURRICULUM });
    const [match] = searchSubjects(subjects, 'integral CALCULO ime01 3');
    expect(match.subject.name).toBe('Cálculo Diferencial e Integral III');
    expect(
      match.name.map(([start, end]) => match.subject.name.slice(start, end)),
    ).toEqual(['Cálculo', 'Integral', 'III']);
    expect(match.id).toEqual([[0, 5]]);
  });

  it('prefers the start of a word, and joins matches that touch', () => {
    const subjects = knownSubjects({
      curriculum: [course('ART01-00100', 'Escultura e Cultura Popular')],
    });
    expect(searchSubjects(subjects, 'cultura')[0].name).toEqual([[12, 19]]);
    expect(searchSubjects(subjects, 'cultura cult')[0].name).toEqual([
      [12, 19],
    ]);
    expect(searchSubjects(subjects, 'scult')[0].name).toEqual([[1, 6]]);
  });
});

it('recognises a whole code, and nothing else', () => {
  expect(typedCode(' ime02-10871 ')).toBe('10871');
  expect(typedCode('IME02 10871')).toBe('10871');
  expect(typedCode('01388')).toBe('1388');
  expect(typedCode('388')).toBe('388');
  expect(typedCode('38')).toBeNull();
  expect(typedCode('00000')).toBeNull();
  expect(typedCode('cálculo 3')).toBeNull();
  expect(typedCode('123456')).toBeNull();
  expect(typedCode('')).toBeNull();
});
