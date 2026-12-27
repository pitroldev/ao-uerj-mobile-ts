import { createHash } from 'node:crypto';

import { hasContact } from '../../shared/contact.ts';
import { InvalidInputError } from '../../shared/errors.ts';

/*
 * As salas que a turma anota. O Aluno Online nem sempre informa a sala, e
 * quem a viu no mural conta para os colegas. A turma vê a sala e quantos
 * disseram o mesmo, nunca quem: isso é só da moderação. No fim do período,
 * tudo se apaga.
 */

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const DAY_MINUTES = 24 * 60;

export const ROOM_LIMITS = {
  /** O texto de uma sala, como no app. */
  room: 40,
  /** Salas de uma aula, somadas as que mudam no meio e as que variam. */
  perDay: 3,
  /** Aulas da semana que um aluno responde no período. */
  perStudent: 60,
  /** Aulas de um pedido: a folha do app salva várias de uma vez. */
  perRequest: 60,
  classNumber: 9999,
  /** Respostas diferentes de uma aula que o app recebe, as mais dadas. */
  options: 3,
  /** Respostas que a moderação vê, as mais novas. */
  review: 300,
} as const;

/** Sem a data do fim do período, a resposta vale seis meses. */
export const ROOM_DEFAULT_TTL_MS = 180 * DAY;
/** Nenhum período vai mais longe que isto, nem com greve. */
export const ROOM_MAX_TTL_MS = 215 * DAY;
/** A lista do período muda pouco e todos a leem: guardada por meio minuto. */
export const ROOM_LIST_CACHE_MS = 30 * 1000;

/** O período, como o portal escreve: "2026.2". */
export const TERM = /^20\d{2}\.[12]$/;

/** Um trecho da aula: a partir de `from`, nestas salas. */
export type RoomSegment = {
  /** Minutos desde 0h. */
  from: number;
  /** Uma sala; duas ou três quando varia sem hora certa. */
  rooms: string[];
};

/** Uma aula da semana de uma turma: a mesma chave para a turma inteira. */
export type ClassDay = {
  /** O código do AO sem a unidade ("1388"). */
  subject: string;
  classNumber: number;
  /** 1 = segunda … 7 = domingo. */
  day: number;
  /** O início da aula, em minutos desde 0h. */
  start: number;
};

/** O que um aluno respondeu de uma aula: a sala que escreveu ou confirmou. */
export type RoomAnswer = ClassDay & {
  term: string;
  student: string;
  segments: RoomSegment[];
  answeredAt: Date;
  /** O índice TTL apaga aqui. */
  expiresAt: Date;
};

/** Uma resposta da turma, como o aluno a vê. */
export type RoomOption = {
  segments: RoomSegment[];
  /** Quantos colegas disseram o mesmo, sem contar o próprio aluno. */
  others: number;
  /** É a resposta do próprio aluno. */
  mine: boolean;
};

/** As respostas de uma aula, a mais dada primeiro. */
export type RoomDay = ClassDay & { options: RoomOption[] };

export const classDayKey = ({ subject, classNumber, day, start }: ClassDay) =>
  `${subject}:${classNumber}:${day}:${start}`;

/** Um aluno responde uma vez por aula da semana: a nova troca a anterior. */
export const answerId = (
  answer: ClassDay & Pick<RoomAnswer, 'term' | 'student'>,
) => `${answer.term}:${classDayKey(answer)}:${answer.student}`;

/**
 * A sala sem o que não muda o lugar: caixa, acento, pontuação, "sala" e o
 * zero à esquerda. "Sala 5098-f" e "5098 F" são a mesma.
 */
const roomKey = (room: string) =>
  room
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/^\s*SALA\b/, '')
    .replace(/[^A-Z0-9]+/g, '')
    .replace(/(^|\D)0+(?=\d)/g, '$1');

/** O que duas respostas iguais têm em comum, escritas de jeitos diferentes. */
export const segmentsKey = (segments: readonly RoomSegment[]) =>
  segments
    .map(({ from, rooms }) => `${from}=${rooms.map(roomKey).sort().join('+')}`)
    .join('|');

