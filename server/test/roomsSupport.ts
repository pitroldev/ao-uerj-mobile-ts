import { answerId, type RoomAnswer } from '../src/modules/rooms/domain.ts';
import type { RoomAnswerRepository } from '../src/modules/rooms/ports.ts';

/** As salas que a turma anota, como no MongoDB (sem as vencidas). */
export function memoryRooms() {
  const copy = <T>(value: T): T => structuredClone(value);
  const answers = new Map<string, RoomAnswer>();
  const valid = (now: Date) =>
    [...answers.values()].filter(answer => answer.expiresAt > now).map(copy);
  /** Quantas vezes a lista de um período foi buscada. */
  const reads = { term: 0 };

  const repository: RoomAnswerRepository = {
    async listTerm(term, now) {
      reads.term += 1;
      return valid(now).filter(answer => answer.term === term);
    },
    async listByStudent(student, now) {
      return valid(now).filter(answer => answer.student === student);
    },
    async listRecent(limit, now) {
      return valid(now)
        .sort((a, b) => b.answeredAt.getTime() - a.answeredAt.getTime())
        .slice(0, limit);
    },
    async put(list) {
      for (const answer of list) answers.set(answerId(answer), copy(answer));
    },
    async remove(ids) {
      return ids.filter(id => answers.delete(id)).length;
    },
    async removeAll(student) {
      for (const [id, answer] of answers)
        if (answer.student === student) answers.delete(id);
    },
  };
  return { answers, reads, repository };
}
