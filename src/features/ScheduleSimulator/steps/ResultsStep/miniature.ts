/** A semana de cada grade em miniatura: só as contas do desenho. */
import type {
  GeneratedClassWithSubject,
  GeneratedSchedule,
} from '@root/modules/planning/domain/models';

import { textWidth } from '../../../AttendedClassesSchedule/weekImage/textMetrics';
import {
  joinPt,
  planningDay,
  plural,
  scheduleMeetings,
  shiftOfMinutes,
  uniqueAcronyms,
  type Shift,
} from '../../format';
import { joinMeetings } from '../../planImage';

/** Segunda a sexta. */
const WORKDAYS = [0, 1, 2, 3, 4];
const WEEKEND = [5, 6];

/** Altura de um minuto de aula e os limites da coluna do dia. */
const MINUTE = 0.19;
const MIN_HEIGHT = 96;
const MAX_HEIGHT = 164;

/** Vão entre os dias e entre duas aulas seguidas. */
const DAY_GAP = 3;
const CLASS_GAP = 1.5;

/** Corpo da sigla no bloco: diminui até o mínimo e, se nem assim, perde letras. */
const LABEL = 10.5;
const MIN_LABEL = 8.5;
const LABEL_FONT = 'Inter-SemiBold';
/** O fio do bloco e um respiro, dos dois lados da sigla. */
const LABEL_INSET = 1.5;
/** Altura das maiúsculas do Inter, em relação ao corpo. */
export const CAP_HEIGHT = 0.73;

/** A janela de dias e horas que todas as miniaturas dividem. */
export type GalleryFrame = { from: number; to: number; days: number[] };

export type MiniatureBlock = {
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
  shift: Shift;
  label: string;
  /** Corpo da sigla; 0 quando o bloco não tem altura para ela. */
  labelSize: number;
};

type MiniatureColumn = {
  day: number;
  x: number;
  width: number;
  /** Dia útil sem aula. */
  free: boolean;
};

export type Miniature = {
  columns: MiniatureColumn[];
  blocks: MiniatureBlock[];
};

const meetingsOf = (schedule: GeneratedSchedule) =>
  schedule.schedule.flatMap(item => item.schedules);

/** Do primeiro ao último horário usado por alguma grade, na mesma escala. */
export function galleryFrame(
  schedules: readonly GeneratedSchedule[],
): GalleryFrame {
  const meetings = schedules.flatMap(meetingsOf);
  return {
    from: Math.min(...meetings.map(item => item.start_time_in_minutes)),
    to: Math.max(...meetings.map(item => item.end_time_in_minutes)),
    days: [
      ...WORKDAYS,
      ...WEEKEND.filter(day => meetings.some(item => item.week_day === day)),
    ],
  };
}

/** Altura da coluna do dia, com fonte padrão. */
export function frameHeight({ from, to }: GalleryFrame): number {
  const natural = (to - from) * MINUTE;
  return Number.isFinite(natural)
    ? Math.round(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, natural)))
    : MIN_HEIGHT;
}

/** A sigla que cabe no bloco, e em que corpo. */
function fitLabel(
  acronym: string,
  width: number,
  height: number,
  scale: number,
): { label: string; labelSize: number } {
  const smallest = MIN_LABEL * scale;
  const tallest = (height - LABEL_INSET * 2) / CAP_HEIGHT;
  if (tallest < smallest) return { label: acronym, labelSize: 0 };
  const room = width - LABEL_INSET * 2;
  let label = acronym;
  while (label.length > 1 && textWidth(label, LABEL_FONT, smallest) > room)
    label = label.slice(0, -1);
  const widest = room / textWidth(label, LABEL_FONT, 1);
  return { label, labelSize: Math.min(LABEL * scale, tallest, widest) };
}

/** Os dias e as aulas de uma grade, num desenho desta largura e altura. */
export function miniature(
  grade: readonly GeneratedClassWithSubject[],
  frame: GalleryFrame,
  acronyms: ReadonlyMap<string, string>,
  { width, height, scale }: { width: number; height: number; scale: number },
): Miniature {
  const { days, from, to } = frame;
  const columnWidth = (width - DAY_GAP * (days.length - 1)) / days.length;
  const minute = height / (to - from);
  const taken = new Set(
    grade.flatMap(item => item.schedules.map(meeting => meeting.week_day)),
  );
  const columns = days.map((day, index) => ({
    day,
    x: index * (columnWidth + DAY_GAP),
    width: columnWidth,
    free: WORKDAYS.includes(day) && !taken.has(day),
  }));
  const blocks = grade.flatMap(item =>
    joinMeetings(item.schedules).flatMap(meeting => {
      const column = columns.find(({ day }) => day === meeting.week_day);
      if (!column) return [];
      const start = meeting.start_time_in_minutes;
      const blockHeight =
        (meeting.end_time_in_minutes - start) * minute - CLASS_GAP;
      return [
        {
          key: `${item.subject_id}-${meeting.week_day}-${start}`,
          x: column.x,
          y: (start - from) * minute,
          width: columnWidth,
          height: blockHeight,
          shift: shiftOfMinutes(start),
          ...fitLabel(
            acronyms.get(item.subject_id) ?? '',
            columnWidth,
            blockHeight,
            scale,
          ),
        },
      ];
    }),
  );
  return { columns, blocks };
}

/** A mesma sigla para a disciplina em todas as grades, e com uma delas aberta. */
export function galleryAcronyms(
  schedules: readonly GeneratedSchedule[],
): Map<string, string> {
  return uniqueAcronyms(
    schedules
      .flatMap(item => item.schedule)
      .map(item => ({ key: item.subject_id, name: item.name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  );
}

/** "Grade 2. 4 dias com aula, sexta livre. Compiladores: Seg e Qua · M3–M4 · 8:50–10:30." */
export function galleryLabel(
  title: string,
  { schedule, total_week_days }: GeneratedSchedule,
): string {
  const taken = new Set(
    schedule.flatMap(item => item.schedules.map(meeting => meeting.week_day)),
  );
  const free = WORKDAYS.filter(day => !taken.has(day)).map(day =>
    planningDay(day).name.toLowerCase(),
  );
  const days = [
    `${plural(total_week_days, 'dia', 'dias')} com aula`,
    free.length
      ? `${joinPt(free)} ${free.length > 1 ? 'livres' : 'livre'}`
      : '',
  ];
  return [
    title,
    days.filter(Boolean).join(', '),
    ...[...schedule]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(item => `${item.name}: ${scheduleMeetings(item.schedules)}`),
  ].join('. ');
}
