/**
 * Como cada aviso chega, para a tela mostrar antes de o aluno ligar. Os textos
 * saem das mesmas funções que escrevem os avisos de verdade; só os dados são
 * de exemplo, com uma disciplina genérica, para ninguém achar que a nota saiu.
 */
import { minutesLabel } from '@features/AttendedClassesSchedule/scheduleFormat';
import { toIsoDate } from '@root/modules/attendance/domain/attendance';
import { askNotification } from '@root/modules/campus-now/presentation/campusNowText';
import { DEPARTURE_SOON } from '@root/modules/companion/domain/reminders';
import {
  reminderAt,
  type Evaluation,
  type ReminderKey,
} from '@root/modules/evaluations/domain/evaluations';
import {
  reminderBody,
  reminderCount,
  reminderMoments,
  reminderTitle,
} from '@root/modules/evaluations/presentation/evaluationText';
import type { ClassReminder } from '@root/modules/notifications/domain/classReminders';
import {
  documentMessage,
  gradeMessage,
  ridMessage,
} from '@root/modules/notifications/domain/messages';
import type {
  EvaluationDefaults,
  NotificationPreferences,
} from '@root/modules/notifications/domain/preferences';

/** O que aparece no aviso: o título, o texto e a hora em que ele chega. */
export type Preview = { title: string; body: string; time: string };

const SUBJECT = { subjectId: '0', subjectName: 'Cálculo I', classNumber: '1' };
const ROOM = 'Sala 6113 D';
const CLASS_START = 8 * 60 + 50;

const preview = (
  { title, body }: { title: string; body: string },
  minutes: number,
): Preview => ({ title, body, time: minutesLabel(minutes) });

/** O próximo lembrete de aula do aluno; sem a grade salva, um exemplo. */
export function classPreview(
  next: ClassReminder | null,
  lead: number,
): Preview {
  if (next) return preview(next, next.minutes);
  return preview(
    {
      title: `${SUBJECT.subjectName} às ${minutesLabel(CLASS_START)}`,
      body: `${ROOM} · Pav. João Lyra Filho · 6º andar`,
    },
    CLASS_START - lead,
  );
}

/** O primeiro lembrete de uma prova nova, com os padrões do aluno. */
export function evaluationPreview(
  { reminders, earlyTime, dayTime }: EvaluationDefaults,
  now: Date,
): Preview {
  const [key = 'eve'] = reminders;
  // a prova de exemplo cai na próxima quinta
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  day.setDate(day.getDate() + ((4 - day.getDay() + 7) % 7 || 7));
  const evaluation: Evaluation = {
    id: 'example',
    subjectId: SUBJECT.subjectId,
    subjectName: SUBJECT.subjectName,
    type: 'P2',
    date: toIsoDate(day),
    time: CLASS_START,
    note: '',
    reminders,
    earlyTime,
    dayTime,
    done: false,
  };
  const at = reminderAt(evaluation, key);
  return preview(
    {
      title: reminderTitle(evaluation, key),
      body: reminderBody(evaluation, key, ROOM),
    },
    at.getHours() * 60 + at.getMinutes(),
  );
}

/** 10 minutos antes de uma volta às 22:00. */
export const companionPreview = preview(DEPARTURE_SOON, 21 * 60 + 50);

/** A pergunta que chega no caminho da aula das 14:20. */
export const campusPreview = preview(
  askNotification(
    {
      id: 'example',
      campus: 'maracana',
      kind: 'power',
      status: 'no_power',
      place: { type: 'floor', block: 'F', floor: '6' },
      createdAt: 0,
      expiresAt: 0,
      state: 'active',
      confirmations: 2,
      ends: 0,
      confirmed: true,
      level: null,
      mine: false,
      answer: null,
      thanked: false,
      flagged: false,
      views: null,
      thanks: null,
    },
    {
      reason: 'floor',
      spot: {
        start: 14 * 60 + 20,
        end: 16 * 60,
        room: '6037',
        block: 'F',
        floor: '6',
        live: false,
      },
    },
  ),
  14 * 60 + 5,
);

export const gradePreview = ({
  gradeValues,
}: Pick<NotificationPreferences, 'gradeValues'>): Preview =>
  preview(
    gradeMessage(
      { ...SUBJECT, grades: [{ key: 'p2', value: 8, previous: null }] },
      gradeValues,
    ),
    11 * 60,
  );

export const ridPreview = preview(
  ridMessage({
    ...SUBJECT,
    position: 15,
    previousPosition: 22,
    available: 30,
    status: '',
    statusChanged: false,
  }),
  15 * 60,
);

/** Três dias antes de um documento vencer. */
export function documentPreview(now: Date): Preview {
  const due = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 3);
  const [year, month, day] = toIsoDate(due).split('-');
  return preview(
    documentMessage({
      daysLeft: 3,
      document: {
        id: 'example',
        title: 'Histórico Escolar',
        validUntil: `${day}/${month}/${year}`,
      },
    }),
    9 * 60,
  );
}

/** "Na véspera e no dia", "3 lembretes", "Sem lembrete". */
export function defaultsLabel(reminders: readonly ReminderKey[]): string {
  if (!reminders.length) return 'Sem lembrete';
  if (reminders.length > 2) return reminderCount(reminders.length);
  const text = reminderMoments(reminders);
  return text[0].toUpperCase() + text.slice(1);
}
