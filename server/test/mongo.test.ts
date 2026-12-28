import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

import { createDatabase } from '../src/adapters/outbound/mongo/connection.ts';
import { defineModels } from '../src/adapters/outbound/mongo/models.ts';
import { createMongoRepositories } from '../src/adapters/outbound/mongo/repositories.ts';
import { createServer } from '../src/composition.ts';
import { UNKNOWN_PAGE } from '../src/modules/reports/domain.ts';
import { createPortalWatch } from '../src/modules/portal/application.ts';
import { UnavailableError } from '../src/shared/errors.ts';
import { startMongo, type Mongo } from './mongo.ts';
import { silentLogger, testConfig } from './support.ts';

// Os adaptadores do MongoDB contra um mongod de verdade, na versão da produção.

let mongo: Mongo;
let sequence = 0;
/** Um banco novo por teste, no mesmo mongod. */
const freshUri = () => mongo.getUri(`ao-uerj-test-${++sequence}`);

/** Conecta, registra os modelos e espera os índices. */
async function open(uri = freshUri(), autoIndex = true) {
  const db = createDatabase({
    uri,
    timeoutMs: 5000,
    autoIndex,
    logger: silentLogger,
  });
  assert.equal(await db.connect(), true);
  const models = defineModels(db.connection);
  await Promise.all(Object.values(models).map(model => model.init()));
  return { db, models, repositories: createMongoRepositories(models) };
}

const opened: Array<{ disconnect(): Promise<void> }> = [];

/** Uns milissegundos, para dois documentos não terem o mesmo `createdAt`. */
const tick = () => new Promise(resolve => setTimeout(resolve, 5));

before(async () => {
  mongo = await startMongo();
});

after(async () => {
  await Promise.all(opened.map(db => db.disconnect()));
  await mongo.stop();
});

/** As chaves de cada índice da coleção, fora o `_id`. */
async function indexesOf(
  model: ReturnType<typeof defineModels>[keyof ReturnType<typeof defineModels>],
) {
  const indexes = await model.collection.indexes();
  return indexes.map(index => index.key).filter(key => !('_id' in key));
}

