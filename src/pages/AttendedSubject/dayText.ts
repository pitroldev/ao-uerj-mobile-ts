/** O que um dia do calendário da disciplina mostra e diz. */
import type { AccessibilityRole, AccessibilityState } from 'react-native';

import {
  dateLabel,
  plural,
} from '@features/AttendedClassesSchedule/scheduleFormat';
import { fromIsoDate } from '@root/modules/attendance/domain/attendance';
import {
  isExam,
  type Evaluation,
  type EvaluationType,
} from '@root/modules/evaluations/domain/evaluations';
import { TYPE_LABEL } from '@root/modules/evaluations/presentation/evaluationText';

import type { CalendarDay } from './calendarWeeks';

/**
 * A aparência do dia: `held` (teve aula), `coming` (vai ter), `missed` e
 * `partly` (faltou em todas ou em parte das aulas), `exam` (tem prova ou
 * trabalho pela frente) e `plain` (sem aula).
 */
export type DayLook =
  'plain' | 'held' | 'coming' | 'missed' | 'partly' | 'exam';

export function dayLook(
  { past, meetings, missed, evaluations }: CalendarDay,
  upcoming: ReadonlySet<string>,
): DayLook {
  if (missed) return missed < meetings.length ? 'partly' : 'missed';
  if (past) return meetings.length ? 'held' : 'plain';
  if (evaluations.some(({ id }) => upcoming.has(id))) return 'exam';
  return meetings.length ? 'coming' : 'plain';
}

/** Cabem umas cinco letras na caixinha do dia. */
const SHORT: Partial<Record<EvaluationType, string>> = {
  work: 'Trab.',
  seminar: 'Sem.',
};

/** "P2", "Trab.", "P2+" quando há mais de uma no dia; vazio sem nenhuma. */
export function examLabel(evaluations: readonly Evaluation[]): string {
  if (!evaluations.length) return '';
  const { type } = evaluations[0];
  const name = SHORT[type] ?? TYPE_LABEL[type];
  return evaluations.length > 1 ? `${name}+` : name;
}

/** "P2", "Trabalho", "Avaliação", para títulos e avisos. */
export const typeName = (type: EvaluationType): string =>
  type === 'other' ? 'Avaliação' : TYPE_LABEL[type];

/** "P2 anotada", "Trabalho anotado"; `verb` sem a última letra ("anotad"). */
export const typeDone = (type: EvaluationType, verb: string): string => {
  const feminine = isExam(type) || type === 'other';
  return `${typeName(type)} ${verb}${feminine ? 'a' : 'o'}`;
};

type Spoken = {
  accessibilityLabel: string;
  accessibilityHint?: string;
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: AccessibilityState;
};

/**
 * O que o leitor de tela diz do dia; `null` nos dias comuns, que ele pula. Um
 * dia de uma aula só é a caixa da falta.
 */
export function daySpoken(day: CalendarDay, look: DayLook): Spoken | null {
  const { meetings, missed, evaluations, past, today } = day;
  if (!meetings.length && !evaluations.length) return null;
  const date = dateLabel(fromIsoDate(day.date));
  const extras = [
    today ? 'hoje' : '',
    ...evaluations.map(({ type }) => typeName(type)),
  ];
  const say = (...parts: string[]) =>
    [...parts, ...extras].filter(Boolean).join(', ');

  if (past && meetings.length === 1)
    return {
      accessibilityRole: 'checkbox',
      accessibilityState: { checked: missed > 0 },
      accessibilityLabel: `Faltei: ${say(date.toLowerCase())}`,
    };
  if (past && meetings.length)
    return {
      accessibilityRole: 'button',
      accessibilityLabel: say(
        date,
        missed
          ? `faltou a ${missed} de ${plural(meetings.length, 'aula', 'aulas')}`
          : plural(meetings.length, 'aula', 'aulas'),
      ),
      accessibilityHint: 'Abre as aulas do dia',
    };
  if (past) return { accessibilityLabel: say(date) };
  return {
    accessibilityRole: 'button',
    accessibilityLabel: say(date, look === 'coming' ? 'dia de aula' : ''),
    accessibilityHint: evaluations.length
      ? 'Abre para mudar ou apagar'
      : 'Anota uma prova ou trabalho',
  };
}
