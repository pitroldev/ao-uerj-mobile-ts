import {
  ALERT_MS,
  MAX_WAIT_MS,
  type ActivityRepository,
  type Measurement,
  type Subscription,
} from '../../../modules/campus-now/activity.ts';
import { guarded, isDuplicateKey } from './guarded.ts';
import type { Models } from './models.ts';

export function createActivityRepository({
  campusSubscriptions: subscriptions,
  campusMeasurements: measurements,
}: Models): ActivityRepository {
  // Em uma corrida de dois toques, só o primeiro cria. Nunca renovar implicitamente.
  async function once(work: () => Promise<unknown>) {
    try {
      await guarded(work);
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
    }
  }
  return {
    mine: (student, now) =>
      guarded(() =>
        subscriptions
          .find({ student, expiresAt: { $gt: now - ALERT_MS } })
          .sort({ startedAt: -1 })
          .limit(50)
          .lean<Subscription[]>()
          .exec(),
      ),
    requests: now =>
      guarded(() =>
        subscriptions
          .countDocuments({
            channel: 'request',
            answeredAt: null,
            expiresAt: { $gt: now },
          })
          .exec(),
      ),
    subscribe: item =>
      once(() =>
        subscriptions
          .updateOne(
            {
              _id: `${item.student}:${item.source}`,
              $or: [
                { expiresAt: { $lte: item.startedAt } },
                { answeredAt: { $ne: null } },
              ],
            },
            {
              $set: {
                ...item,
                eventId: null,
                purgeAt: new Date(item.expiresAt + ALERT_MS),
              },
            },
            { upsert: true },
          )
          .exec(),
      ),
    cancel: (student, source) =>
      guarded(async () => {
        await subscriptions.deleteMany(
          source ? { student, source } : { student },
        );
      }),
    resolve: ({ channels, answeredAt, ...resolution }) =>
      guarded(async () => {
        await subscriptions.updateMany(
          {
            channel: { $in: channels },
            answeredAt: null,
            expiresAt: { $gt: answeredAt },
            startedAt: { $lte: answeredAt },
          },
          { $set: { ...resolution, answeredAt } },
        );
      }),
    recipients: eventId =>
      guarded(() =>
        subscriptions.find({ eventId }).lean<Subscription[]>().exec(),
      ),
    measurement: keys =>
      guarded(async () => {
        const row = await measurements
          .findOne({ _id: { $in: keys } })
          .sort({ startedAt: -1 })
          .lean<{
            _id: string;
            startedAt: number;
            finishedAt: number | null;
          }>();
        return row
          ? {
              key: row._id,
              startedAt: row.startedAt,
              finishedAt: row.finishedAt,
            }
          : null;
      }),
    start: ({ key, startedAt }) =>
      once(() =>
        measurements
          .updateOne(
            {
              _id: key,
              finishedAt: null,
              startedAt: { $lt: startedAt - MAX_WAIT_MS },
            },
            {
              $set: {
                startedAt,
                finishedAt: null,
                purgeAt: new Date(startedAt + MAX_WAIT_MS + 60_000),
              },
            },
            { upsert: true },
          )
          .exec(),
      ),
    finish: (key, startedAt, now) =>
      guarded(
        async () =>
          (
            await measurements.updateOne(
              { _id: key, startedAt, finishedAt: null },
              {
                $set: {
                  finishedAt: now,
                  purgeAt: new Date(now + 30 * 86400_000),
                },
              },
            )
          ).modifiedCount === 1,
      ),
    forget: (key, startedAt, finishedAt) =>
      guarded(async () => {
        await measurements.deleteOne({ _id: key, startedAt, finishedAt });
      }),
    samples: since =>
      guarded(() =>
        measurements
          .find(
            { finishedAt: { $gt: since } },
            { _id: 0, startedAt: 1, finishedAt: 1 },
          )
          .sort({ finishedAt: -1 })
          .limit(100000)
          .lean<Measurement[]>()
          .exec(),
      ),
  };
}
