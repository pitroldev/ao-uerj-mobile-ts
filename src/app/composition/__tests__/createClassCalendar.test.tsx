import { AppState, type AppStateStatus } from 'react-native';

import { academicKeys } from '@root/modules/academics/presentation/queryKeys';
import {
  fakeDevice,
  meeting,
  TERM,
} from '@root/modules/calendar/application/__tests__/fakes';
import type { RemoteStatusSnapshot } from '@root/modules/delivery/application/RemoteStatus';
import type { IdentityState } from '@root/modules/identity/domain/types';
import { createTestQueryClient } from '@root/test-utils/render';
import { roomsFixture } from '@root/test-utils/rooms';
import { createClassCalendar } from '../createClassCalendar';

const ACCOUNT = {
  scope: 'account-1',
  period: '2026.2',
  matricula: '209912345678',
  name: 'Marina',
};
const SCHEDULE = academicKeys.resource(
  ACCOUNT.scope,
  ACCOUNT.period,
  'schedule',
);

const settle = () =>
  new Promise<void>(resolve => setTimeout(() => resolve(), 0));

beforeEach(() => {
  jest
    .spyOn(Date, 'now')
    .mockReturnValue(Date.parse('2027-02-03T09:00:00-03:00'));
});

afterEach(() => {
  jest.restoreAllMocks();
});

function setup() {
  let identity: IdentityState = {
    status: 'restoring',
    account: null,
    error: null,
  };
  let remote = {
    status: {
      schemaVersion: 1,
      minSupportedVersion: '1.0.0',
      notices: [],
      disabledFeatures: [],
      terms: [TERM],
    },
  } as unknown as RemoteStatusSnapshot;
  const onIdentity = new Set<() => void>();
  const onRemote = new Set<() => void>();
  const follow = (listeners: Set<() => void>) => (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  const saved = new Map<string, unknown>();
  let appState: ((state: AppStateStatus) => void) | undefined;
  jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation(
      (_type: string, listener: (state: AppStateStatus) => void) => {
        appState = listener;
        return { remove: jest.fn() };
      },
    );
  const queryClient = createTestQueryClient();
  const device = fakeDevice();
  const load = jest.fn(async () => undefined);
  const rooms = roomsFixture();
  const calendar = createClassCalendar({
    queryClient,
    rooms,
    identity: { getSnapshot: () => identity, subscribe: follow(onIdentity) },
    preferences: {
      read: async <T,>(scope: string, key: string) =>
        (saved.get(`${scope}/${key}`) as T | undefined) ?? null,
      write: async (scope, key, value) => {
        saved.set(`${scope}/${key}`, value);
      },
      update: jest.fn(),
      remove: async (scope, key) => {
        saved.delete(`${scope}/${key}`);
      },
    },
    remoteStatus: {
      load,
      getSnapshot: () => remote,
      subscribe: follow(onRemote),
    },
    device: device.port,
  });
  return {
    calendar,
    device,
    load,
    rooms,
    saved,
    readSchedule: async (...schedule: ReturnType<typeof meeting>[]) => {
      queryClient.setQueryData(SCHEDULE, schedule);
      await settle();
    },
    signIn: async () => {
      identity = { status: 'signedIn', account: ACCOUNT, error: null };
      onIdentity.forEach(listener => listener());
      await settle();
    },
    signOut: async () => {
      saved.clear();
      identity = { status: 'signedOut', account: null, error: null };
      onIdentity.forEach(listener => listener());
      await settle();
    },
    turnOff: async () => {
      remote = {
        ...remote,
        status: { ...remote.status!, disabledFeatures: ['class-calendar'] },
      };
      onRemote.forEach(listener => listener());
      await settle();
    },
    comeBack: async () => {
      appState?.('background');
      appState?.('active');
      await settle();
    },
  };
}

it('follows the schedule the app reads, with the dates of the term, until sign out', async () => {
  const { calendar, device, load, readSchedule, signIn, signOut } = setup();
  await signIn();
  expect(calendar.getSnapshot()).toMatchObject({ available: true, plan: null });
  // as datas guardadas no aparelho vêm antes do plano
  expect(load).toHaveBeenCalled();
  await readSchedule(meeting(2), meeting(4));
  expect(calendar.getSnapshot().plan).toMatchObject({
    until: TERM.until,
    term: TERM,
  });

  await expect(calendar.add()).resolves.toBe('added');
  expect(device.days()).toHaveLength(4);
  await readSchedule(meeting(4));
  expect(device.days()).toEqual(['2027-02-04', '2027-02-11', '2027-02-18']);

  await signOut();
  expect(device.days()).toBeNull();
});

it('hides itself when turned off remotely', async () => {
  const { calendar, readSchedule, signIn, turnOff } = setup();
  await signIn();
  await readSchedule(meeting(2));
  await turnOff();
  expect(calendar.getSnapshot()).toMatchObject({
    available: false,
    enabled: false,
  });
});

it('checks the permission again when the app comes back, only if it was refused', async () => {
  const { calendar, device, readSchedule, signIn, comeBack } = setup();
  await signIn();
  await readSchedule(meeting(2));
  await comeBack();
  expect(device.port.permission).not.toHaveBeenCalled();

  device.state.answer = 'blocked';
  await expect(calendar.add()).resolves.toBe('blocked');
  // o aluno liberou nas configurações
  device.state.permission = 'granted';
  await comeBack();
  expect(calendar.getSnapshot().blocked).toBe(false);
});

it('stays quiet where the native module does not exist', async () => {
  const subscribe = jest.fn(() => () => undefined);
  const calendar = createClassCalendar({
    queryClient: createTestQueryClient(),
    identity: {
      getSnapshot: () => ({
        status: 'signedIn',
        account: ACCOUNT,
        error: null,
      }),
      subscribe,
    },
    preferences: {
      read: jest.fn(),
      write: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
    },
    remoteStatus: { load: jest.fn(), getSnapshot: jest.fn(), subscribe },
    rooms: { apply: jest.fn(), subscribe },
    device: null,
  });
  expect(subscribe).not.toHaveBeenCalled();
  expect(calendar.getSnapshot()).toMatchObject({
    available: false,
    enabled: false,
  });
});
