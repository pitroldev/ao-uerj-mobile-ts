import type {
  AttendedClassesSchedule,
  ClassRoomSegment,
} from '@root/modules/academics/domain/models';
import { subjectKey } from '@root/modules/academics/domain/rules/subjectId';
import { parseClassLocations } from '@root/modules/campus-map/domain/parseLocation';
import { portalText } from './roomReading';

/*
 * A sala de cada aula. O Aluno Online nem sempre a informa, e às vezes manda
 * duas sem dizer o dia. Aí o aluno anota, e quem é da mesma turma confirma.
 * As regras daqui dizem qual sala vale e o que ainda falta perguntar.
 */

export const ROOM_LIMITS = {
  /** O texto de uma sala, como no servidor. */
  room: 40,
  /** Salas de uma aula, somadas as que mudam no meio e as que variam. */
  perDay: 3,
} as const;

/** Colegas que precisam dizer outra sala para o app perguntar se ela mudou. */
const RIVAL_COLLEAGUES = 2;
/** Uma resposta conta na divisão da turma com 1/4 dos votos da mais dada. */
const SPLIT_SHARE = 4;

export type RoomSegment = ClassRoomSegment;

/** Uma aula da semana de uma turma: a mesma chave para a turma inteira. */
export type ClassDay = {
  /** O código do AO sem a unidade ("1388"). */
  subject: string;
  classNumber: number;
  /** 1 = segunda … 7 = domingo, como no portal. */
  day: number;
  /** O início da aula, em minutos desde 0h. */
  start: number;
};

/** Uma resposta da turma para a sala de uma aula. */
export type RoomOption = {
  segments: RoomSegment[];
  /** Quantos colegas disseram o mesmo, sem contar o próprio aluno. */
  others: number;
  /** É a resposta do próprio aluno. */
  mine: boolean;
};

/** As respostas da turma para uma aula, a mais dada primeiro. */
export type RoomDay = ClassDay & { options: RoomOption[] };

/** O que o aluno disse da sala de uma aula. */
export type RoomNote = {
  segments: RoomSegment[];
  /** Escreveu; confirmou a de um colega; ou trocou a dele pela da turma. */
  origin: 'wrote' | 'confirmed' | 'switched';
  /** Vai para a turma; senão, fica só neste celular. */
  shared: boolean;
  /** O que o Aluno Online dizia: outra sala lá vira aviso. */
  over: string;
  /** A resposta da turma que o aluno já recusou (`segmentsKey`). */
  kept: string | null;
};

/** O que o aparelho sabe das salas da conta. */
export type RoomsMemory = {
  /** As do aluno, por aula (`classDayKey`). */
  notes: Readonly<Record<string, RoomNote>>;
  /** As da turma, só das aulas do aluno. */
  days: readonly RoomDay[];
  /** As aulas cuja resposta ainda não chegou ao servidor. */
  outbox: readonly string[];
};

export const NO_ROOMS: RoomsMemory = { notes: {}, days: [], outbox: [] };

/** A sala de uma aula: qual vale, de quem ela é e o que falta perguntar. */
export type ClassRooms = {
  day: ClassDay;
  /**
   * De quem é a sala que vale: do Aluno Online (`official`), do aluno, da
   * turma ou de ninguém.
   */
  from: 'official' | 'mine' | 'class' | 'nobody';
  /** As salas que valem, quando são do aluno ou da turma. */
  segments: RoomSegment[];
  /** A anotação do aluno, mesmo quando a do Aluno Online passou na frente. */
  note: RoomNote | null;
  /** Quantos colegas dizem a sala que vale. */
  others: number;
  /** As respostas entre as quais a turma se dividiu, a mais dada primeiro. */
  split: RoomOption[];
  /** O texto do Aluno Online, como veio. */
  official: string;
  /** As salas que ele informou, sem dizer de que dia é cada uma. */
  officialRooms: string[];
  news: RoomNews | null;
};

