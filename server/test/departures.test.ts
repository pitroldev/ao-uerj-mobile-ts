import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createCompanion } from '../src/modules/companion/application.ts';
import type {
  DepartureAction,
  Route,
} from '../src/modules/companion/departure.ts';
import type {
  PushMessage,
  PushSender,
} from '../src/modules/companion/ports.ts';
import { ConflictError, InvalidInputError } from '../src/shared/errors.ts';
import { manualClock, memoryRepositories } from './support.ts';

const min = 60_000;
const time = Date.parse('2026-12-14T21:45:00-03:00');
const at = time + 35 * min;
function setup(push: PushSender | null = null) {
  const clock = manualClock(time);
  const { repositories } = memoryRepositories(clock);
  const store = repositories.companionDepartures;
  const companion = createCompanion({
    calls: repositories.companionCalls,
    reports: repositories.companionReports,
    departures: store,
    stats: repositories.companionStats,
    now: clock.now,
    push,
  });
  const api = companion.departures!;
  const actor = (name: string) => ({ studentId: `student-${name}` });
  const act = async (name: string, action: DepartureAction) =>
    (await api.act(actor(name), action)).departure!;
  const accept = (
    name: string,
    when = at,
    route: Route = 'station',
    replace?: string,
  ) => act(name, { action: 'accept', route, name, at: when, replace });
  const status = async (name: string) =>
    (await api.status(actor(name))).departure;
  const stats = async () => (await companion.statsForReview(1))[0]?.counts;
  return {
    act,
    accept,
    status,
    stats,
    clock,
    store,
    companion,
    api,
    reports: repositories.companionReports,
  };
}

test('the first tap is private, retrying it cannot form a group, the second account joins in one step', async () => {
  const { accept, status, companion, stats, act } = setup();
  const first = await accept('Bia');
  assert.equal(first.phase, 'waiting');
  assert.deepEqual(first.members, []);
  assert.equal(first.signal, null);
  assert.deepEqual(await accept('Bia'), first);
  assert.equal(await status('Caio'), null);
  assert.deepEqual((await companion.list()).calls, []);
  const joined = await accept('Caio');
  assert.equal(joined.phase, 'formed');
  assert.deepEqual(
    joined.members.map(r => [r.name, r.you]),
    [
      ['Bia', false],
      ['Caio', true],
    ],
  );
  const own = await status('Bia');
  assert.equal(own?.request, first.request);
  assert.equal(typeof joined.signal, 'string');
  assert.equal(own?.signal, joined.signal);
  assert.equal(JSON.stringify(own).includes('student-'), false);
  assert.equal(JSON.stringify(own).includes('token'), false);
  assert.deepEqual((await companion.list()).calls, []);
  await assert.rejects(
    act('Bia', { action: 'cancel', request: first.request }),
    ConflictError,
  );
  await assert.rejects(
    act('Bia', { action: 'leave', request: joined.request }),
    ConflictError,
  );
  await assert.rejects(
    accept('Bia', at + 15 * min, 'station', first.request),
    ConflictError,
  );
  assert.deepEqual(await accept('Caio'), joined);
  assert.equal((await stats()).return_groups, 1);
  assert.equal((await stats()).return_matched, 2);
  assert.equal((await stats()).return_requests, 2);
});

test('time and route must coincide, a change or cancellation only affects the intended pending request', async () => {
  const { accept, status, act } = setup();
  const first = await accept('Bia');
  assert.equal((await accept('Caio', at, 'bus')).phase, 'waiting');
  assert.equal((await accept('Dani', at + 15 * min)).phase, 'waiting');
  await assert.rejects(accept('Bia', at, 'bus'), ConflictError);
  const second = await accept('Bia', at + 15 * min, 'bus', first.request);
  assert.notEqual(second.request, first.request);
  await assert.rejects(
    act('Bia', { action: 'cancel', request: first.request }),
    ConflictError,
  );
  assert.equal((await status('Bia'))?.phase, 'waiting');
  assert.equal(
    await act('Bia', { action: 'cancel', request: second.request }),
    null,
  );
  assert.equal(await status('Bia'), null);
  assert.equal((await accept('Bia', at, 'bus')).phase, 'formed');
  assert.equal((await status('Dani'))?.phase, 'waiting');
});

