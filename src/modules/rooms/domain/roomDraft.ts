import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { TIME_VALUES } from '@root/utils/constants/time';
import { readRoom } from './roomReading';
import {
  classDayKey,
  ROOM_LIMITS,
  roomKey,
  roomsOf,
  wholeClass,
  type ClassRooms,
  type RoomSegment,
  type RoomsMemory,
} from './rooms';

/*
 * A folha "Anotar salas": uma linha por aula da semana. A sala escrita num
 * dia vale para os outros até o aluno escrever neles, e uma aula pode ter até
 * três salas, com a hora em que muda ou variando sem hora certa.
 */

/** Uma sala na folha. */
export type RoomField = {
  text: string;
  /** A hora em que a aula vai para esta sala; `or`: ora uma, ora outra. */
  from: number | 'or';
  /** O aluno escreveu neste campo: ele não segue mais os outros dias. */
  own: boolean;
  /** O dia (posição em `days`) de onde veio a sala; `null` se não é cópia. */
  copyOf: number | null;
};

/** Uma aula da semana na folha. */
export type DayDraft = {
  rooms: ClassRooms;
  /** Fim da aula, em minutos desde 0h. */
  end: number;
  fields: RoomField[];
};

/** Uma disciplina na folha, com as aulas da semana em ordem. */
export type SubjectDraft = { id: string; name: string; days: DayDraft[] };

/** Um campo da folha: o dia e a posição da sala nele. */
export type FieldPosition = { day: number; field: number };

const emptyField = (from: number): RoomField => ({
  text: '',
  from,
  own: false,
  copyOf: null,
});

/** Os campos de uma aula, a partir das salas que ela já tem. */
function fieldsOf(
  start: number,
  segments: readonly RoomSegment[],
): RoomField[] {
  const fields = wholeClass(start, segments).flatMap(({ from, rooms }) =>
    (rooms.length ? rooms : ['']).map((text, index): RoomField => ({
      text,
      from: index ? 'or' : from,
      own: text !== '',
      copyOf: null,
    })),
  );
  return fields.length ? fields : [emptyField(start)];
}

/** O dia cuja primeira sala é a mesma, para uma mudança valer nos dois. */
function linked(days: DayDraft[]): DayDraft[] {
  return days.map((day, index) => {
    const [first, ...rest] = day.fields;
    if (!first.text) return day;
    const source = days
      .slice(0, index)
      .findIndex(
        ({ fields }) => roomKey(fields[0].text) === roomKey(first.text),
      );
    return source < 0
      ? day
      : {
          ...day,
          fields: [{ ...first, own: false, copyOf: source }, ...rest],
        };
  });
}

/**
 * As disciplinas da folha, com as salas que já valem escritas. `only` abre só
 * uma ("Trocar sala"); sem ela, entram as que ainda têm uma aula sem sala
 * certa no Aluno Online e as que o aluno já anotou, `first` na frente.
 */
export function subjectDrafts(
  schedule: readonly AttendedClassesSchedule[],
  memory: RoomsMemory,
  { only, first }: { only?: string; first?: string } = {},
): SubjectDraft[] {
  const subjects = new Map<string, SubjectDraft>();
  for (const item of [...schedule].sort(
    (a, b) =>
      a.dayNumber - b.dayNumber ||
      a.start_time_in_minutes - b.start_time_in_minutes,
  )) {
    const rooms = roomsOf(item, memory);
    const { id, name } = item.class ?? {};
    if (!rooms || (only && id !== only)) continue;
    const subject = subjects.get(id) ?? { id, name, days: [] };
    subject.days.push({
      rooms,
      end: item.end_time_in_minutes,
      fields: fieldsOf(rooms.day.start, rooms.segments),
    });
    subjects.set(id, subject);
  }
  return [...subjects.values()]
    .map(subject => ({
      ...subject,
      // com a sala do Aluno Online certa, não há o que anotar
      days: subject.days.filter(
        ({ rooms }) =>
          rooms.from !== 'official' || rooms.news?.kind === 'undated',
      ),
    }))
    .filter(({ days }) => days.length > 0)
    .map(subject => ({ ...subject, days: linked(subject.days) }))
    .sort((a, b) => Number(b.id === first) - Number(a.id === first));
}

const changeField = (
  days: readonly DayDraft[],
  at: FieldPosition,
  change: (field: RoomField) => RoomField,
): DayDraft[] =>
  days.map((day, index) =>
    index === at.day
      ? {
          ...day,
          fields: day.fields.map((field, position) =>
            position === at.field ? change(field) : field,
          ),
        }
      : day,
  );

/**
 * Escreve num campo. A primeira sala de um dia vai também para os dias ainda
 * vazios e para os que já a copiavam, menos com `alone`: quando o Aluno Online
 * manda duas salas sem o dia, elas são de dias diferentes.
 */
