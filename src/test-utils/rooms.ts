import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { toIsoDate } from '@root/modules/attendance/domain/attendance';
import type { RoomsServerPort } from '@root/modules/rooms/application/ports';
import { Rooms } from '@root/modules/rooms/application/Rooms';
import type {
  RoomDay,
  RoomNote,
  RoomOption,
  RoomSegment,
  RoomsMemory,
} from '@root/modules/rooms/domain/rooms';
import { TIME_VALUES } from '@root/utils/constants/time';

/** Início dos tempos usados nos testes, em minutos desde 0h. */
export const T3 = 860;
export const T5 = 970;
const T4_END = 960;
const T6_END = 1070;

const clock = (minutes: number) =>
  `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;

const WEEKDAYS = ['', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

/** Uma aula da grade, como o app a lê do Aluno Online. */
export function lesson({
  id = 'IME04-01388',
  name = 'Eletrônica I',
  group = '1',
  day = 2,
  start = T3,
  end = T4_END,
  location = '',
  status = 'ACTIVE',
}: {
  id?: string;
  name?: string;
  group?: string;
  day?: number;
  start?: number;
  end?: number;
  location?: string;
  status?: string;
} = {}): AttendedClassesSchedule {
  return {
    class: {
      id,
      name,
      class: group,
      avaLocation: '',
      uerjLocation: location,
      status,
    },
    dayAlias: WEEKDAYS[day],
    dayNumber: day,
    subject_id: id,
    periodAlias:
      TIME_VALUES.find(slot => slot.start_time_in_minutes === start)
        ?.periodAlias ?? '',
    startTimeAlias: clock(start),
    endTimeAlias: clock(end),
    start_time_in_minutes: start,
    end_time_in_minutes: end,
  };
}

/** A disciplina do exemplo: terça, T3–T4, e quinta, T3–T6, sem sala. */
export const TUESDAY = lesson();
export const THURSDAY = lesson({ day: 4, end: T6_END });

export const room = (text: string, from = T3): RoomSegment => ({
  from,
  rooms: [text],
});

export const note = (fields: Partial<RoomNote> = {}): RoomNote => ({
  segments: [room('5098 F')],
  origin: 'wrote',
  shared: true,
  over: '',
  kept: null,
  ...fields,
});

export const option = (
  segments: RoomSegment[],
  others: number,
  mine = false,
): RoomOption => ({ segments, others, mine });

/** As respostas da turma para a quinta (ou outro dia) da disciplina. */
export const answers = (options: RoomOption[], day = 4): RoomDay => ({
  subject: '1388',
  classNumber: 1,
  day,
  start: T3,
  options,
});

export const memory = (fields: Partial<RoomsMemory> = {}): RoomsMemory => ({
  notes: {},
  days: [],
  outbox: [],
  ...fields,
});

/**
 * O serviço das salas numa conta, com o que ele guarda na memória do teste.
 * Sem `server`, a anotação fica só no celular.
 */
export function roomsFixture({
  scope = 'account-1',
  period = '2026.2',
  server = null,
}: {
  scope?: string;
  period?: string;
  server?: RoomsServerPort | null;
} = {}) {
  const saved = new Map<string, unknown>();
  return new Rooms({
    server,
    store: {
      read: async <T>(owner: string, key: string) =>
        (saved.get(`${owner}/${key}`) as T | undefined) ?? null,
      write: async (owner, key, value) => {
        saved.set(`${owner}/${key}`, value);
      },
    },
    account: () => ({ scope, period }),
    term: () => (server ? { period, until: null } : null),
    now: () => Date.now(),
    today: () => toIsoDate(new Date(Date.now())),
  });
}

/** As chaves da terça e da quinta. */
export const TUESDAY_KEY = '1388:1:2:860';
export const THURSDAY_KEY = '1388:1:4:860';
