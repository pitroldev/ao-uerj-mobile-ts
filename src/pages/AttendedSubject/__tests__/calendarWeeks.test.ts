import type { AcademicTerm } from '@root/modules/academics/domain/rules/term';
import type { Absence } from '@root/modules/attendance/domain/attendance';
import type { Evaluation } from '@root/modules/evaluations/domain/evaluations';

import {
  offRuns,
  shownRows,
  subjectCalendar,
  type CalendarDay,
  type CalendarRow,
  type CityClass,
  type SubjectCalendar,
} from '../calendarWeeks';

/** 2026.2 como a UERJ publicou: o recesso leva três semanas inteiras. */
const TERM: AcademicTerm = {
  period: '2026.2',
  from: '2026-11-18',
  until: '2027-04-17',
  breaks: [
    { from: '2026-11-20', until: '2026-11-20' },
    { from: '2026-12-23', until: '2027-01-18' },
    { from: '2027-01-20', until: '2027-01-20', city: 'Rio de Janeiro' },
    { from: '2027-02-09', until: '2027-02-09' },
  ],
};
const lesson = (
  weekday: number,
  fields: Partial<CityClass> = {},
): CityClass => ({
  subjectId: '10871',
  weekday,
  start: 530,
  end: 630,
  city: 'Rio de Janeiro',
  ...fields,
});
/** Terça e quinta, 8:50–10:30. */
const CLASSES = [lesson(2), lesson(4)];
const absence = (date: string, start = 530): Absence => ({
  subjectId: '10871',
  date,
  start,
  end: start + 100,
  slots: 2,
});
const evaluation = (date: string, id = date): Evaluation => ({
  id,
  subjectId: '10871',
  subjectName: 'Compiladores',
  type: 'P2',
  date,
  time: 530,
  note: '',
  reminders: [],
  earlyTime: 1200,
  dayTime: 420,
  done: false,
});
/** Segunda, 28/12/2026, no meio do recesso. */
const RECESS = new Date(2026, 11, 28, 14, 5);

const build = (fields: Partial<Parameters<typeof subjectCalendar>[0]> = {}) =>
  subjectCalendar({
    classes: CLASSES,
    term: TERM,
    now: RECESS,
    absences: [],
    evaluations: [],
    ...fields,
  });
const days = ({ rows }: SubjectCalendar): CalendarDay[] =>
  rows.flatMap(row =>
    row.kind === 'week' ? row.days.filter(day => day !== null) : [],
  );
const day = (calendar: SubjectCalendar, date: string) =>
  days(calendar).find(item => item.date === date);
const sundays = (rows: readonly CalendarRow[]) =>
  rows.map(row => (row.kind === 'break' ? `até ${row.until}` : row.from));
const visible = (calendar: SubjectCalendar) =>
  sundays(calendar.rows.slice(calendar.start, calendar.end));

describe('the days', () => {
  it('leaves the days before the term blank', () => {
    const [first] = build().rows;
    expect(first.kind === 'week' && first.days.map(item => item?.date)).toEqual(
      [
        undefined,
        undefined,
        undefined,
        '2026-11-18',
        '2026-11-19',
        '2026-11-20',
        '2026-11-21',
      ],
    );
  });

  it('knows the days of class, and the holidays without one', () => {
    const calendar = build();
    expect(
      days(calendar)
        .filter(({ meetings, date }) => meetings.length && date < '2027-02')
        .map(({ date }) => date.slice(5)),
    ).toEqual([
      '11-19',
      '11-24',
      '11-26',
      '12-01',
      '12-03',
      '12-08',
      '12-10',
      '12-15',
      '12-17',
      '12-22',
      '01-19',
      '01-21',
      '01-26',
      '01-28',
    ]);
    // o feriado é de todos, também em dia sem aula desta disciplina
    expect(day(calendar, '2026-11-20')).toMatchObject({ off: true });
    // terça de Carnaval
    expect(day(calendar, '2027-02-09')).toMatchObject({
      off: true,
      meetings: [],
    });
  });

  it('keeps the class on a holiday of another city', () => {
    const friburgo = CLASSES.map(item => ({ ...item, city: 'Nova Friburgo' }));
    const wednesday = lesson(3, { city: 'Nova Friburgo' });
    expect(
      day(build({ classes: [...friburgo, wednesday] }), '2027-01-20'),
    ).toMatchObject({ off: false, meetings: [{ date: '2027-01-20' }] });
    expect(
      day(build({ classes: [...CLASSES, lesson(3)] }), '2027-01-20'),
    ).toMatchObject({ off: true, meetings: [] });
  });

  it('counts the class of today from its first minute', () => {
    const at = (hours: number, minutes: number) =>
      day(build({ now: new Date(2026, 11, 8, hours, minutes) }), '2026-12-08');
    expect(at(8, 49)).toMatchObject({ today: true, past: false });
    expect(at(8, 50)).toMatchObject({ today: true, past: true });
  });

  it('offers only the class that already began when there are two', () => {
    const calendar = build({
      classes: [lesson(2), lesson(2, { start: 860, end: 960 })],
      now: new Date(2026, 11, 8, 10, 0),
    });
    expect(day(calendar, '2026-12-08')?.meetings).toHaveLength(1);
    expect(day(calendar, '2026-12-01')?.meetings).toHaveLength(2);
    expect(day(calendar, '2026-12-15')?.meetings).toHaveLength(2);
  });

  it('puts the absences and the exams on their days', () => {
    const calendar = build({
      absences: [absence('2026-12-08')],
      evaluations: [evaluation('2027-01-28')],
    });
    expect(day(calendar, '2026-12-08')).toMatchObject({
      past: true,
      missed: 1,
      meetings: [{ start: 530 }],
    });
    expect(day(calendar, '2027-01-28')).toMatchObject({
      past: false,
      evaluations: [{ type: 'P2' }],
    });
  });

  it('keeps an absence whose class left the schedule', () => {
    // a turma mudou de segunda para terça e quinta
    expect(
      day(build({ absences: [absence('2026-12-07')] }), '2026-12-07'),
    ).toMatchObject({ missed: 1, meetings: [{ date: '2026-12-07' }] });
    // e de horário, no mesmo dia
    expect(
      day(build({ absences: [absence('2026-12-08', 430)] }), '2026-12-08'),
    ).toMatchObject({ missed: 1, meetings: [{ start: 430 }, { start: 530 }] });
  });
});

