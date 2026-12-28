/**
 * O calendário de uma disciplina: as semanas do período, com os dias de aula,
 * as faltas e as provas. Só a conta; quem desenha é o `SubjectCalendar`.
 */
import { monthLabel } from '@features/AttendedClassesSchedule/scheduleFormat';
import {
  hasClassesOn,
  type AcademicTerm,
} from '@root/modules/academics/domain/rules/term';
import {
  absenceKey,
  fromIsoDate,
  meetingsOn,
  startedToday,
  toIsoDate,
  type Absence,
  type ClassMeeting,
  type WeeklyClass,
} from '@root/modules/attendance/domain/attendance';
import {
  evaluationsOn,
  type Evaluation,
} from '@root/modules/evaluations/domain/evaluations';

/** Semanas à vista antes e depois da atual; as outras abrem num toque. */
const WEEKS_BEFORE = 4;
const WEEKS_AFTER = 3;
/** Por menos do que isso não vale esconder: o botão já ocupa uma linha. */
const WORTH_HIDING = 3;
/** Sem as datas do período, até onde o calendário vai para cada lado. */
const WEEKS_WITHOUT_TERM = 4;

/** Uma aula da semana e a cidade dela, para o feriado municipal. */
export type CityClass = WeeklyClass & { city: string };

export type CalendarDay = {
  /** "AAAA-MM-DD". */
  date: string;
  today: boolean;
  /** Feriado, recesso ou férias. */
  off: boolean;
  /** O dia passou, ou a aula de hoje já começou: tocar marca a falta. */
  past: boolean;
  /** As aulas do dia e a falta de uma aula que já saiu da grade. */
  meetings: ClassMeeting[];
  /** Em quantas delas o aluno faltou. */
  missed: number;
  evaluations: Evaluation[];
};

type Span = {
  /** O domingo da primeira semana e o sábado da última. */
  from: string;
  to: string;
};

export type CalendarRow =
  /** Uma semana, de domingo a sábado; `null` antes e depois do período. */
  | (Span & { kind: 'week'; days: (CalendarDay | null)[] })
  /** Semanas inteiras sem aula, numa linha só; `until` é o último dia assim. */
  | (Span & { kind: 'break'; until: string });

export type SubjectCalendar = {
  rows: CalendarRow[];
  /** O trecho à vista: de `start` até antes de `end`. */
  start: number;
  end: number;
  /** O primeiro e o último dia do calendário. */
  first: string;
  last: string;
};

type Input = {
  classes: readonly CityClass[];
  /** As datas do período; `null` enquanto ninguém as publicou. */
  term: AcademicTerm | null;
  now: Date;
  /** Só as da disciplina, também as que já passaram. */
  absences: readonly Absence[];
  evaluations: readonly Evaluation[];
};

function shift(date: string, days: number): string {
  const day = fromIsoDate(date);
  day.setDate(day.getDate() + days);
  return toIsoDate(day);
}

const sundayOf = (date: string): string =>
  shift(date, -fromIsoDate(date).getDay());

/** Dia sem nada desta disciplina, num feriado ou recesso. */
const isEmpty = (day: CalendarDay | null): boolean =>
  !day || (day.off && !day.meetings.length && !day.evaluations.length);

/** O trecho à vista: as semanas em volta de hoje. */
function windowOf(rows: readonly CalendarRow[], today: string) {
  const current = rows.findIndex(({ to }) => today <= to);
  // o período acabou: ficam as últimas semanas
  const at = current < 0 ? rows.length : current;
  const start = at - WEEKS_BEFORE;
  const end = at + WEEKS_AFTER + 1;
  return {
    start: start < WORTH_HIDING ? 0 : start,
    end: rows.length - end < WORTH_HIDING ? rows.length : end,
  };
}

/**
 * As semanas do período do aluno, com o que há em cada dia. O recesso vira
 * uma linha só. Uma falta ou prova fora do período também aparece, para dar
 * para desmarcar ou mudar. Sem as datas do período, são quatro semanas para
 * cada lado, sem feriados.
 */
