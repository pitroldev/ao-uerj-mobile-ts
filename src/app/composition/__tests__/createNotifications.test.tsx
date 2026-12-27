import { AppState } from 'react-native';
import { act } from '@testing-library/react-native';

import { departureFixture, waiting } from '@root/test-utils/departures';
import { createTestQueryClient } from '@root/test-utils/render';
import { room, roomsFixture, T5 } from '@root/test-utils/rooms';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { academicKeys } from '@root/modules/academics/presentation/queryKeys';
import type { RemoteStatus } from '@root/modules/delivery/application/RemoteStatus';
import { toIsoDate } from '@root/modules/attendance/domain/attendance';
import { EvaluationRecords } from '@root/modules/evaluations/application/EvaluationRecords';
import type { Evaluation } from '@root/modules/evaluations/domain/evaluations';
import { evaluationsQueryKey } from '@root/modules/evaluations/presentation/queryKeys';
import type { IdentityController } from '@root/modules/identity/application/IdentityController';
import type { IdentityState } from '@root/modules/identity/domain/types';
import {
  createDevice,
  createStore,
  settle,
} from '@root/modules/notifications/application/__tests__/fakes';
import {
  createSeatServer,
  openSeat,
  seatAlert,
} from '@root/modules/seat-alerts/application/__tests__/fakes';
import { SEAT_ALERTS_KEY } from '@root/modules/seat-alerts/application/seatState';
import { createNotifications } from '../createNotifications';

const ACCOUNT = {
  scope: 'account-1',
  period: '2026.2',
  matricula: '209912345678',
  name: 'Marina',
};
/** Sexta, 16/10/2026, 14h. */
const AFTERNOON = new Date(2026, 9, 16, 14, 0).getTime();

const meeting: AttendedClassesSchedule = {
  class: {
    id: 'IME02-00001',
    name: 'Cálculo II',
    class: '3',
    avaLocation: '',
    uerjLocation: 'Sala 6019 B',
    status: 'ACTIVE',
  },
  dayAlias: 'Terça-feira',
  dayNumber: 2,
  subject_id: 'IME02-00001',
  periodAlias: 'T3',
  startTimeAlias: '14:20',
  endTimeAlias: '16:00',
  start_time_in_minutes: 860,
  end_time_in_minutes: 960,
};

function setup(
  preferences: Record<string, unknown>,
  disabled: string[] = [],
  device = createDevice(),
  /** A Companhia agora e o Agora no campus, quando o teste precisa deles. */
  extra: Partial<
    Pick<
      Parameters<typeof createNotifications>[0],
      | 'companion'
      | 'departures'
      | 'campusNow'
      | 'companionWatchServer'
      | 'campusPushServer'
      | 'savedScope'
      | 'seatAlertsServer'
    >
  > = {},
) {
  let state: IdentityState = {
    status: 'restoring',
    account: null,
    error: null,
  };
  const listeners = new Set<() => void>();
  const identity = {
    getSnapshot: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  } as unknown as IdentityController;
  const signIn = () => {
    state = { status: 'signedIn', account: ACCOUNT, error: null };
    listeners.forEach(listener => listener());
  };
  const queryClient = createTestQueryClient();
  const store = createStore({
    [`${ACCOUNT.scope}/notifications`]: preferences,
  });
  const remoteStatus = {
    getSnapshot: () => ({
      status: {
        schemaVersion: 1,
        minSupportedVersion: '1.0.0',
        notices: [],
        disabledFeatures: disabled,
      },
      dismissed: new Set<string>(),
    }),
    subscribe: () => () => undefined,
  } as unknown as Pick<RemoteStatus, 'getSnapshot' | 'subscribe'>;
  const records = {
    getGrades: jest.fn(async () => [
      {
        id: 'IME02-00001',
        name: 'Cálculo II',
        class: '3',
        grades: { p1: 7, p2: 8.5, pf: null, result: null },
      },
    ]),
    getHistory: jest.fn(),
    getComplementaryActivities: jest.fn(),
    getCurriculum: jest.fn(),
    getSchedule: jest.fn(async () => [meeting]),
    getPartialRid: jest.fn(),
    getEnrollmentResult: jest.fn(),
    getSubjectDetails: jest.fn(),
    getUniversalSubjects: jest.fn(),
    getSynthesis: jest.fn(),
  };
  const flushCache = jest.fn(async () => undefined);
  const preferenceStore = { ...store, remove: jest.fn() };
  const evaluations = new EvaluationRecords(preferenceStore);
  const rooms = roomsFixture();
  const notifications = createNotifications({
    queryClient,
    identity,
    preferences: preferenceStore,
    records,
    evaluations,
    documents: { list: jest.fn(async () => []) },
    remoteStatus,
    rooms,
    flushCache,
    savedScope: async () => identity.getSnapshot().account?.scope ?? null,
    probePortal: async () => true,
    device,
    ...extra,
  });
  const key = (resource: string) =>
    academicKeys.resource(ACCOUNT.scope, ACCOUNT.period, resource);
  return {
    notifications,
    queryClient,
    device,
    signIn,
    key,
    records,
    flushCache,
    evaluations,
    store,
    rooms,
  };
}

