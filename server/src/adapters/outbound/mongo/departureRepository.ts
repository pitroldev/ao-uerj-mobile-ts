import { expiresAt } from '../../../modules/companion/departure.ts';
import type {
  DepartureBoard,
  DepartureRepository,
} from '../../../modules/companion/departures.ts';
import { guarded, isDuplicateKey } from './guarded.ts';
import type { Models } from './models.ts';

const CAMPUS = 'maracana';

export function createDepartureRepository({
  companionDepartures: board,
  companionBlocks: blocks,
}: Models): DepartureRepository {
  return {
    read: () =>
      guarded(async () => board.findById(CAMPUS).lean<DepartureBoard | null>()),
    mine: student =>
      guarded(async () => {
        const entry = await board
          .findOne(
            { _id: CAMPUS, 'groups.riders.student': student },
            { groups: { $elemMatch: { 'riders.student': student } } },
          )
          .lean<Pick<DepartureBoard, 'groups'> | null>();
        return entry?.groups[0];
      }),
    replace: (expected, next) =>
      guarded(async () => {
        const replacement = {
          _id: CAMPUS,
          ...next,
          expiresAt: new Date(
            Math.max(
              0,
              ...next.groups.map(expiresAt),
              ...next.pendingReports.map(r => r.expiresAt.getTime()),
            ),
          ),
        };
        if (expected === null) {
          try {
            await board.create(replacement);
            return true;
          } catch (err) {
            if (isDuplicateKey(err)) return false;
            throw err;
          }
        }
        const result = await board.replaceOne(
          { _id: CAMPUS, revision: expected },
          replacement,
        );
        return result.matchedCount === 1;
      }),
    excluded: student =>
      guarded(async () => {
        const pairs = await blocks
          .find({ students: student }, { students: 1 })
          .lean();
        return new Set(
          pairs
            .flatMap(pair => pair.students)
            .filter(other => other !== student),
        );
      }),
    block: (student, other) =>
      guarded(async () => {
        const students = [student, other].sort();
        try {
          await blocks.create({ _id: JSON.stringify(students), students });
        } catch (err) {
          if (!isDuplicateKey(err)) throw err;
        }
      }),
  };
}
