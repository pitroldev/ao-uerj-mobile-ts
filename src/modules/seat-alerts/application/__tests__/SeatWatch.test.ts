import type { SubjectInfo } from '@root/modules/academics/domain/models';
import { createStore } from '@root/modules/notifications/application/__tests__/fakes';
import { PAUSE_AFTER_REFUSAL } from '@root/modules/notifications/domain/checkState';
import type { NotificationContent } from '@root/modules/notifications/domain/messages';
import { AppError, type ErrorCode } from '@root/shared/errors/AppError';
import type { SeatAlert } from '../../domain/seatAlerts';
import { SavedSeatAlerts } from '../SavedSeatAlerts';
import { SEAT_ALERTS_KEY, type SeatAlertsState } from '../seatState';
import { SeatWatch } from '../SeatWatch';
import { createSeatServer, MINUTE, NOW, openSeat, seatAlert } from './fakes';

const KEY = `account-1/${SEAT_ALERTS_KEY}`;
const page = (taken: number): SubjectInfo => ({
  classes: [
    {
      classNumber: 2,
      vacancies: { uerj: { available: 40, taken }, freshman: {} },
    },
  ],
});

/** Um celular que espera a turma 2 de Cálculo III. */
function setup({
  saved = { alerts: [seatAlert()] },
  alerts = [seatAlert()],
  read = [],
  iphone = false,
}: {
  /** A cópia do aparelho. */
  saved?: Partial<SeatAlertsState> | null;
  /** Os que o servidor tem. */
  alerts?: SeatAlert[];
  /** As disciplinas que o servidor manda ler nesta rodada. */
  read?: string[];
  iphone?: boolean;
} = {}) {
  const state = {
    scope: 'account-1' as string | null,
    /** O cofre do aparelho não abriu. */
    locked: false,
    now: NOW,
    disabled: false,
    signInPaused: false,
    refused: null as { code: ErrorCode | null } | null,
    watch: undefined as boolean | undefined,
  };
  const store = createStore({ [KEY]: saved });
  const server = createSeatServer(alerts);
  server.state.read = read;
  const notify = jest.fn(async (_: NotificationContent) => undefined);
  const records = {
    getSubjectDetails: jest.fn(
      async (_id: string | number, _options?: unknown) => page(40),
    ),
  };
  const remember = jest.fn();
  const signIn = jest.fn(async () => state.refused);
  const watch = new SeatWatch({
    server,
    saved: new SavedSeatAlerts({
      store,
      currentScope: async () => state.scope,
      now: () => state.now,
    }),
    records,
    remember,
    notify: iphone ? null : notify,
    setWatch: async on => {
      state.watch = on;
    },
    savedScope: async () => {
      if (state.locked) throw new Error('bloqueado');
      return state.scope;
    },
    signInPaused: async () => state.signInPaused,
    disabled: () => state.disabled,
    now: () => state.now,
  });
  const round = (patch: { portalDown?: boolean; signal?: AbortSignal } = {}) =>
    watch.checkInBackground({ signIn, portalDown: false, ...patch });
  const copy = () => store.data.get(KEY) as SeatAlertsState;
  return {
    watch,
    round,
    server,
    notify,
    records,
    remember,
    signIn,
    state,
    store,
    copy,
  };
}

describe('when there is nothing to watch', () => {
  it('stops the task of the phone without alerts', async () => {
    const { round, server, state } = setup({ saved: null });
    await expect(round()).resolves.toBe('stopped');
    expect(state.watch).toBe(false);
    expect(server.takeTurn).not.toHaveBeenCalled();
  });

  it.each([
    ['without an account', { scope: null }],
    ['with the feature turned off', { disabled: true }],
  ])('stops it %s', async (_, patch) => {
    const { round, server, state } = setup();
    Object.assign(state, patch);
    await expect(round()).resolves.toBe('stopped');
    expect(state.watch).toBe(false);
    expect(server.takeTurn).not.toHaveBeenCalled();
  });

  it('keeps it when the saved account did not open', async () => {
    const { round, state } = setup();
    state.locked = true;
    await expect(round()).resolves.toBe('waiting');
    expect(state.watch).toBeUndefined();
  });

  it('asks nobody at night', async () => {
    const { round, server, state } = setup({ read: ['1388'] });
    state.now = new Date(2026, 9, 16, 23, 0).getTime();
    await expect(round()).resolves.toBe('waiting');
    expect(server.takeTurn).not.toHaveBeenCalled();
    expect(state.watch).toBeUndefined();
  });
});