it('plans the reminders from the schedule the app loads', async () => {
  const { queryClient, device, signIn, key } = setup({ classReminders: true });
  signIn();
  await act(settle);
  // sem a grade salva, o que já está no aparelho fica como está
  expect(device.setClassReminders).not.toHaveBeenCalled();

  await act(() => {
    queryClient.setQueryData(key('schedule'), [meeting]);
  });
  await act(settle);
  expect(device.state.plan?.reminders).toEqual([
    expect.objectContaining({
      weekday: 2,
      minutes: 845,
      title: 'Cálculo II às 14:20',
      body: 'Sala 6019 B',
    }),
  ]);
});

it('reminds of the room the student noted, and where the class goes next', async () => {
  const { queryClient, device, signIn, key, rooms } = setup({
    classReminders: true,
  });
  signIn();
  await act(() => {
    queryClient.setQueryData(key('schedule'), [
      { ...meeting, class: { ...meeting.class, uerjLocation: '' } },
    ]);
  });
  await act(settle);
  const body = () => device.state.plan?.reminders[0].body;
  expect(body()).toBe('Sala não informada');
  await act(async () => {
    await rooms.save(
      [
        {
          key: '1:3:2:860',
          segments: [room('5098 F'), room('LEE 09', T5)],
          official: '',
        },
      ],
      false,
    );
    await settle();
  });
  expect(body()).toBe(
    'Sala 5098 F, depois LEE 09 às 16:10 · Pav. João Lyra Filho · 5º andar · Bloco F',
  );
});

/** Uma terça (o dia da aula de `meeting`) daqui a duas semanas ou mais. */
function tuesdayAhead(): string {
  const day = new Date();
  day.setDate(day.getDate() + 14 + ((2 - day.getDay() + 7) % 7));
  return toIsoDate(day);
}

const exam = (patch: Partial<Evaluation> = {}): Evaluation => ({
  id: 'e1',
  subjectId: '1',
  subjectName: 'Cálculo II',
  type: 'P1',
  date: tuesdayAhead(),
  time: 860,
  note: 'Integrais duplas.',
  reminders: ['eve'],
  earlyTime: 1200,
  dayTime: 420,
  done: false,
  ...patch,
});

it('plans the evaluation reminders with the room of the class that day', async () => {
  const { queryClient, device, signIn, key, evaluations } = setup({});
  await evaluations.save(ACCOUNT.scope, ACCOUNT.period, exam());
  await act(() => {
    queryClient.setQueryData(key('schedule'), [meeting]);
  });
  signIn();
  await act(settle);
  expect(device.state.evaluations?.reminders).toEqual([
    expect.objectContaining({
      evaluationId: 'e1',
      title: 'Amanhã: P1 de Cálculo II',
      body: expect.stringContaining('14:20 · Sala 6019 B · Integrais duplas.'),
      completable: false,
    }),
  ]);
});