test('the group keeps its phrase and a gate only repeats one with a number after the full set', async () => {
  const { api } = setup();
  const signals = new Set<string>();
  for (let i = 0; i < 202; i++) {
    const result = await api.act(
      { studentId: `pessoa-${i}` },
      { action: 'accept', name: 'Ana', at, route: 'station' },
    );
    const departure = result.departure!;
    if (i % 8 === 0) {
      assert.equal(departure.signal, null);
      continue;
    }
    assert.ok(departure.signal);
    if (i % 8 === 1) {
      assert.ok(!signals.has(departure.signal));
      signals.add(departure.signal);
    } else {
      assert.equal(departure.signal, Array.from(signals).at(-1));
    }
  }
  const list = Array.from(signals);
  assert.equal(list.length, 26);
  assert.ok(list.slice(0, 25).every(label => !label.includes('·')));
  assert.ok(
    list.includes('Lua cheia') &&
      list.includes('Pipa no céu') &&
      list.includes('Vento sul'),
  );
  assert.equal(list.filter(label => label.startsWith('Ipê')).length <= 2, true);
  assert.match(list[25], / · 2$/);
  assert.ok(signals.has(list[25].split(' · ')[0]));
});

test('simultaneous accepts fill groups of eight, each with its own signal, and leaving has no host privilege', async () => {
  const { accept, act, status, stats, store } = setup();
  const names = [
    'Ana',
    'Bia',
    'Caio',
    'Dani',
    'Eva',
    'Fábio',
    'Gui',
    'Hugo',
    'Ivo',
    'Júlia',
  ];
  await Promise.all(names.map(name => accept(name)));
  const groups = (await store.read())!.groups;
  assert.deepEqual(
    groups.map(g => g.riders.length).sort((a, b) => a - b),
    [2, 8],
  );
  assert.equal(new Set(groups.map(g => g.signal)).size, 2);
  assert.equal((await stats()).return_matched, 10);
  const [large, small] = groups;
  const [first, second] = large.riders;
  await act(first.name, { action: 'leave', request: first.ref });
  assert.equal((await status(second.name))?.members.length, 7);
  await act(small.riders[0].name, {
    action: 'leave',
    request: small.riders[0].ref,
  });
  const remaining = await status(small.riders[1].name);
  assert.equal(remaining?.phase, 'ended');
  assert.deepEqual(remaining?.members, []);
  assert.equal(remaining?.signal, null);
});

test('simultaneous taps from a class are not lost and a separate server can commit between revisions', async () => {
  const { api, store, stats } = setup();
  const replace = store.replace;
  let race = true;
  store.replace = async (expected, board) => {
    if (race) {
      race = false;
      return false;
    }
    return replace(expected, board);
  };
  await Promise.all(
    Array.from({ length: 40 }, (_, i) =>
      api.act(
        { studentId: `s-${i}` },
        { action: 'accept', route: 'station', name: 'Ana', at },
      ),
    ),
  );
  const { groups } = (await store.read())!;
  assert.equal(groups.length, 5);
  assert.equal(
    new Set(groups.flatMap(g => g.riders.map(r => r.student))).size,
    40,
  );
  assert.equal((await stats()).return_groups, 5);
  assert.equal((await stats()).return_matched, 40);
});