/** Uma novidade sobre a sala que o aluno precisa ver. */
type RoomNews =
  /** O Aluno Online informou outra sala, e ela passou a valer. */
  | { kind: 'official' }
  /** O Aluno Online mandou mais de uma sala sem dizer o dia. */
  | { kind: 'undated' }
  /** A turma diz outra sala. */
  | { kind: 'class'; option: RoomOption };

export const classDayKey = ({ subject, classNumber, day, start }: ClassDay) =>
  `${subject}:${classNumber}:${day}:${start}`;

/** O contrário de `classDayKey`; `null` se o texto não é uma chave. */
export function parseClassDay(key: string): ClassDay | null {
  const match = /^(.+):(\d+):([1-7]):(\d+)$/.exec(key);
  return match
    ? {
        subject: match[1],
        classNumber: Number(match[2]),
        day: Number(match[3]),
        start: Number(match[4]),
      }
    : null;
}

/** A aula da semana de um item da grade; `null` sem horário, turma ou aula. */
export function classDayOf(item: AttendedClassesSchedule): ClassDay | null {
  const { start_time_in_minutes: start, end_time_in_minutes: end } = item;
  const group = String(item.class?.class ?? '').trim();
  if (
    item.class?.status === 'CANCELED' ||
    !/^\d{1,4}$/.test(group) ||
    item.dayNumber < 1 ||
    item.dayNumber > 7 ||
    !(start >= 0 && end > start)
  )
    return null;
  return {
    subject: subjectKey(item.class.id),
    classNumber: Number(group),
    day: item.dayNumber,
    start,
  };
}

/**
 * A sala sem o que não muda o lugar: caixa, acento, pontuação, "sala" e o
 * zero à esquerda. "Sala 5098-f" e "5098 F" são a mesma. É a regra do servidor
 * (`server/src/modules/rooms/domain.ts`), que junta as respostas iguais.
 */
export const roomKey = (room: string) =>
  room
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/^\s*SALA\b/, '')
    .replace(/[^A-Z0-9]+/g, '')
    .replace(/(^|\D)0+(?=\d)/g, '$1');

/** O que duas respostas iguais têm em comum, escritas de jeitos diferentes. */
export const segmentsKey = (segments: readonly RoomSegment[]) =>
  segments
    .map(({ from, rooms }) => `${from}=${rooms.map(roomKey).sort().join('+')}`)
    .join('|');

/** O que vai para a turma: só as salas com número. */
export const sharedSegments = (
  segments: readonly RoomSegment[],
): RoomSegment[] =>
  segments
    .map(({ from, rooms }) => ({
      from,
      rooms: rooms.filter(room => /\d/.test(room)),
    }))
    .filter(({ rooms }) => rooms.length > 0);

/** As salas do Aluno Online: nenhuma, uma, ou várias sem dizer o dia. */
function officialRoomsOf(item: AttendedClassesSchedule): string[] {
  const labels = parseClassLocations(item.class?.uerjLocation, item.class?.id)
    .filter(({ result }) => result.kind !== 'empty')
    .map(({ label }) => label);
  return labels.filter(
    (label, index) =>
      labels.findIndex(other => roomKey(other) === roomKey(label)) === index,
  );
}

/**
 * A resposta que o servidor já tem deste aluno, quando o aparelho não a tem
 * mais (reinstalou, trocou de celular).
 */
function answeredBefore(options: readonly RoomOption[]): RoomNote | null {
  const mine = options.find(option => option.mine);
  return mine
    ? {
        segments: mine.segments,
        origin: mine.others > 0 ? 'confirmed' : 'wrote',
        shared: true,
        over: '',
        kept: null,
      }
    : null;
}

/** As respostas de peso parecido com o da mais dada; uma só não é divisão. */
function splitOf(options: readonly RoomOption[]): RoomOption[] {
  const close = options.filter(
    option => option.others * SPLIT_SHARE >= options[0].others,
  );
  return close.length > 1 ? close : [];
}

/**
 * Qual sala vale numa aula. Uma só do Aluno Online ganha de todas; sem ela
 * (ou com várias sem o dia), a do aluno ganha da turma, e a da turma, do
 * vazio. `null` numa aula que ninguém pode anotar (sem horário ou turma).
 */
