import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, test } from 'node:test';

import { createServer, type Server } from '../src/composition.ts';
import { createPortalWatch } from '../src/modules/portal/application.ts';
import { createSeatAlerts } from '../src/modules/seat-alerts/application.ts';
import {
  nextReading,
  SEAT_ALERT_LIMITS,
  type ClassSeats,
} from '../src/modules/seat-alerts/domain.ts';
import { DomainError } from '../src/shared/errors.ts';
import type {
  PushDevice,
  PushMessage,
  PushResult,
  PushSender,
  WakeMessage,
} from '../src/shared/push.ts';
import {
  manualClock,
  memoryAttachments,
  memoryRepositories,
  memorySeatAlerts,
  silentLogger,
  switchableDatabase,
  testConfig,
} from './support.ts';
import { privateKeyEntry, signingKeys } from './tokens.ts';

/*
 * O aviso de vaga: os celulares leem as vagas no Aluno Online, o servidor
 * junta os números e avisa quem espera, uma vez por vaga aberta.
 */

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const TOKEN = 'ab'.repeat(32);
const OTHER_TOKEN = 'cd'.repeat(32);
const IPHONE: PushDevice = { platform: 'ios', token: TOKEN };
const OTHER_IPHONE: PushDevice = { platform: 'ios', token: OTHER_TOKEN };

/** Segunda, 23/11/2026, 14h10 em São Paulo. */
const MONDAY = Date.UTC(2026, 10, 23, 17, 10);
/** A mesma segunda, 21h50 e 22h30 em São Paulo. */
const EVENING = Date.UTC(2026, 10, 24, 0, 50);
const NIGHT = Date.UTC(2026, 10, 24, 1, 30);
/** A terça, 7h05 em São Paulo. */
const MORNING = Date.UTC(2026, 10, 24, 10, 5);

const marina = { studentId: 'marina' };
const lucas = { studentId: 'lucas' };
const bruna = { studentId: 'bruna' };

const CALCULUS = '1388';
const PHYSICS = '2057';

const calculus = (classNumber: number, device: PushDevice | null = null) => ({
  subject: CALCULUS,
  name: 'Cálculo III',
  classNumber,
  device,
});
const physics = (classNumber: number, device: PushDevice | null = null) => ({
  subject: PHYSICS,
  name: 'Física III',
  classNumber,
  device,
});

/** As turmas 1 e 2, com 40 vagas cada. */
const seats = (first: number, second: number): ClassSeats[] => [
  { number: 1, available: 40, taken: first },
  { number: 2, available: 40, taken: second },
];

const code = (promise: Promise<unknown>) =>
  promise.then(
    () => 'ok',
    (err: unknown) => (err instanceof DomainError ? err.code : String(err)),
  );

/** O push de mentira: guarda os alertas e os silenciosos. */
function fakePush(results: PushResult[] = []) {
  const alerts: { device: PushDevice; message: PushMessage }[] = [];
  const wakes: { device: PushDevice; message: WakeMessage }[] = [];
  const sender: PushSender = {
    async send(device, message) {
      alerts.push({ device, message });
      return results.shift() ?? 'sent';
    },
    async wake(device, message) {
      wakes.push({ device, message });
      return results.shift() ?? 'sent';
    },
  };
  return { alerts, wakes, sender };
}

function seatsAt(start = MONDAY, push: PushSender | null = fakePush().sender) {
  const clock = manualClock(start);
  const memory = memorySeatAlerts();
  const portal = { down: false };
  const seatAlerts = createSeatAlerts({
    alerts: memory.alertRepository,
    readings: memory.readingRepository,
    push,
    portalDown: () => portal.down,
    now: clock.now,
  });
  /** O relógio manual só anda para a frente: vai até `time`. */
  const moveTo = (time: number) => clock.advance(time - clock.now());
  /** Um celular leu as turmas 1 e 2 (com o app na tela ou não). */
  const read = (
    first: number,
    second: number,
    { by = bruna, seen = false, subject = CALCULUS } = {},
  ) => seatAlerts.report({ subject, classes: seats(first, second), seen }, by);
  return { seatAlerts, clock, memory, portal, moveTo, read };
}

