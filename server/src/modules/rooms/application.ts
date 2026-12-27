import { cacheFor, systemClock, type Clock } from '../../shared/clock.ts';
import { ConflictError, InvalidInputError } from '../../shared/errors.ts';
import {
  answerId,
  checkSegments,
  classDayKey,
  expiryOf,
  groupAnswers,
  isCurrentTerm,
  reviewId,
  ROOM_LIMITS,
  ROOM_LIST_CACHE_MS,
  roomDaysFor,
  talliedDays,
  type RoomAnswer,
  type TalliedDay,
} from './domain.ts';
import type { RoomAnswerRepository, Rooms } from './ports.ts';

/** A aula de uma resposta, com o período. */
const classOf = (answer: RoomAnswer) => `${answer.term}:${classDayKey(answer)}`;

/**
 * As salas que a turma anota. Cada aluno tem uma resposta por aula da semana
 * (a que escreveu, confirmou ou corrigiu), e a lista junta as iguais. Todo
 * mundo lê a mesma lista, a do período inteiro, guardada por meio minuto: só
 * a resposta do próprio aluno é marcada em cada pedido.
 */
export function createRooms({
  answers,
  now = systemClock,
}: {
  answers: RoomAnswerRepository;
  now?: Clock;
}): Rooms {
  const at = () => new Date(now());
  let lists = new Map<string, { get: () => Promise<TalliedDay[]> }>();

  /** A lista do período; uma gravação esquece as guardadas. */
  function listOf(term: string) {
    const known = lists.get(term);
    if (known) return known.get();
    const list = cacheFor(
      async () => talliedDays(await answers.listTerm(term, at())),
      { ttlMs: ROOM_LIST_CACHE_MS, now },
    );
    lists.set(term, list);
    return list.get();
  }
  const forget = () => {
    lists = new Map();
  };

  return {
    async list(term, { studentId }) {
      if (!isCurrentTerm(term, at())) return [];
      return roomDaysFor(await listOf(term), studentId);
    },

    async answer({ term, until, answers: given }, { studentId }) {
      const time = at();
      if (!isCurrentTerm(term, time))
        throw new InvalidInputError('term must be a current one');
      const checked = new Map<string, RoomAnswer>();
      for (const answer of given) {
        const complete: RoomAnswer = {
          subject: answer.subject,
          classNumber: answer.classNumber,
          day: answer.day,
          start: answer.start,
          term,
          student: studentId,
          segments: checkSegments(answer.start, answer.segments),
          answeredAt: time,
          expiresAt: expiryOf(until, time),
        };
        checked.set(answerId(complete), complete);
      }
      const all = [...checked.values()];
      const saved = all.filter(answer => answer.segments.length);
      const removed = all.filter(answer => !answer.segments.length);

      if (saved.length) {
        const mine = new Set(
          (await answers.listByStudent(studentId, time))
            .filter(answer => answer.term === term)
            .map(classDayKey),
        );
        for (const answer of removed) mine.delete(classDayKey(answer));
        for (const answer of saved) mine.add(classDayKey(answer));
        if (mine.size > ROOM_LIMITS.perStudent)
          throw new ConflictError(
            'room_limit',
            `A student can answer for at most ${ROOM_LIMITS.perStudent} classes of the week`,
          );
      }
      try {
        if (removed.length) await answers.remove(removed.map(answerId));
        if (saved.length) await answers.put(saved);
      } finally {
        forget();
      }
    },

    async dropStudent(studentId) {
      await answers.removeAll(studentId);
      forget();
    },

    async review() {
      const recent = await answers.listRecent(ROOM_LIMITS.review, at());
      const perClass = new Map(
        groupAnswers(recent, classOf).map(group => [
          classOf(group[0]),
          new Set(group.map(reviewId)).size,
        ]),
      );
      return groupAnswers(recent, reviewId).map(group => {
        const { term, subject, classNumber, day, start, segments } = group[0];
        return {
          id: reviewId(group[0]),
          term,
          subject,
          classNumber,
          day,
          start,
          segments,
          said: group.map(({ student, answeredAt }) => ({
            student,
            at: answeredAt,
          })),
          others: (perClass.get(classOf(group[0])) ?? 1) - 1,
        };
      });
    },

    async remove(id) {
      const time = at();
      const recent = await answers.listRecent(ROOM_LIMITS.review, time);
      const found = recent.find(answer => reviewId(answer) === id);
      if (!found) return 0;
      // todas as iguais daquela aula, não só as que cabem na revisão
      const same = (await answers.listTerm(found.term, time)).filter(
        answer => reviewId(answer) === id,
      );
      const removed = await answers.remove(same.map(answerId));
      forget();
      return removed;
    },
  };
}
