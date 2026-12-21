import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase } from '../src/adapters/outbound/mongo/connection.ts';
import { defineModels } from '../src/adapters/outbound/mongo/models.ts';
import { createMongoRepositories } from '../src/adapters/outbound/mongo/repositories.ts';
import { createCompanion } from '../src/modules/companion/application.ts';
import { ConflictError, NotFoundError } from '../src/shared/errors.ts';
import { startMongo, type Mongo } from './mongo.ts';
import { manualClock, silentLogger } from './support.ts';

// O repositório da Companhia agora contra um mongod de verdade.

const MINUTE = 60 * 1000;
let mongo: Mongo;
let sequence = 0;
const opened: Array<{ disconnect(): Promise<void> }> = [];

before(async () => {
  mongo = await startMongo();
});

test('private reports retry through Mongo with a stable id and without a public call', async () => {
  const { clock, companion, repositories, models } = await open();
  const api = companion.departures!;
  const at = Math.ceil(clock.now() / (5 * MINUTE)) * 5 * MINUTE + 20 * MINUTE;
  const accept = (studentId: string, name: string) =>
    api.act({ studentId }, { action: 'accept', at, name, route: 'station' });
  const { departure } = await accept('aa', 'Bia');
  await accept('bb', 'Caio');
  const repo = repositories.companionReports;
  const create = repo.create;
  repo.create = async (report, id) => {
    await create(report, id);
    throw new Error('response lost');
  };
  await api.act(
    { studentId: 'aa' },
    { action: 'report', request: departure!.request, reason: 'harassment' },
  );
  const queued = (await repositories.companionDepartures.read())!
    .pendingReports;
  assert.equal(queued.length, 1);
  assert.ok(queued[0].expiresAt instanceof Date);
  repo.create = create;
  await api.sweep();
  assert.deepEqual(
    (await repositories.companionDepartures.read())!.pendingReports,
    [],
  );
  assert.equal(await models.companionReports.countDocuments(), 1);
  const [report] = await companion.reportsForReview(1);
  assert.equal(report.id, queued[0].id);
  assert.equal(report.destination, 'station');
  assert.equal(report.people.length, 2);
  assert.equal(report.hidden, true);
});

after(async () => {
  await Promise.all(opened.map(db => db.disconnect()));
  await mongo.stop();
});

/**
 * O começo do relógio: agora, ou 3 horas depois se faltarem menos de 2 para a
 * meia-noite de São Paulo (o dia das contagens). Os testes avançam o relógio
 * uns 30 minutos e conferem as contagens "de hoje"; perto da meia-noite, parte
 * delas caía no dia seguinte (o CI falhou assim às 23h50). Para a frente, e não
 * para trás, para os índices TTL do Mongo não apagarem nada no meio do teste.
 */
function clockStart(now = Date.now()) {
  const hour = Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Sao_Paulo',
      hour: 'numeric',
      hourCycle: 'h23',
    }).format(now),
  );
  return hour >= 22 ? now + 3 * 60 * 60 * 1000 : now;
}

async function open() {
  const db = createDatabase({
    uri: mongo.getUri(`ao-uerj-companion-${++sequence}`),
    timeoutMs: 5000,
    logger: silentLogger,
  });
  assert.equal(await db.connect(), true);
  opened.push(db);
  const models = defineModels(db.connection);
  await Promise.all(Object.values(models).map(model => model.init()));
  const repositories = createMongoRepositories(models);
  const clock = manualClock(clockStart());
  const companion = createCompanion({
    calls: repositories.companionCalls,
    departures: repositories.companionDepartures,
    reports: repositories.companionReports,
    stats: repositories.companionStats,
    watchers: repositories.companionWatchers,
    watchingCacheMs: 0,
    now: clock.now,
  });
  return { models, repositories, clock, companion };
}

