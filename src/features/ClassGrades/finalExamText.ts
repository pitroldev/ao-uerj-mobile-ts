import { HEALTH_LABEL, healthTone, type UiTone } from '@components/ui/tones';
import type { Grade } from '@root/modules/academics/domain/models';
import {
  isPassingGrade,
  type FinalExamOutlook,
} from '@root/modules/academics/domain/rules/finalExam';
import { formatGrade } from '@utils/formatGrade';
import { numberToColor } from '@utils/numberToColor';

/** "4,2" (uma casa, para cima já vem da regra). */
export function formatTenth(value: number): string {
  return value.toFixed(1).replace('.', ',');
}

/**
 * Próximo valor da simulação, de 0,5 em 0,5 e encaixando nos redondos
 * (4,2 → 4,5 → 5,0; 4,2 → 4,0), entre 0 e 10.
 */
export function stepGrade(value: number, direction: 1 | -1): number {
  const halves = value * 2;
  const next =
    direction > 0
      ? Math.floor(halves + 1e-9) + 1
      : Math.ceil(halves - 1e-9) - 1;
  return Math.min(10, Math.max(0, next / 2));
}

export type OutlookText = {
  label: string;
  tone: Extract<UiTone, 'good' | 'warn' | 'bad' | 'info'>;
};

/**
 * Rótulo da disciplina no quadro de notas: o que falta para passar por nota
 * ou, com a média final (lançada ou calculada), se ela aprova. `null` quando
 * não há o que dizer além da saúde da última nota (sem notas, ou PF lançada
 * sem uma das provas).
 */
export function outlookText(outlook: FinalExamOutlook): OutlookText | null {
  switch (outlook.kind) {
    case 'second-pending': {
      const exam = outlook.pending.toUpperCase();
      return outlook.forExemption !== null
        ? {
            label: `${formatTenth(outlook.forExemption)} na ${exam} dispensa a PF`,
            tone: 'info',
          }
        : {
            label: `Precisa de ${formatTenth(outlook.forFinalExam)} na ${exam} para ter PF`,
            tone: 'bad',
          };
    }
    case 'exempt':
      return { label: 'Dispensado da PF', tone: 'good' };
    case 'final-exam':
      return {
        label: `Precisa de ${formatTenth(outlook.needed)} na PF`,
        tone: outlook.needed > 5 ? 'bad' : 'warn',
      };
    case 'no-final-exam':
      return { label: 'Sem direito à PF', tone: 'bad' };
    case 'final-exam-done':
    case 'published':
      return {
        label: `Média final ${formatGrade(outlook.final)}`,
        tone: isPassingGrade(outlook.final) ? 'good' : 'bad',
      };
    default:
      return null;
  }
}

export function isGrade(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Nota mais recente: média, PF, P2 ou P1 (nessa ordem). */
function latestGrade(grades: Grade): { value: number; name: string } | null {
  if (isGrade(grades.result)) return { value: grades.result, name: 'média' };
  if (isGrade(grades.pf)) return { value: grades.pf, name: 'PF' };
  if (isGrade(grades.p2)) return { value: grades.p2, name: 'P2' };
  if (isGrade(grades.p1)) return { value: grades.p1, name: 'P1' };
  return null;
}

/**
 * A situação da disciplina em poucas palavras: o que falta para passar por
 * nota ou, sem o que dizer, a saúde da última nota ("Bom na P1").
 */
export function gradeSummary(
  grades: Grade,
  outlook: FinalExamOutlook,
): { label: string; tone: OutlookText['tone'] | 'neutral' } {
  const said = outlookText(outlook);
  if (said) return said;
  const latest = latestGrade(grades);
  if (!latest) return { label: 'Sem notas lançadas', tone: 'neutral' };
  const tone = healthTone(numberToColor(latest.value));
  return { label: `${HEALTH_LABEL[tone]} na ${latest.name}`, tone };
}

/** "P1: nota 8,5, Bom", com a coluna, para a célula lida sozinha. */
export function gradeLabel(column: string, value: number | null): string {
  if (value === null) return `${column} sem nota`;
  const health = healthTone(numberToColor(value));
  return `${column}: nota ${formatGrade(value)}, ${HEALTH_LABEL[health]}`;
}