test('the cutoff is strict, expiry counts once and never signs someone up for another departure', async () => {
  const { accept, status, clock, api, stats, act } = setup();
  await assert.rejects(accept('Bia', at + 1), InvalidInputError);
  await assert.rejects(accept('Bia', at + 180 * min), InvalidInputError);
  await assert.rejects(accept('Bia', time + 140 * min), InvalidInputError);
  await assert.rejects(accept('Bia Lima'), InvalidInputError);
  const mine = await accept('Bia');
  clock.advance(30 * min);
  assert.equal((await status('Bia'))?.phase, 'expired');
  await assert.rejects(accept('Caio'), { code: 'departure_closed' });
  await assert.rejects(
    act('Bia', { action: 'notify', request: mine.request, token: null }),
    ConflictError,
  );
  await Promise.all([api.sweep(), api.sweep()]);
  assert.equal((await stats()).return_expired, 1);
  assert.equal((await status('Bia'))?.at, at);
  assert.equal((await accept('Caio', at + 15 * min)).phase, 'waiting');
  assert.equal((await accept('Bia', at + 15 * min)).phase, 'formed');
  clock.advance(141 * min);
  assert.equal(await status('Bia'), null);
});

test('a change and a second acceptance cannot split an agreed meeting', async () => {
  const { accept, status, store } = setup();
  const { request } = await accept('Bia');
  const [move, join] = await Promise.allSettled([
    accept('Bia', at + 15 * min, 'bus', request),
    accept('Caio'),
  ]);
  assert.equal(join.status, 'fulfilled');
  const mine = await status('Bia');
  const other = await status('Caio');
  assert.equal(mine?.phase, other?.phase);
  assert.equal(mine?.route, move.status === 'fulfilled' ? 'bus' : 'station');
  assert.equal(
    (await store.read())!.groups
      .flatMap(g => g.riders)
      .filter(r => r.name === 'Bia').length,
    1,
  );
});

test('two individual confirmations in the same group count once and no answers are disclosed', async () => {
  const { accept, act, status, stats, clock } = setup();
  const a = await accept('Bia'),
    b = await accept('Caio');
  const arrived = (name: string, request: string) =>
    act(name, { action: 'say', phrase: 'at_spot', request });
  const yes = (name: string, request: string) =>
    act(name, { action: 'answer', reply: 'yes', request });
  await arrived('Bia', a.request);
  await assert.rejects(yes('Bia', a.request), ConflictError);
  await arrived('Caio', b.request);
  await yes('Bia', a.request);
  await yes('Bia', a.request);
  await assert.rejects(
    act('Bia', { action: 'answer', reply: 'no', request: a.request }),
    ConflictError,
  );
  assert.equal((await stats()).return_yes, 1);
  assert.equal((await stats()).return_confirmed, undefined);
  assert.equal(JSON.stringify(await status('Caio')).includes('yes'), false);
  clock.advance(45 * min);
  const view = await status('Caio');
  assert.equal(view?.phase, 'feedback');
  assert.equal(view?.signal, null);
  assert.deepEqual(view?.members, []);
  assert.equal(JSON.stringify(view).includes('Bia'), false);
  assert.equal((await yes('Caio', b.request)).phase, 'done');
  assert.equal((await stats()).return_confirmed, 1);
  assert.equal((await stats()).return_met, 2);
  assert.equal((await stats()).return_arrived, 1);
});

test('no messages required for the follow-up, no and skip are not meetings', async () => {
  const { accept, clock, act, stats } = setup();
  const a = await accept('Bia'),
    b = await accept('Caio');
  clock.advance(45 * min);
  await act('Bia', { action: 'answer', request: a.request, reply: 'skip' });
  await act('Caio', { action: 'answer', request: b.request, reply: 'no' });
  const counts = await stats();
  assert.equal(counts.return_skip, 1);
  assert.equal(counts.return_no, 1);
  assert.equal(counts.return_confirmed, undefined);
});

test('blocking is limited to another participant, leaves the group and excludes the pair in either order', async () => {
  const { act, accept, status, companion } = setup();
  const a = await accept('Bia'),
    b = await accept('Caio');
  await assert.rejects(
    act('Bia', { action: 'block', request: a.request, ref: a.request }),
    ConflictError,
  );
  await act('Bia', { action: 'block', request: a.request, ref: b.request });
  assert.equal(await status('Bia'), null);
  assert.equal((await status('Caio'))?.phase, 'ended');
  await accept('Bia');
  assert.equal((await accept('Caio')).phase, 'waiting');
  await companion.dropStudent('student-Bia');
  assert.equal(await status('Bia'), null);
  assert.equal((await accept('Bia')).phase, 'waiting');
});

