import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { classesAt, maracanaClasses, subjectCodes } from '../presence';

const lesson = (
  id: string,
  uerjLocation: string,
  avaLocation = '',
): AttendedClassesSchedule => ({
  class: {
    id,
    name: id,
    class: '1',
    avaLocation,
    uerjLocation,
    status: 'ACTIVE',
  },
  dayAlias: 'Seg',
  dayNumber: 1,
  subject_id: id,
  periodAlias: 'M1',
  startTimeAlias: '',
  endTimeAlias: '',
  start_time_in_minutes: 420,
  end_time_in_minutes: 520,
});

const ROOM = 'Sala 6019 B (Pav. João Lira Filho)';
const ids = (schedule: readonly AttendedClassesSchedule[]) =>
  schedule.map(item => item.class.id);

it('finds the classes of a campus by the room or, without a name in it, by the code', () => {
  const schedule = [
    lesson('FFP04-1', 'Sala 12'),
    lesson('FFP04-2', ROOM),
    lesson('FFP04-3', ''),
    lesson('FFP04-4', '', 'SALA12'),
    lesson('FFP04-5', 'AVA'),
    lesson('IME01-6', 'Sala 3 - São Gonçalo'),
  ];
  // a virtual fica de fora; a sem sala informada pode ser lá
  expect(ids(classesAt(schedule, 'sao-goncalo', 'sao-goncalo'))).toEqual([
    'FFP04-1',
    'FFP04-3',
    'IME01-6',
  ]);
  // para quem é de outro campus, só com o lugar escrito
  expect(ids(classesAt(schedule, 'sao-goncalo', 'maracana'))).toEqual([
    'FFP04-1',
    'IME01-6',
  ]);
  expect(ids(classesAt(schedule, 'caxias', 'caxias'))).toEqual([]);
});

it('only says Maracanã to a student of another campus with a room it knows', () => {
  const schedule = [
    lesson('IME01-1', ROOM),
    lesson('IME01-2', 'Auditório 3'),
    lesson('IME01-3', ''),
    lesson('IME01-4', 'Sala 911FT (Ed. Fonseca Teles)'),
  ];
  expect(ids(classesAt(schedule, 'maracana', 'maracana'))).toEqual([
    'IME01-1',
    'IME01-2',
    'IME01-3',
  ]);
  expect(ids(classesAt(schedule, 'maracana', 'resende'))).toEqual(['IME01-1']);
});

it('gives Companhia the whole schedule of Maracanã and only the classes there of the others', () => {
  const schedule = [lesson('FFP04-1', 'Sala 12'), lesson('IME01-2', ROOM)];
  expect(maracanaClasses(schedule, 'maracana')).toBe(schedule);
  expect(maracanaClasses(schedule, null)).toBe(schedule);
  expect(ids(maracanaClasses(schedule, 'sao-goncalo'))).toEqual(['IME01-2']);
});

it('reads the codes from the class, or from the subject when it has none', () => {
  const orphan = {
    ...lesson('FFP04-1', ''),
    class: undefined,
  } as unknown as AttendedClassesSchedule;
  expect(subjectCodes([lesson('IME01-1', ''), orphan])).toEqual([
    'IME01-1',
    'FFP04-1',
  ]);
});
