import {
  classDayKey,
  NO_ROOMS,
  parseClassDay,
  type RoomDay,
  type RoomNote,
  type RoomOption,
  type RoomSegment,
  type RoomsMemory,
} from '../domain/rooms';

/** A preferência da conta (o logout apaga). */
export const ROOMS_KEY = 'rooms';

/** O que o aparelho guarda das salas, por conta. */
export type RoomsState = RoomsMemory & {
  /** O período da conta, como o portal o escreve ("2026.2"). */
  period: string;
  /** O último dia de aula: depois dele, as salas não valem mais. */
  until: string | null;
  /** Quando o app leu as salas da turma pela última vez. */
  readAt: number;
};

const emptyRooms = (period: string): RoomsState => ({
  ...NO_ROOMS,
  period,
  until: null,
  readAt: 0,
});

type Raw = Record<string, unknown>;

const object = (value: unknown): Raw | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Raw)
    : null;
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const text = (value: unknown): value is string => typeof value === 'string';

function segmentsOf(value: unknown): RoomSegment[] {
  return list(value).flatMap(entry => {
    const segment = object(entry);
    const rooms = list(segment?.rooms).filter(text);
    return typeof segment?.from === 'number' && rooms.length
      ? [{ from: segment.from, rooms }]
      : [];
  });
}

function noteOf(value: unknown): RoomNote | null {
  const note = object(value);
  const segments = segmentsOf(note?.segments);
  if (!note || !segments.length) return null;
  return {
    segments,
    origin:
      note.origin === 'confirmed' || note.origin === 'switched'
        ? note.origin
        : 'wrote',
    shared: note.shared === true,
    over: text(note.over) ? note.over : '',
    kept: text(note.kept) ? note.kept : null,
  };
}

function dayOf(value: unknown): RoomDay | null {
  const day = object(value);
  if (!day) return null;
  const { subject, classNumber, day: weekday, start } = day;
  const known = parseClassDay(
    `${String(subject)}:${String(classNumber)}:${String(weekday)}:${String(start)}`,
  );
  const options = list(day.options).flatMap((entry): RoomOption[] => {
    const option = object(entry);
    const segments = segmentsOf(option?.segments);
    return segments.length && typeof option?.others === 'number'
      ? [{ segments, others: option.others, mine: option.mine === true }]
      : [];
  });
  return known && options.length ? { ...known, options } : null;
}

/**
 * O que estava guardado, conferido. Outro período, ou o fim das aulas deste,
 * apaga tudo: as salas são do semestre.
 */
export function readRooms(
  raw: unknown,
  period: string,
  today: string,
): RoomsState {
  const saved = object(raw);
  const until = text(saved?.until) ? saved.until : null;
  if (!saved || saved.period !== period || (until && until < today))
    return emptyRooms(period);
  const notes = Object.entries(object(saved.notes) ?? {}).flatMap(
    ([key, value]) => {
      const note = noteOf(value);
      return note && parseClassDay(key) ? [[key, note] as const] : [];
    },
  );
  return {
    period,
    until,
    notes: Object.fromEntries(notes),
    days: list(saved.days).flatMap(value => dayOf(value) ?? []),
    outbox: list(saved.outbox).filter(
      (key): key is string => text(key) && parseClassDay(key) !== null,
    ),
    readAt: typeof saved.readAt === 'number' ? saved.readAt : 0,
  };
}

/** As respostas da turma só das aulas do aluno: o resto não fica no celular. */
export const ownDays = (
  days: readonly RoomDay[],
  classes: ReadonlySet<string>,
): RoomDay[] => days.filter(day => classes.has(classDayKey(day)));
