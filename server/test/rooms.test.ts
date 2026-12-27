import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, test } from 'node:test';

import { createServer, type Server } from '../src/composition.ts';
import { createPortalWatch } from '../src/modules/portal/application.ts';
import { createRooms } from '../src/modules/rooms/application.ts';
import {
  checkRoom,
  checkSegments,
  expiryOf,
  ROOM_LIMITS,
  ROOM_LIST_CACHE_MS,
  segmentsKey,
  type ClassDay,
  type RoomSegment,
} from '../src/modules/rooms/domain.ts';
import { DomainError } from '../src/shared/errors.ts';
import { memoryRooms } from './roomsSupport.ts';
import {
  manualClock,
  memoryAttachments,
  memoryRepositories,
  silentLogger,
  switchableDatabase,
  testConfig,
} from './support.ts';
import { privateKeyEntry, signingKeys } from './tokens.ts';

/*
 * As salas que a turma anota: cada aluno responde uma vez por aula, a lista
 * junta as respostas iguais e nunca diz quem respondeu.
 */

const DAY = 24 * 60 * 60 * 1000;
/** Segunda, 23/11/2026, 14h10 em São Paulo. */
const MONDAY = Date.UTC(2026, 10, 23, 17, 10);
const TERM = '2026.2';
const UNTIL = '2027-04-17';

const marina = { studentId: 'marina' };
const lucas = { studentId: 'lucas' };
const bruna = { studentId: 'bruna' };

/** Eletrônica I, turma 1: terça às 14:20 e quinta às 14:20. */
const TUESDAY: ClassDay = {
  subject: '508',
  classNumber: 1,
  day: 2,
  start: 860,
};
const THURSDAY: ClassDay = { ...TUESDAY, day: 4 };

const same = (room: string): RoomSegment[] => [{ from: 860, rooms: [room] }];

const code = (promise: Promise<unknown>) =>
  promise.then(
    () => 'ok',
    (err: unknown) => (err instanceof DomainError ? err.code : String(err)),
  );

function roomsAt(start = MONDAY) {
  const clock = manualClock(start);
  const memory = memoryRooms();
  const rooms = createRooms({ answers: memory.repository, now: clock.now });
  const say = (
    who: { studentId: string },
    day: ClassDay,
    segments: RoomSegment[],
    until: string | null = UNTIL,
  ) =>
    rooms.answer({ term: TERM, until, answers: [{ ...day, segments }] }, who);
  return { rooms, clock, memory, say };
}

test('a room seen by the class has a number, no contact and at most 40 characters', () => {
  assert.equal(checkRoom('  Sala   5098  F '), 'Sala 5098 F');
  assert.equal(checkRoom('Lab. 3-A (2º andar)'), 'Lab. 3-A (2º andar)');
  assert.equal(checkRoom('Auditório 71'), 'Auditório 71');
  for (const text of [
    '',
    '   ',
    'Auditório',
    '5'.repeat(41),
    '21 99999-9999',
    'me chama no zap 21',
    'http://a.b/1',
    'fulano@1',
    '5098 <b>',
    '5098\u0000',
  ])
    assert.throws(() => checkRoom(text), DomainError, JSON.stringify(text));
});

test('the same rooms written in other ways are the same answer', () => {
  const key = (...rooms: string[]) => segmentsKey([{ from: 860, rooms }]);
  assert.equal(key('Sala 5098-f'), key('5098 F'));
  assert.equal(key('LEE 09'), key('lee 9'));
  assert.equal(key('Auditório 71'), key('auditorio 71'));
  // variando sem hora certa, a ordem não importa
  assert.equal(key('5098 F', 'LEE 09'), key('LEE 09', '5098 F'));
  assert.notEqual(key('5098 F'), key('5098 D'));
  assert.notEqual(key('LEE 10'), key('LEE 1'));
  // a mesma sala a partir de outra hora é outra resposta
  assert.notEqual(
    segmentsKey([{ from: 860, rooms: ['5098 F'] }]),
    segmentsKey([{ from: 970, rooms: ['5098 F'] }]),
  );
});

