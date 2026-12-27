import type {
  CampusNotice,
  NoticeCampus,
  NoticeList,
} from '../../domain/campusNow';
import type { RoomClass } from '../../domain/nearby';
import type { CampusNotification } from '../ports';
import { CAMPUS_STATE_KEY, dayKey, type CampusState } from '../campusState';
import { CampusWatch, MAX_ASKS_PER_DAY } from '../CampusWatch';

/** Segunda, 23/11/2026, às 14:00: a aula das 14:20 é no 6º andar do B. */
const NOW = new Date(2026, 10, 23, 14, 0).getTime();
const CLASSES: RoomClass[] = [
  { weekday: 1, start: 860, end: 960, room: '6019', block: 'B', floor: '6' },
];

function notice(partial: Partial<CampusNotice> = {}): CampusNotice {
  return {
    id: 'lift',
    campus: 'maracana',
    kind: 'elevators',
    status: 'long_queue',
    place: { type: 'elevators' },
    createdAt: NOW - 20 * 60_000,
    expiresAt: NOW + 40 * 60_000,
    state: 'active',
    confirmations: 7,
    ends: 0,
    confirmed: true,
    level: null,
    mine: false,
    answer: null,
    thanked: false,
    flagged: false,
    views: null,
    thanks: null,
    ...partial,
  };
}

function setup({
  state,
  list = { notices: [notice()], helpersToday: 10, you: standing(2) },
  scope = 'conta',
  allowed = true,
  disabled = false,
  now = NOW,
  ownAlerts,
}: {
  state?: Partial<CampusState>;
  /** A mesma nos dois campi, ou uma de cada. */
  list?: NoticeList | Error | Record<NoticeCampus, NoticeList>;
  scope?: string | null;
  allowed?: boolean;
  disabled?: boolean;
  now?: number;
  /** `false` como no iPhone: o servidor avisa do aviso do aluno e do nível. */
  ownAlerts?: boolean;
} = {}) {
  const saved = new Map<string, unknown>();
  if (state)
    saved.set(`conta/${CAMPUS_STATE_KEY}`, {
      day: dayKey(now),
      visited: true,
      classes: CLASSES,
      skipped: [],
      asked: [],
      own: [],
      level: 2,
      ...state,
    });
  const device = {
    notify: jest.fn(async () => undefined),
    setCampusWatch: jest.fn(async () => undefined),
  };
  const listFn = jest.fn(async (campus: NoticeCampus) => {
    if (list instanceof Error) throw list;
    return 'maracana' in list ? list[campus] : list;
  });
  const watch = new CampusWatch({
    device,
    ownAlerts,
    store: {
      read: async <T>(owner: string, key: string) =>
        (saved.get(`${owner}/${key}`) as T) ?? null,
      write: async <T>(owner: string, key: string, value: T) => {
        saved.set(`${owner}/${key}`, value);
      },
    },
    savedScope: async () => scope,
    allowed: async () => allowed,
    disabled: () => disabled,
    list: listFn,
    // os textos de verdade têm teste próprio (campusNowText): aqui, o que entra em cada um
    messages: {
      ask: (item, near) =>
        message(`ask-${item.id}`, `${near.reason}:${near.spot.room}`),
      confirmed: item => message(`confirmed-${item.id}`, item.id),
      thanks: (item, thanks, views) =>
        message(`thanks-${item.id}`, `${thanks}/${views}`),
      level: level => message(`level-${level}`, String(level)),
    },
    now: () => now,
  });
  const read = () => saved.get(`conta/${CAMPUS_STATE_KEY}`) as CampusState;
  return { watch, device, listFn, read };
}

function message(id: string, title: string): CampusNotification {
  return {
    id,
    channel: 'campus',
    title,
    body: '',
    publicTitle: '',
    publicBody: '',
    target: 'campus',
  };
}

function standing(level: number) {
  return { points: level * 100, level, levelAt: 0, nextLevelAt: null };
}

it('stops the task without the account, the choice, the remote switch or the first visit', async () => {
  for (const options of [
    { scope: null, state: {} },
    { allowed: false, state: {} },
    { disabled: true, state: {} },
    { state: { visited: false } },
  ]) {
    const { watch, device, listFn } = setup(options);
    await expect(watch.checkInBackground()).resolves.toBe('stopped');
    expect(device.setCampusWatch).toHaveBeenCalledWith(false);
    expect(listFn).not.toHaveBeenCalled();
  }
});

