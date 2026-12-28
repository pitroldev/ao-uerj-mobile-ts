import { createStore } from '@root/modules/notifications/application/__tests__/fakes';
import type { PreferencesStore } from '@root/modules/identity/application/PreferencesStore';
import { readUntil } from '../../domain/threads';
import { MURAL_READS_KEY, MuralReadRecords } from '../MuralReadRecords';

const NOW = Date.UTC(2026, 9, 16, 15);
const START = new Date(NOW).toISOString();
const thread = {
  subjectId: 'IME02-10892',
  classNumber: '2',
  period: '2026.2',
};
const other = { ...thread, subjectId: 'IME02-10871', classNumber: '1' };

function setup(saved?: unknown) {
  const store = createStore(
    saved === undefined ? {} : { [`a/${MURAL_READS_KEY}`]: saved },
  );
  let now = NOW;
  const reads = new MuralReadRecords(
    store as unknown as PreferencesStore,
    () => now,
  );
  return {
    store,
    reads,
    later: () => {
      now += 60_000;
    },
  };
}

it('starts from now: what was already in the mural is not new', async () => {
  const { reads, later } = setup();
  expect(await reads.load('a')).toEqual({ since: START, read: {} });
  later();
  // o começo não anda a cada leitura
  expect(await reads.load('a')).toEqual({ since: START, read: {} });
  expect(readUntil(await reads.load('a'), thread)).toBe(START);
});

it('keeps how far each thread was read, and never goes back', async () => {
  const { reads } = setup();
  await reads.load('a');
  await reads.mark('a', thread, '2026-10-17T10:00:00.000Z');
  await reads.mark('a', thread, '2026-10-16T10:00:00.000Z');
  // uma conversa vista antes do começo também fica marcada
  const saved = await reads.mark('a', other, '2026-10-10T10:00:00.000Z');
  expect(readUntil(saved, thread)).toBe('2026-10-17T10:00:00.000Z');
  expect(readUntil(saved, other)).toBe('2026-10-10T10:00:00.000Z');
  expect(await reads.load('a')).toEqual(saved);
  expect((await reads.load('b')).read).toEqual({});
});

it('forgets the threads of the past period', async () => {
  const { reads } = setup();
  await reads.mark('a', thread, '2026-12-01T10:00:00.000Z');
  const next = { ...thread, period: '2027.1' };
  const saved = await reads.mark('a', next, '2027-03-20T10:00:00.000Z');
  expect(Object.keys(saved.read)).toEqual(['2027.1/IME02-10892/2']);
});

it.each([['texto'], [{ version: 1 }], [{ since: 'ontem', read: {} }]])(
  'starts again from what it cannot read: %j',
  async saved => {
    expect(await setup(saved).reads.load('a')).toEqual({
      since: START,
      read: {},
    });
  },
);

it('drops a date it cannot read, and survives a broken storage', async () => {
  const { reads, store } = setup({
    version: 1,
    since: START,
    read: { a: 'ontem', b: '2026-10-17T10:00:00.000Z' },
  });
  expect((await reads.load('a')).read).toEqual({
    b: '2026-10-17T10:00:00.000Z',
  });
  store.read.mockRejectedValue(new Error('disk'));
  expect(await reads.load('a')).toEqual({ since: START, read: {} });
});
