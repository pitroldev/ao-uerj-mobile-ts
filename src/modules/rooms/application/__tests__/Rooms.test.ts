import {
  answers,
  lesson,
  memory,
  note,
  option,
  room,
  T5,
  THURSDAY,
  THURSDAY_KEY,
  TUESDAY,
  TUESDAY_KEY,
} from '@root/test-utils/rooms';
import { AppError } from '@root/shared/errors/AppError';
import { roomsOf, type RoomDay } from '../../domain/rooms';
import type { RoomsServerPort } from '../ports';
import { Rooms } from '../Rooms';
import { ROOMS_KEY } from '../roomsState';

const NOW = Date.UTC(2026, 11, 28, 15);
const OWNER = { scope: 'account-1', period: '2026.2' };
const TERM = { period: '2026.2', until: '2027-04-17' };
const SCHEDULE = [TUESDAY, THURSDAY];

/** O período mudou de semestre só em alguns testes. */
type Setup = {
  server?: Partial<RoomsServerPort> | null;
  saved?: Record<string, unknown>;
  days?: RoomDay[];
  term?: typeof TERM | null;
};

function setup({ server = {}, saved, days = [], term = TERM }: Setup = {}) {
  const store = new Map<string, unknown>();
  if (saved) store.set(OWNER.scope, { ...memory(), ...OWNER, ...saved });
  const state = {
    account: OWNER as typeof OWNER | null,
    now: NOW,
    term,
  };
  const list = jest.fn(server?.list ?? (async () => days));
  const answer = jest.fn(server?.answer ?? (async () => undefined));
  const rooms = new Rooms({
    server: server && { list, answer },
    store: {
      read: async <T>(scope: string) => (store.get(scope) as T) ?? null,
      write: async (scope, key, value) => {
        expect(key).toBe(ROOMS_KEY);
        store.set(scope, JSON.parse(JSON.stringify(value)));
      },
    },
    account: () => state.account,
    term: () => state.term,
    now: () => state.now,
    today: () => '2026-12-28',
  });
  const thursday = () => roomsOf(THURSDAY, rooms.getSnapshot().memory)!;
  return { rooms, store, state, list, answer, thursday };
}

const written = (key: string, text = '5098 F') => ({
  key,
  segments: [room(text)],
  official: '',
});

describe('noting the room', () => {
  it('counts at once and goes to the class', async () => {
    const { rooms, answer, thursday } = setup();
    await rooms.load();
    await expect(
      rooms.save([written(TUESDAY_KEY), written(THURSDAY_KEY)], true),
    ).resolves.toBe('sent');
    expect(answer).toHaveBeenCalledWith(TERM, [
      {
        subject: '1388',
        classNumber: 1,
        day: 2,
        start: 860,
        segments: [room('5098 F')],
      },
      expect.objectContaining({ day: 4 }),
    ]);
    expect(thursday()).toMatchObject({
      from: 'mine',
      note: { origin: 'wrote', shared: true },
    });
    expect(rooms.getSnapshot().memory.outbox).toEqual([]);
    expect(rooms.apply(OWNER.scope, SCHEDULE)[1].rooms).toEqual([
      room('5098 F'),
    ]);
    expect(rooms.apply('account-2', SCHEDULE)).toBe(SCHEDULE);
  });

  it('stays on the phone when the student wants', async () => {
    const { rooms, answer, thursday } = setup();
    await rooms.load();
    await expect(rooms.save([written(THURSDAY_KEY)], false)).resolves.toBe(
      'private',
    );
    expect(answer).not.toHaveBeenCalled();
    expect(thursday()).toMatchObject({ from: 'mine', note: { shared: false } });
  });

  it('keeps a room without a number to the student', async () => {
    const { rooms, answer } = setup();
    await rooms.load();
    await expect(
      rooms.save([written(THURSDAY_KEY, 'Sala do DA')], true),
    ).resolves.toBe('private');
    expect(answer).not.toHaveBeenCalled();
  });

  it('works without the student session, only on the phone', async () => {
    const { rooms, thursday } = setup({ server: null });
    await rooms.load();
    expect(rooms.getSnapshot().canShare).toBe(false);
    await expect(rooms.save([written(THURSDAY_KEY)], true)).resolves.toBe(
      'private',
    );
    expect(thursday().from).toBe('mine');
  });

  it('does not share while the app does not know the term', async () => {
    const { rooms, answer } = setup({ term: null });
    await rooms.load();
    expect(rooms.getSnapshot().canShare).toBe(false);
    await rooms.save([written(THURSDAY_KEY)], true);
    expect(answer).not.toHaveBeenCalled();
  });

  it('takes the room back from the class', async () => {
    const { rooms, answer, thursday } = setup({
      saved: {
        notes: { [THURSDAY_KEY]: note() },
        days: [answers([option([room('5098 F')], 0, true)])],
      },
    });
    await rooms.load();
    await expect(rooms.save([written(THURSDAY_KEY)], false)).resolves.toBe(
      'private',
    );
    expect(answer).toHaveBeenCalledWith(TERM, [
      expect.objectContaining({ segments: [] }),
    ]);
    // e a resposta não volta pela lista que estava guardada
    await rooms.accept(thursday());
    expect(thursday().from).toBe('nobody');
  });

  it('sends the part of the class that has a number', async () => {
    const { rooms, answer } = setup();
    await rooms.load();
    await rooms.save(
      [
        {
          key: THURSDAY_KEY,
          segments: [room('Auditório'), room('LEE 09', T5)],
          official: '',
        },
      ],
      true,
    );
    expect(answer.mock.calls[0][1][0].segments).toEqual([room('LEE 09', T5)]);
  });
});

