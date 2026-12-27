import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { dayMonth } from '@root/modules/evaluations/presentation/evaluationText';
import {
  plural,
  slotRange,
  splitLocation,
} from '@features/AttendedClassesSchedule/scheduleFormat';
import {
  WEEKS_AHEAD,
  type CalendarText,
  type ClassCalendarPlan,
} from '../domain/classCalendar';

const NO_ROOM = splitLocation(null).room;

/**
 * Texto de uma aula no calendário do celular. A sala vem primeiro: a lista do
 * calendário corta o fim. Sem sala informada, o local fica vazio até o portal
 * a publicar.
 */
export function calendarText(item: AttendedClassesSchedule): CalendarText {
  const { room, place } = splitLocation(
    item.class?.uerjLocation,
    item.class?.id,
  );
  const group = item.class?.class;
  return {
    title: item.class?.name || item.subject_id,
    location: room === NO_ROOM ? '' : [room, place].filter(Boolean).join(' · '),
    notes: [group && `Turma ${group}`, slotRange(item)]
      .filter(Boolean)
      .join(' · '),
  };
}

/**
 * O que o calendário tem de hoje em diante, um fato por linha: "8 disciplinas,
 * com sala", "Até 17/04, fim das aulas", "Pula feriados e recesso". Vazio sem
 * nenhuma aula pela frente.
 */
export function planFacts(
  { classes, until, term }: ClassCalendarPlan,
  today: string,
): string[] {
  const coming = classes.filter(item => item.dates.some(date => date >= today));
  if (!coming.length) return [];
  const subjects = new Set(coming.map(item => item.title)).size;
  const facts = [
    plural(subjects, 'disciplina', 'disciplinas') +
      (coming.every(item => item.location) ? ', com sala' : ''),
  ];
  if (!term)
    return [
      ...facts,
      `Próximas ${WEEKS_AHEAD} semanas; as outras entram quando você abrir o app`,
    ];
  facts.push(`Até ${dayMonth(until)}, fim das aulas`);
  const breaks = term.breaks.filter(pause => pause.until >= today);
  if (breaks.some(pause => pause.until > pause.from))
    facts.push('Pula feriados e recesso');
  else if (breaks.length) facts.push('Pula os feriados');
  return facts;
}
