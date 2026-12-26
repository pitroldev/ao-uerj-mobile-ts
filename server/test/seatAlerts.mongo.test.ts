import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase } from '../src/adapters/outbound/mongo/connection.ts';
import { defineModels } from '../src/adapters/outbound/mongo/models.ts';
import { createMongoRepositories } from '../src/adapters/outbound/mongo/repositories.ts';
import type { PushDevice } from '../src/shared/push.ts';
import { startMongo, type Mongo } from './mongo.ts';
import { silentLogger } from './support.ts';

/*
 * O aviso de vaga no MongoDB: um aviso por aluno e turma, um dono por token,
 * cada aviso contado uma vez e a vez de ler para um celular só.
 */

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const IPHONE: PushDevice = { platform: 'ios', token: 'ab'.repeat(32) };
const OTHER_IPHONE: PushDevice = { platform: 'ios', token: 'cd'.repeat(32) };

let mongo: Mongo;
let sequence = 0;
const opened: { disconnect(): Promise<void> }[] = [];

before(async () => {
  mongo = await startMongo();
});

after(async () => {
  await Promise.all(opened.map(db => db.disconnect()));
  await mongo.stop();
});

async function open() {
  const db = createDatabase({
    uri: mongo.getUri(`ao-uerj-seats-${++sequence}`),
    timeoutMs: 5000,
    logger: silentLogger,
  });
  assert.equal(await db.connect(), true);
  opened.push(db);
  const models = defineModels(db.connection);
  await Promise.all(Object.values(models).map(model => model.init()));
  return { models, repositories: createMongoRepositories(models) };
}

const now = new Date();
const later = (ms: number) => new Date(now.getTime() + ms);
const alert = (
  student: string,
  classNumber: number,
  device: PushDevice | null = null,
  createdAt = now,
) => ({
  student,
  subject: '1388',
  name: 'Cálculo III',
  classNumber,
  device,
  createdAt,
  expiresAt: new Date(createdAt.getTime() + 14 * DAY),
});

test('the alerts: one per student and class, renewed in place, one owner per token', async () => {
  const { repositories } = await open();
  const alerts = repositories.seatAlerts;
  await alerts.put(alert('marina', 1, IPHONE));
  await alerts.put(alert('marina', 2, IPHONE, later(MINUTE)));
  await alerts.put({ ...alert('bruna', 1), subject: '2057' });
  assert.deepEqual(
    (await alerts.listOf('marina', now)).map(item => item.classNumber),
    [2, 1],
  );
  assert.deepEqual((await alerts.listSubjects(now)).sort(), ['1388', '2057']);
  assert.deepEqual(await alerts.listOf('lucas', now), []);

  // renovar não esquece o que já foi contado
  const [second] = await alerts.listOf('marina', now);
  assert.equal(await alerts.claimTell(second, now), true);
  await alerts.put(alert('marina', 2, IPHONE, later(DAY)));
  const [renewed] = await alerts.listOf('marina', now);
  assert.deepEqual(renewed, {
    ...alert('marina', 2, IPHONE, later(DAY)),
    toldAt: now,
    wokenAt: null,
  });

  // o mesmo iPhone com outra conta: os da anterior ficam sem ele
  await alerts.put(alert('lucas', 1, IPHONE));
  assert.deepEqual(
    (await alerts.listReachable(now)).map(item => item.student),
    ['lucas'],
  );
  await alerts.setDevice('marina', OTHER_IPHONE);
  assert.equal((await alerts.listReachable(now)).length, 3);
  await alerts.setDevice('marina', IPHONE);
  assert.deepEqual(
    (await alerts.listReachable(now)).map(item => item.student),
    ['marina', 'marina'],
  );
  // o token recusado sai só se ainda for o mesmo
  await alerts.forgetDevice('marina', OTHER_IPHONE.token);
  assert.equal((await alerts.listReachable(now)).length, 2);
  await alerts.forgetDevice('marina', IPHONE.token);
  assert.deepEqual(await alerts.listReachable(now), []);

  // vencidos, não aparecem mesmo antes do TTL
  assert.deepEqual(await alerts.listOf('lucas', later(14 * DAY)), []);
  assert.deepEqual(await alerts.listSubjects(later(16 * DAY)), []);

  await alerts.remove({ student: 'marina', subject: '1388', classNumber: 2 });
  assert.equal((await alerts.listOf('marina', now)).length, 1);
  await alerts.removeAll('marina');
  assert.deepEqual(await alerts.listOf('marina', now), []);
  assert.equal((await alerts.listOf('lucas', now)).length, 1);
});

