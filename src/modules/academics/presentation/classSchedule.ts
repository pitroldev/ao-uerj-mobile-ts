import { TIME_DICTIONARY } from '@utils/constants/time';
import type { WeekDay } from '@root/types/dateStuff';
import { joinPt } from '@features/AttendedClassesSchedule/scheduleFormat';
import type { Horario } from '../domain/models';

const WEEK_ORDER: WeekDay[] = [
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
  'Domingo',
];

type ScheduleGroup = {
  /** "Segunda e Quarta · 8:50–10:30". */
  text: string;
  /** "Segunda e Quarta, 8:50 às 10:30". */
  accessibilityLabel: string;
};

/**
 * Agrupa os horários da turma por intervalo de tempos, juntando os dias que
 * repetem o mesmo intervalo: "Segunda e Quarta · 8:50–10:30". O tempo que o
 * app não conhece aparece como veio ("X9").
 */
export function groupSchedule(schedule: Horario[] = []): ScheduleGroup[] {
  const groups: { key: string; days: WeekDay[]; start: string; end: string }[] =
    [];
  schedule.forEach(entry => {
    (Object.keys(entry) as WeekDay[]).forEach(day => {
      (entry[day] ?? []).forEach(block => {
        if (!block?.length) return;
        const start = block[0];
        const end = block[block.length - 1];
        const key = `${start}-${end}`;
        const group = groups.find(g => g.key === key);
        if (!group) groups.push({ key, days: [day], start, end });
        else if (!group.days.includes(day)) group.days.push(day);
      });
    });
  });

  return groups.map(({ days, start, end }) => {
    const sorted = [...days].sort(
      (a, b) => WEEK_ORDER.indexOf(a) - WEEK_ORDER.indexOf(b),
    );
    const from = TIME_DICTIONARY[start]?.[0];
    const to = TIME_DICTIONARY[end]?.[1];
    const known = Boolean(from && to);
    const slots = start === end ? start : `${start}–${end}`;
    const dayText = joinPt(sorted);
    return {
      text: `${dayText} · ${known ? `${from}–${to}` : slots}`,
      accessibilityLabel: `${dayText}, ${known ? `${from} às ${to}` : slots}`,
    };
  });
}
