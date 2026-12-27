import type { AppStatus } from '@root/modules/delivery/domain/appStatus';
import type { IdentityController } from '@root/modules/identity/application/IdentityController';
import type { IdentityState } from '@root/modules/identity/domain/types';
import type { RoomsServerPort } from '@root/modules/rooms/application/ports';
import {
  answers,
  option,
  room,
  THURSDAY,
  THURSDAY_KEY,
} from '@root/test-utils/rooms';
import { createRooms } from '../createRooms';

/** Terça, 24/11/2026, 10h. */
const NOW = new Date(2026, 10, 24, 10).getTime();
const TERMS = [
  { period: '2026.2', from: '2026-11-18', until: '2027-04-17', breaks: [] },
];
const NOTE = { key: THURSDAY_KEY, segments: [room('5098 F')], official: '' };

function setup({
  supported = true,
  period = '2026.2',
  status = {},
}: {
  supported?: boolean;
  period?: string;
  status?: Partial<AppStatus>;
} = {}) {
  let identity: Pick<IdentityState, 'status' | 'account'> = {
    status: 'signedIn',
    account: { scope: 'a', period } as IdentityState['account'],
  };
  let current = { terms: TERMS, disabledFeatures: [], ...status };
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const saved = new Map<string, unknown>();
  const server = {
    list: jest.fn(async () => [answers([option([room('LEE 09')], 2)])]),
    answer: jest.fn(async () => undefined),
  } satisfies RoomsServerPort;
  const rooms = createRooms({
    server,
    session: { supported },
    preferences: {
      read: async <T>(scope: string, key: string) =>
        (saved.get(`${scope}/${key}`) as T | undefined) ?? null,
      write: async (scope, key, value) => {
        saved.set(`${scope}/${key}`, value);
      },
    },
    identity: {
      getSnapshot: () => identity,
      subscribe,
    } as unknown as IdentityController,
    remoteStatus: {
      getSnapshot: () => ({ status: current }),
      subscribe,
    } as unknown as Parameters<typeof createRooms>[0]['remoteStatus'],
    now: () => NOW,
  });
  const change = async (next: {
    status?: Partial<AppStatus>;
    scope?: string | null;
  }) => {
    if (next.status) current = { ...current, ...next.status };
    if (next.scope !== undefined)
      identity = next.scope
        ? {
            status: 'signedIn',
            account: { scope: next.scope, period } as IdentityState['account'],
          }
        : { status: 'signedOut', account: null };
    listeners.forEach(listener => listener());
    await rooms.load();
  };
  return { rooms, server, change };
}

it('sends the room with the end of the term, when everything is erased', async () => {
  const { rooms, server } = setup();
  await rooms.load();
  expect(rooms.getSnapshot()).toMatchObject({ scope: 'a', canShare: true });
  await expect(rooms.save([NOTE], true)).resolves.toBe('sent');
  expect(server.answer).toHaveBeenCalledWith(
    { period: '2026.2', until: '2027-04-17' },
    [expect.objectContaining({ subject: '1388', day: 4 })],
  );
});

it('keeps the room on the phone where the app cannot sign in as a student', async () => {
  const { rooms, server } = setup({ supported: false });
  await rooms.load();
  expect(rooms.getSnapshot().canShare).toBe(false);
  await expect(rooms.save([NOTE], true)).resolves.toBe('private');
  await rooms.refresh([THURSDAY], { force: true });
  expect(server.answer).not.toHaveBeenCalled();
  expect(server.list).not.toHaveBeenCalled();
});

it('finds the term when the portal does not say it', async () => {
  const { rooms, change } = setup({ period: 'current' });
  await rooms.load();
  expect(rooms.getSnapshot().canShare).toBe(true);
  // sem o calendário do aviso remoto, não há como saber
  await change({ status: { terms: [] } });
  expect(rooms.getSnapshot().canShare).toBe(false);
});

it('stops the class part from afar, and keeps what the student wrote', async () => {
  const { rooms, server, change } = setup();
  await rooms.load();
  await rooms.refresh([THURSDAY]);
  expect(rooms.getSnapshot().memory.days).toHaveLength(1);
  await rooms.save([NOTE], false);

  await change({ status: { disabledFeatures: ['class-rooms'] } });
  expect(rooms.getSnapshot()).toMatchObject({
    canShare: false,
    memory: { days: [], notes: { [THURSDAY_KEY]: { origin: 'wrote' } } },
  });
  server.list.mockClear();
  await rooms.refresh([THURSDAY], { force: true });
  expect(server.list).not.toHaveBeenCalled();
});

it('shows only the rooms of the account that is signed in', async () => {
  const { rooms, change } = setup();
  await rooms.load();
  await rooms.save([NOTE], false);
  await change({ scope: 'b' });
  expect(rooms.getSnapshot()).toMatchObject({
    scope: 'b',
    memory: { notes: {} },
  });
  await change({ scope: null });
  expect(rooms.getSnapshot().scope).toBeNull();
});