const request = (at: Date) => ({
  kind: 'lunch' as const,
  at,
  spot: 'ru' as const,
  destination: null,
  note: 'Mesa perto da entrada',
  capacity: 4,
  name: 'Júlia',
});

test('private departures use one revision for competing accepts, per-account reads and symmetric blocks', async () => {
  const { models, clock, companion, repositories } = await open();
  const api = companion.departures!;
  const at = Math.ceil(clock.now() / (5 * MINUTE)) * 5 * MINUTE + 20 * MINUTE;
  const accept = (studentId: string, name: string) =>
    api.act({ studentId }, { action: 'accept', at, name, route: 'station' });
  const [one, two] = await Promise.all([
    accept('aa', 'Bia'),
    accept('bb', 'Caio'),
  ]);
  assert.equal(
    [one, two].filter(v => v.departure?.phase === 'formed').length,
    1,
  );
  const mine = (await api.status({ studentId: 'aa' })).departure!;
  const other = (await api.status({ studentId: 'bb' })).departure!;
  assert.equal(mine.phase, 'formed');
  assert.equal(mine.members.length, 2);
  assert.equal((await api.status({ studentId: 'zz' })).departure, null);
  assert.deepEqual((await companion.list()).calls, []);
  assert.equal(await models.companionDepartures.countDocuments(), 1);
  const indexes = await models.companionDepartures.collection.indexes();
  assert.ok(
    indexes.some(i => i.key.expiresAt === 1 && i.expireAfterSeconds === 0),
  );
  await api.act(
    { studentId: 'aa' },
    { action: 'block', request: mine.request, ref: other.request },
  );
  assert.deepEqual(
    await repositories.companionDepartures.excluded('bb'),
    new Set(['aa']),
  );
  await accept('aa', 'Bia');
  await accept('bb', 'Caio');
  assert.equal(
    (await api.status({ studentId: 'aa' })).departure?.phase,
    'waiting',
  );
  assert.equal(
    (await api.status({ studentId: 'bb' })).departure?.phase,
    'waiting',
  );
  const [day] = await companion.statsForReview(1);
  assert.equal(day.counts.return_groups, 1);
  assert.equal(day.counts.return_matched, 2);
  assert.equal(day.counts.return_requests, 4);
  clock.advance(3 * 60 * MINUTE);
  await companion.deliverWatches();
  assert.equal(
    (await repositories.companionDepartures.read())?.groups.length,
    0,
  );
});

test('the calls and the reports vanish by TTL, and the list has its index', async () => {
  const { models } = await open();
  const keys = async (model: typeof models.companionCalls) =>
    (await model.collection.indexes())
      .filter(index => !('_id' in index.key))
      .map(index => [index.key, index.expireAfterSeconds ?? null]);
  assert.deepEqual(await keys(models.companionCalls), [
    [{ expiresAt: 1 }, 0],
    [{ listedUntil: 1 }, null],
    // uma chamada aberta por aluno: as dele, pela sessão
    [{ 'members.student': 1 }, null],
  ]);
  assert.deepEqual(
    (await models.companionReports.collection.indexes())
      .filter(index => !('_id' in index.key))
      .map(index => [index.key, index.expireAfterSeconds ?? null]),
    [
      [{ expiresAt: 1 }, 0],
      [{ createdAt: -1 }, null],
      [{ callId: 1 }, null],
    ],
  );
  // os números e quem olhou também somem sozinhos
  for (const model of [models.companionStats, models.companionWatchers])
    assert.deepEqual(
      (await model.collection.indexes())
        .filter(index => !('_id' in index.key))
        .map(index => [index.key, index.expireAfterSeconds ?? null]),
      [[{ expiresAt: 1 }, 0]],
    );
});

