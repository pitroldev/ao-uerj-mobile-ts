import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase } from '../src/adapters/outbound/mongo/connection.ts';
import { defineModels } from '../src/adapters/outbound/mongo/models.ts';
import { createMongoRepositories } from '../src/adapters/outbound/mongo/repositories.ts';
import { answerId, type RoomAnswer } from '../src/modules/rooms/domain.ts';
import { startMongo, type Mongo } from './mongo.ts';
import { silentLogger } from './support.ts';

/*
 * As salas da turma no MongoDB: uma resposta por aluno e aula da semana, e as
 * vencidas fora das consultas antes de o TTL passar.
 */

const DAY = 24 * 60 * 60 * 1000;

let mongo: Mongo;
const opened: { disconnect(): Promise<void> }[] = [];

before(async () => {
  mongo = await startMongo();
});

after(async () => {
  await Promise.all(opened.map(db => db.disconnect()));
  await mongo.stop();
});

const now = new Date();
const later = (ms: number) => new Date(now.getTime() + ms);

const answer = (
  student: string,
  patch: Partial<RoomAnswer> = {},
): RoomAnswer => ({
  term: '2026.2',
  subject: '508',
  classNumber: 1,
  day: 4,
  start: 860,
  student,
  segments: [
    { from: 860, rooms: ['5098 F'] },
    { from: 970, rooms: ['LEE 09'] },
  ],
  answeredAt: now,
  expiresAt: later(100 * DAY),
  ...patch,
});

test('one answer per student and class of the week, replaced, taken out and expired', async () => {
  const db = createDatabase({
    uri: mongo.getUri('ao-uerj-rooms'),
    timeoutMs: 5000,
    logger: silentLogger,
  });
  assert.equal(await db.connect(), true);
  opened.push(db);
  const models = defineModels(db.connection);
  await Promise.all(Object.values(models).map(model => model.init()));
  const { roomAnswers } = createMongoRepositories(models);

  const marina = answer('marina');
  const tuesday = answer('marina', {
    day: 2,
    segments: [{ from: 860, rooms: ['5098 F'] }],
    answeredAt: later(1000),
  });
  await roomAnswers.put([marina, tuesday, answer('lucas')]);
  await roomAnswers.put([answer('bruna', { term: '2027.1' })]);
  assert.deepEqual(
    (await roomAnswers.listTerm('2026.2', now)).map(answerId).sort(),
    [answerId(answer('lucas')), answerId(marina), answerId(tuesday)].sort(),
  );
  assert.deepEqual(
    (await roomAnswers.listByStudent('marina', now)).sort(
      (a, b) => b.day - a.day,
    ),
    [marina, tuesday],
  );
  assert.deepEqual((await roomAnswers.listRecent(1, now)).map(answerId), [
    answerId(tuesday),
  ]);

  // trocar fica no lugar da anterior
  const changed = answer('marina', {
    segments: [{ from: 860, rooms: ['6029 F', '5030 D'] }],
    answeredAt: later(2000),
  });
  await roomAnswers.put([changed]);
  assert.equal((await roomAnswers.listTerm('2026.2', now)).length, 3);
  assert.deepEqual(
    (await roomAnswers.listByStudent('marina', now)).find(
      item => item.day === 4,
    ),
    changed,
  );

  assert.equal(await roomAnswers.remove([answerId(tuesday), 'nenhuma']), 1);
  assert.equal(await roomAnswers.remove([answerId(tuesday)]), 0);
  await roomAnswers.removeAll('marina');
  assert.deepEqual(
    (await roomAnswers.listTerm('2026.2', now)).map(item => item.student),
    ['lucas'],
  );
  // vencidas, não aparecem mesmo antes do TTL
  const after100 = later(100 * DAY);
  assert.deepEqual(await roomAnswers.listTerm('2026.2', after100), []);
  assert.deepEqual(await roomAnswers.listByStudent('lucas', after100), []);
  assert.deepEqual(await roomAnswers.listRecent(10, after100), []);
});
