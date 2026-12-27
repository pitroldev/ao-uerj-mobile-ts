import { AxiosError, type AxiosResponse } from 'axios';
import { AppError } from '@root/shared/errors/AppError';
import { room, T3, T5 } from '@root/test-utils/rooms';
import type { PrivateApiHttpClient } from '../index';
import { createRoomsServer } from '../rooms';

const rejected = (status: number) =>
  new AxiosError('request failed', 'ERR_BAD_RESPONSE', undefined, undefined, {
    status,
    statusText: '',
    data: {},
    headers: {},
    config: {},
  } as AxiosResponse);

const OPTION = {
  segments: [room('5098 F'), room('LEE 09', T5)],
  others: 3,
  mine: false,
};
const DAY = {
  subject: '1388',
  class: 1,
  day: 4,
  start: T3,
  options: [OPTION],
};
const TERM = { period: '2026.2', until: '2027-04-17' };

function setup(data: unknown = { days: [DAY] }) {
  const client: jest.Mocked<PrivateApiHttpClient> = {
    get: jest.fn().mockResolvedValue({ data }),
    post: jest.fn().mockResolvedValue({ data: '' }),
  };
  return { client, server: createRoomsServer(client) };
}

it('asks for the whole term, without saying which classes are the student’s', async () => {
  const { client, server } = setup();
  await expect(server.list('2026.2')).resolves.toEqual([
    { subject: '1388', classNumber: 1, day: 4, start: T3, options: [OPTION] },
  ]);
  expect(client.get.mock.calls).toEqual([['/v2/rooms?term=2026.2']]);
});

it('sends the rooms, and takes an answer back with no room', async () => {
  const { client, server } = setup();
  const day = { subject: '1388', classNumber: 1, day: 4, start: T3 };
  await server.answer(TERM, [{ ...day, segments: OPTION.segments }]);
  await server.answer({ ...TERM, until: null }, [{ ...day, segments: [] }]);
  const sent = { subject: '1388', class: 1, day: 4, start: T3 };
  expect(client.post.mock.calls).toEqual([
    [
      '/v2/rooms',
      {
        term: '2026.2',
        until: '2027-04-17',
        answers: [{ ...sent, segments: OPTION.segments }],
      },
    ],
    ['/v2/rooms', { term: '2026.2', answers: [{ ...sent, segments: [] }] }],
  ]);
});

it.each([
  ['nothing', null],
  ['no days', {}],
  ['a class without number', { days: [{ ...DAY, class: '1' }] }],
  ['a negative time', { days: [{ ...DAY, start: -1 }] }],
  ['no options', { days: [{ ...DAY, options: undefined }] }],
  [
    'a room that is not a text',
    {
      days: [
        {
          ...DAY,
          options: [{ ...OPTION, segments: [{ from: T3, rooms: [5098] }] }],
        },
      ],
    },
  ],
])('refuses an answer with %s', async (_, data) => {
  await expect(setup(data).server.list('2026.2')).rejects.toMatchObject({
    code: 'SERVICE_UNAVAILABLE',
  });
});

it('tells what the server refuses from what can be sent again', async () => {
  const { client, server } = setup();
  for (const [error, code] of [
    [new AxiosError('offline'), 'NETWORK'],
    [rejected(400), 'INVALID_INPUT'],
    [rejected(409), 'INVALID_INPUT'],
    [rejected(429), 'RATE_LIMITED'],
    [rejected(503), 'SERVICE_UNAVAILABLE'],
    [new AppError('STUDENT_BANNED'), 'STUDENT_BANNED'],
  ] as const) {
    client.post.mockRejectedValueOnce(error);
    await expect(server.answer(TERM, [])).rejects.toMatchObject({ code });
  }
});