it('takes "Já fiz" from the notification: the evaluation is done and its reminders stop', async () => {
  const { queryClient, device, signIn, evaluations } = setup({});
  await evaluations.save(
    ACCOUNT.scope,
    ACCOUNT.period,
    exam({ type: 'work', time: 1439 }),
  );
  device.state.done = ['e1'];
  signIn();
  await act(settle);
  expect(device.consumeDoneEvaluations).toHaveBeenCalled();
  const saved = await evaluations.read(ACCOUNT.scope, ACCOUNT.period);
  expect(saved[0].done).toBe(true);
  expect(
    queryClient.getQueryData(
      evaluationsQueryKey(ACCOUNT.scope, ACCOUNT.period),
    ),
  ).toEqual(saved);
  expect(device.state.evaluations).toEqual({ reminders: [] });
});

it('keeps a "Já fiz" that failed to save out of the plan and saves it on the next read', async () => {
  const { device, signIn, evaluations, notifications } = setup({});
  await evaluations.save(
    ACCOUNT.scope,
    ACCOUNT.period,
    exam({ type: 'work', time: 1439 }),
  );
  device.state.done = ['e1'];
  const setDone = jest
    .spyOn(evaluations, 'setDone')
    .mockRejectedValueOnce(new Error('disk'));
  signIn();
  await act(settle);
  // o aparelho já entregou o id: sem a gravação, ele fica na memória
  expect(device.state.done).toEqual([]);
  expect(device.state.evaluations).toEqual({ reminders: [] });
  await act(() => notifications.consumeDone());
  expect(setDone).toHaveBeenLastCalledWith(
    ACCOUNT.scope,
    ACCOUNT.period,
    ['e1'],
    true,
  );
  const saved = await evaluations.read(ACCOUNT.scope, ACCOUNT.period);
  expect(saved[0].done).toBe(true);
});

it('drops the PF reminders when new grades exempt the student', async () => {
  const { queryClient, device, signIn, key, evaluations } = setup({});
  await evaluations.save(ACCOUNT.scope, ACCOUNT.period, exam({ type: 'PF' }));
  signIn();
  await act(settle);
  expect(device.state.evaluations?.reminders).toHaveLength(1);
  await act(() => {
    queryClient.setQueryData(key('grades'), [
      {
        id: 'IME02-00001',
        name: 'Cálculo II',
        class: '3',
        grades: { p1: 8, p2: 9, pf: null, result: null },
      },
    ]);
  });
  await act(settle);
  expect(device.state.evaluations).toEqual({ reminders: [] });
});

it('has the portal tasks but not the 15-minute watches on the iPhone', () => {
  // só o que a composição usa ao montar; nada é lido antes do login
  const extra = {
    departures: departureFixture().services.departures,
    companion: {
      load: jest.fn(async () => undefined),
      getSnapshot: jest.fn(),
      subscribe: jest.fn(() => () => undefined),
      list: jest.fn(),
    },
    campusNow: {
      supported: true,
      load: jest.fn(async () => undefined),
      getSnapshot: jest.fn(),
      subscribe: jest.fn(() => () => undefined),
      list: jest.fn(),
    },
  } as unknown as Parameters<typeof setup>[3];
  const android = setup({ grades: true }, [], createDevice(), extra);
  expect(android.notifications.companionWatch).not.toBeNull();
  expect(android.notifications.campusWatch).not.toBeNull();

  const iphone = setup(
    { grades: true },
    [],
    createDevice({ frequentWatches: false }),
    extra,
  );
  expect(iphone.notifications.portalCheck).not.toBeNull();
  expect(iphone.notifications.portalReturn).not.toBeNull();
  expect(iphone.notifications.companionWatch).toBeNull();
  expect(iphone.notifications.campusWatch).toBeNull();
});

