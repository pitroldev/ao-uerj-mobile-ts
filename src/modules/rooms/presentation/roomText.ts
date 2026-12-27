import {
  bareRoom,
  joinPt,
  minutesLabel,
  plural,
  roomNames,
  WEEKDAY_NAMES,
  WEEKDAY_SHORT,
} from '@features/AttendedClassesSchedule/scheduleFormat';
import { campusOfSubject } from '@root/modules/campus/domain/campus';
import type { RoomDelivery } from '../application/Rooms';
import type { DayDraft } from '../domain/roomDraft';
import type { RoomReading } from '../domain/roomReading';
import type {
  ClassDay,
  ClassRooms,
  RoomOption,
  RoomSegment,
} from '../domain/rooms';

/** O que a folha das salas veio fazer, conforme o botão que a abriu. */
export type RoomTask =
  /** "Anotar sala": esta disciplina primeiro, e depois as outras sem sala. */
  | 'note'
  /** "Trocar sala": só esta disciplina. */
  | 'change'
  /** "Corrigir": começa pela sala que o colega anotou. */
  | 'correct'
  /** O Aluno Online mandou mais de uma sala sem dizer o dia. */
  | 'days';

export const SHEET_TITLE: Record<RoomTask, string> = {
  note: 'Anotar salas',
  change: 'Trocar sala',
  correct: 'Corrigir a sala',
  days: 'Sala de cada dia',
};

const SAVED: Record<RoomTask, string> = {
  note: 'Sala anotada',
  change: 'Sala trocada',
  correct: 'Corrigido',
  days: 'Pronto',
};

export const NOT_SAVED = [
  'Não foi possível guardar a sala.',
  'Tente de novo.',
] as const;

type Saved = {
  task: RoomTask;
  delivery: RoomDelivery;
  /** O aluno escolheu "Salvar para a turma". */
  shared: boolean;
  /** Só apagou o que tinha anotado. */
  erased: boolean;
  /** Anotou mais de uma disciplina. */
  many: boolean;
};

/** O aviso de depois de salvar: a sala e quem a vê. */
export function savedText({ task, delivery, shared, erased, many }: Saved): {
  title: string;
  detail?: string;
} {
  if (erased)
    return delivery === 'waiting'
      ? {
          title: 'Sala apagada.',
          detail: 'Ela sai da turma quando a conexão voltar.',
        }
      : { title: 'Sala apagada.' };
  const done = task === 'note' && many ? 'Salas anotadas' : SAVED[task];
  if (delivery === 'sent') return { title: `${done}. A turma já vê.` };
  if (delivery === 'private') return { title: `${done}, só para você.` };
  return shared
    ? {
        title: `${done}.`,
        detail: 'A turma vê quando a conexão voltar.',
      }
    : {
        title: `${done}, só para você.`,
        detail: 'A anterior sai da turma quando a conexão voltar.',
      };
}

const SAME_AS = [
  'ao domingo',
  'à segunda',
  'à terça',
  'à quarta',
  'à quinta',
  'à sexta',
  'ao sábado',
];
const ORDINAL = ['', 'segunda', 'terceira'];

/** Onde achar a sala, com um exemplo de sala daquele campus. */
function copyHint(subjectId: string): string {
  switch (campusOfSubject(subjectId)) {
    case 'maracana':
      return 'Copie do mural. Ex.: 5098 F';
    case 'sao-goncalo':
      return 'Copie do mural. Ex.: 502 B';
    default:
      return 'Copie do mural.';
  }
}

/** Quantas salas variam juntas até esta: "Aparecem as duas." */
function varying({ fields }: DayDraft, index: number): number {
  let first = index;
  while (first > 0 && fields[first].from === 'or') first -= 1;
  return index - first + 1;
}

/**
 * O que a folha diz embaixo de um campo: de que dia veio a cópia, onde fica a
 * sala, o que falta nela ou de onde copiar. `good`: o app achou a sala. O que
 * está errado aparece no próprio campo, como nos outros formulários.
 */
