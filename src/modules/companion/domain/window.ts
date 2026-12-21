import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';

/*
 * A janela de cada um sai da grade salva, no aparelho: o servidor recebe só
 * o horário da chamada. Livre até a próxima aula, em aula até tal hora ou a
 * última aula do dia que já acabou.
 */

/** Uma aula do dia, em minutos desde 00:00. */
type DayClass = { name: string; room: string; start: number; end: number };

export type FreeWindow =
  | { kind: 'class'; current: DayClass; next: DayClass | null; last: DayClass }
  | { kind: 'free'; next: DayClass; last: DayClass }
  | { kind: 'done'; last: DayClass }
  | { kind: 'none' };

/** Aula com horário que vale (sem os "??" do portal) e não cancelada. */
function timed(item: AttendedClassesSchedule): boolean {
  const { start_time_in_minutes: start, end_time_in_minutes: end } = item;
  return (
    item.class?.status !== 'CANCELED' &&
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    start >= 0 &&
    end > start &&
    end <= 24 * 60
  );
}

/** As aulas de hoje, pela hora de início. */
function classesOn(
  schedule: readonly AttendedClassesSchedule[],
  date: Date,
): DayClass[] {
  const weekday = date.getDay();
  return schedule
    .filter(item => item.dayNumber % 7 === weekday && timed(item))
    .map(item => ({
      name: item.class?.name ?? item.subject_id,
      room: item.class?.uerjLocation ?? '',
      start: item.start_time_in_minutes,
      end: item.end_time_in_minutes,
    }))
    .sort((a, b) => a.start - b.start || a.end - b.end);
}

/** Onde o aluno está no dia agora, pela grade. */
export function freeWindow(
  schedule: readonly AttendedClassesSchedule[],
  now: Date,
): FreeWindow {
  const day = classesOn(schedule, now);
  if (!day.length) return { kind: 'none' };
  const minute = now.getHours() * 60 + now.getMinutes();
  const last = day.reduce((latest, item) =>
    item.end > latest.end ? item : latest,
  );
  const current = day
    .filter(item => item.start <= minute && minute < item.end)
    .sort((a, b) => b.end - a.end)[0];
  const next = day.find(item => item.start > minute) ?? null;
  if (current) return { kind: 'class', current, next, last };
  if (next) return { kind: 'free', next, last };
  return { kind: 'done', last };
}