it('does not even ask the server without a class nearby or an open notice of the student', async () => {
  const { watch, listFn, device } = setup({
    state: {},
    now: new Date(2026, 10, 23, 12, 0).getTime(),
  });
  await expect(watch.checkInBackground()).resolves.toBe('idle');
  expect(listFn).not.toHaveBeenCalled();
  expect(device.notify).not.toHaveBeenCalled();
});

it('asks "still there?" about a confirmed notice on the way to the class, once', async () => {
  const { watch, device, read } = setup({ state: {} });
  await expect(watch.checkInBackground()).resolves.toBe('done');
  expect(device.notify).toHaveBeenCalledTimes(1);
  expect(device.notify).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'ask-lift', title: 'elevators:6019' }),
  );
  expect(read().asked).toEqual(['lift']);
  // a próxima rodada não pergunta de novo
  await watch.checkInBackground();
  expect(device.notify).toHaveBeenCalledTimes(1);
});

it('never asks about a new, answered or skipped notice, and stops after three a day', async () => {
  const unconfirmed = setup({
    state: {},
    list: {
      notices: [notice({ confirmed: false, confirmations: 0 })],
      helpersToday: 1,
      you: standing(2),
    },
  });
  await unconfirmed.watch.checkInBackground();
  expect(unconfirmed.device.notify).not.toHaveBeenCalled();

  const skipped = setup({ state: { skipped: ['lift'] } });
  await skipped.watch.checkInBackground();
  expect(skipped.device.notify).not.toHaveBeenCalled();

  const full = setup({
    state: {
      asked: Array.from({ length: MAX_ASKS_PER_DAY }, (_, i) => `x${i}`),
    },
  });
  await full.watch.checkInBackground();
  expect(full.device.notify).not.toHaveBeenCalled();
});

it('tells the student their notice was confirmed, once, and thanks when it ends', async () => {
  const own = {
    id: 'meu',
    campus: 'maracana' as const,
    kind: 'ru' as const,
    status: 'short_queue' as const,
    createdAt: NOW - 30 * 60_000,
    thanks: 0,
    views: 0,
    confirmedTold: false,
    done: false,
  };
  const live = notice({
    id: 'meu',
    kind: 'ru',
    status: 'short_queue',
    place: { type: 'ru' },
    mine: true,
    confirmations: 1,
    views: 37,
    thanks: 12,
  });
  // fora do horário das aulas: só os avisos do próprio aluno
  const at = new Date(2026, 10, 23, 12, 30).getTime();
  const first = setup({
    state: { own: [own] },
    now: at,
    list: { notices: [live], helpersToday: 3, you: standing(2) },
  });
  await first.watch.checkInBackground();
  expect(first.device.notify).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'confirmed-meu' }),
  );
  const after = first.read().own[0];
  expect(after).toMatchObject({ confirmedTold: true, thanks: 12, views: 37 });

  const ended = setup({
    state: { own: [after] },
    now: at,
    list: { notices: [], helpersToday: 3, you: standing(2) },
  });
  await ended.watch.checkInBackground();
  expect(ended.device.notify).toHaveBeenCalledTimes(1);
  expect(ended.device.notify).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'thanks-meu', title: '12/37' }),
  );
  expect(ended.read().own[0].done).toBe(true);
});

it('tells about a new level once, but not on the first reading', async () => {
  const up = setup({
    state: { level: 2 },
    list: { notices: [], helpersToday: 1, you: standing(3) },
  });
  await up.watch.checkInBackground();
  expect(up.device.notify).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'level-3' }),
  );
  expect(up.read().level).toBe(3);

  const unknown = setup({
    state: { level: null },
    list: { notices: [], helpersToday: 1, you: standing(3) },
  });
  await unknown.watch.checkInBackground();
  expect(unknown.device.notify).not.toHaveBeenCalled();
});

it('waits for the next round when the list fails', async () => {
  const { watch, device } = setup({ state: {}, list: new Error('offline') });
  await expect(watch.checkInBackground()).resolves.toBe('waiting');
  expect(device.notify).not.toHaveBeenCalled();
  expect(device.setCampusWatch).not.toHaveBeenCalled();
});