test('the segments go in order, from the start of the class, with up to 3 rooms', () => {
  const two: RoomSegment[] = [
    { from: 860, rooms: ['5098 F'] },
    { from: 970, rooms: ['LEE 09', ' lee 9 '] },
  ];
  assert.deepEqual(checkSegments(860, two), [
    { from: 860, rooms: ['5098 F'] },
    { from: 970, rooms: ['LEE 09'] },
  ]);
  // a sala do começo pode não ter sido informada
  assert.deepEqual(checkSegments(860, [{ from: 970, rooms: ['LEE 09'] }]), [
    { from: 970, rooms: ['LEE 09'] },
  ]);
  assert.deepEqual(checkSegments(860, []), []);
  const refused: RoomSegment[][] = [
    [{ from: 850, rooms: ['5098 F'] }],
    [two[1], two[0]],
    [two[0], two[0]],
    [{ from: 860, rooms: [] }],
    [{ from: 1440, rooms: ['5098 F'] }],
    [
      { from: 860, rooms: ['1 A', '2 A'] },
      { from: 970, rooms: ['3 A', '4 A'] },
    ],
  ];
  for (const segments of refused)
    assert.throws(
      () => checkSegments(860, segments),
      DomainError,
      JSON.stringify(segments),
    );
});

test('an answer lasts until the last day of the term, within bounds', () => {
  const now = new Date(MONDAY);
  assert.deepEqual(
    expiryOf(UNTIL, now),
    new Date(Date.UTC(2027, 3, 18, 2, 59, 59)),
  );
  // o app não sabe, ou diz um dia que não existe: seis meses
  assert.deepEqual(expiryOf(null, now), new Date(MONDAY + 180 * DAY));
  assert.deepEqual(expiryOf('2027-13-45', now), new Date(MONDAY + 180 * DAY));
  // o período já acabou ou não tem fim
  assert.deepEqual(expiryOf('2026-07-01', now), new Date(MONDAY + DAY));
  assert.deepEqual(expiryOf('2099-01-01', now), new Date(MONDAY + 215 * DAY));
});

test('the class sees the room and how many said it, never who', async () => {
  const { rooms, say } = roomsAt();
  await say(marina, TUESDAY, same('5098 F'));
  assert.deepEqual(await rooms.list(TERM, marina), [
    {
      ...TUESDAY,
      options: [{ segments: same('5098 F'), others: 0, mine: true }],
    },
  ]);
  assert.deepEqual(await rooms.list(TERM, lucas), [
    {
      ...TUESDAY,
      options: [{ segments: same('5098 F'), others: 1, mine: false }],
    },
  ]);

  // lucas confirma, com o jeito dele de escrever: fica o de quem anotou
  await say(lucas, TUESDAY, same('sala 5098-f'));
  assert.deepEqual((await rooms.list(TERM, bruna))[0].options, [
    { segments: same('5098 F'), others: 2, mine: false },
  ]);
  assert.deepEqual((await rooms.list(TERM, lucas))[0].options, [
    { segments: same('5098 F'), others: 1, mine: true },
  ]);
  assert.doesNotMatch(
    JSON.stringify(await rooms.list(TERM, bruna)),
    /marina|lucas/,
  );
});

test('with different answers, the most given comes first, and the newest on a tie', async () => {
  const { rooms, clock, say } = roomsAt();
  await say(marina, TUESDAY, same('5098 F'));
  clock.advance(1000);
  await say(lucas, TUESDAY, same('6029 F'));
  const roomsOf = async (who: { studentId: string }) =>
    (await rooms.list(TERM, who))[0].options.map(option => [
      option.segments[0].rooms[0],
      option.others,
      option.mine,
    ]);
  assert.deepEqual(await roomsOf(bruna), [
    ['6029 F', 1, false],
    ['5098 F', 1, false],
  ]);
  clock.advance(1000);
  await say(bruna, TUESDAY, same('5098 F'));
  assert.deepEqual(await roomsOf(bruna), [
    ['5098 F', 1, true],
    ['6029 F', 1, false],
  ]);

  // as três mais dadas, e a do próprio aluno mesmo depois delas
  clock.advance(1000);
  for (const [index, room] of ['1010 A', '2020 B', '3030 C'].entries())
    for (const copy of ['a', 'b'])
      await say({ studentId: `${index}${copy}` }, TUESDAY, same(room));
  assert.equal((await roomsOf({ studentId: 'outro' })).length, 3);
  assert.deepEqual((await roomsOf(lucas)).at(-1), ['6029 F', 0, true]);
  assert.equal((await roomsOf(lucas)).length, 4);
});

