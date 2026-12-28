import type { Grade } from '@root/modules/academics/domain/models';
import {
  CREDIT_SYSTEM,
  type FinalExamOutlook,
} from '@root/modules/academics/domain/rules/finalExam';
import { isGrade } from '@features/ClassGrades/finalExamText';

export type GradeColumn = {
  /** "P1", "PF", "Média". */
  label: string;
  value: number;
  /** A nota que falta tirar, e não uma que já saiu. */
  needed: boolean;
};

export type GradeStrip = {
  columns: GradeColumn[];
  /** Entre a nota que o aluno tem e a que falta, quando falta uma. */
  ruler: {
    /** A nota da prova feita ou a média das duas. */
    have: number;
    need: number;
    /** A média que as duas precisam dar. */
    goal: number;
  } | null;
};

const COLUMNS = [
  ['p1', 'P1'],
  ['p2', 'P2'],
  ['pf', 'PF'],
  ['result', 'Média'],
] as const;

/**
 * As notas de uma disciplina numa linha: as que saíram e a que falta, com a
 * régua que mostra onde a que falta precisa cair. `null` sem nenhuma nota.
 */
export function gradeStrip(
  grades: Grade,
  outlook: FinalExamOutlook,
): GradeStrip | null {
  const known = COLUMNS.flatMap(([key, label]) => {
    const value = grades[key];
    return isGrade(value) ? [{ label, value, needed: false }] : [];
  });
  if (!known.length) return null;
  if (outlook.kind === 'second-pending') {
    const { pending, forExemption, forFinalExam } = outlook;
    const need = forExemption ?? forFinalExam;
    const missing = { label: pending.toUpperCase(), value: need, needed: true };
    return {
      columns: pending === 'p1' ? [missing, ...known] : [...known, missing],
      ruler: {
        have: known[0].value,
        need,
        goal:
          forExemption === null
            ? CREDIT_SYSTEM.finalExamMinimum
            : CREDIT_SYSTEM.exemption,
      },
    };
  }
  if (outlook.kind === 'final-exam') {
    const { average, needed } = outlook;
    return {
      columns: [...known, { label: 'PF', value: needed, needed: true }],
      ruler: { have: average, need: needed, goal: CREDIT_SYSTEM.passingGrade },
    };
  }
  return { columns: known, ruler: null };
}