it('on the iPhone, the "Me avise" goes to the server with the push token', async () => {
  const companionWatchServer = {
    status: jest.fn(async () => ({ available: true, watch: null })),
    put: jest.fn(
      async (request: { kind: 'lunch' | 'home'; until: number }) => ({
        kind: request.kind,
        until: request.until,
      }),
    ),
    remove: jest.fn(async () => undefined),
  };
  const fixture = departureFixture();
  const extra = {
    departures: fixture.services.departures,
    companionWatchServer,
  } as unknown as Parameters<typeof setup>[3];
  const token = 'ab'.repeat(32);
  const iphone = setup(
    { grades: true },
    [],
    createDevice({
      frequentWatches: false,
      pushWatches: true,
      pushToken: token,
    }),
    extra,
  );
  const watch = iphone.notifications.companionWatch;
  expect(watch).not.toBeNull();
  iphone.signIn();
  await act(settle);
  const until = Date.now() + 60 * 60_000;
  await expect(watch!.request(waiting({ at: until }))).resolves.toBe(
    'requested',
  );
  expect(fixture.server.act).toHaveBeenCalledWith({
    action: 'notify',
    request: 'request-001',
    token,
  });
  expect(companionWatchServer.put).not.toHaveBeenCalled();
  // a tarefa a cada 15 minutos é só do Android
  expect(iphone.device.setCompanionWatch).not.toHaveBeenCalled();
});

it('on the iPhone, the Agora no campus registers for the push, and the round finds the account with the screen locked', async () => {
  const campusPushServer = {
    status: jest.fn(async () => ({ available: true, registered: false })),
    register: jest.fn(async (_token: string) => undefined),
    unregister: jest.fn(async () => undefined),
  };
  let locked = false;
  const extra = {
    campusNow: {
      supported: true,
      load: jest.fn(async () => undefined),
      getSnapshot: jest.fn(() => ({ visited: true })),
      subscribe: jest.fn(() => () => undefined),
      list: jest.fn(),
    },
    campusPushServer,
    // o Keychain fechado com a tela bloqueada
    savedScope: async () => {
      if (locked) throw new Error('STORAGE_FAILED');
      return 'account-1';
    },
  } as unknown as Parameters<typeof setup>[3];
  const token = 'ab'.repeat(32);
  const iphone = setup(
    { campusAlerts: true },
    [],
    createDevice({
      frequentWatches: false,
      pushWatches: true,
      pushToken: token,
    }),
    extra,
  );
  expect(iphone.notifications.campusWatch).not.toBeNull();
  expect(iphone.notifications.campusPush).not.toBeNull();
  iphone.signIn();
  await act(settle);
  // a disponibilidade, e com ela o registro, saem na volta ao app
  await act(() => iphone.notifications.settings.refreshDevice());
  expect(campusPushServer.register).toHaveBeenCalledWith(token);
  expect(iphone.notifications.settings.getSnapshot().campusInBackground).toBe(
    true,
  );
  expect(iphone.device.setCampusWatch).not.toHaveBeenCalledWith(true);

  // com a tela bloqueada, a rodada acha a conta pela cópia fora do Keychain
  locked = true;
  iphone.store.read.mockClear();
  await iphone.notifications.campusWatch!.checkInBackground();
  expect(iphone.store.read).toHaveBeenCalledWith('account-1', 'campus-now');
});

it('leaves the portal tasks out where the device has no background checks', async () => {
  const { notifications, queryClient, device, signIn, key } = setup(
    { classReminders: true, grades: true },
    [],
    createDevice({ backgroundChecks: false }),
  );
  expect(notifications.portalCheck).toBeNull();
  expect(notifications.portalReturn).toBeNull();
  signIn();
  await act(() => {
    queryClient.setQueryData(key('schedule'), [meeting]);
  });
  await act(settle);
  // os lembretes de aula seguem
  expect(device.state.plan?.reminders).toHaveLength(1);
  expect(device.setPortalCheck).not.toHaveBeenCalledWith(true, 4);
});