test('the connection opens on the old collections, with the indexes the queries use, and closes', async () => {
  const db = createDatabase({
    uri: freshUri(),
    timeoutMs: 5000,
    logger: silentLogger,
  });
  assert.equal(db.status(), 'disconnected');
  assert.equal(db.isReady(), false);
  assert.equal(await db.connect(), true);
  assert.equal(db.status(), 'connected');
  // conectado, chamar de novo não abre outra conexão
  assert.equal(await db.connect(), true);

  const models = defineModels(db.connection);
  await Promise.all(Object.values(models).map(model => model.init()));
  // os nomes das coleções de produção
  assert.deepEqual(
    Object.values(models)
      .map(model => model.collection.collectionName)
      .sort(),
    [
      'campusanswers',
      'campusdays',
      'campusmeasurements',
      'campusnotices',
      'campuspeople',
      'campuspushdevices',
      'campusstats',
      'campussubscriptions',
      'companionblocks',
      'companioncalls',
      'companioncallwatches',
      'companiondepartures',
      'companionreports',
      'companionstats',
      'companionwatchers',
      'docentes',
      'errorreports',
      'ideas',
      'ideavotes',
      'issuancecounters',
      'muralmessages',
      'otaentries',
      'portalpushdevices',
      'portalreturnalerts',
      'roomanswers',
      'seatalerts',
      'seatreadings',
      'spenttokens',
      'students',
      'studentsessions',
      'suggestions',
      'trackedissues',
      'usedchallenges',
    ],
  );
  assert.deepEqual(await indexesOf(models.teachers), [{ docente: 1 }]);
  assert.deepEqual(await indexesOf(models.errorReports), [{ createdAt: -1 }]);
  assert.deepEqual(await indexesOf(models.suggestions), [{ createdAt: -1 }]);
  assert.deepEqual(await indexesOf(models.muralMessages), [
    { disciplina: 1, periodo: 1, turma: 1, createdAt: -1 },
  ]);
  // a matrícula (pelo HMAC) é única; as sessões vencem pelo TTL
  assert.deepEqual(await indexesOf(models.students), [
    { lookup: 1 },
    { lastSeenAt: -1 },
    { 'ban.at': -1 },
  ]);
  assert.deepEqual(await indexesOf(models.studentSessions), [
    { expiresAt: 1 },
    { student: 1 },
  ]);
  // Agora no campus: a lista de agora, o mesmo lugar, os do aluno, o resumo
  // e os denunciados; as respostas e os dias vencem pelo TTL
  assert.deepEqual(await indexesOf(models.campusNotices), [
    { purgeAt: 1 },
    { endedAt: 1, removedAt: 1, expiresAt: 1 },
    { reporter: 1, createdAt: -1 },
    { createdAt: -1 },
  ]);
  assert.deepEqual(await indexesOf(models.campusAnswers), [{ purgeAt: 1 }]);
  assert.deepEqual(await indexesOf(models.campusSubscriptions), [
    { student: 1, expiresAt: 1 },
    { channel: 1, answeredAt: 1, expiresAt: 1 },
    { eventId: 1 },
    { purgeAt: 1 },
  ]);
  assert.deepEqual(await indexesOf(models.campusMeasurements), [
    { finishedAt: 1 },
    { purgeAt: 1 },
  ]);
  for (const model of [models.campusSubscriptions, models.campusMeasurements]) {
    const indexes = await model.collection.indexes();
    assert.equal(
      indexes.find(index => 'purgeAt' in index.key)?.expireAfterSeconds,
      0,
    );
  }
  // os números do dia, sem aluno, vencem depois de meio ano
  assert.deepEqual(await indexesOf(models.campusStats), [{ expiresAt: 1 }]);
  assert.deepEqual(await indexesOf(models.campusPeople), []);
  assert.deepEqual(await indexesOf(models.campusDays), [
    { purgeAt: 1 },
    { day: 1 },
  ]);
  // o aviso de vaga: os do aluno e o dono de cada token; o aviso e a leitura
  // vencem na data gravada
  assert.deepEqual(await indexesOf(models.seatAlerts), [
    { expiresAt: 1 },
    { student: 1 },
    { token: 1 },
  ]);
  assert.deepEqual(await indexesOf(models.seatReadings), [{ expiresAt: 1 }]);
  for (const model of [models.seatAlerts, models.seatReadings]) {
    const indexes = await model.collection.indexes();
    assert.equal(
      indexes.find(index => 'expiresAt' in index.key)?.expireAfterSeconds,
      0,
    );
  }
  // as salas da turma: a lista do período, as do aluno e a moderação; vencem no
  // fim das aulas
  assert.deepEqual(await indexesOf(models.roomAnswers), [
    { expiresAt: 1 },
    { term: 1 },
    { student: 1 },
    { answeredAt: -1 },
  ]);
  // as atualizações pelo ar: a mais recente de cada runtime, o mesmo texto e o
  // mesmo update uma vez só, e o bundle de cada plataforma
  assert.deepEqual(await indexesOf(models.otaEntries), [
    { platform: 1, runtimeVersion: 1, publishedAt: -1 },
    { platform: 1, runtimeVersion: 1, bodyHash: 1 },
    { platform: 1, runtimeVersion: 1, updateId: 1 },
    { launchAsset: 1 },
  ]);
  // as sugestões do app: as do aluno (e o limite do dia) e a fila da
  // moderação; os pedidos, por aluno e por issue
  assert.deepEqual(await indexesOf(models.ideas), [
    { studentId: 1, createdAt: -1 },
    { status: 1, createdAt: -1 },
  ]);
  assert.deepEqual(await indexesOf(models.ideaVotes), [
    { studentId: 1 },
    { issue: 1 },
  ]);
  assert.deepEqual(await indexesOf(models.trackedIssues), []);

  await db.disconnect();
  assert.equal(db.status(), 'disconnected');
  // depois do disconnect, ninguém reconecta
  assert.equal(await db.connect(), false);
});

