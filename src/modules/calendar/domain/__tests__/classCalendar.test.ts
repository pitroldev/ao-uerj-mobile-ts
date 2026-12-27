import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import type { AcademicTerm } from '@root/modules/academics/domain/rules/term';
import {
  buildClassCalendar,
  calendarChanges,
  upcomingEvents,
  type CalendarClass,
} from '../classCalendar';

/** Quarta, 14:20–16:00. */
const meeting = (
  overrides: Partial<Omit<AttendedClassesSchedule, 'class'>> = {},
  subject: Partial<AttendedClassesSchedule['class']> = {},
): AttendedClassesSchedule => ({
  dayAlias: 'Quarta-feira',
  dayNumber: 3,
  subject_id: 'IME02-11031',
  periodAlias: 'T3',
  startTimeAlias: '14:20',
  endTimeAlias: '16:00',
  start_time_in_minutes: 860,
  end_time_in_minutes: 960,
  ...overrides,
  class: {
    id: 'IME02-11031',
    name: 'Cálculo II',
    class: '3',
    avaLocation: '',
    uerjLocation: 'Sala 5.098/F (Pav. João Lira Filho)',
    status: 'ACTIVE',
    ...subject,
  },
});

/** O 2026.2, só com janeiro e fevereiro. */
const TERM: AcademicTerm = {
  period: '2026.2',
  from: '2027-01-04',
  until: '2027-02-12',
  breaks: [
    { from: '2027-01-11', until: '2027-01-18' },
    { from: '2027-01-20', until: '2027-01-20', city: 'Rio de Janeiro' },
    { from: '2027-02-09', until: '2027-02-09' },
  ],
};

const text = (item: AttendedClassesSchedule) => ({
  title: item.class.name,
  location: item.class.uerjLocation,
  notes: '',
});

const build = (
  schedule: AttendedClassesSchedule[],
  {
    today = '2027-01-05',
    term = TERM,
  }: { today?: string; term?: AcademicTerm | null } = {},
) => buildClassCalendar(schedule, { today, term, text });

describe('buildClassCalendar', () => {
  it('goes from the first to the last day of the term, without the breaks', () => {
    expect(build([meeting()])).toEqual({
      classes: [
        {
          id: '11031-3-3-860',
          start: 860,
          end: 960,
          title: 'Cálculo II',
          location: 'Sala 5.098/F (Pav. João Lira Filho)',
          notes: '',
          // sem o dia 13 (recesso) e o 20 (São Sebastião)
          dates: ['2027-01-06', '2027-01-27', '2027-02-03', '2027-02-10'],
        },
      ],
      until: '2027-02-12',
      term: TERM,
    });
  });

  it('keeps a municipal holiday out of the other cities only', () => {
    const [item] = build([
      meeting({}, { uerjLocation: 'Sala 3 (FFP - São Gonçalo)' }),
    ]).classes;
    expect(item.dates).toContain('2027-01-20');
  });

  it('does not change with the day: a class that passed is still in the plan', () => {
    expect(build([meeting()], { today: '2027-02-05' })).toEqual(
      build([meeting()]),
    );
  });

  it('covers this week and the next four without the dates of the term', () => {
    // sábado, 26/12/2026: a semana começou na segunda, 21/12
    const plan = build([meeting()], { today: '2026-12-26', term: null });
    expect(plan.until).toBe('2027-01-24');
    expect(plan.classes[0].dates).toEqual([
      '2026-12-23',
      '2026-12-30',
      '2027-01-06',
      '2027-01-13',
      '2027-01-20',
    ]);
    // no domingo ainda é a mesma semana; na segunda, a janela anda
    expect(build([], { today: '2026-12-27', term: null }).until).toBe(
      '2027-01-24',
    );
    expect(build([], { today: '2026-12-28', term: null }).until).toBe(
      '2027-01-31',
    );
  });

  it('leaves out cancelled classes and unknown times, and joins repeated rows', () => {
    const plan = build([
      meeting(),
      meeting(),
      meeting({ dayNumber: 5 }),
      meeting({}, { id: 'IME01-1', status: 'CANCELED' }),
      meeting({ start_time_in_minutes: -1, end_time_in_minutes: -1 }),
      meeting({ dayNumber: Number.NaN }),
      meeting({ dayNumber: 0 }),
      meeting({ end_time_in_minutes: 860 }),
    ]);
    expect(plan.classes.map(item => item.id)).toEqual([
      '11031-3-3-860',
      '11031-3-5-860',
    ]);
  });
});

