import { createStore } from '@root/modules/notifications/application/__tests__/fakes';
import type { SeatAlertList } from '../../domain/seatAlerts';
import { SavedSeatAlerts } from '../SavedSeatAlerts';
import { SEAT_ALERTS_KEY } from '../seatState';
import { MINUTE, NOW, seatAlert } from './fakes';

const KEY = `account-1/${SEAT_ALERTS_KEY}`;

function setup(saved: unknown = null) {
  const store = createStore({ [KEY]: saved });
  const state = { scope: 'account-1' as string | null, now: NOW };
  const alerts = new SavedSeatAlerts({
    store,
    currentScope: async () => state.scope,
    now: () => state.now,
  });
  return { alerts, store, state };
}

const list = (
  alerts: SeatAlertList['alerts'],
  watched = ['1388'],
): SeatAlertList => ({ alerts, watched });

it('shows the saved copy, and only calls the screens when it changes', async () => {
  const { alerts } = setup({ alerts: [seatAlert()] });
  const listener = jest.fn();
  const stop = alerts.subscribe(listener);
  expect(alerts.getSnapshot()).toEqual({ scope: null, alerts: [] });

  await alerts.read('account-1');
  const shown = alerts.getSnapshot();
  expect(shown).toEqual({ scope: 'account-1', alerts: [seatAlert()] });

  await alerts.read('account-1');
  // o mesmo objeto: a tela não redesenha à toa
  expect(alerts.getSnapshot()).toBe(shown);
  expect(listener).toHaveBeenCalledTimes(1);

  stop();
  alerts.forget();
  expect(listener).toHaveBeenCalledTimes(1);
});

it('survives a copy that does not open', async () => {
  const { alerts, store } = setup();
  store.read.mockRejectedValue(new Error('falhou'));
  await expect(alerts.read('account-1')).resolves.toMatchObject({ alerts: [] });
});

it('keeps the list the server answered', async () => {
  const { alerts, store } = setup();
  await alerts.keep('account-1', async () => list([seatAlert()]));
  expect(alerts.getSnapshot().alerts).toEqual([seatAlert()]);
  expect(store.data.get(KEY)).toMatchObject({ alerts: [seatAlert()] });
});

it('does not let a late answer undo what a newer request changed', async () => {
  const { alerts } = setup();
  let answerLate = (_: SeatAlertList) => {};
  const late = alerts.keep(
    'account-1',
    () => new Promise<SeatAlertList>(resolve => (answerLate = resolve)),
  );
  // o aluno liga o aviso enquanto a lista antiga ainda vem
  await alerts.keep('account-1', async () => list([seatAlert()]));
  answerLate(list([], []));
  await late;
  expect(alerts.getSnapshot().alerts).toEqual([seatAlert()]);
  expect(alerts.isWatched('account-1', '1388')).toBe(true);
});

it('writes nothing for an account that is no longer the one in use', async () => {
  const { alerts, store, state } = setup();
  state.scope = null;
  await alerts.keep('account-1', async () => list([seatAlert()]));
  await alerts.change('account-1', saved => ({ ...saved, readAt: NOW }));
  expect(store.write).not.toHaveBeenCalled();
  expect(alerts.getSnapshot().alerts).toEqual([]);
});

it('knows how old the list is and who is waited for, by account', async () => {
  const { alerts, state } = setup();
  expect(alerts.isFresh('account-1', 10 * MINUTE)).toBe(false);
  await alerts.keep('account-1', async () => list([], ['1388']));

  expect(alerts.isFresh('account-1', 10 * MINUTE)).toBe(true);
  expect(alerts.isWatched('account-1', '1388')).toBe(true);
  expect(alerts.isWatched('account-1', '10892')).toBe(false);
  expect(alerts.isFresh('account-2', 10 * MINUTE)).toBe(false);
  expect(alerts.isWatched('account-2', '1388')).toBe(false);

  state.now += 10 * MINUTE;
  expect(alerts.isFresh('account-1', 10 * MINUTE)).toBe(false);
});

it('leaves nothing of the account in memory when it goes away', async () => {
  const { alerts } = setup();
  await alerts.keep('account-1', async () => list([seatAlert()]));
  alerts.forget();
  expect(alerts.getSnapshot()).toEqual({ scope: null, alerts: [] });
  expect(alerts.isWatched('account-1', '1388')).toBe(false);
});