it('compares the portal check with what the app showed and saves the new reading', async () => {
  const { notifications, queryClient, device, signIn, key, flushCache } = setup(
    {
      grades: true,
    },
  );
  signIn();
  await act(settle);
  queryClient.setQueryData(key('grades'), [
    {
      id: 'IME02-00001',
      name: 'Cálculo II',
      class: '3',
      grades: { p1: 7, p2: null, pf: null, result: null },
    },
  ]);
  jest.spyOn(Date, 'now').mockReturnValue(AFTERNOON);
  try {
    await expect(notifications.portalCheck!.run()).resolves.toBe('ok');
  } finally {
    jest.restoreAllMocks();
  }
  expect(device.notify).toHaveBeenCalledWith(
    expect.objectContaining({ title: 'Nova nota em Cálculo II' }),
  );
  expect(queryClient.getQueryData(key('grades'))).toEqual([
    expect.objectContaining({ grades: expect.objectContaining({ p2: 8.5 }) }),
  ]);
  expect(flushCache).toHaveBeenCalled();
});

it('cancels with the remote switch before the account is restored', async () => {
  // tarefa sem tela: o aviso remoto desliga os avisos e ela termina sem
  // restaurar a conta
  const { notifications, device } = setup(
    { grades: true, classReminders: true },
    ['notifications'],
  );
  await act(settle);
  expect(notifications.settings.getSnapshot().ready).toBe(false);
  expect(device.state).toMatchObject({ plan: null, portal: false });
});

it('honors the remote switch', async () => {
  const { notifications, device, signIn, records } = setup(
    { grades: true, classReminders: true },
    ['notifications'],
  );
  signIn();
  await act(settle);
  expect(notifications.settings.getSnapshot().remoteDisabled).toBe(true);
  expect(device.state).toMatchObject({ plan: null, portal: false });
  await expect(notifications.portalCheck!.run()).resolves.toBe('skipped');
  expect(records.getGrades).not.toHaveBeenCalled();
});

it('replans only for the schedule of the active account and period', async () => {
  const { notifications, queryClient, signIn, key } = setup({
    classReminders: true,
  });
  signIn();
  await act(settle);
  const replan = jest.spyOn(notifications.settings, 'scheduleChanged');
  await act(() => {
    queryClient.setQueryData(
      academicKeys.resource('account-2', ACCOUNT.period, 'schedule'),
      [meeting],
    );
    queryClient.setQueryData(
      academicKeys.resource(ACCOUNT.scope, '2026.1', 'schedule'),
      [meeting],
    );
    queryClient.setQueryData(key('grades'), []);
  });
  expect(replan).not.toHaveBeenCalled();

  await act(() => {
    queryClient.setQueryData(key('schedule'), [meeting]);
  });
  expect(replan).toHaveBeenCalled();
});

