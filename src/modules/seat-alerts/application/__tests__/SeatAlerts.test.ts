import type { SubjectInfo } from '@root/modules/academics/domain/models';
import type { PermissionState } from '@root/modules/notifications/application/ports';
import { createStore } from '@root/modules/notifications/application/__tests__/fakes';
import { AppError } from '@root/shared/errors/AppError';
import { SeatAlertLimitError, type SeatAlert } from '../../domain/seatAlerts';
import { SavedSeatAlerts } from '../SavedSeatAlerts';
import { SeatAlerts } from '../SeatAlerts';
import { SEAT_ALERTS_KEY, type SeatAlertsState } from '../seatState';
import { createSeatServer, MINUTE, NOW, openSeat, seatAlert } from './fakes';

const KEY = `account-1/${SEAT_ALERTS_KEY}`;
const REQUEST = {
  subjectId: '1388',
  subjectName: 'Cálculo III',
  classNumber: 2,
};
const SUBJECT: SubjectInfo = {
  id: 'IME01-01388',
  classes: [
    {
      classNumber: 2,
      vacancies: { uerj: { available: 40, taken: 39 }, freshman: {} },
    },
  ],
};

function setup({
  alerts = [],
  saved = null,
  permission = 'granted',
  token,
}: {
  /** Os que o servidor já tem. */
  alerts?: SeatAlert[];
  /** A cópia do aparelho. */
  saved?: Partial<SeatAlertsState> | null;
  permission?: PermissionState;
  /** O de push do iPhone; `undefined` no Android. */
  token?: string | null;
} = {}) {
  const state = {
    account: { scope: 'account-1' } as { scope: string } | null,
    now: NOW,
    disabled: false,
    onScreen: true,
    /** A tarefa do aparelho: `undefined` se ninguém mexeu nela. */
    watch: undefined as boolean | undefined,
  };
  const store = createStore({ [KEY]: saved });
  const server = createSeatServer(alerts);
  const copy = new SavedSeatAlerts({
    store,
    currentScope: async () => state.account?.scope ?? null,
    now: () => state.now,
  });
  const service = new SeatAlerts({
    server,
    saved: copy,
    requestPermission: async () => permission,
    token: token === undefined ? null : async () => token,
    setWatch: async on => {
      state.watch = on;
    },
    account: () => state.account,
    disabled: () => state.disabled,
    onScreen: () => state.onScreen,
  });
  const told = () => (store.data.get(KEY) as SeatAlertsState | null)?.told;
  return { service, server, state, store, copy, told };
}

describe('asking', () => {
  it('turns the alert on and starts the task of the phone', async () => {
    const { service, server, state } = setup();
    await expect(service.ask(REQUEST)).resolves.toBe('on');
    expect(server.ask).toHaveBeenCalledWith({ ...REQUEST, token: null });
    expect(service.getSnapshot()).toEqual({
      scope: 'account-1',
      alerts: [expect.objectContaining(REQUEST)],
    });
    expect(state.watch).toBe(true);
  });

  it.each(['denied', 'blocked'] as const)(
    'does not turn on what the system would not show (%s)',
    async permission => {
      const { service, server, state } = setup({ permission });
      await expect(service.ask(REQUEST)).resolves.toBe('denied');
      expect(server.ask).not.toHaveBeenCalled();
      expect(state.watch).toBeUndefined();
    },
  );

  it('sends the push token of the iPhone', async () => {
    const { service, server } = setup({ token: 'ab12' });
    await service.ask(REQUEST);
    expect(server.ask).toHaveBeenCalledWith({ ...REQUEST, token: 'ab12' });
  });

  it('refuses on an iPhone that cannot receive the push', async () => {
    const { service, server } = setup({ token: null });
    await expect(service.ask(REQUEST)).rejects.toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
    });
    expect(server.ask).not.toHaveBeenCalled();
  });

  it.each([new SeatAlertLimitError(), new AppError('NETWORK')])(
    'lets the screen explain what went wrong (%s)',
    async error => {
      const { service, server, state } = setup();
      server.ask.mockRejectedValue(error);
      await expect(service.ask(REQUEST)).rejects.toBe(error);
      expect(service.getSnapshot().alerts).toEqual([]);
      expect(state.watch).toBeUndefined();
    },
  );

  it('needs an account', async () => {
    const { service, server, state } = setup();
    state.account = null;
    await expect(service.ask(REQUEST)).rejects.toMatchObject({
      code: 'NOT_LOGGED_IN',
    });
    expect(server.ask).not.toHaveBeenCalled();
  });
});

describe('cancelling', () => {
  it('stops the task of the phone with the last alert', async () => {
    const other = seatAlert({ classNumber: 3 });
    const { service, state } = setup({ alerts: [seatAlert(), other] });
    await service.cancel(seatAlert());
    expect(service.getSnapshot().alerts).toEqual([other]);
    expect(state.watch).toBeUndefined();

    await service.cancel(other);
    expect(service.getSnapshot().alerts).toEqual([]);
    expect(state.watch).toBe(false);
  });
});