test('without autoIndex, a connection to production creates no collection and no index', async () => {
  const { db, models, repositories } = await open(freshUri(), false);
  opened.push(db);
  assert.deepEqual(await db.connection.db!.listCollections().toArray(), []);

  // gravar continua funcionando (o Mongo cria a coleção), sem índice nenhum
  await repositories.suggestions.create({ name: 'Ana', content: 'Oi' });
  assert.deepEqual(await indexesOf(models.suggestions), []);
});

test('the mural keeps each thread apart and pages the newest messages oldest first', async () => {
  const { db, models, repositories } = await open();
  opened.push(db);
  const thread = {
    subjectId: 'IME01-10001',
    period: '2026.2',
    classNumber: '1',
  };
  // uma mensagem antiga, gravada antes das datas
  await models.muralMessages.collection.insertOne({
    fullName: 'Antigo',
    disciplina: thread.subjectId,
    periodo: thread.period,
    turma: thread.classNumber,
    message: 'sem data',
  });
  const post = (text: string, where = thread) =>
    repositories.messages.create({
      thread: where,
      authorName: '  Ana Souza  ',
      text,
    });

  for (const text of ['um', 'dois', 'três', 'quatro']) await post(text);
  await post('outra turma', { ...thread, classNumber: '2' });
  await post('outro período', { ...thread, period: '2026.1' });

  const page = await repositories.messages.listThread(thread, 3);
  assert.deepEqual(
    page.map(message => message.text),
    ['dois', 'três', 'quatro'],
  );
  const [first] = page;
  assert.equal(first.authorName, 'Ana Souza');
  assert.deepEqual(first.thread, thread);
  assert.match(first.id, /^[0-9a-f]{24}$/);
  assert.ok(first.createdAt instanceof Date && first.createdAt.getTime() > 0);

  // a sem data é a mais antiga, com a data de 1970
  const all = await repositories.messages.listThread(thread, 10);
  assert.equal(all.length, 5);
  assert.equal(all[0].text, 'sem data');
  assert.equal(all[0].createdAt.getTime(), 0);

  assert.deepEqual(
    await repositories.messages.listThread({ ...thread, classNumber: '3' }, 10),
    [],
  );
});

test('the mural counts what came after a date, without who asks', async () => {
  const { db, models, repositories } = await open();
  opened.push(db);
  const thread = {
    subjectId: 'IME01-10001',
    period: '2026.2',
    classNumber: '1',
  };
  await models.muralMessages.collection.insertMany(
    [
      { message: 'sem data' },
      { message: 'lida', createdAt: new Date(1000), studentId: 'bea' },
      { message: 'nova', createdAt: new Date(2000), studentId: 'bea' },
      { message: 'minha', createdAt: new Date(3000), studentId: 'ada' },
      // a rota antiga não guarda o aluno
      { message: 'antiga', createdAt: new Date(4000) },
      { message: 'outra', createdAt: new Date(5000), turma: '2' },
    ].map(message => ({
      fullName: 'Bea',
      disciplina: thread.subjectId,
      periodo: thread.period,
      turma: thread.classNumber,
      ...message,
    })),
  );
  const count = (except: string | null, limit = 100) =>
    repositories.messages.countSince(thread, new Date(1000), {
      except,
      limit,
    });
  assert.equal(await count('ada'), 2);
  assert.equal(await count(null), 3);
  assert.equal(await count(null, 2), 2);
});