test('each opening has one start: it stays while the seat is open and ends when the class fills up', () => {
  const at = (minutes: number) => new Date(MONDAY + minutes * MINUTE);
  const full = nextReading(CALCULUS, null, seats(40, 40), at(0));
  assert.deepEqual(
    full.classes.map(item => item.openedAt),
    [null, null],
  );
  const open = nextReading(CALCULUS, full, seats(40, 39), at(10));
  assert.deepEqual(open.classes[1], {
    number: 2,
    available: 40,
    taken: 39,
    openedAt: at(10),
  });
  // outra vaga na mesma turma ainda é a mesma abertura
  const still = nextReading(CALCULUS, open, seats(40, 37), at(20));
  assert.deepEqual(still.classes[1]?.openedAt, at(10));
  const filled = nextReading(CALCULUS, still, seats(40, 40), at(30));
  assert.equal(filled.classes[1]?.openedAt, null);
  const again = nextReading(CALCULUS, filled, seats(40, 39), at(40));
  assert.deepEqual(again.classes[1]?.openedAt, at(40));
});

test('the student sees the alert, the last seats read and the subjects someone waits for', async () => {
  const { seatAlerts, clock, read, memory } = seatsAt();
  assert.deepEqual(await seatAlerts.mine(marina), { alerts: [], watched: [] });
  assert.deepEqual(await seatAlerts.ask(calculus(2), marina), {
    alerts: [
      {
        subject: CALCULUS,
        name: 'Cálculo III',
        classNumber: 2,
        expiresAt: new Date(MONDAY + 14 * DAY),
        seats: null,
      },
    ],
    watched: [CALCULUS],
  });
  // quem não espera nada também vê o que é esperado, para ajudar
  assert.deepEqual(await seatAlerts.mine(bruna), {
    alerts: [],
    watched: [CALCULUS],
  });

  await read(40, 40);
  const [full] = (await seatAlerts.mine(marina)).alerts;
  assert.deepEqual(full?.seats, {
    number: 2,
    available: 40,
    taken: 40,
    readAt: new Date(MONDAY),
    openedAt: null,
  });
  clock.advance(5 * MINUTE);
  await read(40, 39);
  const openedAt = new Date(clock.now());
  const [open] = (await seatAlerts.mine(marina)).alerts;
  assert.deepEqual(open?.seats?.openedAt, openedAt);
  assert.equal(open?.seats?.taken, 39);

  // uma hora depois sem ninguém ler, a vaga já não é certa
  clock.advance(HOUR + MINUTE);
  const [old] = (await seatAlerts.mine(marina)).alerts;
  assert.equal(old?.seats?.openedAt, null);
  assert.equal(old?.seats?.taken, 39);

  // a leitura guarda só números
  assert.equal(
    JSON.stringify([...memory.readings.values()]).includes('bruna'),
    false,
  );
});

test('a reading of a subject nobody waits for is not kept', async () => {
  const { seatAlerts, memory, read } = seatsAt();
  await read(40, 39);
  assert.equal(memory.readings.size, 0);
  await seatAlerts.ask(calculus(2), marina);
  await read(10, 10, { subject: PHYSICS });
  assert.equal(memory.readings.size, 0);
  // e a de uma disciplina que ninguém espera mais, também não
  await seatAlerts.cancel({ subject: CALCULUS, classNumber: 2 }, marina);
  await read(40, 39);
  assert.equal(memory.readings.size, 0);
});

