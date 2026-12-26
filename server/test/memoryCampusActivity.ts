import {
  ALERT_MS,
  MAX_WAIT_MS,
  type Subscription,
  type Measurement,
  type ActivityRepository,
} from '../src/modules/campus-now/activity.ts';

export function memoryCampusActivity(): ActivityRepository {
  const subscriptions = new Map<string, Subscription & { eventId?: string }>();
  const measurements = new Map<string, Measurement>();
  const all = () => [...subscriptions.values()];
  return {
    async mine(student, now) {
      return all().filter(
        w => w.student === student && w.expiresAt > now - ALERT_MS,
      );
    },
    async requests(now) {
      return all().filter(
        w =>
          w.channel === 'request' && w.answeredAt === null && w.expiresAt > now,
      ).length;
    },
    async subscribe(value) {
      const key = `${value.student}:${value.source}`;
      const old = subscriptions.get(key);
      if (old && !old.answeredAt && old.expiresAt > value.startedAt)
        return false;
      subscriptions.set(key, value);
      return true;
    },
    async cancel(student, source) {
      for (const [key, row] of subscriptions)
        if (student === row.student && (!source || source === row.source))
          subscriptions.delete(key);
    },
    async resolve({ channels, ...result }) {
      const open = all().filter(
        row =>
          channels.includes(row.channel) &&
          row.answeredAt === null &&
          row.expiresAt > result.answeredAt &&
          row.startedAt <= result.answeredAt,
      );
      for (const row of open) Object.assign(row, result);
      return open.length;
    },
    async recipients(id) {
      return all().filter(row => row.eventId === id);
    },
    async measurement(keys) {
      return (
        [...measurements.values()]
          .filter(row => keys.includes(row.key))
          .sort((a, b) => b.startedAt - a.startedAt)[0] ?? null
      );
    },
    async start(row) {
      const before = measurements.get(row.key);
      if (
        before &&
        (before.finishedAt || before.startedAt >= row.startedAt - MAX_WAIT_MS)
      )
        return false;
      measurements.set(row.key, row);
      return true;
    },
    async finish(key, startedAt, now) {
      const row = measurements.get(key);
      if (!row || row.startedAt !== startedAt || row.finishedAt !== null)
        return false;
      row.finishedAt = now;
      return true;
    },
    async forget(key, startedAt, finishedAt) {
      const row = measurements.get(key);
      if (row?.startedAt === startedAt && row.finishedAt === finishedAt)
        measurements.delete(key);
    },
    async samples(since) {
      return [...measurements.values()].filter(
        m => m.finishedAt && m.finishedAt > since,
      );
    },
  };
}
