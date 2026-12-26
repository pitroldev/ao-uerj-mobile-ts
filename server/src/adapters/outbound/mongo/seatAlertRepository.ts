import type {
  ReadClass,
  SeatAlert,
  SeatReading,
} from '../../../modules/seat-alerts/domain.ts';
import type {
  SeatAlertRepository,
  SeatReadingRepository,
} from '../../../modules/seat-alerts/ports.ts';
import { guarded, isDuplicateKey } from './guarded.ts';
import type { Models } from './models.ts';

/** O aviso no banco: `_id` é `<aluno>:<disciplina>:<turma>`, um por turma. */
type SeatAlertDoc = {
  _id: string;
  student: string;
  subject: string;
  name: string;
  classNumber: number;
  /** O iPhone; os dois ficam `null` no Android. */
  platform?: 'ios' | null;
  token?: string | null;
  createdAt: Date;
  expiresAt: Date;
  toldAt?: Date | null;
  wokenAt?: Date | null;
};

const alertId = ({
  student,
  subject,
  classNumber,
}: Pick<SeatAlert, 'student' | 'subject' | 'classNumber'>) =>
  `${student}:${subject}:${classNumber}`;

const toAlert = (doc: SeatAlertDoc): SeatAlert => ({
  student: doc.student,
  subject: doc.subject,
  name: doc.name,
  classNumber: doc.classNumber,
  device:
    doc.platform && doc.token
      ? { platform: doc.platform, token: doc.token }
      : null,
  createdAt: doc.createdAt,
  expiresAt: doc.expiresAt,
  toldAt: doc.toldAt ?? null,
  wokenAt: doc.wokenAt ?? null,
});

const NO_DEVICE = { platform: null, token: null } as const;

/**
 * Os avisos de vaga, um por aluno e turma. O índice TTL apaga os vencidos;
 * até ele passar, as consultas os ignoram.
 */
export function createSeatAlertRepository(
  model: Models['seatAlerts'],
): SeatAlertRepository {
  /** O mesmo aparelho com outra conta: a anterior não recebe mais. */
  const releaseToken = (student: string, token: string) =>
    model.updateMany({ token, student: { $ne: student } }, { $set: NO_DEVICE });

  return {
    listOf: (student, now) =>
      guarded(async () => {
        const docs = await model
          .find({ student, expiresAt: { $gt: now } })
          .sort({ createdAt: -1 })
          .lean<SeatAlertDoc[]>();
        return docs.map(toAlert);
      }),
    listSubjects: now =>
      guarded(() => model.distinct('subject', { expiresAt: { $gt: now } })),
    listReachable: now =>
      guarded(async () => {
        const docs = await model
          .find({ expiresAt: { $gt: now }, token: { $type: 'string' } })
          .lean<SeatAlertDoc[]>();
        return docs.map(toAlert);
      }),
    put: alert =>
      guarded(async () => {
        const { device, ...fields } = alert;
        if (device) await releaseToken(alert.student, device.token);
        await model.updateOne(
          { _id: alertId(alert) },
          {
            $set: { ...fields, ...(device ?? NO_DEVICE) },
            $setOnInsert: { toldAt: null, wokenAt: null },
          },
          { upsert: true },
        );
      }),
    remove: alert =>
      guarded(async () => {
        await model.deleteOne({ _id: alertId(alert) });
      }),
    removeAll: student =>
      guarded(async () => {
        await model.deleteMany({ student });
      }),
    setDevice: (student, device) =>
      guarded(async () => {
        await releaseToken(student, device.token);
        await model.updateMany(
          { student },
          { $set: { platform: device.platform, token: device.token } },
        );
      }),
    forgetDevice: (student, token) =>
      guarded(async () => {
        await model.updateMany({ student, token }, { $set: NO_DEVICE });
      }),
    claimTell: (alert, now) =>
      guarded(async () => {
        const { modifiedCount } = await model.updateOne(
          { _id: alertId(alert), toldAt: alert.toldAt },
          { $set: { toldAt: now } },
        );
        return modifiedCount > 0;
      }),
    restoreTell: (alert, now) =>
      guarded(async () => {
        await model.updateOne(
          { _id: alertId(alert), toldAt: now },
          { $set: { toldAt: alert.toldAt } },
        );
      }),
    markSeen: (student, subject, classNumbers, now) =>
      guarded(async () => {
        await model.updateMany(
          { student, subject, classNumber: { $in: [...classNumbers] } },
          { $set: { toldAt: now } },
        );
      }),
    claimWake: (student, now, since) =>
      guarded(async () => {
        const { modifiedCount } = await model.updateMany(
          { student, $or: [{ wokenAt: null }, { wokenAt: { $lte: since } }] },
          { $set: { wokenAt: now } },
        );
        return modifiedCount > 0;
      }),
  };
}

/**
 * A última leitura de cada disciplina: o código no `_id`, sem o aluno que
 * leu. Sem `readAt`, só a vez de alguém (`turnUntil`): ninguém leu ainda.
 */
type SeatReadingDoc = {
  _id: string;
  classes: ReadClass[];
  readAt?: Date | null;
  turnUntil?: Date | null;
  expiresAt: Date;
};

export function createSeatReadingRepository(
  model: Models['seatReadings'],
): SeatReadingRepository {
  return {
    list: subjects =>
      guarded(async () => {
        const docs = await model
          .find({ _id: { $in: [...subjects] }, readAt: { $ne: null } })
          .lean<SeatReadingDoc[]>();
        const readings = new Map<string, SeatReading>();
        for (const { _id, classes, readAt, expiresAt } of docs)
          if (readAt)
            readings.set(_id, {
              subject: _id,
              classes: classes.map(
                ({ number, available, taken, openedAt }) => ({
                  number,
                  available,
                  taken,
                  openedAt: openedAt ?? null,
                }),
              ),
              readAt,
              expiresAt,
            });
        return readings;
      }),
    save: ({ subject, classes, readAt, expiresAt }) =>
      guarded(async () => {
        await model.updateOne(
          { _id: subject },
          { $set: { classes, readAt, expiresAt, turnUntil: null } },
          { upsert: true },
        );
      }),
    claimTurn: (subject, { now, readBefore, until, expiresAt }) =>
      guarded(async () => {
        try {
          const { modifiedCount, upsertedCount } = await model.updateOne(
            {
              _id: subject,
              $and: [
                { $or: [{ readAt: null }, { readAt: { $lte: readBefore } }] },
                { $or: [{ turnUntil: null }, { turnUntil: { $lte: now } }] },
              ],
            },
            {
              $set: { turnUntil: until },
              $setOnInsert: { classes: [], readAt: null, expiresAt },
            },
            { upsert: true },
          );
          return modifiedCount + upsertedCount > 0;
        } catch (err) {
          // a disciplina existe e não atende: lida há pouco ou na vez de outro
          if (isDuplicateKey(err)) return false;
          throw err;
        }
      }),
  };
}
