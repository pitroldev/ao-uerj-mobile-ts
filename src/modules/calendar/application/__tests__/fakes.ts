import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import type { AcademicTerm } from '@root/modules/academics/domain/rules/term';
import type {
  CalendarChanges,
  CalendarEvent,
} from '../../domain/classCalendar';
import type {
  CalendarPermission,
  ClassCalendarDevicePort,
  GoogleCalendar,
} from '../ports';

/** Terças e quintas de fevereiro; o Carnaval é na terça, 09/02. */
export const TERM: AcademicTerm = {
  period: '2026.2',
  from: '2027-02-01',
  until: '2027-02-19',
  breaks: [{ from: '2027-02-09', until: '2027-02-09' }],
};

export const meeting = (
  dayNumber: number,
  room = 'Sala 5098 F',
): AttendedClassesSchedule => ({
  dayAlias: '',
  dayNumber,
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
    uerjLocation: room,
    status: 'ACTIVE',
  },
});

/** O calendário do celular, como os módulos nativos o mantêm. */
export function fakeDevice() {
  let events: Map<string, CalendarEvent> | null = null;
  const state = {
    permission: 'granted' as CalendarPermission,
    /** O que o aluno responde quando o sistema pergunta. */
    answer: 'granted' as CalendarPermission,
    failing: false,
    google: 'none' as GoogleCalendar,
  };
  const guard = () => {
    if (state.failing || state.permission !== 'granted')
      throw new Error('E_CLASS_CALENDAR');
  };
  const port: ClassCalendarDevicePort = {
    permission: jest.fn(async () => state.permission),
    requestPermission: jest.fn(async () => {
      state.permission = state.answer;
      return state.answer;
    }),
    create: jest.fn(async () => {
      guard();
      events = new Map();
    }),
    apply: jest.fn(async ({ add, update, remove }: CalendarChanges) => {
      guard();
      if (!events) return false;
      for (const { id } of remove) events.delete(id);
      for (const event of update)
        if (events.has(event.id)) events.set(event.id, event);
      for (const event of add) events.set(event.id, event);
      return true;
    }),
    remove: jest.fn(async () => {
      if (!events) return;
      guard();
      events = null;
    }),
    googleCalendar: jest.fn(async () => state.google),
    openGoogleCalendar: jest.fn(async () => !state.failing),
  };
  return {
    port,
    state,
    /** Os dias com aula no calendário; `null` sem o calendário. */
    days: () =>
      events &&
      [...events.values()].map(event =>
        new Date(event.start - 3 * 60 * 60 * 1000).toISOString().slice(0, 10),
      ),
    rooms: () => [
      ...new Set([...(events?.values() ?? [])].map(event => event.location)),
    ],
    /** O aluno apaga o calendário no celular. */
    dropCalendar: () => {
      events = null;
    },
  };
}