test('reports reach moderation, the reporter cannot rejoin and harassment closes the group immediately', async () => {
  const { act, accept, status, companion } = setup();
  const a = await accept('Bia');
  await accept('Caio');
  await accept('Dani');
  await act('Bia', { action: 'report', request: a.request, reason: 'strange' });
  const [report] = await companion.reportsForReview(10);
  assert.equal(report.destination, 'station');
  assert.equal(report.spot, 'portao-1');
  assert.equal(report.people.length, 3);
  assert.equal(report.hidden, false);
  assert.equal((await accept('Bia')).phase, 'waiting');
  assert.equal(await companion.keepByModerator(report.callId), 'kept');
  assert.equal(await companion.hideByModerator(report.callId), 'hidden');
  assert.equal((await status('Dani'))?.phase, 'ended');
  const d = await accept('Dani');
  await act('Dani', {
    action: 'report',
    request: d.request,
    reason: 'harassment',
  });
  assert.equal((await status('Bia'))?.phase, 'ended');
  assert.ok(
    (await companion.reportsForReview(10)).some(
      r => r.reason === 'harassment' && r.hidden,
    ),
  );
});

test('an interrupted report survives removal from the group and is delivered once without push', async () => {
  const { accept, act, store, reports, api, status, companion } = setup();
  const { request } = await accept('Bia');
  await accept('Caio');
  const create = reports.create;
  reports.create = async () => {
    throw new Error('unavailable');
  };
  await act('Bia', { action: 'report', request, reason: 'harassment' });
  assert.equal(await status('Bia'), null);
  assert.equal((await status('Caio'))?.phase, 'ended');
  assert.equal((await store.read())?.pendingReports.length, 1);
  assert.deepEqual(await companion.reportsForReview(10), []);
  reports.create = create;
  await Promise.all([api.sweep(), api.sweep()]);
  assert.equal((await store.read())?.pendingReports.length, 0);
  const delivered = await companion.reportsForReview(10);
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].hidden, true);
  assert.equal(delivered[0].people.length, 2);
});

test('leaving and rejoining cannot confirm the same encounter twice', async () => {
  const { accept, act, status, stats } = setup();
  const a = await accept('Bia'),
    b = await accept('Caio');
  await accept('Dani');
  await act('Bia', { action: 'say', request: a.request, phrase: 'at_spot' });
  await act('Caio', { action: 'say', request: b.request, phrase: 'at_spot' });
  await act('Bia', { action: 'answer', request: a.request, reply: 'yes' });
  await act('Bia', { action: 'leave', request: a.request });
  assert.equal((await accept('Bia')).phase, 'waiting');
  assert.equal((await status('Dani'))?.members.length, 2);
  assert.equal((await stats()).return_confirmed, undefined);
});

test('push is opt-in, neutral, retried after a failed send, and claimed once', async () => {
  const sent: PushMessage[] = [];
  const { accept, act, companion, status } = setup({
    async send(device, message) {
      assert.equal(device.token, 'ab'.repeat(32));
      sent.push(message);
      return sent.length === 1 ? 'failed' : 'sent';
    },
  });
  const { request } = await accept('Bia');
  await act('Bia', { action: 'notify', request, token: 'ab'.repeat(32) });
  assert.equal((await status('Bia'))?.notifying, true);
  await companion.deliverWatches();
  assert.equal(sent.length, 0);
  await accept('Caio');
  await new Promise(resolve => setImmediate(resolve));
  await Promise.all([companion.deliverWatches(), companion.deliverWatches()]);
  assert.equal(sent.length, 2);
  assert.equal(sent[0].target, 'companion');
  assert.doesNotMatch(sent[0].body, /Caio|Bia|22:20|Portão/);
  await companion.deliverWatches();
  assert.equal(sent.length, 2);
});
