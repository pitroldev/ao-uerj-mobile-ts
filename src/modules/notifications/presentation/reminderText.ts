import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import {
  classAddress,
  locationLabel,
} from '@features/AttendedClassesSchedule/scheduleFormat';
import type { ReminderText } from '../domain/classReminders';

/**
 * Texto do lembrete, com a sala antes do resto do local, como na próxima
 * aula do Início: "Cálculo II às 14:20" / "Sala 6019 B · Pav. João Lyra Filho".
 * Se a aula muda de sala no meio, diz para qual e quando.
 */
export function reminderText(item: AttendedClassesSchedule): ReminderText {
  const name = item.class?.name || item.subject_id;
  const body =
    classAddress(item) ??
    (item.class?.avaLocation ? 'Sala virtual (AVA)' : locationLabel());
  return { title: `${name} às ${item.startTimeAlias}`, body };
}
