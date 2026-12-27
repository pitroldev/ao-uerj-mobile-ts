import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import type {
  CalendarClass,
  ClassCalendarPlan,
} from '../../domain/classCalendar';
import { lesson, room, T5 } from '@root/test-utils/rooms';
import { calendarText, planFacts } from '../calendarText';

const meeting = (
  subject: Partial<AttendedClassesSchedule['class']> = {},
): AttendedClassesSchedule => ({
  dayAlias: 'Terça-feira',
  dayNumber: 2,
  subject_id: 'IME02-11031',
  periodAlias: 'T3',
  startTimeAlias: '14:20',
  endTimeAlias: '16:00',
  start_time_in_minutes: 860,
  end_time_in_minutes: 960,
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

describe('calendarText', () => {
  it('starts with the room, and has the group and the slots', () => {
    expect(calendarText(meeting())).toEqual({
      title: 'Cálculo II',
      location: 'Sala 5098 F · Pav. João Lyra Filho · 5º andar · Bloco F',
      notes: 'Turma 3 · T3–T4',
    });
  });

  it.each(['', 'Não informado'])(
    'leaves the place empty while the portal has no room (%j)',
    uerjLocation => {
      expect(calendarText(meeting({ uerjLocation })).location).toBe('');
    },
  );

  it('says when the class changes rooms', () => {
    const item = {
      ...lesson({ end: 1070 }),
      rooms: [room('5098 F'), room('LEE 09', T5)],
    };
    expect(calendarText(item).location).toBe(
      'Sala 5098 F, depois LEE 09 às 16:10 · Pav. João Lyra Filho · 5º andar · Bloco F',
    );
  });

  it('falls back to the code without a name, and skips an unknown group', () => {
    expect(calendarText(meeting({ name: '', class: '' }))).toMatchObject({
      title: 'IME02-11031',
      notes: 'T3–T4',
    });
  });
});

describe('planFacts', () => {
  const item = (overrides: Partial<CalendarClass> = {}): CalendarClass => ({
    id: 'a',
    start: 860,
    end: 960,
    title: 'Cálculo II',
    location: 'Sala 5098 F',
    notes: '',
    dates: ['2027-01-05', '2027-01-26'],
    ...overrides,
  });
  const plan = (
    classes: CalendarClass[],
    breaks: { from: string; until: string }[] | null = [],
  ): ClassCalendarPlan => ({
    classes,
    until: '2027-04-17',
    term: breaks && {
      period: '2026.2',
      from: '2026-11-18',
      until: '2027-04-17',
      breaks,
    },
  });
  const today = '2027-01-10';

  it('says how many subjects, until when and what it skips', () => {
    expect(
      planFacts(
        plan(
          [item(), item({ id: 'b' }), item({ id: 'c', title: 'Física II' })],
          [
            { from: '2026-12-23', until: '2027-01-18' },
            { from: '2027-02-09', until: '2027-02-09' },
          ],
        ),
        today,
      ),
    ).toEqual([
      '2 disciplinas, com sala',
      'Até 17/04, fim das aulas',
      'Pula feriados e recesso',
    ]);
  });

  it('does not promise a room, a recess or a holiday it does not have', () => {
    expect(planFacts(plan([item({ location: '' })]), today)).toEqual([
      '1 disciplina',
      'Até 17/04, fim das aulas',
    ]);
    expect(
      planFacts(
        plan(
          [item()],
          [
            // já passou
            { from: '2026-12-23', until: '2027-01-09' },
            { from: '2027-02-09', until: '2027-02-09' },
          ],
        ),
        today,
      ).at(-1),
    ).toBe('Pula os feriados');
  });

  it('says it goes week by week without the dates of the term', () => {
    expect(planFacts(plan([item()], null), today)).toEqual([
      '1 disciplina, com sala',
      'Próximas 4 semanas; as outras entram quando você abrir o app',
    ]);
  });

  it('is empty without classes ahead', () => {
    expect(planFacts(plan([]), today)).toEqual([]);
    expect(planFacts(plan([item()]), '2027-01-27')).toEqual([]);
  });
});