test('asking again renews the alert, and a student has at most 10', async () => {
  const { seatAlerts, clock } = seatsAt();
  for (let turma = 1; turma <= SEAT_ALERT_LIMITS.perStudent; turma += 1)
    await seatAlerts.ask(calculus(turma), marina);
  assert.equal(
    await code(seatAlerts.ask(calculus(11), marina)),
    'seat_alert_limit',
  );
  // renovar não passa do limite, e o de outro aluno não conta
  clock.advance(DAY);
  const renewed = await seatAlerts.ask(calculus(1), marina);
  assert.equal(renewed.alerts.length, 10);
  assert.deepEqual(
    renewed.alerts.find(alert => alert.classNumber === 1)?.expiresAt,
    new Date(MONDAY + 15 * DAY),
  );
  assert.equal(await code(seatAlerts.ask(calculus(1), lucas)), 'ok');

  // os 14 dias passam: o aviso acaba sozinho
  clock.advance(14 * DAY);
  assert.deepEqual((await seatAlerts.mine(marina)).alerts, []);
});

test('the iPhone gets one push per opening, in the app words, and a new one if it fills up and opens again', async () => {
  const push = fakePush();
  const { seatAlerts, clock, read } = seatsAt(MONDAY, push.sender);
  await seatAlerts.ask(calculus(2, IPHONE), marina);
  await read(40, 40);
  assert.equal(await seatAlerts.deliver(), 0);

  clock.advance(5 * MINUTE);
  await read(40, 39);
  // as duas cores do azul/verde rodam juntas: sai um só
  const sent = await Promise.all([seatAlerts.deliver(), seatAlerts.deliver()]);
  assert.deepEqual(sent.sort(), [0, 1]);
  assert.deepEqual(push.alerts, [
    {
      device: IPHONE,
      message: {
        title: 'Abriu vaga em Cálculo III',
        body: 'Turma 2 · 39 de 40 ocupadas. Toque para conferir.',
        thread: 'seats',
        collapseId: 'seat-1388-2',
        target: 'subject:1388',
        expiresAt: new Date(clock.now() + HOUR),
      },
    },
  ]);

  // a mesma vaga, lida de novo, não avisa de novo
  clock.advance(15 * MINUTE);
  await read(40, 38);
  assert.equal(await seatAlerts.deliver(), 0);
  // lotou e abriu: é outra
  clock.advance(15 * MINUTE);
  await read(40, 40);
  clock.advance(15 * MINUTE);
  await read(40, 39);
  assert.equal(await seatAlerts.deliver(), 1);
  assert.equal(push.alerts.length, 2);
});

test('only who waits for that class is told, and only on the iPhone', async () => {
  const push = fakePush();
  const { seatAlerts, read } = seatsAt(MONDAY, push.sender);
  await seatAlerts.ask(calculus(1, IPHONE), marina);
  await seatAlerts.ask(calculus(2, OTHER_IPHONE), lucas);
  // no Android, o celular pergunta: nada sai do servidor
  await seatAlerts.ask(calculus(2), bruna);
  await read(40, 39);
  assert.equal(await seatAlerts.deliver(), 1);
  assert.deepEqual(
    push.alerts.map(item => item.device),
    [OTHER_IPHONE],
  );
  const [mine] = (await seatAlerts.takeTurn({ read: false }, bruna)).alerts;
  assert.deepEqual(mine?.seats?.openedAt, new Date(MONDAY));
});

test('a seat the student saw in the app is not told to them, only to the others', async () => {
  const push = fakePush();
  const { seatAlerts, clock, read } = seatsAt(MONDAY, push.sender);
  await seatAlerts.ask(calculus(2, IPHONE), marina);
  await seatAlerts.ask(calculus(2, OTHER_IPHONE), lucas);
  await read(40, 39, { by: marina, seen: true });
  assert.equal(await seatAlerts.deliver(), 1);
  assert.deepEqual(
    push.alerts.map(item => item.device),
    [OTHER_IPHONE],
  );
  // a que ela não viu avisa
  clock.advance(15 * MINUTE);
  await read(40, 40);
  clock.advance(15 * MINUTE);
  await read(40, 39);
  assert.equal(await seatAlerts.deliver(), 2);
});