test('the teacher names come sorted and without the nameless documents', async () => {
  const { db, models, repositories } = await open();
  opened.push(db);
  // como os documentos antigos estão no banco: sem passar pelo esquema
  await models.teachers.collection.insertMany([
    { docente: 'BRUNO LIMA', disciplinas: { 'IME01-10001': { turmas: [1] } } },
    { docente: 'ANA (SUBSTITUTA)', disciplinas: {} },
    { disciplinas: { 'IME01-10002': {} } },
    { docente: null },
    { docente: 'ANA MARIA' },
  ]);

  assert.deepEqual(await repositories.teachers.listNames(), [
    'ANA (SUBSTITUTA)',
    'ANA MARIA',
    'BRUNO LIMA',
  ]);

  const bruno = await repositories.teachers.searchByName('bruno', 10);
  assert.equal(bruno.length, 1);
  assert.equal(bruno[0].name, 'BRUNO LIMA');
  assert.deepEqual(bruno[0].subjects, { 'IME01-10001': { turmas: [1] } });

  // o texto é literal: parêntese casa, sintaxe de expressão regular não
  assert.deepEqual(
    (await repositories.teachers.searchByName('(subst', 10)).map(t => t.name),
    ['ANA (SUBSTITUTA)'],
  );
  assert.deepEqual(await repositories.teachers.searchByName('.*', 10), []);
  assert.equal((await repositories.teachers.searchByName('ana', 1)).length, 1);
});

test('an error report and a suggestion keep the old fields and are listed newest first', async () => {
  const { db, models, repositories } = await open();
  opened.push(db);

  const report = await repositories.reports.create({
    page: ' Login ',
    description: 'Não entra',
    email: ' Ana@UERJ.br ',
    attachmentIds: ['arquivo-1', 'arquivo-2'],
  });
  assert.equal(report.page, 'Login');
  assert.equal(report.email, 'ana@uerj.br');
  assert.deepEqual(report.attachmentIds, ['arquivo-1', 'arquivo-2']);
  // no banco, o nome antigo do campo
  const stored = await models.errorReports.collection.findOne({});
  assert.deepEqual(stored?.filesID, ['arquivo-1', 'arquivo-2']);

  // relatos chegam com segundos de diferença; no mesmo milissegundo, empatam
  await tick();
  await repositories.reports.create({ page: 'Notas', attachmentIds: [] });
  assert.deepEqual(
    (await repositories.reports.listRecent(10)).map(item => item.page),
    ['Notas', 'Login'],
  );
  assert.equal((await repositories.reports.listRecent(1)).length, 1);

  await repositories.suggestions.create({
    name: 'Ana',
    content: 'Modo escuro',
    email: 'ANA@UERJ.BR',
  });
  await tick();
  await repositories.suggestions.create({ name: 'Bia', content: 'Widget' });
  const suggestions = await repositories.suggestions.listRecent(10);
  assert.deepEqual(
    suggestions.map(item => item.name),
    ['Bia', 'Ana'],
  );
  assert.equal(suggestions[1].email, 'ana@uerj.br');
  assert.equal(suggestions[0].email, undefined);
});

test('the review counts by screen, filters by status and resolves by id, old reports included', async () => {
  const { db, models, repositories } = await open();
  opened.push(db);
  const { reports } = repositories;
  const login = await reports.create({ page: 'Login', attachmentIds: [] });
  await tick();
  const notes = await reports.create({ page: 'Notas', attachmentIds: [] });
  await tick();
  await reports.create({ page: 'Notas', attachmentIds: [] });
  // um relato de antes da triagem: sem o campo resolvedAt
  await models.errorReports.collection.insertOne({
    page: 'RID',
    filesID: [],
    createdAt: new Date(Date.UTC(2024, 5, 1)),
  });
  assert.equal(login.resolvedAt, null);

  assert.deepEqual(await reports.summarize(), {
    open: 4,
    resolved: 0,
    pages: [
      { page: 'Notas', open: 2, resolved: 0 },
      { page: 'Login', open: 1, resolved: 0 },
      { page: 'RID', open: 1, resolved: 0 },
    ],
  });

  const at = new Date(Date.UTC(2026, 10, 1, 12));
  const resolved = await reports.setResolvedAt(notes.id, at);
  assert.deepEqual(resolved?.resolvedAt, at);
  const summary = await reports.summarize();
  assert.deepEqual([summary.open, summary.resolved], [3, 1]);
  assert.deepEqual(summary.pages[0], { page: 'Notas', open: 1, resolved: 1 });

  const pages = (found: { reports: { page: string }[] }) =>
    found.reports.map(report => report.page);
  const pending = await reports.listForReview({ status: 'open' }, 10);
  assert.deepEqual(pages(pending), ['Notas', 'Login', 'RID']);
  assert.equal(pending.total, 3);
  const limited = await reports.listForReview({ status: 'open' }, 1);
  assert.deepEqual([limited.reports.length, limited.total], [1, 3]);
  assert.deepEqual(
    pages(await reports.listForReview({ status: 'resolved' }, 10)),
    ['Notas'],
  );
  assert.deepEqual(
    pages(await reports.listForReview({ status: 'all', page: 'Notas' }, 10)),
    ['Notas', 'Notas'],
  );

  assert.equal((await reports.findById(login.id))?.page, 'Login');
  // um id que não é do Mongo não vira consulta, nem erro
  assert.equal(await reports.findById('nao-e-um-id'), null);
  assert.equal(await reports.findById('0123456789abcdef01234567'), null);
  assert.equal(await reports.setResolvedAt('nao-e-um-id', at), null);
  assert.equal((await reports.setResolvedAt(notes.id, null))?.resolvedAt, null);
});

