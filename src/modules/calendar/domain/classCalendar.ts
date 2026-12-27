import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { subjectKey } from '@root/modules/academics/domain/rules/subjectId';
import {
  classCity,
  hasClassesOn,
  type AcademicTerm,
} from '@root/modules/academics/domain/rules/term';
import {
  fromIsoDate,
  toIsoDate,
} from '@root/modules/attendance/domain/attendance';

const DAY_MINUTES = 24 * 60;
/** Sem as datas do período, as aulas vão até o fim da quarta semana seguinte. */
export const WEEKS_AHEAD = 4;
/**
 * Brasília está 3 horas atrás do UTC o ano todo desde 2019. Fixo de propósito:
 * o aluno pode estar viajando ao adicionar as aulas, e celulares antigos ainda
 * põem o Rio no horário de verão.
 */
const BRASILIA_OFFSET = 3 * 60;

/** Textos de uma aula no calendário. */
export type CalendarText = {
  title: string;
  /** "Sala 6019 B · Pav. João Lyra Filho"; vazio sem sala informada. */
  location: string;
  /** "Turma 3 · T3–T4". */
  notes: string;
};

/** Uma aula da semana e os dias em que ela acontece. */
export type CalendarClass = CalendarText & {
  /** Disciplina, turma, dia da semana e início. */
  id: string;
  /** Minutos desde 0h, na hora de Brasília. */
  start: number;
  end: number;
  /** "AAAA-MM-DD", em ordem. */
  dates: string[];
};

/** As aulas que vão para o calendário do celular. */
export type ClassCalendarPlan = {
  classes: CalendarClass[];
  /** Último dia coberto. */
  until: string;
  /**
   * Com as datas do período, as aulas vão até o fim e pulam os feriados.
   * `null`: só as próximas semanas.
   */
  term: AcademicTerm | null;
};

/** Uma aula num dia certo, como o aparelho grava. */
export type CalendarEvent = CalendarText & {
  id: string;
  /** Início e fim (ms). */
  start: number;
  end: number;
};

export type CalendarChanges = {
  add: CalendarEvent[];
  update: CalendarEvent[];
  remove: CalendarEvent[];
};

/**
 * Da segunda desta semana ao domingo da quarta semana seguinte: a janela só
 * anda uma vez por semana.
 */
function nextWeeks(today: string) {
  const until = fromIsoDate(today);
  until.setDate(until.getDate() + ((7 - until.getDay()) % 7));
  const from = new Date(until);
  from.setDate(from.getDate() - 6);
  until.setDate(until.getDate() + WEEKS_AHEAD * 7);
  return { from: toIsoDate(from), until: toIsoDate(until), breaks: [] };
}

/** Os dias da semana (1 = segunda … 7 = domingo) com aula, dentro do período. */
function datesOf(
  dayNumber: number,
  span: Pick<AcademicTerm, 'from' | 'until' | 'breaks'>,
  city: string,
): string[] {
  const dates: string[] = [];
  const day = fromIsoDate(span.from);
  day.setDate(day.getDate() + ((dayNumber - day.getDay() + 7) % 7));
  while (toIsoDate(day) <= span.until) {
    if (hasClassesOn(span, toIsoDate(day), city)) dates.push(toIsoDate(day));
    day.setDate(day.getDate() + 7);
  }
  return dates;
}

/**
 * As aulas da grade nos dias em que acontecem, sem as canceladas, os horários
 * desconhecidos e as repetições. Vai do começo ao fim do período, e não de
 * hoje em diante: o plano só muda quando a grade ou as datas mudam.
 */
export function buildClassCalendar(
  schedule: readonly AttendedClassesSchedule[],
  {
    today,
    term,
    text,
  }: {
    today: string;
    term: AcademicTerm | null;
    text: (item: AttendedClassesSchedule) => CalendarText;
  },
): ClassCalendarPlan {
  const span = term ?? nextWeeks(today);
  const classes = new Map<string, CalendarClass>();
  for (const item of schedule) {
    const start = item.start_time_in_minutes;
    const end = item.end_time_in_minutes;
    if (
      item.class?.status === 'CANCELED' ||
      !Number.isInteger(item.dayNumber) ||
      item.dayNumber < 1 ||
      item.dayNumber > 7 ||
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      end <= start ||
      end > DAY_MINUTES
    )
      continue;
    const id = [
      subjectKey(item.class?.id ?? item.subject_id),
      item.class?.class ?? '',
      item.dayNumber,
      start,
    ].join('-');
    const city = classCity(item.class?.uerjLocation, item.class?.id);
    classes.set(id, {
      id,
      start,
      end,
      ...text(item),
      dates: datesOf(item.dayNumber, span, city),
    });
  }
  return { classes: [...classes.values()], until: span.until, term };
}

/** Os minutos de um dia no horário de Brasília, em ms. */
function instant(date: string, minutes: number): number {
  const [year, month, day] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day, 0, minutes + BRASILIA_OFFSET);
}

/** As aulas de `today` em diante, em ordem. */
export function upcomingEvents(
  classes: readonly CalendarClass[],
  today: string,
): CalendarEvent[] {
  return classes
    .flatMap(({ dates, id, start, end, title, location, notes }) =>
      dates
        .filter(date => date >= today)
        .map(date => ({
          id: `${id}-${date}`,
          title,
          location,
          notes,
          start: instant(date, start),
          end: instant(date, end),
        })),
    )
    .sort((a, b) => a.start - b.start || a.end - b.end);
}

/**
 * O que muda no calendário, de hoje em diante. As aulas iguais ficam de fora:
 * o que o aluno mexeu nelas (um alerta, uma apagada) continua como está.
 */
export function calendarChanges(
  previous: readonly CalendarClass[],
  next: readonly CalendarClass[],
  today: string,
): CalendarChanges {
  const byId = (classes: readonly CalendarClass[]) =>
    new Map(upcomingEvents(classes, today).map(event => [event.id, event]));
  const before = byId(previous);
  const after = byId(next);
  const events = [...after.values()];
  return {
    add: events.filter(event => !before.has(event.id)),
    update: events.filter(event => {
      const old = before.get(event.id);
      return old && JSON.stringify(old) !== JSON.stringify(event);
    }),
    remove: [...before.values()].filter(event => !after.has(event.id)),
  };
}
