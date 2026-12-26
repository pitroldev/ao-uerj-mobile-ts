import { AxiosError, type AxiosResponse } from 'axios';
import { SeatAlertLimitError } from '@root/modules/seat-alerts/domain/seatAlerts';
import { AppError } from '@root/shared/errors/AppError';
import type { PrivateApiHttpClient } from '../index';
import { createSeatAlertsServer } from '../seatAlerts';

const rejected = (status: number, error?: string) =>
  new AxiosError('request failed', 'ERR_BAD_RESPONSE', undefined, undefined, {
    status,
    statusText: '',
    data: error ? { error, message: '' } : {},
    headers: {},
    config: {},
  } as AxiosResponse);

const ALERT = {
  subject: '1388',
  name: 'Cálculo III',
  class: 2,
  expiresAt: '2027-01-09T17:00:00.000Z',
  seats: {
    available: 40,
    taken: 39,
    readAt: '2026-12-26T17:00:00.000Z',
    openedAt: '2026-12-26T16:50:00.000Z',
  },
};
const LIST = { alerts: [ALERT], watched: ['1388', '10892'] };
const READ = {
  alerts: [
    {
      subjectId: '1388',
      subjectName: 'Cálculo III',
      classNumber: 2,
      expiresAt: Date.parse(ALERT.expiresAt),
      seats: {
        available: 40,
        taken: 39,
        readAt: Date.parse(ALERT.seats.readAt),
        openedAt: Date.parse(ALERT.seats.openedAt),
      },
    },
  ],
  watched: ['1388', '10892'],
};

function setup(data: unknown = LIST) {
  const client: jest.Mocked<PrivateApiHttpClient> = {
    get: jest.fn().mockResolvedValue({ data }),
    post: jest.fn().mockResolvedValue({ data }),
  };
  return { client, server: createSeatAlertsServer(client) };
}

it('reads the alerts and the subjects someone waits for', async () => {
  const { client, server } = setup();
  await expect(server.list()).resolves.toEqual(READ);
  expect(client.get).toHaveBeenCalledWith('/v2/seat-alerts');
});

it('reads a class nobody has read yet, and one that is full', async () => {
  const { server } = setup({
    alerts: [
      { ...ALERT, seats: null },
      { ...ALERT, class: 3, seats: { ...ALERT.seats, openedAt: null } },
    ],
    watched: [],
  });
  const { alerts } = await server.list();
  expect(alerts.map(alert => alert.seats?.openedAt)).toEqual([undefined, null]);
});

it('shortens a name longer than the server takes', async () => {
  const { client, server } = setup();
  await server.ask({
    subjectId: '1388',
    subjectName: 'a'.repeat(200),
    classNumber: 2,
    token: null,
  });
  expect(client.post).toHaveBeenCalledWith('/v2/seat-alerts', {
    subject: '1388',
    name: 'a'.repeat(120),
    class: 2,
  });
});

it('turns an alert on, with the push token only on the iPhone', async () => {
  const { client, server } = setup();
  const request = {
    subjectId: '1388',
    subjectName: 'Cálculo III',
    classNumber: 2,
  };
  const body = { subject: '1388', name: 'Cálculo III', class: 2 };
  await expect(server.ask({ ...request, token: null })).resolves.toEqual(READ);
  await server.ask({ ...request, token: 'ab12' });
  expect(client.post.mock.calls).toEqual([
    ['/v2/seat-alerts', body],
    [
      '/v2/seat-alerts',
      { ...body, device: { platform: 'ios', token: 'ab12' } },
    ],
  ]);
});

it('sends the seats without anything else from the page', async () => {
  const { client, server } = setup();
  await server.report({
    subjectId: '1388',
    classes: [{ classNumber: 2, available: 40, taken: 39 }],
    seen: true,
  });
  expect(client.post).toHaveBeenCalledWith('/v2/seat-alerts/readings', {
    subject: '1388',
    classes: [{ class: 2, available: 40, taken: 39 }],
    seen: true,
  });
});

it('turns off one alert, or all of them, and renews the token', async () => {
  const { client, server } = setup();
  await expect(
    server.cancel({ subjectId: '1388', classNumber: 2 }),
  ).resolves.toEqual(READ);
  await server.leave();
  await server.setDevice('ab12');
  expect(client.post.mock.calls).toEqual([
    ['/v2/seat-alerts/cancel', { subject: '1388', class: 2 }],
    ['/v2/seat-alerts/leave', {}],
    ['/v2/seat-alerts/device', { platform: 'ios', token: 'ab12' }],
  ]);
});

it('takes its turn to read', async () => {
  const { client, server } = setup({ ...LIST, read: ['1388'] });
  await expect(server.takeTurn(true)).resolves.toEqual({
    ...READ,
    read: ['1388'],
  });
  expect(client.post).toHaveBeenCalledWith('/v2/seat-alerts/turn', {
    read: true,
  });
});

it.each([
  ['nothing', null],
  ['no alerts', { watched: [] }],
  ['no subjects', { alerts: [] }],
  ['a class without number', { ...LIST, alerts: [{ ...ALERT, class: '2' }] }],
  [
    'a date that is not one',
    { ...LIST, alerts: [{ ...ALERT, expiresAt: '' }] },
  ],
  [
    'negative seats',
    { ...LIST, alerts: [{ ...ALERT, seats: { ...ALERT.seats, taken: -1 } }] },
  ],
])('refuses an answer with %s', async (_, data) => {
  const { server } = setup(data);
  await expect(server.list()).rejects.toMatchObject({
    code: 'SERVICE_UNAVAILABLE',
  });
});

it('explains what went wrong', async () => {
  const { client, server } = setup();
  const target = { subjectId: '1388', classNumber: 2 };
  client.post.mockRejectedValueOnce(rejected(409, 'seat_alert_limit'));
  await expect(server.cancel(target)).rejects.toBeInstanceOf(
    SeatAlertLimitError,
  );
  for (const [error, code] of [
    [new AxiosError('offline'), 'NETWORK'],
    [rejected(429), 'RATE_LIMITED'],
    [rejected(503, 'push_unavailable'), 'SERVICE_UNAVAILABLE'],
    [new AppError('STUDENT_BANNED'), 'STUDENT_BANNED'],
  ] as const) {
    client.post.mockRejectedValueOnce(error);
    await expect(server.cancel(target)).rejects.toMatchObject({ code });
  }
});