test('the last seat goes to one person only, even at the same time', async () => {
  const { companion, clock } = await open();
  const { call } = await companion.open(
    request(new Date(clock.now() + 20 * MINUTE)),
  );
  const names = ['Ana', 'Bia', 'Caio', 'Davi', 'Eva', 'Fábio'];
  const results = await Promise.allSettled(
    names.map(name => companion.join(call.id, name)),
  );
  const joined = results.filter(result => result.status === 'fulfilled');
  const refused = results.filter(result => result.status === 'rejected');
  // 4 vagas: quem chamou e mais três
  assert.equal(joined.length, 3);
  assert.equal(refused.length, 3);
  for (const result of refused)
    assert.ok(
      result.reason instanceof ConflictError &&
        result.reason.code === 'call_full',
    );
  const {
    calls: [listed],
  } = await companion.list();
  assert.equal(listed.going, 4);
  // a chamada chegou a duas pessoas uma vez só, mesmo com três entrando juntos
  const [today] = await companion.statsForReview(1);
  assert.equal(today.counts.filled_lunch, 1);
  assert.equal(today.counts.joined, 3);
  assert.equal(today.counts.full, 1);
});

test('the host removes someone for good, and the counts and the watchers live in Mongo', async () => {
  const { companion, clock, models } = await open();
  const host = await companion.open(
    request(new Date(clock.now() + 5 * MINUTE)),
  );
  const ana = await companion.join(host.call.id, 'Ana');
  const ref = ana.call.members.find(member => member.you)!.ref;
  assert.match(ref, /^[A-Za-z0-9_-]{11}$/);

  const remaining = await companion.remove(host.call.id, host.memberKey, ref);
  assert.deepEqual(
    remaining.members.map(member => member.name),
    ['Júlia'],
  );
  await assert.rejects(
    companion.read(host.call.id, ana.memberKey),
    (err: unknown) =>
      err instanceof Error && 'code' in err && err.code === 'removed_from_call',
  );
  const stored = await models.companionCalls
    .findById(host.call.id)
    .lean<{ removed: string[]; filledAt: Date | null }>();
  assert.equal(stored?.removed.length, 1);
  assert.ok(stored?.filledAt);

  // "Cheguei no ponto" conta a chamada uma vez, e só com companhia: aqui,
  // quem chamou ficou sozinho
  await companion.say(host.call.id, host.memberKey, 'at_spot');
  await companion.say(host.call.id, host.memberKey, 'at_spot');
  const bia = await companion.join(host.call.id, 'Bia');
  await companion.say(host.call.id, bia.memberKey, 'at_spot');

  // quem olha conta uma vez nos 15 minutos
  await companion.list('viewer-a');
  await companion.list('viewer-a');
  assert.equal((await companion.list('viewer-b')).watching, 2);
  clock.advance(16 * MINUTE);
  assert.equal((await companion.list('viewer-c')).watching, 1);

  // a moderação tira do ar, e as denúncias passam a dizer isso
  const late = await companion.open(
    request(new Date(clock.now() + 5 * MINUTE)),
  );
  await companion.report(late.call.id, { outsider: true }, 'spam');
  assert.equal(await companion.hideByModerator(late.call.id), 'hidden');
  assert.equal(await companion.hideByModerator(late.call.id), 'gone');
  const [report] = await companion.reportsForReview(1);
  assert.equal(report.hidden, true);
  assert.equal(report.source, 'outsider');

  const [today] = await companion.statsForReview(1);
  assert.equal(today.counts.opened_lunch, 2);
  assert.equal(today.counts.removed, 1);
  assert.equal(today.counts.phrase_at_spot, 3);
  assert.equal(today.counts.arrived_lunch, 1);
  assert.equal(today.counts.reports_outsider, 1);
  assert.equal(today.counts.hidden_moderation, 1);
  const lookers = Object.entries(today.counts)
    .filter(([key]) => key.startsWith('lookers_h'))
    .reduce((total, [, value]) => total + (value ?? 0), 0);
  assert.equal(lookers, 3);
});