/** O índice TTL de um modelo: `0` apaga cada documento no `expiresAt`. */
async function ttlOf(model: {
  collection: {
    indexes(): Promise<{ key: object; expireAfterSeconds?: number }[]>;
  };
}) {
  return (await model.collection.indexes()).find(
    index => 'expiresAt' in index.key,
  )?.expireAfterSeconds;
}

test('a student token and an issuance challenge are spent once, kept only as a hash until the date given', async () => {
  const { db, models, repositories } = await open();
  opened.push(db);
  const until = new Date(Date.UTC(2026, 11, 1));
  const id = 'a'.repeat(64);

  for (const [store, model] of [
    [repositories.spentTokens, models.spentTokens],
    [repositories.usedChallenges, models.usedChallenges],
  ] as const) {
    assert.equal(await store.spend(id, until), true);
    assert.equal(await store.spend(id, until), false);
    assert.equal(await store.spend('b'.repeat(64), until), true);

    // nada além do hash e do prazo: nem a hora do uso
    const stored = await model.collection.findOne({ _id: id } as never);
    assert.deepEqual(Object.keys(stored ?? {}).sort(), ['_id', 'expiresAt']);
    // o MongoDB apaga cada um quando o prazo passa
    assert.equal(await ttlOf(model), 0);
  }
  // as duas coleções não se misturam
  assert.equal(await models.spentTokens.countDocuments(), 2);
});

test('the batches of an installation are counted atomically up to the limit, even when the first two race', async () => {
  const { db, models, repositories } = await open();
  opened.push(db);
  const counter = repositories.issuanceCounters;
  const until = new Date(Date.UTC(2026, 10, 3));

  // dois pedidos ao mesmo tempo criam o mesmo contador: os dois contam
  assert.deepEqual(
    await Promise.all([
      counter.count('c'.repeat(64), 3, until),
      counter.count('c'.repeat(64), 3, until),
    ]),
    [true, true],
  );
  assert.equal(await counter.count('c'.repeat(64), 3, until), true);
  assert.equal(await counter.count('c'.repeat(64), 3, until), false);
  assert.equal(await counter.count('d'.repeat(64), 3, until), true);

  const stored = await models.issuanceCounters.collection.findOne({
    _id: 'c'.repeat(64),
  } as never);
  assert.deepEqual(stored, { _id: 'c'.repeat(64), count: 3, expiresAt: until });
  assert.equal(await ttlOf(models.issuanceCounters), 0);
});

