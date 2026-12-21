import { Departures } from '@root/modules/companion/application/Departures';
import type {
  Departure,
  DepartureAction,
  DepartureEvent,
  DepartureStatus,
} from '@root/modules/companion/domain/departure';
import type { Membership } from '@root/modules/companion/domain/companion';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';

export const at = (h: number, m: number) =>
  new Date(2026, 10, 23, h, m).getTime();
export const lastClass: AttendedClassesSchedule = {
  class: {
    id: 'cin',
    name: 'Cinema Brasileiro',
    class: '1',
    avaLocation: '',
    uerjLocation: 'Sala 9027 D',
    status: 'ACTIVE',
  },
  dayAlias: 'Seg',
  dayNumber: 1,
  subject_id: 'cin',
  periodAlias: 'N5',
  startTimeAlias: '20:30',
  endTimeAlias: '22:10',
  start_time_in_minutes: 1230,
  end_time_in_minutes: 1330,
};

export function waiting(fields: Partial<Departure> = {}): Departure {
  return {
    request: 'request-001',
    route: 'station',
    phase: 'waiting',
    at: at(22, 20),
    members: [],
    signal: null,
    name: 'Bia',
    reply: null,
    notifying: false,
    ...fields,
  };
}

export function formed(fields: Partial<Departure> = {}): Departure {
  return waiting({
    phase: 'formed',
    signal: 'Lua cheia',
    members: [
      { name: 'Bia', ref: 'request-001', you: true, phrase: null },
      { name: 'Caio', ref: 'request-002', you: false, phrase: 'on_my_way' },
    ],
    ...fields,
  });
}

export function departureFixture(now: () => number = () => at(21, 45)) {
  const account = { scope: 'account-1', name: 'BIA SILVA' };
  const values = new Map<string, unknown>();
  const preferences = {
    async read<T>(_scope: string, key: string) {
      return (values.get(key) as T | undefined) ?? null;
    },
    async write<T>(_scope: string, key: string, value: T) {
      values.set(key, value);
    },
  };
  let active: Departure | null = null;
  const view = (): DepartureStatus => ({
    departure: active,
    pushAvailable: true,
  });
  const server = {
    status: jest.fn(async () => view()),
    act: jest.fn(async (action: DepartureAction) => {
      if (action.action === 'accept')
        active = waiting({
          name: action.name,
          at: action.at,
          route: action.route,
        });
      else if (action.action === 'notify' && active)
        active = { ...active, notifying: !!action.token };
      else if (action.action === 'say' && active)
        active = {
          ...active,
          members: active.members.map(m =>
            m.you ? { ...m, phrase: action.phrase } : m,
          ),
        };
      else if (action.action === 'answer' && active)
        active = {
          ...active,
          reply: action.reply,
          phase: active.phase === 'feedback' ? 'done' : active.phase,
        };
      else active = null;
      return view();
    }),
    record: jest.fn(async (_event: DepartureEvent) => undefined),
  };
  const departures = new Departures({
    server,
    preferences,
    account: () => account,
    now,
  });
  const memberships: Membership[] = [];
  const services = {
    identity: { getSnapshot: () => ({ account }) },
    preferences,
    departures,
    notifications: { companionWatch: null },
    companion: {
      supported: true,
      getSnapshot: () => memberships,
      subscribe: () => () => undefined,
      load: async () => undefined,
      list: jest.fn(),
    },
  };
  return {
    values,
    account,
    services,
    server,
    memberships,
    set: (value: Departure | null) => {
      active = value;
    },
  };
}