test('the stored call keeps only hashes of the keys, the recent phrases and one report per member', async () => {
  const { companion, clock, models } = await open();
  const host = await companion.open(
    request(new Date(clock.now() + 5 * MINUTE)),
  );
  const ana = await companion.join(host.call.id, 'Ana');
  for (let i = 0; i < 65; i++)
    await companion.say(host.call.id, ana.memberKey, 'on_my_way');
  const read = await companion.read(host.call.id, host.memberKey);
  assert.equal(read.feed.length, 60);

  const stored = await models.companionCalls
    .findById(host.call.id)
    .lean<Record<string, unknown>>();
  const text = JSON.stringify(stored);
  assert.ok(!text.includes(host.memberKey.toString('base64url')));
  assert.ok(!text.includes(ana.memberKey.toString('base64url')));
  assert.equal('createdAt' in (stored ?? {}), false);

  await companion.report(host.call.id, { memberKey: ana.memberKey }, 'spam');
  await companion.report(host.call.id, { memberKey: ana.memberKey }, 'spam');
  assert.equal(await models.companionReports.countDocuments(), 1);

  // quem sai sai; quem chamou e sai encerra
  await companion.leave(host.call.id, ana.memberKey);
  assert.equal((await companion.read(host.call.id, host.memberKey)).going, 1);
  await companion.leave(host.call.id, host.memberKey);
  assert.deepEqual((await companion.list()).calls, []);

  // depois do prazo, a consulta já não acha (o TTL passa a cada minuto)
  clock.advance(40 * MINUTE);
  await assert.rejects(
    companion.read(host.call.id, host.memberKey),
    NotFoundError,
  );
});

test('the "Me avise" requests: one per student, gone by TTL, and a claim takes each one once', async () => {
  const { models, repositories, clock } = await open();
  assert.deepEqual(
    (await models.companionCallWatches.collection.indexes())
      .filter(index => !('_id' in index.key))
      .map(index => [index.key, index.expireAfterSeconds ?? null]),
    [[{ until: 1 }, 0]],
  );
  assert.equal(
    models.companionCallWatches.collection.collectionName,
    'companioncallwatches',
  );
  const watches = repositories.companionCallWatches;
  const now = new Date(clock.now());
  const watch = {
    student: 'marina',
    kind: 'lunch' as const,
    until: new Date(now.getTime() + 60 * MINUTE),
    seen: ['a', 'b'],
    device: { platform: 'ios' as const, token: 'ab'.repeat(32) },
    createdAt: now,
  };
  await watches.put(watch);
  await watches.put({ ...watch, student: 'lucas', kind: 'home' });
  assert.deepEqual(await watches.find('marina', now), watch);
  assert.equal(
    await watches.find('marina', new Date(now.getTime() + 60 * MINUTE)),
    null,
  );
  assert.deepEqual(
    (await watches.listActive(now)).map(item => item.student).sort(),
    ['lucas', 'marina'],
  );

  // o novo fica no lugar do antigo
  const newer = { ...watch, seen: [], createdAt: new Date(now.getTime() + 1) };
  await watches.put(newer);
  assert.equal(await models.companionCallWatches.countDocuments(), 2);
  assert.equal(await watches.claim(watch), false);

  // três envios ao mesmo tempo: um leva o pedido
  const claims = await Promise.all([
    watches.claim(newer),
    watches.claim(newer),
    watches.claim(newer),
  ]);
  assert.deepEqual(claims.filter(Boolean), [true]);
  assert.equal(await watches.find('marina', now), null);

  // o que não chegou volta; com outro pedido no lugar, fica o outro
  await watches.restore(newer);
  assert.deepEqual(await watches.find('marina', now), newer);
  await watches.restore(watch);
  assert.deepEqual(
    (await watches.find('marina', now))?.createdAt,
    newer.createdAt,
  );

  await watches.remove('marina');
  await watches.remove('marina');
  assert.deepEqual(
    (await watches.listActive(now)).map(item => item.student),
    ['lucas'],
  );
});