test('old reports without a screen join one "Sem tela" line that filters like any other', async () => {
  const { db, models, repositories } = await open();
  opened.push(db);
  const { reports } = repositories;
  // como os 6 da produção: sem tela nem descrição; e um nulo, por garantia
  await models.errorReports.collection.insertMany([
    { filesID: [], createdAt: new Date(Date.UTC(2023, 0, 1)) },
    { page: null, filesID: [], createdAt: new Date(Date.UTC(2023, 0, 2)) },
  ]);
  // o empate de contagem que derrubou a página: a ordem compara os nomes
  await reports.create({ page: 'Notas', attachmentIds: [] });
  await reports.create({ page: 'Notas', attachmentIds: [] });

  const summary = await reports.summarize();
  assert.deepEqual(
    summary.pages.map(({ page, open: count }) => [page, count]),
    [
      ['Notas', 2],
      [UNKNOWN_PAGE, 2],
    ],
  );
  const unknown = await reports.listForReview(
    { status: 'open', page: UNKNOWN_PAGE },
    10,
  );
  assert.equal(unknown.total, 2);
  assert.ok(unknown.reports.every(report => report.page === UNKNOWN_PAGE));
  assert.ok(unknown.reports.every(report => report.description === undefined));
});

test('a database that goes away mid-flight is a 503, and a refused document is not', async () => {
  // um mongod só deste teste, para derrubar sem atrapalhar os outros
  const own = await startMongo();
  const db = createDatabase({
    uri: own.getUri('queda'),
    timeoutMs: 500,
    logger: silentLogger,
  });
  assert.equal(await db.connect(), true);
  const repositories = createMongoRepositories(defineModels(db.connection));
  const thread = {
    subjectId: 'IME01-10001',
    period: '2026.2',
    classNumber: '1',
  };

  // um documento que o esquema recusa segue como erro do servidor
  await assert.rejects(
    repositories.messages.create({ thread, authorName: '', text: 'oi' }),
    (err: Error) => err.name === 'ValidationError',
  );

  await own.stop();
  await assert.rejects(
    repositories.messages.listThread(thread, 10),
    (err: unknown) =>
      err instanceof UnavailableError && err.code === 'database_unavailable',
  );
  // com o banco fora, a conexão já se diz fechada, mas o cliente segue vivo:
  // se o disconnect não o fechar, este arquivo de testes nunca termina
  assert.equal(db.status(), 'disconnected');
  await db.disconnect();
});