export function roomsOf(
  item: AttendedClassesSchedule,
  { notes, days, outbox }: RoomsMemory,
): ClassRooms | null {
  const day = classDayOf(item);
  if (!day) return null;
  const key = classDayKey(day);
  const options = days.find(entry => classDayKey(entry) === key)?.options ?? [];
  const theirs = options.filter(option => option.others > 0);
  const note =
    notes[key] ?? (outbox.includes(key) ? null : answeredBefore(options));
  const official = item.class.uerjLocation?.trim() ?? '';
  const officialRooms = officialRoomsOf(item);
  const base: ClassRooms = {
    day,
    from: 'nobody',
    segments: [],
    note: null,
    others: 0,
    split: [],
    official,
    officialRooms,
    news: null,
  };

  if (officialRooms.length === 1) {
    const same =
      note?.segments.length === 1 &&
      note.segments[0].from === day.start &&
      note.segments[0].rooms.length === 1 &&
      roomKey(note.segments[0].rooms[0]) === roomKey(officialRooms[0]);
    if (!note || same) return { ...base, from: 'official' };
    if (note.over !== official)
      return { ...base, from: 'official', note, news: { kind: 'official' } };
  }
  if (note) {
    const mine = segmentsKey(note.segments);
    const others =
      theirs.find(option => segmentsKey(option.segments) === mine)?.others ?? 0;
    const rival = theirs.find(option => segmentsKey(option.segments) !== mine);
    const moved =
      rival &&
      officialRooms.length !== 1 &&
      rival.others >= RIVAL_COLLEAGUES &&
      rival.others > others &&
      segmentsKey(rival.segments) !== note.kept;
    return {
      ...base,
      from: 'mine',
      segments: note.segments,
      note,
      others,
      news: moved ? { kind: 'class', option: rival } : null,
    };
  }
  if (theirs.length)
    return {
      ...base,
      from: 'class',
      segments: theirs[0].segments,
      others: theirs[0].others,
      split: splitOf(theirs),
    };
  return officialRooms.length
    ? { ...base, from: 'official', news: { kind: 'undated' } }
    : base;
}

/** Os trechos desde o início da aula: sem a sala do começo, um vazio antes. */
export const wholeClass = (
  start: number,
  segments: readonly RoomSegment[],
): RoomSegment[] =>
  segments.length && segments[0].from > start
    ? [{ from: start, rooms: [] }, ...segments]
    : [...segments];

/**
 * A grade com as salas anotadas: o que as telas, os lembretes, o widget e o
 * calendário mostram. Cada aula ganha as salas em ordem (`rooms`) e o texto
 * no formato do portal, para quem só lê uma linha. A grade do portal continua
 * como veio no cache; sem nada anotado, volta ela mesma.
 */
export function withRooms(
  schedule: AttendedClassesSchedule[],
  memory: RoomsMemory,
): AttendedClassesSchedule[] {
  let changed = false;
  const next = schedule.map(item => {
    const found = roomsOf(item, memory);
    if (found?.from !== 'mine' && found?.from !== 'class') return item;
    changed = true;
    const rooms = wholeClass(found.day.start, found.segments);
    const texts = rooms.flatMap(segment =>
      segment.rooms.map(room => portalText(room, item.class.id)),
    );
    return {
      ...item,
      class: {
        ...item.class,
        uerjLocation: [...new Set(texts)].join(' / '),
      },
      rooms,
    };
  });
  return changed ? next : schedule;
}

/**
 * Vale perguntar pelas salas da turma: alguma aula está sem sala certa no
 * Aluno Online, ou o aluno já anotou alguma.
 */
export const needsClassRooms = (
  schedule: readonly AttendedClassesSchedule[],
  memory: RoomsMemory,
): boolean =>
  schedule.some(item => {
    const day = classDayOf(item);
    return (
      day !== null &&
      (officialRoomsOf(item).length !== 1 ||
        memory.notes[classDayKey(day)] !== undefined)
    );
  });
