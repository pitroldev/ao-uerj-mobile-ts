import type { SubjectClassesSchedule } from '@root/modules/academics/domain/models';
import { alertKey, classSeats, isFull } from '../seatAlerts';

const classWith = (
  classNumber: number | undefined,
  uerj: SubjectClassesSchedule['vacancies']['uerj'],
): SubjectClassesSchedule => ({
  classNumber,
  hasPreference: false,
  teachers: [],
  schedule: [],
  vacancies: { uerj, freshman: {} },
});

it('reads the occupied seats of each class, not the requested ones', () => {
  expect(
    classSeats({
      classes: [
        classWith(1, {
          requestedAvailable: 50,
          requestedTaken: 61,
          available: 40,
          taken: 38,
        }),
        classWith(2, { available: 40, taken: 40 }),
      ],
    }),
  ).toEqual([
    { classNumber: 1, available: 40, taken: 38 },
    { classNumber: 2, available: 40, taken: 40 },
  ]);
});

it('leaves out the classes without a number or without the seats', () => {
  expect(classSeats({})).toEqual([]);
  expect(
    classSeats({
      classes: [
        classWith(undefined, { available: 40, taken: 40 }),
        classWith(2, {}),
        classWith(3, { available: 40, taken: NaN }),
        classWith(4, { available: 40, taken: -1 }),
        // o servidor recusaria a leitura inteira por causa desta
        classWith(5, { available: 40, taken: 10_000 }),
        classWith(6, { available: 0, taken: 0 }),
      ],
    }),
  ).toEqual([{ classNumber: 6, available: 0, taken: 0 }]);
});

it('calls full the class without a seat left', () => {
  expect(isFull({ available: 40, taken: 39 })).toBe(false);
  expect(isFull({ available: 40, taken: 40 })).toBe(true);
  expect(isFull({ available: 40, taken: 42 })).toBe(true);
  // turma sem vaga nenhuma, que ainda pode ganhar
  expect(isFull({ available: 0, taken: 0 })).toBe(true);
});

it('tells the classes of a subject apart', () => {
  expect(alertKey({ subjectId: '1388', classNumber: 2 })).toBe('1388:2');
});
