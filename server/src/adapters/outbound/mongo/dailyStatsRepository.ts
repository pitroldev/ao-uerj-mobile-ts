import type {
  DailyStats,
  DailyStatsRepository,
} from '../../../shared/dailyStats.ts';
import { guarded } from './guarded.ts';
import type { Models } from './models.ts';

/**
 * As contagens do dia, um documento por dia. `known` deixa passar só as que o
 * domínio conhece, para nada estranho virar campo.
 */
export function createDailyStatsRepository<Key extends string>(
  model: Models['companionStats' | 'campusStats'],
  known: (key: string) => boolean,
): DailyStatsRepository<Key> {
  return {
    add: (day, counts, until) =>
      guarded(async () => {
        const inc = Object.fromEntries(
          Object.entries(counts)
            .filter(([key, value]) => known(key) && Number.isFinite(value))
            .map(([key, value]) => [`counts.${key}`, value]),
        );
        if (!Object.keys(inc).length) return;
        await model.updateOne(
          { _id: day },
          { $inc: inc, $setOnInsert: { expiresAt: until } },
          { upsert: true },
        );
      }),
    listRecent: days =>
      guarded(async () => {
        const docs = await model
          .find()
          .sort({ _id: -1 })
          .limit(days)
          .lean<{ _id: string; counts?: DailyStats<Key>['counts'] }[]>();
        return docs.map(doc => ({ day: doc._id, counts: doc.counts ?? {} }));
      }),
  };
}