describe('the weeks', () => {
  it('folds the recess into one row, with its last day', () => {
    expect(visible(build())).toEqual([
      '2026-11-15',
      '2026-11-22',
      '2026-11-29',
      '2026-12-06',
      '2026-12-13',
      '2026-12-20',
      'até 2027-01-18',
      '2027-01-17',
      '2027-01-24',
      '2027-01-31',
    ]);
  });

  it('opens the recess around what was written down in it', () => {
    const calendar = build({ evaluations: [evaluation('2027-01-05')] });
    expect(sundays(calendar.rows).slice(5, 10)).toEqual([
      '2026-12-20',
      // o recesso é um só: a linha antes da semana aberta diz o fim dele
      'até 2027-01-18',
      '2027-01-03',
      'até 2027-01-18',
      '2027-01-17',
    ]);
  });

  it('shows the weeks around today, and hides only what is worth a button', () => {
    const march = build({ now: new Date(2027, 2, 10, 10) });
    expect(visible(march)).toEqual([
      '2027-02-07',
      '2027-02-14',
      '2027-02-21',
      '2027-02-28',
      '2027-03-07',
      '2027-03-14',
      '2027-03-21',
      '2027-03-28',
      '2027-04-04',
      '2027-04-11',
    ]);
    expect(march.start).toBeGreaterThan(0);
    // as duas últimas semanas não valem um botão
    expect(march.end).toBe(march.rows.length);
    expect(march).toMatchObject({ first: '2026-11-18', last: '2027-04-17' });
  });

  it('starts at the first week before the term, and ends at the last after it', () => {
    const before = build({ now: new Date(2026, 9, 1) });
    expect(visible(before)).toEqual([
      '2026-11-15',
      '2026-11-22',
      '2026-11-29',
      '2026-12-06',
    ]);
    const after = build({ now: new Date(2027, 4, 1) });
    expect(visible(after)).toEqual([
      '2027-03-21',
      '2027-03-28',
      '2027-04-04',
      '2027-04-11',
    ]);
  });

  it('goes past the term for a final exam written down after it', () => {
    const calendar = build({ evaluations: [evaluation('2027-04-20')] });
    expect(calendar.last).toBe('2027-04-20');
    expect(day(calendar, '2027-04-20')).toMatchObject({
      off: false,
      meetings: [],
    });
  });

  it('has four weeks to each side without the dates of the term', () => {
    const calendar = build({ term: null });
    expect(visible(calendar)).toEqual([
      '2026-11-29',
      '2026-12-06',
      '2026-12-13',
      '2026-12-20',
      '2026-12-27',
      '2027-01-03',
      '2027-01-10',
      '2027-01-17',
      '2027-01-24',
    ]);
    expect(days(calendar).some(({ off }) => off)).toBe(false);
  });

  it('keeps an old absence within reach without the dates of the term', () => {
    const calendar = build({ term: null, absences: [absence('2026-10-06')] });
    expect(calendar.first).toBe('2026-10-06');
    expect(calendar.start).toBeGreaterThan(0);
    // as semanas no meio não ganham aulas que ninguém confirmou
    expect(day(calendar, '2026-10-13')).toMatchObject({ meetings: [] });
  });
});

describe('the rows on screen', () => {
  const months = (
    calendar: SubjectCalendar,
    open = { earlier: false, later: false },
  ) =>
    shownRows(calendar, open)
      .filter(({ month }) => month)
      .map(({ row, month }) => [month, row.from]);

  it('names each month once, with the week that starts it', () => {
    expect(months(build())).toEqual([
      ['Novembro', '2026-11-15'],
      ['Dezembro', '2026-11-29'],
      ['Janeiro', '2027-01-17'],
      ['Fevereiro', '2027-01-31'],
    ]);
  });

  it('opens to the start and to the end of the term', () => {
    const march = build({ now: new Date(2027, 2, 1) });
    const shown = (open: { earlier: boolean; later: boolean }) =>
      shownRows(march, open).map(({ row }) => row.from);
    expect(shown({ earlier: true, later: false })[0]).toBe('2026-11-15');
    expect(shown({ earlier: false, later: true }).at(-1)).toBe('2027-04-11');
    expect(months(march, { earlier: true, later: true })).toHaveLength(6);
  });

  it('joins the days off that touch', () => {
    const week = build().rows.find(({ from }) => from === '2027-01-17');
    // domingo e segunda do recesso, e a quarta de São Sebastião
    expect(week?.kind === 'week' && offRuns(week.days)).toEqual([
      { start: 0, length: 2 },
      { start: 3, length: 1 },
    ]);
  });
});