describe('reading the portal', () => {
  it('reads the subjects of its turn, sends only the seats and keeps the page', async () => {
    const { round, server, records, remember, signIn, copy } = setup({
      read: ['1388'],
    });
    await expect(round()).resolves.toBe('done');
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(records.getSubjectDetails).toHaveBeenCalledWith('1388', {
      signal: undefined,
    });
    expect(server.report).toHaveBeenCalledWith({
      subjectId: '1388',
      classes: [{ classNumber: 2, available: 40, taken: 40 }],
      seen: false,
    });
    expect(remember).toHaveBeenCalledWith('1388', page(40));
    expect(copy().readAt).toBe(NOW);
  });

  it('does not sign in when it is the turn of another phone', async () => {
    const { round, signIn, records, copy } = setup();
    await expect(round()).resolves.toBe('done');
    expect(signIn).not.toHaveBeenCalled();
    expect(records.getSubjectDetails).not.toHaveBeenCalled();
    // não leu: na próxima rodada ainda pode ser a vez dele
    expect(copy().readAt).toBeNull();
  });

  it('reads in one round of the task and rests in the next', async () => {
    const { round, server, state } = setup({ read: ['1388'] });
    await round();
    state.now += 15 * MINUTE;
    await round();
    state.now += 15 * MINUTE;
    await round();
    expect(server.takeTurn.mock.calls).toEqual([[true], [false], [true]]);
  });

  it('leaves the portal alone while it is down', async () => {
    const { round, server, signIn } = setup({ read: ['1388'] });
    await round({ portalDown: true });
    expect(server.takeTurn).toHaveBeenCalledWith(false);
    expect(signIn).not.toHaveBeenCalled();
  });

  it('does not try a password the portal just refused', async () => {
    const { round, server, state } = setup({ read: ['1388'] });
    state.signInPaused = true;
    await round();
    expect(server.takeTurn).toHaveBeenCalledWith(false);
  });

  it.each([
    ['a refused password', 'LOGIN_FAILED', PAUSE_AFTER_REFUSAL],
    ['a block', 'POSSIBLY_BLOCKED', 120 * MINUTE],
  ] as const)('rests after %s at the login', async (_, code, pause) => {
    const { round, server, records, state } = setup({ read: ['1388'] });
    // às 8h: a pausa mais longa ainda acaba de dia
    const start = new Date(2026, 9, 16, 8, 0).getTime();
    state.now = start;
    state.refused = { code };
    await round();
    expect(records.getSubjectDetails).not.toHaveBeenCalled();

    state.now = start + pause - MINUTE;
    await round();
    state.now = start + pause;
    await round();
    expect(server.takeTurn.mock.calls).toEqual([[true], [false], [true]]);
  });

  it('stops at the first page the portal refuses', async () => {
    const { round, records, server, copy } = setup({ read: ['1388', '10892'] });
    records.getSubjectDetails.mockRejectedValue(
      new AppError('POSSIBLY_BLOCKED'),
    );
    await round();
    expect(records.getSubjectDetails).toHaveBeenCalledTimes(1);
    expect(server.report).not.toHaveBeenCalled();
    expect(copy().pausedUntil).toBe(NOW + 120 * MINUTE);
  });

  it('tries again in the next turn after the network failed', async () => {
    const { round, records, copy } = setup({ read: ['1388'] });
    records.getSubjectDetails.mockRejectedValue(new AppError('NETWORK'));
    await expect(round()).resolves.toBe('done');
    expect(copy().pausedUntil).toBeNull();
  });

  it('stops reading when the round runs out of time', async () => {
    const { round, records } = setup({ read: ['1388', '10892'] });
    const time = new AbortController();
    records.getSubjectDetails.mockImplementationOnce(async () => {
      time.abort();
      return page(40);
    });
    await round({ signal: time.signal });
    expect(records.getSubjectDetails).toHaveBeenCalledTimes(1);
  });

  it('waits for the next round when the server does not answer', async () => {
    const { round, server, signIn, notify } = setup({ read: ['1388'] });
    server.takeTurn.mockRejectedValue(new AppError('NETWORK'));
    await expect(round()).resolves.toBe('waiting');
    expect(signIn).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });
});

describe('telling the student', () => {
  it('shows each opening once', async () => {
    const { round, server, notify, state } = setup({
      alerts: [seatAlert({ seats: openSeat(NOW) })],
    });
    await round();
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'seat:1388:2',
        title: 'Abriu vaga em Cálculo III',
        body: 'Turma 2 · 39 de 40 ocupadas. Toque para conferir.',
        target: 'subject:1388',
      }),
    );
    state.now += 15 * MINUTE;
    await round();
    expect(notify).toHaveBeenCalledTimes(1);

    // lotou e abriu de novo
    server.state.alerts = [seatAlert()];
    await round();
    server.state.alerts = [seatAlert({ seats: openSeat(state.now) })];
    await round();
    expect(notify).toHaveBeenCalledTimes(2);
  });

  it('shows the seat this phone has just found', async () => {
    const { round, server, records, notify } = setup({ read: ['1388'] });
    records.getSubjectDetails.mockResolvedValue(page(39));
    server.report.mockImplementation(async () => {
      server.state.alerts = [seatAlert({ seats: openSeat(NOW) })];
      return { alerts: server.state.alerts, watched: ['1388'] };
    });
    await round();
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('tries again when the system did not show it', async () => {
    const { round, notify } = setup({
      alerts: [
        seatAlert({ seats: openSeat(NOW) }),
        seatAlert({ classNumber: 3, seats: openSeat(NOW) }),
      ],
    });
    notify.mockRejectedValueOnce(new Error('falhou'));
    await round();
    await round();
    expect(notify.mock.calls.map(([content]) => content.id)).toEqual([
      'seat:1388:2',
      'seat:1388:3',
      'seat:1388:2',
    ]);
  });

  it('says nothing about what the student already saw', async () => {
    const { watch, notify } = setup({
      saved: {
        alerts: [seatAlert({ seats: openSeat(NOW) })],
        told: { '1388:2': NOW },
      },
    });
    await watch.tell('account-1');
    expect(notify).not.toHaveBeenCalled();
  });
});

describe('on the iPhone', () => {
  it('reads in its turn and leaves the telling to the server', async () => {
    const { round, server, notify } = setup({
      iphone: true,
      read: ['1388'],
      alerts: [seatAlert({ seats: openSeat(NOW) })],
    });
    await expect(round()).resolves.toBe('done');
    expect(server.report).toHaveBeenCalledTimes(1);
    expect(notify).not.toHaveBeenCalled();
  });

  it('asks nothing when it cannot read', async () => {
    const { round, server } = setup({ iphone: true, read: ['1388'] });
    await expect(round({ portalDown: true })).resolves.toBe('waiting');
    expect(server.takeTurn).not.toHaveBeenCalled();
  });
});
