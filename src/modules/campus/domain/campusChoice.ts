import { guessCampus, isCampusId, movedCampus, type CampusId } from './campus';

/*
 * O campus que a pessoa confirmou. Fica só no aparelho, por conta, e o app
 * nunca o troca sozinho: quando as aulas apontam para outro lugar, ele
 * pergunta de novo.
 */

/** Preferência da conta onde a escolha fica (o logout apaga). */
export const CAMPUS_KEY = 'campus';

export type CampusChoice = {
  /** `null`: fechou a pergunta e as aulas não davam um palpite. */
  campus: CampusId | null;
  /** Os palpites que não eram o campus dela: o app não pergunta de novo. */
  declined: CampusId[];
};

/** A cópia salva, sem confiar no formato; `null`: ainda não respondeu. */
export function normalizeCampusChoice(raw: unknown): CampusChoice | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { campus, declined } = raw as Record<string, unknown>;
  if (campus !== null && !isCampusId(campus)) return null;
  return {
    campus,
    declined: Array.isArray(declined)
      ? [...new Set(declined.filter(isCampusId))]
      : [],
  };
}

export type CampusQuestion = {
  /** "Você estuda em São Gonçalo?"; `null`: a lista, sem nada marcado. */
  guess: CampusId | null;
};

/**
 * O que perguntar com esta grade, se há algo: na primeira vez, sempre; sem
 * campus, quando as aulas passam a dar um palpite; com campus, só quando o
 * período inteiro aponta para outro que a pessoa ainda não recusou.
 */
export function campusQuestion(
  choice: CampusChoice | null,
  subjectIds: readonly string[],
): CampusQuestion | null {
  if (choice?.campus) {
    const moved = movedCampus(subjectIds, choice.campus);
    return moved && !choice.declined.includes(moved) ? { guess: moved } : null;
  }
  const guess = guessCampus(subjectIds);
  return guess || !choice ? { guess } : null;
}

/** A pessoa escolheu: se as aulas diziam outro campus, ele fica recusado. */
export function chooseCampus(
  choice: CampusChoice | null,
  campus: CampusId,
  subjectIds: readonly string[],
): CampusChoice {
  const guess = guessCampus(subjectIds);
  const declined = new Set(choice?.declined);
  if (guess) declined.add(guess);
  declined.delete(campus);
  return { campus, declined: [...declined] };
}

/** Fechou sem responder: vale o que já valia ou, na primeira vez, o palpite. */
export function skipCampus(
  choice: CampusChoice | null,
  subjectIds: readonly string[],
): CampusChoice {
  const campus = choice?.campus ?? guessCampus(subjectIds);
  return campus
    ? chooseCampus(choice, campus, subjectIds)
    : { campus: null, declined: choice?.declined ?? [] };
}