describe('seat alerts', () => {
  const REQUEST = {
    subjectId: '1388',
    subjectName: 'Cálculo III',
    classNumber: 2,
  };
  const iphone = (pushToken = 'ab12') =>
    createDevice({ frequentWatches: false, pushWatches: true, pushToken });
  /** A vaga que não vence durante o teste. */
  const waitingFor = (seats = seatAlert().seats) =>
    seatAlert({ seats, expiresAt: Date.now() + 24 * 60 * 60 * 1000 });

  // o mock do React Native troca `currentState` por uma função; aqui ele volta
  // a ser o estado
  const appStateMock = AppState as unknown as { currentState: unknown };
  const originalState = appStateMock.currentState;
  beforeEach(() => {
    appStateMock.currentState = 'active';
  });
  afterEach(() => {
    appStateMock.currentState = originalState;
  });

  it('exists only where the phone can warn and the server knows the student', () => {
    const seatAlertsServer = createSeatServer();
    const seats = (
      device: ReturnType<typeof createDevice>,
      extra: Parameters<typeof setup>[3] = { seatAlertsServer },
    ) => setup({}, [], device, extra).notifications.seatAlerts;
    expect(seats(createDevice())).not.toBeNull();
    expect(seats(iphone())).not.toBeNull();
    expect(seats(createDevice(), { seatAlertsServer: null })).toBeNull();
    expect(seats(createDevice({ backgroundChecks: false }))).toBeNull();
    // um iPhone sem o push não teria como receber
    expect(seats(createDevice({ frequentWatches: false }))).toBeNull();
  });

  it('shares the 15-minute task with "Avisar quando voltar"', async () => {
    const { notifications, device, signIn } = setup({}, [], createDevice(), {
      seatAlertsServer: createSeatServer([], Date.now),
    });
    signIn();
    await act(settle);
    const { seatAlerts, portalReturn } = notifications;
    await seatAlerts?.ask(REQUEST);
    await portalReturn?.request();
    expect(device.state.returnWatch).toBe(true);

    // o portal voltou, mas ainda há uma vaga esperada
    await portalReturn?.portalBack();
    expect(device.state.returnWatch).toBe(true);
    await portalReturn?.request();
    // e o contrário
    await seatAlerts?.cancel(REQUEST);
    expect(device.state.returnWatch).toBe(true);
    await portalReturn?.cancel();
    expect(device.state.returnWatch).toBe(false);
  });

  it('sends the seats of the pages the app reads in the portal, not the saved ones', async () => {
    const seatAlertsServer = createSeatServer([waitingFor()]);
    const { queryClient, signIn } = setup({}, [], createDevice(), {
      seatAlertsServer,
    });
    signIn();
    await act(settle);
    const queryKey = academicKeys.details(
      ACCOUNT.scope,
      ACCOUNT.period,
      '1388',
    );
    const page = {
      classes: [
        {
          classNumber: 2,
          vacancies: { uerj: { available: 40, taken: 39 }, freshman: {} },
        },
      ],
    };
    queryClient.setQueryData(queryKey, page);
    await act(settle);
    expect(seatAlertsServer.report).not.toHaveBeenCalled();

    await queryClient.fetchQuery({ queryKey, queryFn: async () => page });
    await act(settle);
    expect(seatAlertsServer.report).toHaveBeenCalledWith({
      subjectId: '1388',
      classes: [{ classNumber: 2, available: 40, taken: 39 }],
      seen: false,
    });
  });

  it('on Android, tells the seat that opened when the app opens', async () => {
    const seatAlertsServer = createSeatServer([
      waitingFor(openSeat(Date.now())),
    ]);
    const { store, device, signIn } = setup({}, [], createDevice(), {
      seatAlertsServer,
    });
    store.data.set(`${ACCOUNT.scope}/${SEAT_ALERTS_KEY}`, {
      alerts: [waitingFor()],
    });
    signIn();
    await act(settle);
    expect(device.state.returnWatch).toBe(true);
    expect(device.notify).toHaveBeenCalledTimes(1);
    expect(device.notify).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'seat:1388:2', target: 'subject:1388' }),
    );
  });

  it('on the iPhone, the server tells: the app sends the push token', async () => {
    const seatAlertsServer = createSeatServer([
      waitingFor(openSeat(Date.now())),
    ]);
    const { store, device, signIn, notifications } = setup({}, [], iphone(), {
      seatAlertsServer,
    });
    store.data.set(`${ACCOUNT.scope}/${SEAT_ALERTS_KEY}`, {
      alerts: [waitingFor()],
    });
    signIn();
    await act(settle);
    expect(seatAlertsServer.setDevice).toHaveBeenCalledWith('ab12');
    await notifications.seatAlerts?.ask(REQUEST);
    expect(seatAlertsServer.ask).toHaveBeenCalledWith({
      ...REQUEST,
      token: 'ab12',
    });
    expect(device.notify).not.toHaveBeenCalled();
  });

  it.each(['seat-alerts', 'notifications'])(
    'the remote switch "%s" stops everything',
    async feature => {
      const seatAlertsServer = createSeatServer([waitingFor()]);
      const { store, device, signIn, notifications } = setup(
        {},
        [feature],
        createDevice(),
        { seatAlertsServer },
      );
      store.data.set(`${ACCOUNT.scope}/${SEAT_ALERTS_KEY}`, {
        alerts: [waitingFor()],
      });
      signIn();
      await act(settle);
      expect(device.state.returnWatch).toBe(false);
      await expect(
        notifications.seatWatch?.checkInBackground({
          signIn: async () => null,
          portalDown: false,
        }),
      ).resolves.toBe('stopped');
      expect(seatAlertsServer.list).not.toHaveBeenCalled();
      expect(seatAlertsServer.takeTurn).not.toHaveBeenCalled();
    },
  );
});