test('a new answer replaces the previous one, and an empty one takes it back', async () => {
  const { rooms, say } = roomsAt();
  await rooms.answer(
    {
      term: TERM,
      until: UNTIL,
      answers: [
        { ...TUESDAY, segments: same('5098 F') },
        {
          ...THURSDAY,
          segments: [
            { from: 860, rooms: ['5098 F'] },
            { from: 970, rooms: ['LEE 09'] },
          ],
        },
      ],
    },
    marina,
  );
  await say(marina, TUESDAY, same('6029 F'));
  assert.deepEqual(
    (await rooms.list(TERM, lucas)).map(day => [
      day.day,
      day.options.map(option => segmentsKey(option.segments)),
    ]),
    [
      [2, ['860=6029F']],
      [4, ['860=5098F|970=LEE9']],
    ],
  );
  await say(marina, TUESDAY, []);
  await say(marina, THURSDAY, []);
  assert.deepEqual(await rooms.list(TERM, lucas), []);
  // retirar de novo não é erro
  await say(marina, THURSDAY, []);
});

test('the list ends with the term, and only the terms around now exist', async () => {
  const { rooms, clock, say } = roomsAt();
  await say(marina, TUESDAY, same('5098 F'), '2026-12-01');
  await say(lucas, THURSDAY, same('5098 F'));
  assert.equal((await rooms.list(TERM, bruna)).length, 2);
  clock.advance(10 * DAY);
  assert.deepEqual(
    (await rooms.list(TERM, bruna)).map(day => day.day),
    [4],
  );
  assert.deepEqual(await rooms.list('2024.1', bruna), []);
  assert.deepEqual(await rooms.list('2026.1', bruna), []);
  assert.equal(
    await code(
      rooms.answer(
        {
          term: '2031.1',
          until: null,
          answers: [{ ...TUESDAY, segments: same('5098 F') }],
        },
        marina,
      ),
    ),
    'invalid_request',
  );
});

test('everyone reads the same list for half a minute, and an answer renews it', async () => {
  const { rooms, clock, memory, say } = roomsAt();
  await say(marina, TUESDAY, same('5098 F'));
  await Promise.all([rooms.list(TERM, lucas), rooms.list(TERM, bruna)]);
  assert.equal(memory.reads.term, 1);
  clock.advance(ROOM_LIST_CACHE_MS - 1);
  await rooms.list(TERM, marina);
  assert.equal(memory.reads.term, 1);
  clock.advance(1);
  await rooms.list(TERM, marina);
  assert.equal(memory.reads.term, 2);
  await say(lucas, TUESDAY, same('5098 F'));
  assert.equal((await rooms.list(TERM, marina))[0].options[0].others, 1);
  assert.equal(memory.reads.term, 3);
});

test('a student answers for at most 60 classes of the week', async () => {
  const { rooms } = roomsAt();
  const answers = Array.from(
    { length: ROOM_LIMITS.perStudent },
    (_, index) => ({
      ...TUESDAY,
      subject: String(index + 1),
      segments: same('5098 F'),
    }),
  );
  await rooms.answer({ term: TERM, until: UNTIL, answers }, marina);
  const more = (subject: string, segments: RoomSegment[]) =>
    rooms.answer(
      {
        term: TERM,
        until: UNTIL,
        answers: [{ ...TUESDAY, subject, segments }],
      },
      marina,
    );
  assert.equal(await code(more('999', same('5098 F'))), 'room_limit');
  // trocar uma que já existe não conta, e retirar abre lugar
  assert.equal(await code(more('1', same('6029 F'))), 'ok');
  assert.equal(await code(more('1', [])), 'ok');
  assert.equal(await code(more('999', same('5098 F'))), 'ok');
});

test('the moderation sees who said each room, the newest first, and can take a room out', async () => {
  const { rooms, clock, say } = roomsAt();
  await say(marina, TUESDAY, same('5098 F'));
  clock.advance(1000);
  await say(lucas, THURSDAY, same('5098 F'));
  clock.advance(1000);
  await say(bruna, TUESDAY, same('6029 F'));
  clock.advance(1000);
  await say(lucas, TUESDAY, same('6029-f'));
  const review = await rooms.review();
  assert.deepEqual(
    review.map(room => [
      room.term,
      room.day,
      segmentsKey(room.segments),
      room.said.map(item => item.student),
      room.others,
    ]),
    [
      [TERM, 2, '860=6029F', ['lucas', 'bruna'], 1],
      [TERM, 4, '860=5098F', ['lucas'], 0],
      [TERM, 2, '860=5098F', ['marina'], 1],
    ],
  );
  assert.match(review[0].id, /^[\w-]{16}$/);
  // sai para todos os que disseram, e só naquela aula
  assert.equal(await rooms.remove(review[0].id), 2);
  assert.equal(await rooms.remove(review[0].id), 0);
  assert.deepEqual(
    (await rooms.list(TERM, lucas))[0].options.map(option => option.segments),
    [same('5098 F')],
  );
  await rooms.dropStudent('marina');
  assert.deepEqual(
    (await rooms.list(TERM, lucas)).map(day => day.day),
    [4],
  );
});