test('the whole server runs on MongoDB: writes, reads, attachments and the status', async () => {
  const reportsDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ao-uerj-mongo-'));
  const portal = createPortalWatch({ probe: async () => 200 });
  const server = createServer(
    testConfig({
      MONGODB_URI: freshUri(),
      REPORTS_DIR: reportsDir,
      RELEASE_COMMIT: 'abc1234',
    }),
    silentLogger,
    { portal },
  );
  const { port } = await server.start(0);
  const base = `http://127.0.0.1:${port}/aouerj`;
  const post = (route: string, body: unknown) =>
    fetch(`${base}${route}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

  try {
    // a partida não espera o banco: as rotas dele respondem quando conectar
    for (let tries = 0; ; tries++) {
      const health = (await (await fetch(`${base}/health`)).json()) as {
        database: string;
      };
      if (health.database === 'connected') break;
      assert.ok(tries < 100, 'o banco não conectou');
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    const thread = { disciplina: 'IME01-10001', periodo: '2026.2', turma: 1 };
    assert.equal(
      (
        await post('/messages/post', {
          ...thread,
          fullName: 'Ana',
          message: 'Oi',
        })
      ).status,
      200,
    );
    const messages = (await (await post('/messages/get', thread)).json()) as {
      message: string;
      turma: string;
    }[];
    assert.equal(messages.length, 1);
    assert.equal(messages[0].message, 'Oi');
    assert.equal(messages[0].turma, '1');

    const reported = await post('/reportError', {
      page: 'Notas',
      html: ['<html>página</html>'],
    });
    assert.deepEqual(await reported.json(), { status: 'ok' });
    const files = await fs.readdir(reportsDir);
    assert.equal(files.length, 1);
    assert.match(files[0], /^Notas-[0-9a-f-]{36}\.html$/);

    const teachers = await (await fetch(`${base}/docentes`)).json();
    assert.deepEqual(teachers, { docentes: [] });

    const status = await fetch(`${base}/status`);
    assert.equal(status.status, 200);
    const body = (await status.json()) as {
      database: string;
      release: { commit: string };
    };
    assert.equal(body.database, 'connected');
    assert.equal(body.release.commit, 'abc1234');
  } finally {
    await server.stop();
    await fs.rm(reportsDir, { recursive: true, force: true });
  }
});

test('an app suggestion is decided once, a vote counts once per student, and the issue state is kept', async () => {
  const { db, repositories } = await open();
  opened.push(db);
  const { ideas, ideaVotes, trackedIssues } = repositories;

  const base = {
    title: 'Cardápio do bandejão no Início',
    area: 'home' as const,
    problem: 'Tenho que abrir o site do RU toda vez.',
    idea: null,
    portal: 'no' as const,
    appVersion: '2.20.0',
    platform: 'android' as const,
    seenSimilar: [31],
    studentId: 'aluno-1',
    status: 'received' as const,
    issue: null,
    reviewedAt: null,
  };
  const first = await ideas.create({
    ...base,
    createdAt: new Date('2026-11-19T10:00:00Z'),
  });
  const second = await ideas.create({
    ...base,
    title: 'Avisar vaga no RID',
    createdAt: new Date('2026-11-19T12:00:00Z'),
  });
  await ideas.create({
    ...base,
    studentId: 'aluno-2',
    createdAt: new Date('2026-11-19T11:00:00Z'),
  });

  assert.match(first.id, /^[0-9a-f]{24}$/);
  assert.deepEqual((await ideas.find(first.id))?.seenSimilar, [31]);
  assert.equal(await ideas.find('nao-existe'), null);
  assert.deepEqual(
    (await ideas.listByStudent('aluno-1', 10)).map(idea => idea.title),
    ['Avisar vaga no RID', 'Cardápio do bandejão no Início'],
  );
  assert.equal(
    await ideas.countByStudentSince(
      'aluno-1',
      new Date('2026-11-19T11:00:00Z'),
    ),
    1,
  );

  // a decisão só vale saindo do estado esperado: duas abas não publicam duas vezes
  const at = new Date('2026-11-19T13:00:00Z');
  const claimed = await ideas.decide(first.id, 'received', {
    status: 'published',
    issue: null,
    at,
  });
  assert.equal(claimed?.status, 'published');
  assert.equal(
    await ideas.decide(first.id, 'received', {
      status: 'archived',
      issue: null,
      at,
    }),
    null,
  );
  await ideas.decide(first.id, 'published', {
    status: 'published',
    issue: 42,
    at,
  });
  await ideas.decide(second.id, 'received', {
    status: 'merged',
    issue: 31,
    at,
  });
  assert.deepEqual(
    (await ideas.listIssueNumbers()).sort((a, b) => a - b),
    [31, 42],
  );
  assert.deepEqual(
    (await ideas.listByStatus(['received'], 10)).map(idea => idea.studentId),
    ['aluno-2'],
  );

  // um pedido por aluno e issue
  const vote = { issue: 31, studentId: 'aluno-1', createdAt: at };
  assert.equal(await ideaVotes.add(vote), true);
  assert.equal(await ideaVotes.add(vote), false);
  assert.equal(await ideaVotes.add({ ...vote, studentId: 'aluno-2' }), true);
  assert.equal(await ideaVotes.count(31), 2);
  assert.deepEqual(
    (await ideaVotes.listByStudent('aluno-1')).map(item => item.issue),
    [31],
  );
  assert.deepEqual(await ideaVotes.listIssueNumbers(), [31]);

  // o estado do issue é o último que o GitHub disse
  const issue = {
    number: 31,
    title: '[Sugestão] Aviso de vaga',
    url: 'https://github.com/pitroldev/ao-uerj-mobile-ts/issues/31',
    status: 'open' as const,
    plusOnes: 2,
    fromApp: false,
    updatedAt: at,
  };
  await trackedIssues.put(issue);
  await trackedIssues.put({ ...issue, status: 'planned', plusOnes: 3 });
  assert.deepEqual(await trackedIssues.findMany([31, 99]), [
    { ...issue, status: 'planned', plusOnes: 3 },
  ]);
  assert.deepEqual(await trackedIssues.findMany([]), []);
});