test('readings that flap do not ring the same phone more than once in 10 minutes', async () => {
  const push = fakePush();
  const { seatAlerts, clock, read } = seatsAt(MONDAY, push.sender);
  await seatAlerts.ask(calculus(2, IPHONE), marina);
  for (let round = 0; round < 9; round += 1) {
    await read(40, round % 2 ? 40 : 39);
    await seatAlerts.deliver();
    clock.advance(MINUTE);
  }
  assert.equal(push.alerts.length, 1);
  // a vaga que continua aberta depois disso avisa
  clock.advance(MINUTE);
  assert.equal(await seatAlerts.deliver(), 1);
});

test('from 22h to 7h nobody is told, and in the morning only a new reading counts', async () => {
  const push = fakePush();
  const { seatAlerts, moveTo, read } = seatsAt(EVENING, push.sender);
  await seatAlerts.ask(calculus(2, IPHONE), marina);
  moveTo(NIGHT);
  await read(40, 39);
  assert.equal(await seatAlerts.deliver(), 0);
  // a leitura da noite já não garante a vaga
  moveTo(MORNING);
  assert.equal(await seatAlerts.deliver(), 0);
  await read(40, 39);
  assert.equal(await seatAlerts.deliver(), 1);
  assert.equal(push.alerts.length, 1);
});

test('a push that fails goes again, and a dead token stops receiving', async () => {
  const push = fakePush(['failed', 'sent']);
  const { seatAlerts, clock, read } = seatsAt(MONDAY, push.sender);
  await seatAlerts.ask(calculus(2, IPHONE), marina);
  await read(40, 39);
  assert.equal(await seatAlerts.deliver(), 0);
  clock.advance(MINUTE);
  assert.equal(await seatAlerts.deliver(), 1);
  assert.equal(push.alerts.length, 2);

  const gone = fakePush(['gone']);
  const dead = seatsAt(MONDAY, gone.sender);
  await dead.seatAlerts.ask(calculus(2, IPHONE), marina);
  await dead.read(40, 39);
  assert.equal(await dead.seatAlerts.deliver(), 0);
  // o aviso fica, sem o iPhone; o token da próxima abertura o traz de volta
  assert.equal((await dead.seatAlerts.mine(marina)).alerts.length, 1);
  assert.deepEqual(
    await dead.memory.alertRepository.listReachable(new Date(MONDAY)),
    [],
  );
  await dead.seatAlerts.setDevice(OTHER_IPHONE, marina);
  assert.equal(
    (await dead.memory.alertRepository.listReachable(new Date(MONDAY))).length,
    1,
  );
});

test('one owner per token, and leaving the account ends the alerts', async () => {
  const push = fakePush();
  const { seatAlerts, memory, read } = seatsAt(MONDAY, push.sender);
  await seatAlerts.ask(calculus(2, IPHONE), marina);
  // o mesmo iPhone com outra conta: a anterior não recebe mais nele
  await seatAlerts.ask(calculus(1, IPHONE), lucas);
  await read(39, 39);
  assert.equal(await seatAlerts.deliver(), 1);
  assert.equal(push.alerts[0]?.message.collapseId, 'seat-1388-1');

  await seatAlerts.dropStudent('lucas');
  assert.deepEqual(
    [...memory.alerts.values()].map(alert => alert.student),
    ['marina'],
  );
});

