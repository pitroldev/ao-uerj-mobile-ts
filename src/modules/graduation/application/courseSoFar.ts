import type { SubjectsTaken } from '@root/modules/academics/domain/models';
import { currentInProgress } from '@root/modules/academics/domain/rules/progress';
import { normalizeSubjectId } from '@root/modules/academics/domain/rules/subjectId';
import { planIndexOf } from '../domain/periods';

export type CourseSoFar = {
  /**
   * Disciplinas aprovadas em cada período, do primeiro até o anterior ao em
   * curso. Um período sem aprovação (trancado, por exemplo) fica com zero.
   */
  past: number[];
  /** As em curso, com as que já fecharam neste período. */
  now: number;
};

function keyOf(id: string): string {
  try {
    return normalizeSubjectId(id);
  } catch {
    return id;
  }
}

/**
 * O caminho já feito, para o desenho do plano. As isentas ficam de fora: o
 * portal não diz o período delas. Sem o período em curso, não há onde pôr as
 * passadas.
 */
export function courseSoFar(
  history: readonly SubjectsTaken[],
  inProgress: ReadonlySet<string>,
  current: string | null,
): CourseSoFar {
  const now = new Set([
    ...inProgress,
    ...currentInProgress(history).map(item => keyOf(item.id)),
  ]);
  const past = new Map<number, Set<string>>();
  for (const item of history) {
    if (item.status !== 'APPROVED' || current === null) continue;
    // o plano começa no período seguinte (0): o em curso é -1
    const index = planIndexOf(current, item.period);
    if (index === null) continue;
    if (index === -1) now.add(keyOf(item.id));
    else if (index < -1) {
      const subjects = past.get(index) ?? new Set<string>();
      past.set(index, subjects.add(keyOf(item.id)));
    }
  }
  const first = Math.min(-1, ...past.keys());
  return {
    past: Array.from(
      { length: -1 - first },
      (_, offset) => past.get(first + offset)?.size ?? 0,
    ),
    now: now.size,
  };
}
