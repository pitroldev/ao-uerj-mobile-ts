import {
  at,
  departureFixture,
  formed,
  waiting,
} from '@root/test-utils/departures';
import { DEPARTURE_KEY } from '../Departures';

const choice = {
  action: 'accept',
  name: 'Bia',
  route: 'station',
  at: at(22, 20),
} as const;

it('only keeps an opaque request, status, time and answered flag in account preferences', async () => {
  const { set, services, values } = departureFixture();
  const { departures } = services;
  const listener = jest.fn();
  const stop = departures.subscribe(listener);
  set(formed({ reply: 'yes' }));
  await departures.status();
  await departures.status();
  expect(listener).toHaveBeenCalledTimes(1);
  expect(values.get(DEPARTURE_KEY)).toEqual({
    request: 'request-001',
    phase: 'formed',
    at: choice.at,
    answered: true,
  });
  stop();
  set(null);
  await departures.status();
  expect(values.get(DEPARTURE_KEY)).toBeNull();
  expect(listener).toHaveBeenCalledTimes(1);
});

it('restores the hint for this account and never revives an expired request', async () => {
  for (const [phase, hour, minute, visible] of [
    ['waiting', 21, 45, true],
    ['expired', 23, 0, false],
    ['formed', 23, 5, true],
    ['feedback', 24, 20, false],
  ] as const) {
    const { services, values, server } = departureFixture(() =>
      at(hour, minute),
    );
    const hint = { request: 'own', at: choice.at, phase, answered: false };
    values.set(DEPARTURE_KEY, hint);
    await services.departures.load();
    expect(services.departures.getSnapshot()).toEqual({
      scope: 'account-1',
      hint: visible ? hint : null,
    });
    expect(server.status).not.toHaveBeenCalled();
  }
});

it('a slow or aborted poll cannot replace a newer acceptance', async () => {
  const { server, services } = departureFixture();
  const { departures } = services;
  const controller = new AbortController();
  server.status.mockImplementationOnce(async () => {
    await departures.act(choice);
    return { departure: null, pushAvailable: false };
  });
  await departures.status();
  expect(departures.getSnapshot()?.hint?.phase).toBe('waiting');
  controller.abort();
  server.status.mockResolvedValueOnce({
    departure: formed(),
    pushAvailable: true,
  });
  await departures.status({ signal: controller.signal });
  expect(departures.getSnapshot()?.hint?.phase).toBe('waiting');
});

it('the previous account cannot save its departure after an identity change', async () => {
  const { account, services, values, server } = departureFixture();
  server.act.mockImplementationOnce(async () => {
    account.scope = 'account-2';
    return { departure: waiting(), pushAvailable: true };
  });
  await services.departures.act(choice);
  expect(services.departures.getSnapshot()).toBeNull();
  expect(values.has(DEPARTURE_KEY)).toBe(false);
});

it('logout detaches even when leaving the active departure fails', async () => {
  const { server, services } = departureFixture();
  await services.departures.act(choice);
  server.act.mockRejectedValueOnce(new Error('offline'));
  await services.departures.clear();
  expect(server.act).toHaveBeenLastCalledWith({
    action: 'leave',
    request: 'request-001',
  });
  expect(services.departures.getSnapshot()).toBeNull();
});