export function writeRoom(
  days: readonly DayDraft[],
  at: FieldPosition,
  text: string,
  { alone = false }: { alone?: boolean } = {},
): DayDraft[] {
  const written = changeField(days, at, field => ({
    ...field,
    text,
    own: true,
    copyOf: null,
  }));
  if (alone || at.field > 0) return written;
  return written.map((day, index) => {
    const [first, ...rest] = day.fields;
    const follows =
      index !== at.day &&
      !first.own &&
      (!first.text || first.copyOf === at.day);
    return follows
      ? { ...day, fields: [{ ...first, text, copyOf: at.day }, ...rest] }
      : day;
  });
}

/**
 * As horas em que a aula pode ir para a sala deste campo: os inícios dos
 * tempos dela, depois da sala anterior e antes da seguinte.
 */
export function changeHours(day: DayDraft, field: number): number[] {
  let after = day.rooms.day.start;
  let before = day.end;
  day.fields.forEach(({ from }, index) => {
    if (from === 'or') return;
    if (index < field) after = Math.max(after, from);
    else if (index > field) before = Math.min(before, from);
  });
  return TIME_VALUES.map(slot => slot.start_time_in_minutes).filter(
    time => time > after && time < before,
  );
}

/** Cabe outra sala nesta aula. */
export const canAddRoom = (day: DayDraft): boolean =>
  day.fields.length < ROOM_LIMITS.perDay;

/** Mais uma sala na aula, a partir do meio do que resta dela (ou "varia"). */
export function addRoom(days: readonly DayDraft[], index: number): DayDraft[] {
  return days.map((day, position) => {
    if (position !== index || !canAddRoom(day)) return day;
    const hours = changeHours(day, day.fields.length);
    return {
      ...day,
      fields: [
        ...day.fields,
        {
          text: '',
          from: hours[Math.floor(hours.length / 2)] ?? 'or',
          own: true,
          copyOf: null,
        },
      ],
    };
  });
}

export const removeRoom = (
  days: readonly DayDraft[],
  at: FieldPosition,
): DayDraft[] =>
  days.map((day, index) =>
    index === at.day
      ? {
          ...day,
          fields: day.fields.filter((_, position) => position !== at.field),
        }
      : day,
  );

export const moveRoom = (
  days: readonly DayDraft[],
  at: FieldPosition,
  from: RoomField['from'],
): DayDraft[] => changeField(days, at, field => ({ ...field, from }));

/**
 * As salas escritas de uma aula, em ordem. As vazias e as que não existem
 * ficam de fora; a mesma sala em seguida conta uma vez.
 */
export function draftSegments(day: DayDraft, subjectId: string): RoomSegment[] {
  const segments: RoomSegment[] = [];
  for (const { text, from } of day.fields) {
    const reading = readRoom(text, subjectId);
    if (reading.kind === 'empty' || reading.kind === 'invalid') continue;
    const last = segments[segments.length - 1];
    if (last?.rooms.some(room => roomKey(room) === roomKey(reading.text)))
      continue;
    if (from === 'or' && last) last.rooms.push(reading.text);
    else
      segments.push({
        from: from === 'or' ? day.rooms.day.start : from,
        rooms: [reading.text],
      });
  }
  return segments;
}

/** O que a folha pode fazer com o que está escrito nas disciplinas abertas. */
export type DraftState = {
  /** Alguma sala escrita não existe: falta corrigir. */
  invalid: boolean;
  /** Há uma sala para guardar. */
  filled: boolean;
  /** Há uma sala com número, que a turma pode ver. */
  shareable: boolean;
  /** O aluno apagou uma anotação que tinha. */
  erased: boolean;
};

export function draftState(subjects: readonly SubjectDraft[]): DraftState {
  const state: DraftState = {
    invalid: false,
    filled: false,
    shareable: false,
    erased: false,
  };
  for (const { id, days } of subjects)
    for (const day of days) {
      const readings = day.fields.map(({ text }) => readRoom(text, id));
      const written = readings.filter(
        ({ kind }) => kind !== 'empty' && kind !== 'invalid',
      );
      state.invalid ||= readings.some(({ kind }) => kind === 'invalid');
      state.filled ||= written.length > 0;
      state.shareable ||= written.some(({ numbered }) => numbered);
      state.erased ||= day.rooms.note !== null && !written.length;
    }
  return state;
}

/** Uma aula respondida na folha; sem trechos, a anotação é apagada. */
export type DraftAnswer = {
  key: string;
  segments: RoomSegment[];
  /** O texto do Aluno Online na hora de anotar. */
  official: string;
};

/** As aulas a guardar: as que têm sala escrita e as que o aluno apagou. */
export const draftAnswers = (
  subjects: readonly SubjectDraft[],
): DraftAnswer[] =>
  subjects.flatMap(({ id, days }) =>
    days
      .map(day => ({
        key: classDayKey(day.rooms.day),
        segments: draftSegments(day, id),
        official: day.rooms.official,
        noted: day.rooms.note !== null,
      }))
      .filter(({ segments, noted }) => segments.length > 0 || noted)
      .map(({ key, segments, official }) => ({ key, segments, official })),
  );