/* ---------------------------------------------------------------- rotas */

const [key] = signingKeys(1);
const DATA_KEY = randomBytes(32);
const ADMIN_TOKEN = 'token-de-administracao-com-folga';
const opened: Server[] = [];

after(async () => {
  await Promise.all(opened.map(server => server.stop()));
});

async function serve() {
  const memory = memoryRepositories();
  const server = createServer(
    testConfig({
      PRIVATE_TOKEN_KEYS: privateKeyEntry(key),
      TOKEN_ATTESTATION: 'development',
      STUDENT_DATA_KEY: DATA_KEY.toString('base64'),
      ADMIN_TOKEN,
    }),
    silentLogger,
    {
      database: switchableDatabase().database,
      repositories: memory.repositories,
      attachments: memoryAttachments().store,
      portal: createPortalWatch({ probe: async () => 200 }),
      push: null,
    },
  );
  opened.push(server);
  const { port } = await server.start(0);
  const call = async (
    method: 'GET' | 'POST',
    path: string,
    headers: Record<string, string> = {},
    json?: object,
  ) => {
    const init: RequestInit = {
      method,
      headers: {
        ...(json ? { 'content-type': 'application/json' } : {}),
        ...headers,
      },
    };
    if (json) init.body = JSON.stringify(json);
    const response = await fetch(
      `http://127.0.0.1:${port}/aouerj/v2${path}`,
      init,
    );
    const text = await response.text();
    // o corpo como cada passo o confere
    const body: any = text ? JSON.parse(text) : null;
    return { status: response.status, response, body };
  };
  const signIn = async (matricula: string, name: string) => {
    const challenge = await call('GET', '/students/challenge');
    const session = await call(
      'POST',
      '/students/session',
      {},
      {
        challenge: challenge.body.challenge,
        installation: randomBytes(32).toString('base64url'),
        integrityToken: 'development',
        matricula,
        name,
      },
    );
    assert.equal(session.status, 201);
    return { authorization: `Student ${session.body.session}` };
  };
  /** Uma página da administração, com o cookie do login. */
  let cookie = '';
  const admin = async (path: string, form?: Record<string, string>) => {
    const init: RequestInit = { redirect: 'manual', headers: { cookie } };
    if (form)
      Object.assign(init, {
        method: 'POST',
        body: new URLSearchParams(form),
      });
    const response = await fetch(
      `http://127.0.0.1:${port}/aouerj/admin${path}`,
      init,
    );
    cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    return { status: response.status, response, text: await response.text() };
  };
  return { server, call, signIn, admin, memory };
}

/** O período de hoje, para o relógio de verdade das rotas. */
const YEAR = new Date().getUTCFullYear();
const NOW_TERM = `${YEAR}.1`;
const ANSWER = {
  subject: '508',
  class: 1,
  day: 4,
  start: 860,
  segments: [
    { from: 860, rooms: ['5098 F'] },
    { from: 970, rooms: ['LEE 09'] },
  ],
};
const REQUEST = { term: NOW_TERM, answers: [ANSWER] };