it('on the iPhone, only asks "still there?": the server tells about the own notice and the level', async () => {
  const own = {
    id: 'meu',
    campus: 'maracana' as const,
    kind: 'ru' as const,
    status: 'short_queue' as const,
    createdAt: NOW - 30 * 60_000,
    thanks: 3,
    views: 10,
    confirmedTold: false,
    done: false,
  };
  const mine = notice({
    id: 'meu',
    kind: 'ru',
    status: 'short_queue',
    place: { type: 'ru' },
    mine: true,
    confirmations: 1,
  });
  // perto da aula, com o aviso do aluno confirmado e um nível novo
  const { watch, device, read, listFn } = setup({
    state: { own: [own] },
    list: { notices: [notice(), mine], helpersToday: 3, you: standing(3) },
    ownAlerts: false,
  });
  await expect(watch.checkInBackground()).resolves.toBe('done');
  expect(device.notify).toHaveBeenCalledTimes(1);
  expect(device.notify).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'ask-lift' }),
  );
  expect(read().asked).toEqual(['lift']);
  // o aviso do aluno fica como estava: quem conta é o servidor
  expect(read().own[0]).toEqual(own);

  // longe das aulas, o aviso do aluno em aberto não faz buscar a lista
  const away = setup({
    state: { own: [own] },
    now: new Date(2026, 10, 23, 12, 30).getTime(),
    ownAlerts: false,
  });
  await expect(away.watch.checkInBackground()).resolves.toBe('idle');
  expect(away.listFn).not.toHaveBeenCalled();
  expect(listFn).toHaveBeenCalledTimes(1);
});

it('checks a requested update away from class only until its deadline and delivers it once', async () => {
  const expiresAt = NOW + 9 * 60_000;
  const list: NoticeList = {
    notices: [],
    helpersToday: 2,
    you: standing(2),
    live: {
      requesters: 0,
      watches: [
        {
          id: 'abc',
          source: 'ru',
          reason: 'request',
          label: 'Bandejão',
          startedAt: NOW - 6 * 60_000,
          expiresAt,
          answeredAt: NOW - 1000,
          message: 'Fila pequena no bandejão.',
          noticeId: 'meal',
        },
      ],
    },
  };
  const { watch, device, read, listFn } = setup({
    list,
    state: { classes: [], trackingUntil: expiresAt },
  });
  await Promise.all([watch.checkInBackground(true), watch.checkInBackground()]);
  expect(listFn).toHaveBeenCalledTimes(1);
  expect(device.notify).toHaveBeenCalledWith(
    expect.objectContaining({
      id: 'campus-once-abc',
      body: 'Fila pequena no bandejão.',
    }),
  );
  expect(read().delivered).toEqual(['abc']);
  expect(read().trackingUntil).toBe(0);
  await expect(watch.checkInBackground(true)).resolves.toBe('idle');
  expect(device.notify).toHaveBeenCalledTimes(1);
  for (const other of [
    setup({ list, state: { trackingUntil: expiresAt }, now: expiresAt }),
    setup({ list, state: { trackingUntil: expiresAt }, ownAlerts: false }),
  ]) {
    await other.watch.checkInBackground(true);
    expect(other.device.notify).not.toHaveBeenCalled();
  }
});

it('asks for the list of São Gonçalo only while the student has a notice open there', async () => {
  const own = {
    id: 'ffp',
    campus: 'sao-goncalo' as const,
    kind: 'internet' as const,
    status: 'wifi_down' as const,
    createdAt: NOW - 30 * 60_000,
    thanks: 0,
    views: 0,
    confirmedTold: false,
    done: false,
  };
  const empty = { notices: [], helpersToday: 3, you: standing(2) };
  const list = {
    maracana: { ...empty, notices: [notice()] },
    'sao-goncalo': {
      ...empty,
      notices: [
        notice({
          id: 'ffp',
          campus: 'sao-goncalo',
          kind: 'internet',
          status: 'wifi_down',
          place: { type: 'block', block: 'A' },
          mine: true,
          confirmations: 1,
        }),
      ],
    },
  };
  // longe das aulas: só a de lá
  const away = setup({ state: { classes: [], own: [own] }, list });
  await expect(away.watch.checkInBackground()).resolves.toBe('done');
  expect(away.listFn.mock.calls.map(([campus]) => campus)).toEqual([
    'sao-goncalo',
  ]);
  expect(away.device.notify).toHaveBeenCalledTimes(1);
  expect(away.device.notify).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'confirmed-ffp' }),
  );
  // com aula no Maracanã também: as duas, e nenhuma apaga a outra
  const both = setup({ state: { own: [own] }, list });
  await both.watch.checkInBackground();
  expect(both.listFn.mock.calls.map(([campus]) => campus).sort()).toEqual([
    'maracana',
    'sao-goncalo',
  ]);
  expect(both.read().own[0]).toMatchObject({
    confirmedTold: true,
    done: false,
  });
  expect(both.read().asked).toEqual(['lift']);
  // com o de lá encerrado, só a do Maracanã
  const done = setup({ state: { own: [{ ...own, done: true }] }, list });
  await done.watch.checkInBackground();
  expect(done.listFn.mock.calls.map(([campus]) => campus)).toEqual([
    'maracana',
  ]);
});
