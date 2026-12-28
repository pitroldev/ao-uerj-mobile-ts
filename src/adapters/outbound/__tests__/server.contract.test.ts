/**
 * Contrato do app com o servidor (server/): os adaptadores de verdade do app,
 * com o mesmo cliente axios, falam com o servidor de verdade (com o banco em
 * memória) num processo à parte. Se uma resposta mudar de um jeito que o app
 * não lê, este teste quebra antes da implantação (o workflow do servidor o
 * roda antes de subir).
 */
import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { createInterface } from 'node:readline';

import { GenerateSchedules } from '@root/modules/planning/application/GenerateSchedules';
import { lunchBreak } from '@root/modules/planning/domain/lunch';
import {
  curriculum,
  details,
  form,
} from '@root/modules/planning/application/testFixtures';
import type { ScheduleCreationParams } from '@root/modules/planning/domain/models';
import { testCrypto } from '@root/modules/trust/__tests__/testCrypto';
import { StudentSession } from '@root/modules/trust/application/StudentSession';
import { CompanionCalls } from '@root/modules/companion/application/CompanionCalls';
import {
  CompanionError,
  type Membership,
} from '@root/modules/companion/domain/companion';
import { CampusNowError } from '@root/modules/campus-now/domain/campusNow';
import { IdeaError, type NewIdea } from '@root/modules/ideas/domain/ideas';
import { seatMessage } from '@root/modules/notifications/domain/messages';
import {
  MAX_SEAT_ALERTS,
  SeatAlertLimitError,
} from '@root/modules/seat-alerts/domain/seatAlerts';
import { AppError } from '@root/shared/errors/AppError';
import { openingText } from '../../../../server/src/modules/seat-alerts/domain';

import { createStudentSessionStore } from '../persistence/student-session-store';
import {
  createPrivateApiAdapters,
  createPrivateApiClient,
} from '../private-api';
import {
  createCampusNowServer,
  createCampusPushServer,
} from '../private-api/campusNow';
import {
  createPortalPushServer,
  createPortalReturnServer,
} from '../private-api/portalPush';
import {
  createCompanionServer,
  createCompanionWatchServer,
  createDepartureServer,
} from '../private-api/companion';
import { createIdeasServer } from '../private-api/ideas';
import { createRoomsServer } from '../private-api/rooms';
import { createSeatAlertsServer } from '../private-api/seatAlerts';
import { createSessionClient } from '../private-api/sessionClient';
import { createStudentSessionApi } from '../private-api/studentSession';
import {
  createGeneratorTransport,
  createScheduleGeneratorAdapter,
} from '../schedule-generator';

const SERVER = path.resolve(
  __dirname,
  '../../../../server/test/fixtures/contractServer.ts',
);

let server: ChildProcess;
let base = '';
let companionNow: number;

