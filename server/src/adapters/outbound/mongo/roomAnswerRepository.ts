import {
  answerId,
  type RoomAnswer,
  type RoomSegment,
} from '../../../modules/rooms/domain.ts';
import type { RoomAnswerRepository } from '../../../modules/rooms/ports.ts';
import { guarded } from './guarded.ts';
import type { Models } from './models.ts';

/** A resposta no banco: o `_id` é a chave dela (`answerId`). */
type RoomAnswerDoc = {
  _id: string;
  term: string;
  subject: string;
  classNumber: number;
  day: number;
  start: number;
  student: string;
  segments: RoomSegment[];
  answeredAt: Date;
  expiresAt: Date;
};

const toAnswer = (doc: RoomAnswerDoc): RoomAnswer => ({
  term: doc.term,
  subject: doc.subject,
  classNumber: doc.classNumber,
  day: doc.day,
  start: doc.start,
  student: doc.student,
  segments: doc.segments.map(({ from, rooms }) => ({
    from,
    rooms: [...rooms],
  })),
  answeredAt: doc.answeredAt,
  expiresAt: doc.expiresAt,
});

/**
 * As salas que a turma anota, uma resposta por aluno e aula da semana. O
 * índice TTL apaga as do período que acabou; até ele passar, as consultas as
 * ignoram.
 */
export function createRoomAnswerRepository(
  model: Models['roomAnswers'],
): RoomAnswerRepository {
  return {
    listTerm: (term, now) =>
      guarded(async () => {
        const docs = await model
          .find({ term, expiresAt: { $gt: now } })
          .lean<RoomAnswerDoc[]>();
        return docs.map(toAnswer);
      }),
    listByStudent: (student, now) =>
      guarded(async () => {
        const docs = await model
          .find({ student, expiresAt: { $gt: now } })
          .lean<RoomAnswerDoc[]>();
        return docs.map(toAnswer);
      }),
    listRecent: (limit, now) =>
      guarded(async () => {
        const docs = await model
          .find({ expiresAt: { $gt: now } })
          .sort({ answeredAt: -1, _id: 1 })
          .limit(limit)
          .lean<RoomAnswerDoc[]>();
        return docs.map(toAnswer);
      }),
    put: answers =>
      guarded(async () => {
        await model.bulkWrite(
          answers.map(answer => ({
            updateOne: {
              filter: { _id: answerId(answer) },
              update: { $set: answer },
              upsert: true,
            },
          })),
        );
      }),
    remove: ids =>
      guarded(async () => {
        const { deletedCount } = await model.deleteMany({
          _id: { $in: [...ids] },
        });
        return deletedCount;
      }),
    removeAll: student =>
      guarded(async () => {
        await model.deleteMany({ student });
      }),
  };
}