test('the alerts: told and woken once even with two rounds together', async () => {
  const { repositories } = await open();
  const alerts = repositories.seatAlerts;
  await alerts.put(alert('marina', 1, IPHONE));
  await alerts.put(alert('marina', 2, IPHONE));
  const first = async () =>
    (await alerts.listOf('marina', now)).find(item => item.classNumber === 1)!;

  const fresh = await first();
  const tells = await Promise.all([
    alerts.claimTell(fresh, now),
    alerts.claimTell(fresh, now),
  ]);
  assert.deepEqual(tells.sort(), [false, true]);
  // não chegou: volta ao que era
  await alerts.restoreTell(fresh, now);
  assert.equal((await first()).toldAt, null);
  assert.equal(await alerts.claimTell(fresh, now), true);
  // contado de novo depois, a volta do primeiro não desfaz
  assert.equal(await alerts.claimTell(await first(), later(MINUTE)), true);
  await alerts.restoreTell(fresh, now);
  assert.deepEqual((await first()).toldAt, later(MINUTE));

  // a vaga vista no app conta só para a turma dela
  await alerts.markSeen('marina', '1388', [2], later(2 * MINUTE));
  const seen = await alerts.listOf('marina', now);
  assert.deepEqual(
    seen.find(item => item.classNumber === 2)?.toldAt,
    later(2 * MINUTE),
  );
  assert.deepEqual((await first()).toldAt, later(MINUTE));

  const since = later(-30 * MINUTE);
  const wakes = await Promise.all([
    alerts.claimWake('marina', now, since),
    alerts.claimWake('marina', now, since),
  ]);
  assert.deepEqual(wakes.sort(), [false, true]);
  assert.equal(await alerts.claimWake('marina', later(MINUTE), since), false);
  assert.equal(await alerts.claimWake('marina', later(30 * MINUTE), now), true);
});

test('the readings: the last numbers of each subject, and the turn of one phone', async () => {
  const { repositories, models } = await open();
  const readings = repositories.seatReadings;
  const expiresAt = later(15 * DAY);
  const turn = (minutes: number) => ({
    now: later(minutes * MINUTE),
    readBefore: later((minutes - 10) * MINUTE),
    until: later((minutes + 3) * MINUTE),
    expiresAt,
  });
  // ninguém leu ainda: a vez é de um só, e a lista não inventa uma leitura
  const claims = await Promise.all([
    readings.claimTurn('1388', turn(0)),
    readings.claimTurn('1388', turn(0)),
  ]);
  assert.deepEqual(claims.sort(), [false, true]);
  assert.equal((await readings.list(['1388'])).size, 0);
  assert.equal(await readings.claimTurn('1388', turn(1)), false);
  // quem tinha a vez não leu: passa
  assert.equal(await readings.claimTurn('1388', turn(3)), true);

  const reading = {
    subject: '1388',
    classes: [
      { number: 1, available: 40, taken: 40, openedAt: null },
      { number: 2, available: 40, taken: 39, openedAt: now },
    ],
    readAt: later(4 * MINUTE),
    expiresAt,
  };
  await readings.save(reading);
  assert.deepEqual(
    await readings.list(['1388', '2057']),
    new Map([['1388', reading]]),
  );
  // lida há pouco, ninguém lê de novo; 10 minutos depois, sim
  assert.equal(await readings.claimTurn('1388', turn(13)), false);
  assert.equal(await readings.claimTurn('1388', turn(14)), true);
  // a leitura fica enquanto o outro lê
  assert.equal((await readings.list(['1388'])).size, 1);

  // no banco, nada além dos números
  const doc = await models.seatReadings.findById('1388').lean();
  assert.deepEqual(Object.keys(doc ?? {}).sort(), [
    '_id',
    'classes',
    'expiresAt',
    'readAt',
    'turnUntil',
  ]);
});

test('the TTL indexes of both collections', async () => {
  const { models } = await open();
  for (const model of [models.seatAlerts, models.seatReadings]) {
    const indexes = await model.collection.indexes();
    const ttl = indexes.find(index => index.key.expiresAt === 1);
    assert.equal(ttl?.expireAfterSeconds, 0, model.collection.collectionName);
  }
});