describe('without internet', () => {
  it('keeps the note and sends it when the app opens again', async () => {
    const offline = jest.fn(async () => {
      throw new AppError('NETWORK');
    });
    const { rooms, answer, thursday } = setup({ server: { answer: offline } });
    await rooms.load();
    await expect(rooms.save([written(THURSDAY_KEY)], true)).resolves.toBe(
      'waiting',
    );
    expect(thursday().from).toBe('mine');
    expect(rooms.getSnapshot().memory.outbox).toEqual([THURSDAY_KEY]);

    answer.mockImplementation(async () => undefined);
    await rooms.refresh(SCHEDULE);
    expect(answer).toHaveBeenCalledTimes(2);
    expect(rooms.getSnapshot().memory.outbox).toEqual([]);
  });

  it('does not hold the sheet for a slow server', async () => {
    jest.useFakeTimers();
    let arrive = () => undefined as void;
    const { rooms } = setup({
      server: {
        answer: () =>
          new Promise<void>(resolve => {
            arrive = resolve;
          }),
      },
    });
    await rooms.load();
    const saving = rooms.save([written(THURSDAY_KEY)], true);
    await jest.advanceTimersByTimeAsync(4000);
    await expect(saving).resolves.toBe('waiting');
    arrive();
    await jest.advanceTimersByTimeAsync(0);
    expect(rooms.getSnapshot().memory.outbox).toEqual([]);
    jest.useRealTimers();
  });

  it('keeps the class list it already had', async () => {
    const days = [answers([option([room('5098 F')], 2)])];
    const { rooms, thursday } = setup({
      saved: { days, readAt: 1 },
      server: {
        list: async () => {
          throw new AppError('SERVICE_UNAVAILABLE');
        },
      },
    });
    await rooms.load();
    await rooms.refresh(SCHEDULE);
    expect(thursday()).toMatchObject({ from: 'class', others: 2 });
  });
});

describe('a room the server refuses', () => {
  it('stays with the student and does not hold the others', async () => {
    const { rooms, answer } = setup({
      server: {
        answer: async (_, sent) => {
          if (sent.some(({ segments }) => segments[0].rooms[0] === '999 X'))
            throw new AppError('INVALID_INPUT');
        },
      },
    });
    await rooms.load();
    await rooms.save(
      [written(TUESDAY_KEY), written(THURSDAY_KEY, '999 X')],
      true,
    );
    expect(answer).toHaveBeenCalledTimes(3);
    const { notes, outbox } = rooms.getSnapshot().memory;
    expect(outbox).toEqual([]);
    expect(notes[TUESDAY_KEY].shared).toBe(true);
    expect(notes[THURSDAY_KEY].shared).toBe(false);
  });
});