beforeAll(async () => {
  server = spawn(process.execPath, [SERVER], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const ready = await new Promise<{ port: number; companionNow: number }>(
    (resolve, reject) => {
      server.once('error', reject);
      server.once('exit', code =>
        reject(new Error(`the contract server exited with code ${code}`)),
      );
      createInterface({ input: server.stdout! }).once('line', line =>
        resolve(JSON.parse(line)),
      );
    },
  );
  companionNow = ready.companionNow;
  base = `http://127.0.0.1:${ready.port}`;
}, 30000);

afterAll(async () => {
  if (server.exitCode !== null) return;
  const exited = new Promise(resolve => server.once('exit', resolve));
  server.kill('SIGTERM');
  await exited;
});

/**
 * O app inteiro menos a Play: o crypto do Node, um cofre em memória, com a
 * conta logada, e a "Play" do servidor de teste, que só aceita o token
 * `dev:<requestHash>` com o hash que ele mesmo calcula. Assim o hash do app
 * (matrícula e nome em UTF-8) é conferido contra o do servidor.
 */
function studentSession(
  matricula = '209912345678',
  name = 'ESTUDANTE FICTÍCIA',
  attest = async (requestHash: string) => ({ token: `dev:${requestHash}` }),
) {
  const client = createPrivateApiClient(`${base}/aouerj`);
  const items = new Map<string, string>();
  const session = new StudentSession({
    api: createStudentSessionApi(client),
    device: {
      crypto: testCrypto,
      attest,
    },
    store: createStudentSessionStore({
      read: async key => items.get(key) ?? null,
      write: async (key, value) => {
        items.set(key, value);
      },
      remove: async key => {
        items.delete(key);
      },
      removePrefix: async () => undefined,
    }),
    account: () => ({ scope: `account-${matricula}`, matricula, name }),
  });
  return { client, session, student: createSessionClient(client, session) };
}

const api = () => {
  const { client, student } = studentSession();
  return createPrivateApiAdapters(client, student);
};

const thread = {
  subjectId: 'IME01-10001',
  period: '2026.2',
  classNumber: '1',
};

it('reads the portal status the server sees', async () => {
  const status = await api().portalStatus.read();
  expect(status).toEqual({
    state: 'down',
    since: expect.any(Number),
    checkedAt: expect.any(Number),
  });
});

it('posts and reads the mural in the order the app shows', async () => {
  const board = api().messageBoard;
  // o nome vem do portal, sem corte no app
  const longName = 'MARIA '.repeat(25).trim();
  const first = await board.post({
    ...thread,
    authorName: longName,
    text: 'x'.repeat(2000),
  });
  expect(first).toMatchObject({
    authorName: longName,
    ...thread,
    text: 'x'.repeat(2000),
  });
  await board.post({ ...thread, authorName: 'Bea', text: 'Segunda' });

  const messages = await board.read(thread);
  expect(messages.map(message => message.authorName)).toEqual([
    longName,
    'Bea',
  ]);
  expect(messages[0].id).toBe(first.id);
  expect(Date.parse(messages[0].createdAt)).not.toBeNaN();
  expect(await board.read({ ...thread, classNumber: '9' })).toEqual([]);
});

it('lists the last message of each class and counts the new ones', async () => {
  const mine = api().messageBoard;
  const theirs = createPrivateApiAdapters(
    createPrivateApiClient(`${base}/aouerj`),
    studentSession('209998765432', 'COLEGA FICTÍCIO').student,
  ).messageBoard;
  const where = { ...thread, classNumber: '7' };
  const quiet = { ...thread, classNumber: '8' };
  const first = await theirs.post({ ...where, authorName: 'Bea', text: 'Um' });
  await theirs.post({ ...where, authorName: 'Bea', text: 'Dois' });
  const last = await mine.post({ ...where, authorName: 'Ada', text: 'Três' });
  const since = first.createdAt;
  const ask = [
    { thread: quiet, since },
    { thread: where, since },
  ];
  // a própria mensagem não é nova para quem escreveu
  expect(await mine.summary(ask)).toEqual([
    { thread: quiet, last: null, unread: 0 },
    { thread: where, last, unread: 1 },
  ]);
  expect((await theirs.summary(ask))[1].unread).toBe(1);
});

it('lists the teachers and reads one with subjects and classes', async () => {
  const teachers = api().teacherDirectory;
  expect(await teachers.list()).toEqual(['ADA LOVELACE']);
  expect(await teachers.find('ADA LOVELACE')).toEqual({
    id: 'teacher-1',
    name: 'ADA LOVELACE',
    updatedAt: '2023-03-01T00:00:00.000Z',
    subjects: [
      {
        id: 'IME01-10001',
        name: 'CÁLCULO I',
        classes: [
          { number: '1', location: 'F-6001' },
          { number: '2', location: '' },
        ],
      },
    ],
  });
  expect(await teachers.find('NINGUÉM')).toBeNull();
});

it('sends an error report the server accepts', async () => {
  await expect(
    api().errorReporter.submit({
      page: 'Notas',
      description: 'A nota não apareceu',
      diagnostic: {
        schemaVersion: 1,
        operation: 'grades',
        category: 'USER_REPORT',
        appVersion: '2.10.0',
        parserVersion: '1',
      },
    }),
  ).resolves.toBeUndefined();
});

it('turns a refused request into the error the app expects', async () => {
  await expect(
    api().messageBoard.read({ ...thread, subjectId: '' }),
  ).rejects.toEqual(new AppError('INVALID_INPUT'));
});

it('generates schedules the app accepts, with the most subjects first', async () => {
  const subject = (id: string, day: string) => ({
    curriculum: { ...curriculum, id },
    details: {
      ...details,
      id,
      classes: [
        { ...details.classes![0], schedule: [{ [day]: [['M1', 'M2']] }] },
      ],
    },
  });
  // A e B cabem juntas; C bate com A
  const subjects = [
    subject('IME01-10001', 'Segunda'),
    subject('IME01-10002', 'Terça'),
    subject('IME01-10003', 'Segunda'),
  ];
  const request: ScheduleCreationParams = {
    ...form,
    min_subject_amount: 1,
    max_subject_amount: 3,
    priority: ['MIN_GAPS', 'MAX_CREDITS'],
    selectedSubjects: subjects.map(entry => entry.curriculum),
    subjects: subjects.map(entry => entry.details),
    selectedClasses: subjects.map(entry => ({
      ...entry.details.classes[0],
      subject_id: entry.curriculum.id,
    })),
  };

  const schedules = await new GenerateSchedules(
    createScheduleGeneratorAdapter(
      createGeneratorTransport(`${base}/schedules`),
    ),
  ).execute(request);

  expect(schedules.length).toBeGreaterThan(0);
  expect(schedules[0].schedule).toHaveLength(2);
  expect(schedules[0].schedule.map(option => option.subject_id).sort()).toEqual(
    expect.arrayContaining(['IME01-10002']),
  );
  for (const schedule of schedules)
    expect(
      new Set(schedule.schedule.map(option => option.subject_id)).size,
    ).toBe(schedule.schedule.length);
});

it('leaves a free slot for lunch when the student asks for it', async () => {
  const subject = (id: string, slots: Array<'M6' | 'T1' | 'T2'>) => ({
    curriculum: { ...curriculum, id },
    details: {
      ...details,
      id,
      classes: [{ ...details.classes![0], schedule: [{ Segunda: [slots] }] }],
    },
  });
  // segunda, uma atrás da outra: M6 (11:30), T1 (12:20) e T2 (13:20)
  const subjects = [
    subject('IME01-10001', ['M6']),
    subject('IME01-10002', ['T1']),
    subject('IME01-10003', ['T2']),
  ];
  const request: ScheduleCreationParams = {
    ...form,
    min_subject_amount: 1,
    max_subject_amount: 3,
    priority: ['MIN_GAPS'],
    selectedSubjects: subjects.map(entry => entry.curriculum),
    subjects: subjects.map(entry => entry.details),
    selectedClasses: subjects.map(entry => ({
      ...entry.details.classes[0],
      subject_id: entry.curriculum.id,
    })),
  };
  const generate = (lunch: ScheduleCreationParams['lunch']) =>
    new GenerateSchedules(
      createScheduleGeneratorAdapter(
        createGeneratorTransport(`${base}/schedules`),
      ),
    ).execute({ ...request, lunch });

  // sem o almoço, as três cabem e tomam a janela inteira
  expect((await generate(null))[0].schedule).toHaveLength(3);
  // com um tempo livre, nenhuma grade passa de duas
  const oneSlot = await generate(lunchBreak(50));
  expect(oneSlot.length).toBeGreaterThan(0);
  for (const schedule of oneSlot)
    expect(schedule.schedule.length).toBeLessThanOrEqual(2);
  expect(oneSlot[0].schedule).toHaveLength(2);
  // com dois tempos seguidos, só cabe uma, numa das pontas
  const twoSlots = await generate(lunchBreak(100));
  expect(twoSlots[0].schedule).toHaveLength(1);
  expect(
    twoSlots.map(schedule => schedule.schedule[0].subject_id).sort(),
  ).toEqual(['IME01-10001', 'IME01-10003']);
});

it('puts the subject that locks more pending subjects first with CRITICAL_FIRST', async () => {
  const subject = (id: string, day: string) => ({
    curriculum: { ...curriculum, id },
    details: {
      ...details,
      id,
      classes: [
        { ...details.classes![0], schedule: [{ [day]: [['M1', 'M2']] }] },
      ],
    },
  });
  // A e C batem na segunda; as duas cabem com B
  const subjects = [
    subject('IME01-10001', 'Segunda'),
    subject('IME01-10002', 'Terça'),
    subject('IME01-10003', 'Segunda'),
  ];
  const request: ScheduleCreationParams = {
    ...form,
    min_subject_amount: 2,
    max_subject_amount: 2,
    priority: ['CRITICAL_FIRST'],
    selectedSubjects: subjects.map(entry => entry.curriculum),
    subjects: subjects.map(entry => entry.details),
    selectedClasses: subjects.map(entry => ({
      ...entry.details.classes[0],
      subject_id: entry.curriculum.id,
    })),
  };
  const generate = (criticality?: Record<string, number>) =>
    new GenerateSchedules(
      createScheduleGeneratorAdapter(
        createGeneratorTransport(`${base}/schedules`),
      ),
    ).execute({ ...request, criticality });
  const first = (schedules: Awaited<ReturnType<typeof generate>>) =>
    schedules[0].schedule.map(option => option.subject_id).sort();

  // sem a conta, empate: vale a ordem em que a busca acha (A antes de C)
  expect(first(await generate())).toEqual(['IME01-10001', 'IME01-10002']);
  // C trava 5 obrigatórias que faltam
  expect(first(await generate({ 'IME01-10003': 5 }))).toEqual([
    'IME01-10002',
    'IME01-10003',
  ]);
});

describe('the student session (/aouerj/v2)', () => {
  it('signs in with the matrícula and keeps the session for the next requests', async () => {
    const { session, student } = studentSession();
    const first = await session.token();
    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    await expect(student.get('/v2/teachers')).resolves.toMatchObject({
      data: { docentes: ['ADA LOVELACE'] },
    });
    // a mesma sessão no próximo pedido
    await expect(session.token()).resolves.toBe(first);
  });

  it('is refused when the attestation covers another request (another name, say)', async () => {
    const { session } = studentSession(
      '209912345678',
      'ESTUDANTE FICTÍCIA',
      async () => ({ token: `dev:${'0'.repeat(64)}` }),
    );
    await expect(session.token()).rejects.toEqual(
      new AppError('STUDENT_PROOF_UNAVAILABLE'),
    );
  });

  it('signs in again when the server no longer knows the session', async () => {
    const { session, student } = studentSession();
    const first = await session.token();
    // a saída encerra no servidor; um pedido com a sessão velha entra de novo
    await createStudentSessionApi(createPrivateApiClient(`${base}/aouerj`)).end(
      first,
    );
    await expect(student.get('/v2/teachers')).resolves.toMatchObject({
      data: { docentes: ['ADA LOVELACE'] },
    });
    await expect(session.token()).resolves.not.toBe(first);
  });

  it('runs a Companhia agora call end to end with two students: open, join, phrases, removal and leave', async () => {
    const memory = () => {
      let saved: Membership[] = [];
      return {
        read: async () => saved,
        write: async (next: readonly Membership[]) => {
          saved = [...next];
        },
      };
    };
    const calls = (matricula: string, name: string) => {
      const { student } = studentSession(matricula, name);
      const port = createCompanionServer(student, student);
      return {
        server: port,
        calls: new CompanionCalls({
          server: port,
          store: memory(),
          now: () => companionNow,
        }),
      };
    };
    const renata = calls('209900000001', 'RENATA ALVES');
    const marina = calls('209900000002', 'MARINA COSTA');
    const bia = calls('209900000003', 'BIA SANTOS');
    const host = renata.calls;
    const guest = marina.calls;

    const opened = await host.open({
      kind: 'home',
      at: companionNow + 20 * 60_000,
      spot: 'concha',
      destination: 'trem',
      note: 'A pé pelo Portão 1',
      capacity: 2,
      name: 'Renata',
    });
    expect(opened).toMatchObject({
      kind: 'home',
      destination: 'trem',
      members: [{ name: 'Renata', host: true, you: true }],
    });

    const {
      calls: [listed],
      watching,
    } = await guest.list();
    expect(listed).toMatchObject({ id: opened.id, host: 'Renata', going: 1 });
    // quem olha conta em "de olho agora"
    expect(watching).toBeGreaterThanOrEqual(1);
    const joined = await guest.join(opened.id, 'Marina');
    expect(joined.going).toBe(2);
    // o mesmo aluno não entra de novo, nem por outro aparelho
    await expect(marina.server.join(opened.id, 'Marina')).rejects.toEqual(
      new CompanionError('already_member'),
    );
    // a última vaga já foi: um terceiro não entra
    await expect(bia.server.join(opened.id, 'Bia')).rejects.toEqual(
      new CompanionError('full'),
    );
    // o recado com contato o servidor também recusa
    await expect(
      bia.server.open({
        kind: 'lunch',
        at: companionNow + 20 * 60_000,
        spot: 'ru',
        destination: null,
        note: 'chama no zap',
        capacity: 4,
        name: 'Bia',
      }),
    ).rejects.toEqual(new CompanionError('contact'));

    const said = await guest.say(opened.id, 'at_spot');
    expect(said.feed).toEqual([
      { name: 'Marina', phrase: 'at_spot', at: expect.any(Number), you: true },
    ]);
    const seen = await host.read(opened.id);
    expect(seen.feed[0]).toMatchObject({ name: 'Marina', you: false });
    await guest.report(opened.id, 'other');

    // quem chamou tira alguém pelo apelido; quem saiu assim fica sabendo
    const removed = seen.members.find(member => member.name === 'Marina');
    expect(removed?.ref).toMatch(/^[A-Za-z0-9_-]{11}$/);
    const after = await host.remove(opened.id, removed!.ref);
    expect(after.going).toBe(1);
    await expect(guest.read(opened.id)).rejects.toEqual(
      new CompanionError('removed'),
    );
    expect(guest.wasRemoved(opened.id)).toBe(true);

    // quem chamou encerra: some da lista
    await host.leave(opened.id);
    expect((await guest.list()).calls).toEqual([]);
  });

  it('keeps a single walk private, matches two authenticated accounts and confirms their meeting', async () => {
    const a = createDepartureServer(
      studentSession('209900000081', 'LIA SOUSA').student,
    );
    const b = createDepartureServer(
      studentSession('209900000082', 'LUAN LIMA').student,
    );
    const outsider = createDepartureServer(
      studentSession('209900000083', 'NOA SILVA').student,
    );
    await a.record('seen');
    expect(await a.status()).toEqual({ departure: null, pushAvailable: false });
    const at = companionNow + 35 * 60_000;
    const choice = {
      action: 'accept',
      route: 'station',
      at,
      name: 'Lia',
    } as const;
    const mine = (await a.act(choice)).departure!;
    expect(mine).toMatchObject({
      phase: 'waiting',
      members: [],
      signal: null,
      at,
    });
    expect((await b.status()).departure).toBeNull();
    expect((await a.act(choice)).departure?.request).toEqual(mine.request);
    const theirs = (await b.act({ ...choice, name: 'Luan' })).departure!;
    expect(theirs.phase).toEqual('formed');
    expect(theirs.members.map(m => m.name)).toEqual(['Lia', 'Luan']);
    expect((await a.status()).departure?.signal).toEqual(theirs.signal);
    expect((await outsider.status()).departure).toBeNull();
    await expect(
      a.act({ action: 'cancel', request: mine.request }),
    ).rejects.toEqual(new CompanionError('ended'));
    await a.act({ action: 'say', phrase: 'at_spot', request: mine.request });
    await b.act({ action: 'say', phrase: 'at_spot', request: theirs.request });
    await a.act({ action: 'answer', reply: 'yes', request: mine.request });
    expect((await b.status()).departure?.reply).toBeNull();
    await b.act({ action: 'answer', reply: 'yes', request: theirs.request });
    await a.act({ action: 'leave', request: mine.request });
    expect((await b.status()).departure).toMatchObject({
      phase: 'ended',
      signal: null,
      members: [],
    });
  });

  it('reads the "Me avise" by push as off where the server has no APNs key, and refuses the request', async () => {
    const watch = createCompanionWatchServer(
      studentSession('209900000021', 'RENATA ALVES').student,
    );
    await expect(watch.status()).resolves.toEqual({
      available: false,
      watch: null,
    });
    await expect(
      watch.put({
        kind: 'lunch',
        until: companionNow + 60 * 60_000,
        seen: [],
        token: 'ab'.repeat(32),
      }),
    ).rejects.toEqual(new AppError('SERVICE_UNAVAILABLE'));
    // sem pedido, cancelar também responde
    await expect(watch.remove()).resolves.toBeUndefined();
  });

  it('reads the Agora no campus push as off where the server has no APNs key, and refuses the registration', async () => {
    const push = createCampusPushServer(
      studentSession('209900000022', 'MARINA COSTA').student,
    );
    await expect(push.status()).resolves.toEqual({
      available: false,
      registered: false,
    });
    await expect(push.register('ab'.repeat(32))).rejects.toEqual(
      new AppError('SERVICE_UNAVAILABLE'),
    );
    await expect(push.unregister()).resolves.toBeUndefined();
  });

  it('reads the portal pushes ("Avisar quando voltar" and the nudge) as off without the APNs key', async () => {
    const { student } = studentSession('209900000023', 'BIA SANTOS');
    const returnAlert = createPortalReturnServer(student);
    await expect(returnAlert.status()).resolves.toEqual({
      available: false,
      requested: false,
    });
    await expect(returnAlert.request('ab'.repeat(32))).rejects.toEqual(
      new AppError('SERVICE_UNAVAILABLE'),
    );
    await expect(returnAlert.cancel()).resolves.toBeUndefined();

    const nudge = createPortalPushServer(student);
    await expect(nudge.status()).resolves.toEqual({
      available: false,
      registered: false,
    });
    await expect(nudge.register('ab'.repeat(32))).rejects.toEqual(
      new AppError('SERVICE_UNAVAILABLE'),
    );
    await expect(nudge.unregister()).resolves.toBeUndefined();
  });

  it('runs an Agora no campus notice end to end with two students: report, confirm, thanks, refusals and the end', async () => {
    const campus = (matricula: string, name: string) =>
      createCampusNowServer(studentSession(matricula, name).student);
    const renata = campus('209900000011', 'RENATA ALVES');
    const marina = campus('209900000012', 'MARINA COSTA');

    // o subsolo só existe no bloco F
    await expect(
      renata.report({
        campus: 'maracana',
        kind: 'power',
        status: 'no_power',
        place: { type: 'floor', block: 'A', floor: 'SE' },
      }),
    ).rejects.toEqual(new CampusNowError('place'));

    const reported = await renata.report({
      campus: 'maracana',
      kind: 'elevators',
      status: 'long_queue',
      place: { type: 'elevators' },
    });
    expect(reported).toMatchObject({
      merged: false,
      replaced: null,
      notice: {
        kind: 'elevators',
        status: 'long_queue',
        place: { type: 'elevators' },
        state: 'active',
        mine: true,
        confirmed: false,
        confirmations: 0,
      },
      you: { earned: 10, points: 10, level: 1, nextLevelAt: 100 },
    });
    const { id } = reported.notice;
    expect(reported.notice.expiresAt).toBeGreaterThan(Date.now());

    const listed = await marina.list('maracana');
    expect(listed.notices).toEqual([
      expect.objectContaining({ id, mine: false, answer: null, views: null }),
    ]);
    expect(listed.helpersToday).toBeGreaterThanOrEqual(1);

    // a primeira confirmação de outro aluno vale para todos
    const confirmed = await marina.answer(id, 'confirm');
    expect(confirmed).toMatchObject({
      notice: { confirmed: true, confirmations: 1, answer: 'confirm' },
      you: { earned: 3 },
    });
    await expect(marina.answer(id, 'confirm')).rejects.toEqual(
      new CampusNowError('answered'),
    );
    await expect(renata.answer(id, 'confirm')).rejects.toEqual(
      new CampusNowError('own'),
    );
    await expect(renata.thank(id)).rejects.toEqual(new CampusNowError('own'));
    // o mesmo aviso de novo vira a confirmação que já existe
    await expect(
      renata.report({
        campus: 'maracana',
        kind: 'elevators',
        status: 'long_queue',
        place: { type: 'elevators' },
      }),
    ).resolves.toMatchObject({ merged: true, notice: { id } });

    expect((await marina.thank(id)).notice.thanked).toBe(true);
    await marina.seen([id]);
    await expect(marina.flag(id)).resolves.toBeUndefined();

    const you = await renata.you('maracana');
    // 10 do aviso, 5 da confirmação e 1 do "Valeu"
    expect(you.you.points).toBe(16);
    expect(you.counts).toMatchObject({
      notices: 1,
      confirmedNotices: 1,
      thanksReceived: 1,
      viewsReceived: 1,
    });
    expect(you.today).toEqual([
      expect.objectContaining({ id, mine: true, views: 1, thanks: 1 }),
    ]);

    // "Já resolveu": quem avisou encerra na hora, e o aviso sai da lista
    const ended = await renata.answer(id, 'end');
    expect(ended.notice.state).toBe('ended');
    expect((await marina.list('maracana')).notices).toEqual([]);
    await expect(marina.answer(id, 'end')).rejects.toEqual(
      new CampusNowError('gone'),
    );

    // o mês do servidor é o de São Paulo
    const month = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
    }).format(new Date());
    const community = await marina.community('maracana', month);
    expect(community.month.month).toBe(month);
    expect(community.week.notices).toBeGreaterThanOrEqual(1);
    await expect(marina.community('maracana', '2000-01')).rejects.toEqual(
      new AppError('INVALID_INPUT'),
    );
  });

  it('keeps the notices of São Gonçalo in their own list, by block', async () => {
    const campus = (matricula: string, name: string) =>
      createCampusNowServer(studentSession(matricula, name).student);
    const renata = campus('209900000013', 'RENATA ALVES');
    const marina = campus('209900000014', 'MARINA COSTA');
    const at = 'sao-goncalo';

    // lá não há elevador, e o app só conhece os blocos A, B e C
    await expect(
      renata.report({
        campus: at,
        kind: 'elevators',
        status: 'stopped',
        place: { type: 'elevators' },
      }),
    ).rejects.toEqual(new AppError('INVALID_INPUT'));
    for (const place of [
      { type: 'block', block: 'D' },
      { type: 'floor', block: 'A', floor: '2' },
    ] as const)
      await expect(
        renata.report({
          campus: at,
          kind: 'internet',
          status: 'wifi_down',
          place,
        }),
      ).rejects.toBeInstanceOf(Error);

    const wifi = await renata.report({
      campus: at,
      kind: 'internet',
      status: 'wifi_down',
      place: { type: 'block', block: 'A' },
    });
    expect(wifi.notice).toMatchObject({
      campus: at,
      place: { type: 'block', block: 'A' },
      mine: true,
    });
    const closed = await renata.report({
      campus: at,
      kind: 'ru',
      status: 'closed',
      place: { type: 'ru' },
    });
    const water = await renata.report({
      campus: at,
      kind: 'restroom',
      status: 'no_water',
      place: { type: 'campus' },
    });
    expect(water.notice.place).toEqual({ type: 'campus' });

    const there = await marina.list(at);
    expect(there.live).toBeUndefined();
    expect(new Set(there.notices.map(notice => notice.id))).toEqual(
      new Set([wifi, closed, water].map(result => result.notice.id)),
    );
    const here = await marina.list('maracana');
    expect(here.notices.filter(notice => notice.campus === at)).toEqual([]);

    // a resposta e o "Já resolveu" vão pelo id, no caminho comum
    const confirmed = await marina.answer(closed.notice.id, 'confirm');
    expect(confirmed.notice).toMatchObject({ campus: at, confirmed: true });
    const you = await renata.you(at);
    expect(you.today).toHaveLength(3);
    expect((await renata.you('maracana')).today).toEqual([]);
    for (const { notice } of [wifi, closed, water])
      await renata.answer(notice.id, 'end');
    expect((await marina.list(at)).notices).toEqual([]);

    const month = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
    }).format(new Date());
    const community = await marina.community(at, month);
    expect(community.week.notices).toBe(3);
  });

  it('runs a seat alert end to end with two students: one waits, the other reads the page', async () => {
    const seats = (matricula: string, name: string) =>
      createSeatAlertsServer(studentSession(matricula, name).student);
    const marina = seats('209900000021', 'MARINA COSTA');
    const lucas = seats('209900000022', 'LUCAS LIMA');
    const target = { subjectId: '1388', classNumber: 2 };
    const request = { ...target, subjectName: 'Cálculo III', token: null };
    const reading = (taken: number) => ({
      subjectId: '1388',
      classes: [
        { classNumber: 1, available: 40, taken: 40 },
        { classNumber: 2, available: 40, taken },
      ],
      seen: false,
    });
    await expect(marina.list()).resolves.toEqual({ alerts: [], watched: [] });

    const asked = await marina.ask(request);
    expect(asked).toEqual({
      alerts: [
        {
          ...target,
          subjectName: 'Cálculo III',
          expiresAt: expect.any(Number),
          seats: null,
        },
      ],
      watched: ['1388'],
    });
    expect(asked.alerts[0].expiresAt).toBeGreaterThan(Date.now());

    // quem abre a disciplina só vê que alguém a espera
    await expect(lucas.list()).resolves.toEqual({
      alerts: [],
      watched: ['1388'],
    });
    await lucas.report(reading(40));
    expect((await marina.list()).alerts[0].seats).toMatchObject({
      available: 40,
      taken: 40,
      openedAt: null,
    });

    await lucas.report(reading(39));
    // com o portal fora do ar (o do teste), ninguém é mandado ler
    const turn = await marina.takeTurn(true);
    expect(turn.read).toEqual([]);
    const opened = turn.alerts[0].seats!;
    expect(opened).toMatchObject({ available: 40, taken: 39 });
    expect(opened.openedAt).toEqual(expect.any(Number));
    // a mesma vaga na leitura seguinte: o app não avisa duas vezes
    const again = await marina.report({ ...reading(39), seen: true });
    expect(again.alerts[0].seats?.openedAt).toBe(opened.openedAt);

    await expect(marina.cancel(target)).resolves.toEqual({
      alerts: [],
      watched: [],
    });
    for (let index = 1; index <= MAX_SEAT_ALERTS; index += 1)
      await marina.ask({ ...request, classNumber: index });
    await expect(
      marina.ask({ ...request, classNumber: MAX_SEAT_ALERTS + 1 }),
    ).rejects.toBeInstanceOf(SeatAlertLimitError);
    await marina.leave();
    await expect(marina.list()).resolves.toEqual({ alerts: [], watched: [] });

    // sem a chave do APNs, o iPhone não liga um aviso que não chegaria
    const token = 'ab'.repeat(32);
    await expect(marina.ask({ ...request, token })).rejects.toEqual(
      new AppError('SERVICE_UNAVAILABLE'),
    );
    await expect(marina.setDevice(token)).rejects.toEqual(
      new AppError('SERVICE_UNAVAILABLE'),
    );
    await expect(
      marina.ask({ ...request, subjectId: 'IME01-01388' }),
    ).rejects.toBeInstanceOf(AppError);
  });

  it('runs the room of a class end to end with two students: one writes, the other confirms', async () => {
    const rooms = (matricula: string, name: string) =>
      createRoomsServer(studentSession(matricula, name).student);
    const marina = rooms('209900000031', 'MARINA COSTA');
    const lucas = rooms('209900000032', 'LUCAS LIMA');
    // o período de agora, com o relógio de verdade do servidor
    const period = `${new Date().getUTCFullYear()}.2`;
    const term = { period, until: null };
    const day = { subject: '1388', classNumber: 1, day: 4, start: 860 };
    const segments = [
      { from: 860, rooms: ['5098 F'] },
      { from: 970, rooms: ['LEE 09', 'LEE 11'] },
    ];
    await expect(marina.list(period)).resolves.toEqual([]);

    await marina.answer(term, [{ ...day, segments }]);
    await expect(marina.list(period)).resolves.toEqual([
      { ...day, options: [{ segments, others: 0, mine: true }] },
    ]);
    // o colega vê a sala e quantos a disseram, nunca quem
    await expect(lucas.list(period)).resolves.toEqual([
      { ...day, options: [{ segments, others: 1, mine: false }] },
    ]);

    await lucas.answer(term, [{ ...day, segments }]);
    await expect(marina.list(period)).resolves.toEqual([
      { ...day, options: [{ segments, others: 1, mine: true }] },
    ]);

    // só a segunda parte da aula, e depois a resposta retirada
    const late = [{ from: 970, rooms: ['LEE 09'] }];
    await lucas.answer(term, [{ ...day, segments: late }]);
    const [split] = await marina.list(period);
    expect(split.options).toHaveLength(2);
    await marina.answer(term, [{ ...day, segments: [] }]);
    await expect(marina.list(period)).resolves.toEqual([
      { ...day, options: [{ segments: late, others: 1, mine: false }] },
    ]);

    // o app não manda sala sem número, nem de um período que passou
    for (const [given, room] of [
      [term, 'sala do DA'],
      [{ ...term, period: '2020.1' }, '5098 F'],
    ] as const)
      await expect(
        lucas.answer(given, [
          { ...day, segments: [{ from: 860, rooms: [room] }] },
        ]),
      ).rejects.toEqual(new AppError('INVALID_INPUT'));
  });

  it('tells a seat that opened with the same words on Android and on the iPhone', () => {
    const seats = { available: 40, taken: 39 };
    const { title, body } = seatMessage({
      subjectId: '1388',
      subjectName: 'Cálculo III',
      classNumber: 2,
      ...seats,
    });
    expect(openingText({ name: 'Cálculo III', classNumber: 2 }, seats)).toEqual(
      { title, body },
    );
  });

  it('sends suggestions, lists them, finds no similar ones without GitHub and explains the refusals', async () => {
    const ideas = createIdeasServer(
      studentSession('209900000031', 'RENATA ALVES').student,
    );
    await expect(ideas.mine()).resolves.toEqual({
      ideas: [],
      remainingToday: 3,
    });
    // o servidor do teste não tem o GitHub: nenhuma parecida, e somar o
    // pedido a um issue não dá
    await expect(
      ideas.similar('Avisar quando abrir vaga no RID'),
    ).resolves.toEqual([]);
    await expect(ideas.vote(31)).rejects.toEqual(new IdeaError('github'));

    const request: NewIdea = {
      title: 'Avisar quando abrir vaga no RID',
      area: 'rid',
      problem: 'Pedi Cálculo II e fiquei na fila. Abro o portal toda hora.',
      idea: 'Um aviso quando a vaga abrir',
      portal: 'no',
      appVersion: '2.20.0',
      platform: 'android',
      seenSimilar: [31],
    };
    const sent = await ideas.submit(request);
    expect(sent).toEqual({
      id: expect.any(String),
      kind: 'sent',
      title: request.title,
      area: 'rid',
      createdAt: expect.any(Number),
      status: 'received',
      issue: null,
      requests: 1,
    });

    // fica pública: o contato não passa, e o servidor diz em qual campo
    const refused = (change: Partial<NewIdea>) =>
      ideas.submit({ ...request, ...change }).catch((error: unknown) => error);
    const atProblem = await refused({
      problem: 'Me chama no @dudauerj se precisar.',
    });
    expect(atProblem).toEqual(new IdeaError('contact', 'problem'));
    expect((atProblem as IdeaError).field).toBe('problem');
    const linkInIdea = await refused({ idea: 'Veja em www.exemplo.com' });
    expect((linkInIdea as IdeaError).field).toBe('idea');
    await expect(ideas.submit({ ...request, title: 'Oi' })).rejects.toEqual(
      new AppError('INVALID_INPUT'),
    );

    // as recusadas não contam no dia
    await expect(ideas.mine()).resolves.toEqual({
      ideas: [sent],
      remainingToday: 2,
    });
    await ideas.submit({ ...request, title: 'Pontos de ônibus no Mapa' });
    await ideas.submit({ ...request, title: 'Cardápio do bandejão no Início' });
    await expect(
      ideas.submit({ ...request, title: 'Modo escuro no widget' }),
    ).rejects.toEqual(new IdeaError('limit'));
    const mine = await ideas.mine();
    expect(mine.remainingToday).toBe(0);
    expect(mine.ideas.map(idea => idea.title)).toEqual([
      'Cardápio do bandejão no Início',
      'Pontos de ônibus no Mapa',
      request.title,
    ]);
  });
});