describe('the subject pages the app reads', () => {
  it('sends the seats of a subject someone waits for', async () => {
    const { service, server } = setup({ alerts: [seatAlert()] });
    await service.observe('1388', SUBJECT);
    expect(server.report).toHaveBeenCalledWith({
      subjectId: '1388',
      classes: [{ classNumber: 2, available: 40, taken: 39 }],
      seen: false,
    });
  });

  it('sends nothing about a subject nobody waits for', async () => {
    const { service, server } = setup({ alerts: [seatAlert()] });
    await service.observe('10892', SUBJECT);
    expect(server.report).not.toHaveBeenCalled();
  });

  it('asks the server who waits at most every ten minutes', async () => {
    const { service, server, state } = setup();
    // várias disciplinas de uma vez, como no gerador de grades
    await Promise.all(['1', '2', '3'].map(id => service.observe(id, SUBJECT)));
    expect(server.list).toHaveBeenCalledTimes(1);

    state.now += 9 * MINUTE;
    await service.observe('4', SUBJECT);
    expect(server.list).toHaveBeenCalledTimes(1);

    state.now += MINUTE;
    await service.observe('5', SUBJECT);
    expect(server.list).toHaveBeenCalledTimes(2);
  });

  it('does not ask the server without seats to send, an account or the feature', async () => {
    const { service, server, state } = setup({ alerts: [seatAlert()] });
    await service.observe('1388', { classes: [] });
    state.disabled = true;
    await service.observe('1388', SUBJECT);
    state.disabled = false;
    state.account = null;
    await service.observe('1388', SUBJECT);
    expect(server.list).not.toHaveBeenCalled();
    expect(server.report).not.toHaveBeenCalled();
  });

  it('does not disturb the screen when the server fails', async () => {
    const { service, server } = setup();
    server.list.mockRejectedValue(new AppError('NETWORK'));
    await expect(service.observe('1388', SUBJECT)).resolves.toBeUndefined();
  });

  it('counts the seat on the screen as already known', async () => {
    const { service, server, told } = setup({ alerts: [seatAlert()] });
    server.state.alerts = [seatAlert({ seats: openSeat(NOW) })];
    const close = service.viewing('1388');
    await service.observe('1388', SUBJECT);
    expect(server.report).toHaveBeenCalledWith(
      expect.objectContaining({ seen: true }),
    );
    expect(told()).toEqual({ '1388:2': NOW });
    close();
  });

  it.each([
    ['the app is not on the screen', { onScreen: false, viewing: '1388' }],
    ['another subject is on the screen', { onScreen: true, viewing: '10892' }],
  ])('does not count it when %s', async (_, { onScreen, viewing }) => {
    const { service, server, state, told } = setup({ alerts: [seatAlert()] });
    server.state.alerts = [seatAlert({ seats: openSeat(NOW) })];
    state.onScreen = onScreen;
    service.viewing(viewing);
    await service.observe('1388', SUBJECT);
    expect(server.report).toHaveBeenCalledWith(
      expect.objectContaining({ seen: false }),
    );
    expect(told()).toEqual({});
  });

  it('follows the subject that is open when one replaces the other', async () => {
    const { service, server } = setup({ alerts: [seatAlert()] });
    const closeFirst = service.viewing('10892');
    service.viewing('1388');
    // a tela de antes some depois de a nova aparecer
    closeFirst();
    await service.observe('1388', SUBJECT);
    expect(server.report).toHaveBeenCalledWith(
      expect.objectContaining({ seen: true }),
    );
  });
});

describe('opening the app', () => {
  it('makes no request for who waits for nothing', async () => {
    const { service, server, state } = setup({ token: 'ab12' });
    await service.opened();
    expect(server.list).not.toHaveBeenCalled();
    expect(server.setDevice).not.toHaveBeenCalled();
    expect(state.watch).toBeUndefined();
  });

  it('brings the alerts of now and keeps the task of the phone on', async () => {
    const { service, server, state } = setup({
      alerts: [seatAlert({ seats: openSeat() })],
      saved: { alerts: [seatAlert()] },
    });
    await service.opened();
    expect(state.watch).toBe(true);
    expect(service.getSnapshot().alerts[0].seats).toEqual(openSeat());
    // voltar ao app logo depois não pede de novo
    await service.opened();
    expect(server.list).toHaveBeenCalledTimes(1);
  });

  it('renews the push token of the iPhone once', async () => {
    const { service, server, state } = setup({
      alerts: [seatAlert()],
      saved: { alerts: [seatAlert()] },
      token: 'ab12',
    });
    server.setDevice.mockRejectedValueOnce(new AppError('NETWORK'));
    await service.opened();
    await service.opened();
    state.now += 30 * MINUTE;
    await service.opened();
    // a que falhou e a que deu certo
    expect(server.setDevice.mock.calls).toEqual([['ab12'], ['ab12']]);
  });

  it('stops the task of the phone when the feature is off', async () => {
    const { service, server, state } = setup({
      saved: { alerts: [seatAlert()] },
    });
    state.disabled = true;
    await service.opened();
    expect(state.watch).toBe(false);
    expect(server.list).not.toHaveBeenCalled();
  });
});

describe('signing out', () => {
  it('turns every alert off, here and on the server', async () => {
    const { service, server, state } = setup({ alerts: [seatAlert()] });
    await service.observe('1388', SUBJECT);
    server.leave.mockRejectedValue(new AppError('NETWORK'));
    await service.signOut();
    expect(server.leave).toHaveBeenCalledTimes(1);
    expect(service.getSnapshot().alerts).toEqual([]);
    expect(state.watch).toBe(false);
  });

  it('asks the server nothing when there was no alert', async () => {
    const { service, server, state } = setup();
    await service.load();
    await service.signOut();
    expect(server.leave).not.toHaveBeenCalled();
    expect(state.watch).toBeUndefined();
  });

  it('turns them off without having read them, as in a round without a screen', async () => {
    const { service, server, state } = setup({
      saved: { alerts: [seatAlert()] },
    });
    await service.signOut();
    expect(server.leave).toHaveBeenCalledTimes(1);
    expect(state.watch).toBe(false);
  });
});