test('one phone at a time reads each subject, at most every 10 minutes', async () => {
  const { seatAlerts, clock, read } = seatsAt();
  await seatAlerts.ask(calculus(2), marina);
  await seatAlerts.ask(calculus(1), lucas);
  const take = async (student: { studentId: string }, wants = true) =>
    (await seatAlerts.takeTurn({ read: wants }, student)).read;

  // o celular em pausa só pergunta: a vez fica para outro
  assert.deepEqual(await take(marina, false), []);
  assert.deepEqual(await take(marina), [CALCULUS]);
  assert.deepEqual(await take(lucas), []);
  // marina não leu a tempo: passa para lucas
  clock.advance(3 * MINUTE);
  assert.deepEqual(await take(lucas), [CALCULUS]);
  await read(40, 40, { by: lucas });
  assert.deepEqual(await take(marina), []);
  clock.advance(9 * MINUTE);
  assert.deepEqual(await take(marina), []);
  clock.advance(MINUTE);
  assert.deepEqual(await take(marina), [CALCULUS]);

  // quem não espera nada nunca tem vez
  assert.deepEqual(await take(bruna), []);
});

test('someone opening the subject in the app also counts as a reading', async () => {
  const { seatAlerts, clock, read } = seatsAt();
  await seatAlerts.ask(calculus(2), marina);
  await read(40, 40, { by: bruna, seen: true });
  clock.advance(5 * MINUTE);
  assert.deepEqual(
    (await seatAlerts.takeTurn({ read: true }, marina)).read,
    [],
  );
});

test('a turn takes the 3 subjects read longest ago, and none with the portal down', async () => {
  const { seatAlerts, clock, portal, read } = seatsAt();
  const codes = ['101', '102', '103', '104'];
  for (const subject of codes)
    await seatAlerts.ask({ ...calculus(1), subject }, marina);
  for (const subject of codes) {
    await read(40, 40, { subject });
    clock.advance(MINUTE);
  }
  clock.advance(20 * MINUTE);
  portal.down = true;
  assert.deepEqual(
    (await seatAlerts.takeTurn({ read: true }, marina)).read,
    [],
  );
  portal.down = false;
  assert.deepEqual((await seatAlerts.takeTurn({ read: true }, marina)).read, [
    '101',
    '102',
    '103',
  ]);
});

test('with no reading for 30 minutes, one waiting iPhone wakes up to read, and then another', async () => {
  const push = fakePush();
  const { seatAlerts, clock, portal, read } = seatsAt(MONDAY, push.sender);
  await seatAlerts.ask(calculus(1, IPHONE), marina);
  await seatAlerts.ask(calculus(2, OTHER_IPHONE), lucas);
  await seatAlerts.ask(physics(1, OTHER_IPHONE), lucas);
  await read(40, 40);
  await read(40, 40, { subject: PHYSICS });
  clock.advance(29 * MINUTE);
  await seatAlerts.deliver();
  assert.equal(push.wakes.length, 0);

  clock.advance(MINUTE);
  // com o portal fora, ninguém acorda
  portal.down = true;
  await seatAlerts.deliver();
  assert.equal(push.wakes.length, 0);
  portal.down = false;
  await Promise.all([seatAlerts.deliver(), seatAlerts.deliver()]);
  // um por disciplina: marina lê Cálculo e lucas, Física
  assert.equal(push.wakes.length, 2);
  assert.deepEqual(push.wakes[0], {
    device: IPHONE,
    message: {
      wake: { portal: 'wake' },
      expiresAt: new Date(clock.now() + 15 * MINUTE),
    },
  });

  // Física foi lida; Cálculo, não: em 5 minutos, a vez seria de lucas, mas ele
  // acordou há pouco (cada iPhone, no máximo a cada 30 minutos)
  await read(40, 40, { subject: PHYSICS });
  clock.advance(6 * MINUTE);
  await seatAlerts.deliver();
  assert.equal(push.wakes.length, 2);
  clock.advance(23 * MINUTE);
  await seatAlerts.deliver();
  assert.equal(push.wakes.length, 2);
  clock.advance(MINUTE);
  await seatAlerts.deliver();
  assert.equal(push.wakes.length, 4);
});