export function subjectCalendar({
  classes,
  term,
  now,
  absences,
  evaluations,
}: Input): SubjectCalendar {
  const today = toIsoDate(now);
  const week = sundayOf(today);
  const from = term?.from ?? shift(week, -7 * WEEKS_WITHOUT_TERM);
  const until = term?.until ?? shift(week, 7 * WEEKS_WITHOUT_TERM + 6);
  const dates = [
    from,
    until,
    ...absences.map(({ date }) => date),
    ...evaluations.map(({ date }) => date),
  ].sort();
  const first = dates[0];
  const last = dates[dates.length - 1];
  const city = classes[0]?.city ?? '';

  const inTerm = (date: string) => date >= from && date <= until;
  const teaches = (date: string, where: string) =>
    inTerm(date) && (!term || hasClassesOn(term, date, where));
  const isOff = (date: string) => inTerm(date) && !teaches(date, city);

  const dayOf = (date: string): CalendarDay | null => {
    if (date < first || date > last) return null;
    const planned = classes.filter(item => teaches(date, item.city));
    const started = date === today ? startedToday(planned, now) : [];
    const missed = absences.filter(item => item.date === date);
    const due = started.length
      ? started
      : meetingsOn(planned, fromIsoDate(date));
    const known = new Set(due.map(absenceKey));
    return {
      date,
      today: date === today,
      off: isOff(date),
      past: date < today || started.length > 0 || missed.length > 0,
      meetings: [
        ...due,
        ...missed.filter(item => !known.has(absenceKey(item))),
      ].sort((a, b) => a.start - b.start),
      missed: missed.length,
      evaluations: evaluationsOn(evaluations, date),
    };
  };

  const rows: CalendarRow[] = [];
  for (
    let sunday = sundayOf(first);
    sunday <= last;
    sunday = shift(sunday, 7)
  ) {
    const to = shift(sunday, 6);
    const days = Array.from({ length: 7 }, (_, index) =>
      dayOf(shift(sunday, index)),
    );
    const previous = rows[rows.length - 1];
    if (!days.every(isEmpty))
      rows.push({ kind: 'week', from: sunday, to, days });
    else if (previous?.kind === 'break') rows[rows.length - 1].to = to;
    else rows.push({ kind: 'break', from: sunday, to, until: to });
  }
  for (const row of rows) {
    if (row.kind !== 'break') continue;
    row.until = row.to < until ? row.to : until;
    while (isOff(shift(row.until, 1))) row.until = shift(row.until, 1);
  }

  return { rows, ...windowOf(rows, today), first, last };
}

/** Uma linha à vista e, na virada do mês, o nome dele. */
export type ShownRow = { row: CalendarRow; month: string | null };

/**
 * As linhas à vista. A semana que atravessa dois meses fica no segundo, como
 * num calendário de parede.
 */
export function shownRows(
  { rows, start, end }: SubjectCalendar,
  { earlier, later }: { earlier: boolean; later: boolean },
): ShownRow[] {
  let current = '';
  return rows.slice(earlier ? 0 : start, later ? rows.length : end).map(row => {
    if (row.kind === 'break') return { row, month: null };
    const visible = row.days.filter(day => day !== null);
    const name = monthLabel(fromIsoDate(visible[visible.length - 1].date));
    const month = name === current ? null : name;
    current = name;
    return { row, month };
  });
}

/** Os trechos sem aula de uma semana, para o risco não se partir entre dias. */
export function offRuns(
  days: readonly (CalendarDay | null)[],
): { start: number; length: number }[] {
  const runs: { start: number; length: number }[] = [];
  days.forEach((day, index) => {
    if (!day?.off) return;
    const last = runs[runs.length - 1];
    if (last && last.start + last.length === index) last.length += 1;
    else runs.push({ start: index, length: 1 });
  });
  return runs;
}