describe('upcomingEvents', () => {
  const [wednesday, friday] = build([
    meeting(),
    meeting({
      dayNumber: 5,
      start_time_in_minutes: 1070,
      end_time_in_minutes: 1170,
    }),
  ]).classes;

  it('has each class from today on, in order, at the time in Brasília', () => {
    const events = upcomingEvents([friday, wednesday], '2027-02-03');
    expect(events.map(event => event.id)).toEqual([
      '11031-3-3-860-2027-02-03',
      '11031-3-5-1070-2027-02-05',
      '11031-3-3-860-2027-02-10',
      '11031-3-5-1070-2027-02-12',
    ]);
    expect(events[0]).toEqual({
      id: '11031-3-3-860-2027-02-03',
      title: 'Cálculo II',
      location: 'Sala 5.098/F (Pav. João Lira Filho)',
      notes: '',
      start: Date.parse('2027-02-03T14:20:00-03:00'),
      end: Date.parse('2027-02-03T16:00:00-03:00'),
    });
  });

  it('puts a class that ends at midnight on the right day', () => {
    const late = { ...wednesday, start: 1350, end: 1440 };
    expect(upcomingEvents([late], '2027-02-10')[0].end).toBe(
      Date.parse('2027-02-11T00:00:00-03:00'),
    );
  });
});

describe('calendarChanges', () => {
  const classes = (...items: AttendedClassesSchedule[]) => build(items).classes;
  const ids = (events: { id: string }[]) => events.map(event => event.id);
  const today = '2027-02-01';

  it('has nothing to do when nothing changed', () => {
    expect(
      calendarChanges(classes(meeting()), classes(meeting()), today),
    ).toEqual({ add: [], update: [], remove: [] });
  });

  it('only updates the classes ahead when the room changes', () => {
    const moved = meeting({}, { uerjLocation: 'Sala 6.019/B' });
    const changes = calendarChanges(classes(meeting()), classes(moved), today);
    expect(ids(changes.update)).toEqual([
      '11031-3-3-860-2027-02-03',
      '11031-3-3-860-2027-02-10',
    ]);
    expect(changes.update[0].location).toBe('Sala 6.019/B');
    expect(changes.add).toEqual([]);
    expect(changes.remove).toEqual([]);
  });

  it('moves a class to its new time, and leaves the past where it was', () => {
    const later = meeting({
      start_time_in_minutes: 970,
      end_time_in_minutes: 1070,
    });
    const changes = calendarChanges(classes(meeting()), classes(later), today);
    expect(ids(changes.remove)).toEqual([
      '11031-3-3-860-2027-02-03',
      '11031-3-3-860-2027-02-10',
    ]);
    expect(ids(changes.add)).toEqual([
      '11031-3-3-970-2027-02-03',
      '11031-3-3-970-2027-02-10',
    ]);
  });

  it('takes out the day that became a holiday', () => {
    const before: CalendarClass[] = classes(meeting());
    const after = build([meeting()], {
      term: {
        ...TERM,
        breaks: [...TERM.breaks, { from: '2027-02-10', until: '2027-02-10' }],
      },
    }).classes;
    expect(calendarChanges(before, after, today)).toEqual({
      add: [],
      update: [],
      remove: [expect.objectContaining({ id: '11031-3-3-860-2027-02-10' })],
    });
  });

  it('adds everything ahead the first time, and removes it for an empty schedule', () => {
    const all = classes(meeting());
    expect(ids(calendarChanges([], all, today).add)).toHaveLength(2);
    expect(ids(calendarChanges(all, [], today).remove)).toHaveLength(2);
  });
});