test('the routes: only with the session, from noting to a ban', async () => {
  const { call, signIn, memory, server } = await serve();
  const path = `/rooms?term=${NOW_TERM}`;
  assert.equal((await call('GET', path)).status, 401);
  assert.equal((await call('POST', '/rooms', {}, REQUEST)).status, 401);

  const session = await signIn('201810012345', 'MARINA COSTA');
  const empty = await call('GET', path, session);
  assert.equal(empty.status, 200);
  assert.equal(empty.response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(empty.body, { days: [] });

  const noted = await call('POST', '/rooms', session, {
    ...REQUEST,
    until: `${YEAR + 1}-01-15`,
  });
  assert.equal(noted.status, 204);
  assert.equal(noted.body, null);
  const colleague = await signIn('201810012346', 'LUCAS SOUZA');
  assert.deepEqual((await call('GET', path, colleague)).body, {
    days: [
      {
        subject: '508',
        class: 1,
        day: 4,
        start: 860,
        options: [{ segments: ANSWER.segments, others: 1, mine: false }],
      },
    ],
  });
  assert.equal((await call('POST', '/rooms', colleague, REQUEST)).status, 204);
  assert.deepEqual((await call('GET', path, session)).body.days[0].options, [
    { segments: ANSWER.segments, others: 1, mine: true },
  ]);

  const [first] = memory.data.roomAnswers.values();
  await server.services.students.ban(first.student, 7, 'teste');
  assert.equal(memory.data.roomAnswers.size, 1);
});

test('the moderation area shows who said each room and takes it out of the list', async () => {
  const { call, signIn, admin } = await serve();
  const session = await signIn('201810012345', 'MARINA COSTA');
  await call('POST', '/rooms', session, REQUEST);
  assert.equal((await admin('/salas')).status, 401);
  await admin('/entrar', { token: ADMIN_TOKEN });

  const page = await admin('/salas');
  assert.equal(page.status, 200);
  assert.match(page.text, /5098 F, depois LEE 09 \(16:10\)/);
  assert.match(page.text, /Disciplina 508, turma 1 · qui, 14:20/);
  assert.match(page.text, /Marina Costa/);
  assert.match(page.text, /201810012345/);
  const id = /\/admin\/salas\/([\w-]{16})\/tirar/.exec(page.text)?.[1];
  const csrf = /name="csrf" value="([^"]+)"/.exec(page.text)?.[1] ?? '';

  assert.equal((await admin(`/salas/${id}/tirar`, { csrf: 'x' })).status, 403);
  const removed = await admin(`/salas/${id}/tirar`, { csrf });
  assert.equal(removed.status, 303);
  const emptied = await admin(
    removed.response.headers.get('location')!.replace('/aouerj/admin', ''),
  );
  assert.match(emptied.text, /Saiu da lista/);
  assert.match(emptied.text, /Nenhuma sala anotada/);
  assert.deepEqual(
    (await call('GET', `/rooms?term=${NOW_TERM}`, session)).body,
    { days: [] },
  );
  const again = await admin(`/salas/${id}/tirar`, { csrf });
  assert.match(again.response.headers.get('location') ?? '', /feito=sumiu/);
});

test('the routes refuse what is not a term, a class or a room', async () => {
  const { call, signIn, memory } = await serve();
  const session = await signIn('201810012345', 'MARINA COSTA');
  for (const query of ['', '?term=', '?term=2026', '?term=current'])
    assert.equal(
      (await call('GET', `/rooms${query}`, session)).status,
      400,
      query,
    );
  const day = (patch: object) => ({
    ...REQUEST,
    answers: [{ ...ANSWER, ...patch }],
  });
  const refused: object[] = [
    {},
    { ...REQUEST, term: 'current' },
    { ...REQUEST, term: '2019.1' },
    { ...REQUEST, until: '15/01/2027' },
    { ...REQUEST, answers: [] },
    { ...REQUEST, answers: Array(61).fill(ANSWER) },
    { ...REQUEST, answers: [null] },
    day({ subject: 'IME01-00508' }),
    day({ class: '1' }),
    day({ day: 0 }),
    day({ day: 8 }),
    day({ start: -1 }),
    day({ start: 860.5 }),
    day({ segments: undefined }),
    day({ segments: [{ from: 860 }] }),
    day({ segments: [{ from: 860, rooms: [] }] }),
    day({ segments: [{ from: 860, rooms: [5098] }] }),
    day({ segments: [{ from: 860, rooms: ['Auditório'] }] }),
    day({ segments: [{ from: 860, rooms: ['21 99999-9999'] }] }),
    day({ segments: [{ from: 800, rooms: ['5098 F'] }] }),
    day({ segments: Array(4).fill({ from: 860, rooms: ['5098 F'] }) }),
  ];
  for (const json of refused) {
    const answer = await call('POST', '/rooms', session, json);
    assert.equal(answer.status, 400, JSON.stringify(json));
    assert.equal(answer.body.error, 'invalid_request');
  }
  assert.equal(memory.data.roomAnswers.size, 0);
});
