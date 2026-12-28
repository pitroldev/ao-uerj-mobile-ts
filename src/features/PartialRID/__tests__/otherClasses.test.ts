import type {
  Horario,
  SubjectClassesSchedule,
} from '@root/modules/academics/domain/models';
import { otherClasses, requestedTimes } from '../otherClasses';

const group = (
  classNumber: number,
  schedule: Horario[],
  uerj: SubjectClassesSchedule['vacancies']['uerj'] = {},
): SubjectClassesSchedule => ({
  classNumber,
  schedule,
  vacancies: { uerj, freshman: {} },
});
const morning: Horario[] = [{ Terça: [['M1', 'M2']] }];
const afternoon: Horario[] = [{ Terça: [['T1', 'T2']] }];
const own = [{ classNumber: '01' }];

it('leaves out the classes the student already asked for', () => {
  const classes = otherClasses(
    { classes: [group(1, morning), group(2, afternoon), group(3, morning)] },
    [...own, { classNumber: '3' }],
    [],
  );
  expect(classes.map(item => item.classNumber)).toEqual([2]);
});

it('tells which request a class clashes with, and puts it last', () => {
  const requests = [
    {
      name: 'Compiladores',
      times: requestedTimes({ classes: [group(1, morning)] }, own[0]),
    },
    {
      name: 'Física I',
      times: requestedTimes(
        { classes: [group(1, [{ Sexta: [['N1']] }])] },
        own[0],
      ),
    },
  ];
  const classes = otherClasses(
    {
      classes: [
        group(1, []),
        group(2, morning, { requestedAvailable: 40, requestedTaken: 0 }),
        group(3, afternoon, { requestedAvailable: 40, requestedTaken: 39 }),
      ],
    },
    own,
    requests,
  );
  expect(classes).toMatchObject([
    { classNumber: 3, clashes: [], checked: true, free: 1 },
    { classNumber: 2, clashes: ['Compiladores'], checked: true, free: 40 },
  ]);
});

it('does not promise that a class fits before knowing every schedule', () => {
  const [item] = otherClasses({ classes: [group(2, morning)] }, own, [
    { name: 'Compiladores', times: null },
  ]);
  expect(item).toMatchObject({ clashes: [], checked: false });
  // um tempo que o app não conhece também não dá para conferir
  const [unknown] = otherClasses(
    { classes: [group(2, [{ Terça: [['X9' as never]] }])] },
    own,
    [],
  );
  expect(unknown).toMatchObject({ checked: false });
  expect(
    requestedTimes(
      { classes: [group(1, [{ Terça: [['X9' as never]] }])] },
      own[0],
    ),
  ).toBeNull();
});

it('takes the requests off the seats, and the ones already taken too', () => {
  const free = (uerj: SubjectClassesSchedule['vacancies']['uerj']) =>
    otherClasses({ classes: [group(2, morning, uerj)] }, own, [])[0].free;
  expect(free({ requestedAvailable: 40, requestedTaken: 17 })).toBe(23);
  expect(free({ requestedAvailable: 40, requestedTaken: 52 })).toBe(0);
  expect(
    free({
      available: 40,
      taken: 38,
      requestedAvailable: 40,
      requestedTaken: 17,
    }),
  ).toBe(2);
  // o portal deixa zerado o que não vale na fase da inscrição
  expect(
    free({
      available: 40,
      taken: 30,
      requestedAvailable: 0,
      requestedTaken: 0,
    }),
  ).toBe(10);
  expect(free({})).toBeNull();
});