describe('the class’s rooms', () => {
  const days = [
    answers([option([room('5098 F')], 1)]),
    { ...answers([option([room('9001 A')], 7)]), subject: '9999' },
  ];

  it('are read for the whole term and only the student’s stay', async () => {
    const { rooms, list, store, thursday } = setup({ days });
    await rooms.load();
    await rooms.refresh(SCHEDULE);
    expect(list).toHaveBeenCalledWith('2026.2');
    expect(thursday()).toMatchObject({ from: 'class', others: 1 });
    expect(JSON.stringify([...store.values()])).not.toContain('9001 A');
  });

  it('are read again after half an hour, or when asked', async () => {
    const { rooms, list, state } = setup({ days });
    await rooms.load();
    await rooms.refresh(SCHEDULE);
    await rooms.refresh(SCHEDULE);
    expect(list).toHaveBeenCalledTimes(1);
    await rooms.refresh(SCHEDULE, { force: true });
    expect(list).toHaveBeenCalledTimes(2);
    state.now += 31 * 60 * 1000;
    await rooms.refresh(SCHEDULE);
    expect(list).toHaveBeenCalledTimes(3);
  });

  it('are not asked for when Aluno Online informs every room', async () => {
    const { rooms, list } = setup({ days });
    await rooms.load();
    await rooms.refresh([lesson({ location: 'Sala 6029 F' })]);
    expect(list).not.toHaveBeenCalled();
  });

  it('can be confirmed', async () => {
    const { rooms, answer, thursday } = setup({ days });
    await rooms.load();
    await rooms.refresh(SCHEDULE);
    await expect(
      rooms.agree(thursday(), { segments: thursday().segments }),
    ).resolves.toBe('sent');
    expect(answer).toHaveBeenCalledTimes(1);
    expect(thursday()).toMatchObject({
      from: 'mine',
      others: 1,
      note: { origin: 'confirmed' },
    });
  });

  it('are confirmed too when the student writes the same', async () => {
    const { rooms, thursday } = setup({ days });
    await rooms.load();
    await rooms.refresh(SCHEDULE);
    await rooms.save([written(THURSDAY_KEY, '5098-f')], true);
    expect(thursday().note?.origin).toBe('confirmed');
  });
});

describe('when another room arrives', () => {
  const rival = [answers([option([room('6029 F')], 3)])];
  const saved = { notes: { [THURSDAY_KEY]: note() }, days: rival };

  it('keeps the student’s and does not ask again', async () => {
    const { rooms, answer, thursday } = setup({ saved });
    await rooms.load();
    expect(thursday().news?.kind).toBe('class');
    await rooms.keep(thursday());
    expect(thursday()).toMatchObject({ from: 'mine', news: null });
    expect(answer).not.toHaveBeenCalled();
  });

  it('changes to the class’s', async () => {
    const { rooms, thursday } = setup({ saved, days: rival });
    await rooms.load();
    const { news } = thursday();
    if (news?.kind !== 'class') throw new Error('no news');
    await rooms.agree(thursday(), news.option, 'switched');
    expect(thursday()).toMatchObject({
      segments: [room('6029 F')],
      note: { origin: 'switched' },
      news: null,
    });
  });
});

describe('what stays on the phone', () => {
  it.each([
    ['from another term', { period: '2026.1' }],
    ['after the last day of classes', { until: '2026-12-20' }],
    ['that is not valid', { notes: { oi: 1 }, days: 'x', outbox: [2] }],
  ])('drops what is saved %s', async (_, extra) => {
    const { rooms, thursday } = setup({
      saved: { notes: { [THURSDAY_KEY]: note() }, ...extra },
    });
    await rooms.load();
    expect(thursday().from).toBe('nobody');
  });

  it('is not written back after the student leaves', async () => {
    let arrive = () => undefined as void;
    const { rooms, store, state } = setup({
      server: {
        answer: () =>
          new Promise<void>(resolve => {
            arrive = resolve;
          }),
      },
    });
    await rooms.load();
    const saving = rooms.save([written(THURSDAY_KEY)], true);
    await new Promise<void>(resolve => {
      setTimeout(resolve, 0);
    });
    state.account = null;
    store.clear();
    arrive();
    await saving;
    await rooms.load();
    expect(store.size).toBe(0);
    expect(rooms.getSnapshot()).toEqual({
      scope: null,
      memory: memory(),
      canShare: false,
    });
  });

  it('tells who shows the rooms only when they change', async () => {
    const { rooms } = setup();
    const listener = jest.fn();
    const stop = rooms.subscribe(listener);
    await rooms.load();
    await rooms.load();
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    await rooms.save([written(THURSDAY_KEY)], false);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