test('a waking iPhone that does not read gives way to the next one', async () => {
  const push = fakePush();
  const { seatAlerts, clock } = seatsAt(MONDAY, push.sender);
  await seatAlerts.ask(calculus(1, IPHONE), marina);
  await seatAlerts.ask(calculus(2, OTHER_IPHONE), lucas);
  // ninguém leu ainda: já acorda um
  await seatAlerts.deliver();
  clock.advance(MINUTE);
  await seatAlerts.deliver();
  assert.equal(push.wakes.length, 1);
  clock.advance(5 * MINUTE);
  await seatAlerts.deliver();
  assert.deepEqual(
    push.wakes
      .map(item => item.device)
      .sort((a, b) => a.token.localeCompare(b.token)),
    [IPHONE, OTHER_IPHONE],
  );
});

test('without the APNs key, the iPhone cannot ask, and the Android still can', async () => {
  const { seatAlerts } = seatsAt(MONDAY, null);
  assert.equal(
    await code(seatAlerts.ask(calculus(2, IPHONE), marina)),
    'push_unavailable',
  );
  assert.equal(
    await code(seatAlerts.setDevice(IPHONE, marina)),
    'push_unavailable',
  );
  assert.equal(await code(seatAlerts.ask(calculus(2), marina)), 'ok');
  assert.equal(await seatAlerts.deliver(), 0);
});

/* ---------------------------------------------------------------- rotas */

const [key] = signingKeys(1);
const DATA_KEY = randomBytes(32);
const opened: Server[] = [];

after(async () => {
  await Promise.all(opened.map(server => server.stop()));
});