export function roomHint(
  reading: RoomReading,
  days: readonly DayDraft[],
  { day, field }: { day: number; field: number },
  {
    subjectId,
    example,
    canShare,
  }: {
    subjectId: string;
    /** Campo vazio: dizer de onde copiar a sala. */
    example: boolean;
    canShare: boolean;
  },
): { text: string; good: boolean } | null {
  const plain = (text: string) => ({ text, good: false });
  const { from, copyOf } = days[day].fields[field];
  if (reading.kind === 'empty')
    return example ? plain(copyHint(subjectId)) : null;
  if (copyOf !== null)
    return plain(`Igual ${SAME_AS[days[copyOf].rooms.day.day % 7]}`);
  if (reading.kind === 'invalid') return null;
  if (reading.kind === 'block')
    return plain(`${reading.spot}. Qual é o bloco?`);
  if (reading.kind === 'known') {
    if (from === 'or')
      return plain(
        `Aparecem as ${varying(days[day], field) > 2 ? 'três' : 'duas'}.`,
      );
    return {
      text: reading.spot || reading.place || 'Achei no mapa',
      good: true,
    };
  }
  if (reading.numbered) return plain('Fica como você escreveu.');
  return canShare ? plain('Sem número, fica só para você.') : null;
}

/** "Sala de terça, 14:20", "Sala de terça, 14:20, segunda sala". */
export const fieldLabel = ({ day, start }: ClassDay, field: number): string =>
  [
    `Sala de ${WEEKDAY_NAMES[day % 7].toLowerCase()}`,
    minutesLabel(start),
    ORDINAL[field] && `${ORDINAL[field]} sala`,
  ]
    .filter(Boolean)
    .join(', ');

/** O "Outra sala" lido em voz alta: "Outra sala: terça, 14:20". */
export const anotherLabel = ({ day, start }: ClassDay): string =>
  `Outra sala: ${WEEKDAY_NAMES[day % 7].toLowerCase()}, ${minutesLabel(start)}`;

/** "Ter e qui, 14:20"; com horários diferentes, "Ter 14:20 e qui 16:10". */
export function classTimes(days: readonly ClassDay[]): string {
  const same = days.every(({ start }) => start === days[0].start);
  const names = joinPt(
    days.map(({ day, start }, index) => {
      const name = WEEKDAY_SHORT[day % 7];
      return `${index ? name.toLowerCase() : name}${
        same ? '' : ` ${minutesLabel(start)}`
      }`;
    }),
  );
  return same ? `${names}, ${minutesLabel(days[0].start)}` : names;
}

const names = ({ rooms }: RoomSegment, subjectId: string) =>
  bareRoom(roomNames(rooms, subjectId));

/** "5098 F, depois LEE 09". */
export const orderText = (
  segments: readonly RoomSegment[],
  subjectId: string,
): string =>
  segments.map(segment => names(segment, subjectId)).join(', depois ');

/** "5098 F e LEE 09", para contar o que estava anotado. */
export const listText = (
  segments: readonly RoomSegment[],
  subjectId: string,
): string => joinPt(segments.map(segment => names(segment, subjectId)));

/** Uma resposta da turma dividida: "5098 F, depois LEE 09" ou "Só 5098 F". */
export function optionText(
  { segments }: RoomOption,
  options: readonly RoomOption[],
  subjectId: string,
): string {
  const shorter =
    segments.length === 1 && options.some(other => other.segments.length > 1);
  return `${shorter ? 'Só ' : ''}${orderText(segments, subjectId)}`;
}

/** "1 colega", "4 colegas". */
export const colleaguesText = (count: number): string =>
  plural(count, 'colega', 'colegas');

/** As salas de uma disciplina na linha fechada: "5098 F · LEE 09", "3 salas". */
export function roomsTag(
  days: readonly (readonly RoomSegment[])[],
  subjectId: string,
): string {
  const rooms = new Set(
    days.flatMap(segments => segments.map(item => names(item, subjectId))),
  );
  return rooms.size > 2 ? `${rooms.size} salas` : [...rooms].join(' · ');
}

/**
 * O botão da sala de uma ou mais aulas: anotar o que falta ou trocar o que já
 * tem. `null` quando o Aluno Online diz a sala de todas.
 */
export function roomButton(
  days: readonly ClassRooms[],
): { label: string; task: RoomTask } | null {
  if (days.some(({ news }) => news?.kind === 'undated'))
    return { label: 'Anotar sala', task: 'days' };
  if (days.some(({ from }) => from === 'nobody'))
    return { label: 'Anotar sala', task: 'note' };
  return days.some(({ from }) => from === 'mine' || from === 'class')
    ? { label: 'Trocar sala', task: 'change' }
    : null;
}