/** Letras, números e a pontuação de uma sala: "Lab. 3-A (2º andar)". */
const ROOM_TEXT = /^[\p{L}\p{N}\p{M} .,/()ºª'’&+-]+$/u;

/** A sala que a turma pode ver: um texto curto, com número e sem contato. */
export function checkRoom(text: string): string {
  const room = text.replace(/\s+/g, ' ').trim();
  if (!room || room.length > ROOM_LIMITS.room)
    throw new InvalidInputError(
      `a room must have from 1 to ${ROOM_LIMITS.room} characters`,
    );
  if (!/\d/.test(room))
    throw new InvalidInputError('a room must have a number');
  if (!ROOM_TEXT.test(room) || hasContact(room))
    throw new InvalidInputError(
      'a room can only have letters, numbers and simple punctuation',
    );
  return room;
}

/**
 * As salas de uma aula conferidas: em ordem, a partir do início dela, sem
 * repetir uma sala no mesmo trecho e até três no total. Vazia, a resposta é
 * retirada.
 */
export function checkSegments(
  start: number,
  segments: readonly RoomSegment[],
): RoomSegment[] {
  let last = start - 1;
  let total = 0;
  return segments.map(({ from, rooms }) => {
    if (from <= last || from >= DAY_MINUTES)
      throw new InvalidInputError(
        'the segments must be in order, from the start of the class',
      );
    last = from;
    const seen = new Set<string>();
    const checked = rooms.map(checkRoom).filter(room => {
      const key = roomKey(room);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    total += checked.length;
    if (!checked.length || total > ROOM_LIMITS.perDay)
      throw new InvalidInputError(
        `a class must have from 1 to ${ROOM_LIMITS.perDay} rooms`,
      );
    return { from, rooms: checked };
  });
}

/**
 * O nome curto de uma resposta da turma (a aula e a sala), para o link da
 * moderação: o mesmo enquanto alguém disser aquilo.
 */
export const reviewId = (answer: RoomAnswer) =>
  createHash('sha256')
    .update(
      `${answer.term}:${classDayKey(answer)}:${segmentsKey(answer.segments)}`,
    )
    .digest('base64url')
    .slice(0, 16);

/** O período de agora, o anterior ou o seguinte: os outros ninguém cursa. */
export function isCurrentTerm(term: string, now: Date): boolean {
  if (!TERM.test(term)) return false;
  const year = Number(term.slice(0, 4));
  return Math.abs(year - now.getUTCFullYear()) <= 1;
}

/**
 * Até quando a resposta fica guardada: o último dia de aula do período, que o
 * app conhece ("AAAA-MM-DD", no horário de Brasília).
 */
export function expiryOf(until: string | null, now: Date): Date {
  const end = until ? Date.parse(`${until}T23:59:59-03:00`) : NaN;
  const wanted = Number.isNaN(end) ? now.getTime() + ROOM_DEFAULT_TTL_MS : end;
  return new Date(
    Math.min(
      Math.max(wanted, now.getTime() + DAY),
      now.getTime() + ROOM_MAX_TTL_MS,
    ),
  );
}

type Tally = { segments: RoomSegment[]; students: Set<string>; latest: Date };

/** As respostas iguais de uma aula, juntas; a mais dada e mais nova primeiro. */
export function tallyOf(answers: readonly RoomAnswer[]): Tally[] {
  const tallies = new Map<string, Tally>();
  for (const answer of [...answers].sort(
    (a, b) => a.answeredAt.getTime() - b.answeredAt.getTime(),
  )) {
    const key = segmentsKey(answer.segments);
    const tally = tallies.get(key);
    if (tally) {
      tally.students.add(answer.student);
      tally.latest = answer.answeredAt;
    } else
      // o jeito de escrever é o de quem anotou primeiro
      tallies.set(key, {
        segments: answer.segments,
        students: new Set([answer.student]),
        latest: answer.answeredAt,
      });
  }
  return [...tallies.values()].sort(
    (a, b) =>
      b.students.size - a.students.size ||
      b.latest.getTime() - a.latest.getTime(),
  );
}

/** As respostas juntas por `keyOf`, na ordem em que cada chave apareceu. */
export function groupAnswers(
  answers: readonly RoomAnswer[],
  keyOf: (answer: RoomAnswer) => string,
): RoomAnswer[][] {
  const groups = new Map<string, RoomAnswer[]>();
  for (const answer of answers) {
    const key = keyOf(answer);
    const group = groups.get(key);
    if (group) group.push(answer);
    else groups.set(key, [answer]);
  }
  return [...groups.values()];
}

/** Uma aula com as respostas dela já juntas: a mesma para a turma inteira. */
export type TalliedDay = ClassDay & { tallies: Tally[] };

export const talliedDays = (answers: readonly RoomAnswer[]): TalliedDay[] =>
  groupAnswers(answers, classDayKey).map(group => {
    const { subject, classNumber, day, start } = group[0];
    return { subject, classNumber, day, start, tallies: tallyOf(group) };
  });

/**
 * A lista como um aluno a vê: as respostas mais dadas de cada aula e a dele,
 * com quantos colegas disseram o mesmo.
 */
export const roomDaysFor = (
  days: readonly TalliedDay[],
  student: string,
): RoomDay[] =>
  days.map(({ tallies, ...day }) => ({
    ...day,
    options: tallies
      .map(({ segments, students }, index) => {
        const mine = students.has(student);
        return {
          index,
          option: { segments, others: students.size - (mine ? 1 : 0), mine },
        };
      })
      .filter(({ index, option }) => index < ROOM_LIMITS.options || option.mine)
      .map(({ option }) => option),
  }));