async function serve(push: PushSender | null = fakePush().sender) {
  const memory = memoryRepositories();
  const server = createServer(
    testConfig({
      PRIVATE_TOKEN_KEYS: privateKeyEntry(key),
      TOKEN_ATTESTATION: 'development',
      STUDENT_DATA_KEY: DATA_KEY.toString('base64'),
    }),
    silentLogger,
    {
      database: switchableDatabase().database,
      repositories: memory.repositories,
      attachments: memoryAttachments().store,
      portal: createPortalWatch({ probe: async () => 200 }),
      push,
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
  return { server, call, signIn, memory };
}

const ASK = { subject: CALCULUS, name: 'Cálculo III', class: 2 };

test('the routes: only with the session, from asking to leaving', async () => {
  const { call, signIn, memory, server } = await serve();
  assert.equal((await call('GET', '/seat-alerts')).status, 401);
  for (const path of ['', '/cancel', '/leave', '/device', '/readings', '/turn'])
    assert.equal(
      (await call('POST', `/seat-alerts${path}`, {}, {})).status,
      401,
      path,
    );

  const session = await signIn('201810012345', 'MARINA COSTA');
  const empty = await call('GET', '/seat-alerts', session);
  assert.equal(empty.status, 200);
  assert.equal(empty.response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(empty.body, { alerts: [], watched: [] });

  const asked = await call('POST', '/seat-alerts', session, {
    ...ASK,
    name: '  Cálculo III ',
    device: { platform: 'ios', token: TOKEN.toUpperCase() },
  });
  assert.equal(asked.status, 200);
  assert.deepEqual(asked.body.watched, [CALCULUS]);
  assert.equal(asked.body.alerts.length, 1);
  assert.deepEqual(
    { ...asked.body.alerts[0], expiresAt: null },
    { ...ASK, expiresAt: null, seats: null },
  );
  const [stored] = memory.data.seatAlerts.values();
  assert.deepEqual(stored?.device, IPHONE);

  const turn = await call('POST', '/seat-alerts/turn', session, { read: true });
  assert.deepEqual(turn.body.read, [CALCULUS]);

  const helper = await signIn('201810012346', 'LUCAS SOUZA');
  const reported = await call('POST', '/seat-alerts/readings', helper, {
    subject: CALCULUS,
    classes: [
      { class: 1, available: 40, taken: 40 },
      { class: 2, available: 40, taken: 39 },
    ],
    seen: true,
  });
  assert.equal(reported.status, 200);
  assert.deepEqual(reported.body, { alerts: [], watched: [CALCULUS] });
  const [mine] = (await call('GET', '/seat-alerts', session)).body.alerts;
  assert.equal(mine.seats.available, 40);
  assert.equal(mine.seats.taken, 39);
  assert.equal(mine.seats.openedAt, mine.seats.readAt);
  assert.ok(Date.parse(mine.seats.readAt) > 0);

  assert.equal(
    (
      await call('POST', '/seat-alerts/device', session, {
        platform: 'ios',
        token: OTHER_TOKEN,
      })
    ).status,
    204,
  );
  assert.deepEqual(
    [...memory.data.seatAlerts.values()][0]?.device,
    OTHER_IPHONE,
  );

  const cancelled = await call('POST', '/seat-alerts/cancel', session, {
    subject: CALCULUS,
    class: 2,
  });
  assert.deepEqual(cancelled.body, { alerts: [], watched: [] });

  // a saída da conta e o banimento apagam os avisos
  await call('POST', '/seat-alerts', session, ASK);
  assert.equal(
    (await call('POST', '/seat-alerts/leave', session, {})).status,
    204,
  );
  assert.equal(memory.data.seatAlerts.size, 0);
  await call('POST', '/seat-alerts', session, ASK);
  const [alert] = memory.data.seatAlerts.values();
  await server.services.students.ban(alert.student, 7, 'teste');
  assert.equal(memory.data.seatAlerts.size, 0);
});

test('the routes refuse what is not a subject, a class or a count of seats', async () => {
  const { call, signIn } = await serve();
  const session = await signIn('201810012345', 'MARINA COSTA');
  const seat = { class: 1, available: 40, taken: 40 };
  const reading = { subject: CALCULUS, classes: [seat], seen: true };
  const refused: [string, object][] = [
    ['', {}],
    ['', { ...ASK, subject: 'IME01-01388' }],
    ['', { ...ASK, subject: '0' }],
    ['', { ...ASK, name: '' }],
    ['', { ...ASK, name: 'x'.repeat(121) }],
    ['', { ...ASK, class: 1.5 }],
    ['', { ...ASK, class: -1 }],
    ['', { ...ASK, class: '2' }],
    ['', { ...ASK, device: { platform: 'ios', token: 'xyz' } }],
    ['', { ...ASK, device: { platform: 'android', token: TOKEN } }],
    ['/cancel', { subject: CALCULUS }],
    ['/device', { platform: 'ios' }],
    ['/readings', { ...reading, seen: undefined }],
    ['/readings', { ...reading, classes: 'x' }],
    ['/readings', { ...reading, classes: [{ ...seat, taken: -1 }] }],
    ['/readings', { ...reading, classes: [{ ...seat, available: null }] }],
    ['/readings', { ...reading, classes: Array(201).fill(seat) }],
    ['/turn', {}],
  ];
  for (const [path, json] of refused) {
    const answer = await call('POST', `/seat-alerts${path}`, session, json);
    assert.equal(answer.status, 400, `${path} ${JSON.stringify(json)}`);
    assert.equal(answer.body.error, 'invalid_request');
  }
});

test('the routes: 409 with too many alerts and 503 for an iPhone without the APNs key', async () => {
  const { call, signIn } = await serve(null);
  const session = await signIn('201810012345', 'MARINA COSTA');
  const push = await call('POST', '/seat-alerts', session, {
    ...ASK,
    device: IPHONE,
  });
  assert.equal(push.status, 503);
  assert.equal(push.body.error, 'push_unavailable');
  for (let turma = 1; turma <= 10; turma += 1)
    assert.equal(
      (await call('POST', '/seat-alerts', session, { ...ASK, class: turma }))
        .status,
      200,
    );
  const many = await call('POST', '/seat-alerts', session, {
    ...ASK,
    class: 11,
  });
  assert.equal(many.status, 409);
  assert.equal(many.body.error, 'seat_alert_limit');
});
