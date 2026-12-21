import { AppError } from '@root/shared/errors/AppError';
import {
  at,
  departureFixture,
  formed,
  waiting,
} from '@root/test-utils/departures';
import { COMPANION_WATCH_KEY, CompanionWatch } from '../CompanionWatch';

const token = 'ab'.repeat(32);
function setup({ ios = false, denied = false } = {}) {
  let time = at(21, 45);
  let scope: string | null = 'account-1';
  let disabled = false;
  const fixture = departureFixture(() => time);
  fixture.set(waiting());
  const device = {
    requestPermission: jest.fn(async () =>
      denied ? ('denied' as const) : ('granted' as const),
    ),
    setCompanionWatch: jest.fn(async () => undefined),
    notify: jest.fn(async () => undefined),
  };
  const push = {
    token: jest.fn(async (): Promise<string | null> => token),
    server: { remove: jest.fn(async () => undefined) },
  };
  const watch = new CompanionWatch({
    device,
    push: ios ? push : null,
    departures: fixture.server,
    store: fixture.services.preferences,
    account: () => (scope ? { scope } : null),
    savedScope: async () => scope,
    disabled: () => disabled,
    now: () => time,
  });
  return {
    ...fixture,
    device,
    push,
    watch,
    advance: (t: number) => {
      time = t;
    },
    switchTo: (value: string | null) => {
      scope = value;
    },
    disable: () => {
      disabled = true;
    },
  };
}

it('checks the saved request on Android at the cutoff and sends a single neutral update when it forms', async () => {
  const { watch, values, device, set, server } = setup();
  expect(await watch.request(waiting())).toBe('requested');
  expect(values.get(COMPANION_WATCH_KEY)).toEqual({
    request: 'request-001',
    until: at(22, 20),
  });
  expect(device.setCompanionWatch).toHaveBeenCalledWith(true, at(22, 15));
  expect(await watch.checkInBackground()).toBe('waiting');
  expect(device.notify).not.toHaveBeenCalled();
  set(formed());
  expect(await watch.checkInBackground()).toBe('notified');
  expect(device.notify).toHaveBeenCalledWith(
    expect.objectContaining({ channel: 'companion', target: 'companion' }),
  );
  expect(JSON.stringify(device.notify.mock.calls)).not.toMatch(
    /Caio|Bia|Maracanã|Portão|22:20/,
  );
  expect(await watch.checkInBackground()).toBe('stopped');
  expect(device.notify).toHaveBeenCalledTimes(1);
  expect(device.setCompanionWatch).toHaveBeenLastCalledWith(false);
  expect(server.act).not.toHaveBeenCalled();
});

it('keeps the request on a transient failure and never alerts for a later or expired plan', async () => {
  const { watch, set, device, server } = setup();
  await watch.request(waiting());
  server.status.mockRejectedValueOnce(new AppError('NETWORK'));
  expect(await watch.checkInBackground()).toBe('waiting');
  set(formed({ request: 'another' }));
  expect(await watch.checkInBackground()).toBe('stopped');
  await watch.request(waiting());
  set(waiting({ phase: 'expired' }));
  expect(await watch.checkInBackground()).toBe('stopped');
  expect(device.notify).not.toHaveBeenCalled();
});

it('stops on remote disable, logout, deadline and cancellation', async () => {
  for (const stop of ['remote', 'logout', 'cutoff', 'cancel', 'seen']) {
    const { watch, device, server, disable, switchTo, advance } = setup();
    await watch.request(waiting());
    if (stop === 'remote') disable();
    if (stop === 'logout') switchTo(null);
    if (stop === 'cutoff') advance(at(22, 20));
    if (stop === 'cancel') await watch.cancel('request-001');
    if (stop === 'seen') await watch.satisfied('request-001');
    expect(await watch.checkInBackground()).toBe('stopped');
    expect(device.notify).not.toHaveBeenCalled();
    expect(server.status).not.toHaveBeenCalled();
    expect(device.setCompanionWatch).toHaveBeenLastCalledWith(false);
  }
});

it('does not send a notification for the previous account if it changes during the check', async () => {
  const { watch, device, server, switchTo } = setup();
  await watch.request(waiting());
  server.status.mockImplementationOnce(async () => {
    switchTo('second');
    return { departure: formed(), pushAvailable: true };
  });
  expect(await watch.checkInBackground()).toBe('stopped');
  expect(device.notify).not.toHaveBeenCalled();
});

it('asks the iPhone server to notify this request only, then clears the token', async () => {
  const { server, watch, device, push } = setup({ ios: true });
  await watch.load();
  expect(await watch.request(waiting())).toBe('requested');
  expect(server.act).toHaveBeenCalledWith({
    action: 'notify',
    request: 'request-001',
    token,
  });
  expect(device.setCompanionWatch).not.toHaveBeenCalled();
  await watch.cancel('request-001');
  expect(server.act).toHaveBeenLastCalledWith({
    action: 'notify',
    request: 'request-001',
    token: null,
  });
  expect(watch.getSnapshot()?.watch).toBeNull();
  await watch.signOut();
  expect(push.server.remove).toHaveBeenCalled();
});

it('does not promise a notification without permission, a token, a pending request or a successful registration', async () => {
  const denied = setup({ denied: true });
  expect(await denied.watch.request(waiting())).toBe('denied');
  expect(denied.device.setCompanionWatch).not.toHaveBeenCalled();
  const { watch, push, server } = setup({ ios: true });
  push.token.mockResolvedValueOnce(null);
  expect(await watch.request(waiting())).toBe('failed');
  expect(server.act).not.toHaveBeenCalled();
  expect(await watch.request(formed())).toBe('failed');
  server.act.mockRejectedValueOnce(new Error('offline'));
  expect(await watch.request(waiting())).toBe('failed');
  expect(watch.getSnapshot()?.watch).toBeNull();
});

it('an old public list watch is removed on upgrade and cannot trigger a lunch notification', async () => {
  const { watch, push, values, server } = setup({ ios: true });
  values.set(COMPANION_WATCH_KEY, {
    kind: 'lunch',
    until: at(22, 20),
    seen: [],
  });
  await watch.load();
  expect(watch.getSnapshot()?.watch).toBeNull();
  expect(push.server.remove).toHaveBeenCalledTimes(1);
  expect(server.status).not.toHaveBeenCalled();
});
