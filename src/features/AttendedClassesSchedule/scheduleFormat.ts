/**
 * Formatação da grade em curso para a apresentação do Início (próxima aula e
 * semana) e da tela da disciplina. Só apresentação: não altera os dados.
 */
import { TIME_VALUES } from '@utils/constants/time';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import {
  buildingLabel,
  floorLabel,
  parseClassLocations,
} from '@root/modules/campus-map/domain/parseLocation';
import { portalText, readRoom } from '@root/modules/rooms/domain/roomReading';

export const WEEKDAY_NAMES = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
] as const;

export const WEEKDAY_SHORT = [
  'Dom',
  'Seg',
  'Ter',
  'Qua',
  'Qui',
  'Sex',
  'Sáb',
] as const;

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

/** Segunda a sábado, como no portal (JS: domingo = 0). */
export const CLASS_DAYS = [1, 2, 3, 4, 5, 6] as const;

/** Dia da semana do JS (0–6) de um item da grade (o portal usa 1–6). */
export function weekdayOf(item: AttendedClassesSchedule): number {
  return item.dayNumber % 7;
}

/** "13 de outubro". */
export function dayLabel(date: Date): string {
  return `${date.getDate()} de ${MONTHS[date.getMonth()]}`;
}

/** "Terça, 13 de outubro". */
export function dateLabel(date: Date): string {
  return `${WEEKDAY_NAMES[date.getDay()]}, ${dayLabel(date)}`;
}

/** "Outubro", o título de um mês. */
export function monthLabel(date: Date): string {
  const name = MONTHS[date.getMonth()];
  return name[0].toUpperCase() + name.slice(1);
}

/** Minutos desde 00:00. */
export function minutesOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

/** "11:58", "9:05" (mesmo formato dos tempos da UERJ). */
export function clockLabel(date: Date): string {
  return `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** "16:10", a partir dos minutos desde 00:00. */
export function minutesLabel(minutes: number): string {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}

/** "T1–T2" ou "T1" quando começa e termina no mesmo tempo. */
export function slotRange(item: AttendedClassesSchedule): string {
  const start = item.periodAlias;
  const end =
    TIME_VALUES.find(t => t.end_time_in_minutes === item.end_time_in_minutes)
      ?.periodAlias ?? start;
  return !end || start === end ? start : `${start}–${end}`;
}

/** Os tempos de um trecho da aula ("T5–T6"); vazio fora da tabela. */
export function slotsBetween(from: number, until: number): string {
  const slots = TIME_VALUES.filter(
    slot =>
      slot.start_time_in_minutes >= from && slot.end_time_in_minutes <= until,
  );
  const first = slots[0]?.periodAlias ?? '';
  const last = slots[slots.length - 1]?.periodAlias ?? '';
  return first === last ? first : `${first}–${last}`;
}

/** "12:20–14:10". */
export function timeRange(item: AttendedClassesSchedule): string {
  return `${item.startTimeAlias}–${item.endTimeAlias}`;
}

const NOT_INFORMED = /^n[aã]o\s+informad[oa]\.?$/i;
const ROOM_NOT_INFORMED = 'Sala não informada';

/** Local da UERJ como veio do portal, ou "Sala não informada". */
export function locationLabel(location?: string | null): string {
  const loc = location?.trim();
  if (!loc || NOT_INFORMED.test(loc)) return ROOM_NOT_INFORMED;
  return loc;
}

/**
 * Separa a sala (último trecho) do restante do local:
 * "Pav. João Lyra Filho · 6º andar · Sala 6019 B" →
 * { room: "Sala 6019 B", place: "Pav. João Lyra Filho · 6º andar" }.
 * O código da disciplina diz o campus quando o portal só escreve a sala
 * ("Sala 12" → { room: "Sala 12", place: "FFP · São Gonçalo" }).
 */
export function splitLocation(
  location?: string | null,
  subjectId?: string | null,
): {
  room: string;
  place: string;
} {
  const loc = locationLabel(location);
  if (loc === ROOM_NOT_INFORMED) return { room: loc, place: '' };
  const portal = portalLocation(loc, subjectId);
  if (portal) return portal;
  const parts = loc
    .split(/\s+[·•|–—-]\s+/)
    .map(p => p.trim())
    .filter(Boolean);
  if (parts.length < 2) return { room: loc, place: '' };
  return {
    room: parts[parts.length - 1],
    place: parts.slice(0, -1).join(' · '),
  };
}

/**
 * O local como o portal escreve: um ou mais trechos com o prédio entre
 * parênteses, separados por " / " ("Sala 5.098/F (Pav. João Lira Filho) /
 * LEE 09 (Pav. João Lira Filho)") → { room: "Sala 5098 F · LEE 09", place:
 * "Pav. João Lyra Filho · 5º andar · Bloco F" }. O lugar só traz o que é
 * comum a todos os trechos. Em outro campus, em qualquer formato, o lugar é o
 * nome dele. `null` para o resto.
 */
function portalLocation(
  loc: string,
  subjectId?: string | null,
): { room: string; place: string } | null {
  const parts = parseClassLocations(loc, subjectId);
  const found = parts.flatMap(({ result }) =>
    result.kind === 'room' || result.kind === 'place' ? [result] : [],
  );
  const away = parts.flatMap(({ result }) =>
    result.kind === 'elsewhere' ? [result.where] : [],
  );
  // fora do mapa: as salas como vieram e o nome do campus ou do prédio
  if (!found.length && away.length)
    return {
      room: [...new Set(parts.map(part => part.label))].join(' · '),
      place: [...new Set(away)].join(' · '),
    };
  if (!found.length || !/\s\/\s|\(/.test(loc)) return null;
  const same = <T>(values: T[]) =>
    values.every(value => value === values[0]) ? values[0] : undefined;
  const building = same(found.map(buildingLabel));
  const floor = same(found.map(result => result.floor));
  const block = same(found.map(result => result.block));
  const place = [
    building,
    floor && floorLabel(floor),
    block && `Bloco ${block}`,
  ];
  return {
    room: [...new Set(parts.map(part => part.label))].join(' · '),
    place: place.filter(Boolean).join(' · '),
  };
}

/**
 * O local numa linha. No formato do portal, as salas e o que é comum a elas
 * ("Sala 5098 F · LEE 09 · Pav. João Lyra Filho · 5º andar · Bloco F");
 * nos outros, o texto como veio.
 */
export function locationText(
  location?: string | null,
  subjectId?: string | null,
): string {
  const loc = locationLabel(location);
  const portal =
    loc === ROOM_NOT_INFORMED ? null : portalLocation(loc, subjectId);
  if (!portal) return loc;
  return portal.place ? `${portal.room} · ${portal.place}` : portal.room;
}

/** Uma sala da aula e o trecho em que ela vale. */
export type ClassRoom = {
  /** Minutos desde 00:00. */
  from: number;
  until: number;
  /** "Sala 5098 F", "Sala 5098 F ou LEE 09", "Sala não informada". */
  room: string;
  /** "Pav. João Lyra Filho · 5º andar · Bloco F". */
  place: string;
};

/** O que é comum a todos os lugares, na ordem ("Pav. … · 5º andar"). */
function commonPlace(places: readonly string[]): string {
  const [first = [], ...rest] = places.map(place => place.split(' · '));
  return first
    .filter(part => rest.every(other => other.includes(part)))
    .join(' · ');
}

/** "5098 F": o nome sem o "Sala", para o meio de uma frase. */
export const bareRoom = (name: string): string =>
  name.replace(/^Sala (?=\S*\d)/, '');

/** "Sala 5098 F ou LEE 09": só a primeira leva o "Sala". */
export function roomNames(
  rooms: readonly string[],
  subjectId?: string | null,
): string {
  return (
    rooms
      .map((room, index) => {
        const { name } = readRoom(room, subjectId);
        return index ? bareRoom(name) : name;
      })
      .join(' ou ') || ROOM_NOT_INFORMED
  );
}

/**
 * As salas de uma aula, em ordem. Quase sempre uma só, a do portal; a que o
 * aluno ou a turma anotou pode mudar no meio da aula ou variar.
 */
export function classRooms(item: AttendedClassesSchedule): ClassRoom[] {
  const { start_time_in_minutes: start, end_time_in_minutes: end } = item;
  const segments = item.rooms ?? [];
  if (!segments.length)
    return [
      {
        from: start,
        until: end,
        ...splitLocation(item.class?.uerjLocation, item.class?.id),
      },
    ];
  return segments.map(({ from, rooms }, index) => ({
    from,
    until: segments[index + 1]?.from ?? end,
    room: roomNames(rooms, item.class.id),
    place: commonPlace(rooms.map(room => readRoom(room, item.class.id).place)),
  }));
}

/**
 * As salas da aula numa linha: "Sala 5098 F, depois LEE 09". Com `hours`, diz
 * também quando muda: "Sala 5098 F, depois LEE 09 às 16:10".
 */
export function roomLine(
  item: AttendedClassesSchedule,
  { hours = false }: { hours?: boolean } = {},
): string {
  return classRooms(item)
    .map(({ from, room }, index) =>
      index
        ? `, depois ${bareRoom(room)}${hours ? ` às ${minutesLabel(from)}` : ''}`
        : room,
    )
    .join('');
}

/**
 * A sala e o resto do local, numa linha: "Sala 5098 F · Pav. João Lyra Filho
 * · 5º andar · Bloco F". O lugar só traz o que é comum às salas da aula;
 * `null` quando ninguém informou a sala.
 */
export function classAddress(item: AttendedClassesSchedule): string | null {
  const rooms = classRooms(item);
  if (rooms.every(({ room, place }) => room === ROOM_NOT_INFORMED && !place))
    return null;
  const informed = rooms.filter(({ room }) => room !== ROOM_NOT_INFORMED);
  return [
    roomLine(item, { hours: true }),
    commonPlace(informed.map(({ place }) => place)),
  ]
    .filter(Boolean)
    .join(' · ');
}

/** A posição em `classRooms` da sala daquela hora; antes da aula, a primeira. */
export const roomIndexAt = (
  rooms: readonly ClassRoom[],
  minutes: number,
): number =>
  Math.max(
    0,
    rooms.findIndex(({ from, until }) => minutes >= from && minutes < until),
  );

/** A sala num horário da aula ("Sala 3025 F"); `null` se ninguém a informou. */
export function roomAt(
  item: AttendedClassesSchedule,
  minutes: number,
): string | null {
  const rooms = classRooms(item);
  const { room } = rooms[roomIndexAt(rooms, minutes)];
  return room === ROOM_NOT_INFORMED ? null : room;
}

/** O local para abrir no mapa, com a sala daquela hora na frente. */
export function mapLocation(
  item: AttendedClassesSchedule,
  minutes: number,
): string {
  const { rooms = [] } = item;
  const index = roomIndexAt(classRooms(item), minutes);
  if (!index) return item.class.uerjLocation;
  const texts = [...rooms.slice(index), ...rooms.slice(0, index)].flatMap(
    segment => segment.rooms.map(room => portalText(room, item.class.id)),
  );
  return [...new Set(texts)].join(' / ');
}

export type Shift = 'morning' | 'afternoon' | 'night';

/** Turno pela hora de início (mesma regra da grade antiga e da imagem). */
export function shiftOf(startMinutes: number): Shift {
  if (startMinutes < 740) return 'morning';
  if (startMinutes < 1070) return 'afternoon';
  return 'night';
}

export function isCanceled(item: AttendedClassesSchedule): boolean {
  return item.class?.status === 'CANCELED';
}

/**
 * Aula com horário conhecido. O portal pode trazer um tempo fora da tabela
 * ("??"), que vira −1; a próxima aula, o widget e as faltas o ignoram.
 */
export function hasClassTime(item: AttendedClassesSchedule): boolean {
  const start = item.start_time_in_minutes;
  const end = item.end_time_in_minutes;
  return (
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    start >= 0 &&
    end > start &&
    end <= 24 * 60
  );
}

/** "Ter e Qui", "Seg, Qua e Sex". */
export function joinPt(parts: string[]): string {
  if (parts.length < 2) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}`;
}

/** "2 aulas", "1 aula". */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "22 min", "1h05" (mesmo formato do "Livre · 1h50" da agenda). */
export function duration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return `${h}h${m ? String(m).padStart(2, '0') : ''}`;
}

const NO_FIXED_TIME = 'Sem horário fixo na grade';

/**
 * Encontros de uma disciplina agrupados pelo mesmo horário:
 * ["Ter e Qui · T1–T2 · 12:20–14:10"]; sem nenhum horário, [NO_FIXED_TIME].
 */
export function meetingSummary(items: AttendedClassesSchedule[]): string[] {
  const timed = items.filter(hasClassTime);
  if (!timed.length) return items.length ? [NO_FIXED_TIME] : [];
  const groups = new Map<
    string,
    { days: number[]; item: AttendedClassesSchedule }
  >();
  timed
    .sort((a, b) => a.dayNumber - b.dayNumber)
    .forEach(item => {
      const key = `${item.start_time_in_minutes}-${item.end_time_in_minutes}`;
      const group = groups.get(key);
      if (group) {
        if (!group.days.includes(item.dayNumber))
          group.days.push(item.dayNumber);
      } else {
        groups.set(key, { days: [item.dayNumber], item });
      }
    });
  return [...groups.values()]
    .sort(
      (a, b) =>
        a.days[0] - b.days[0] ||
        a.item.start_time_in_minutes - b.item.start_time_in_minutes,
    )
    .map(
      ({ days, item }) =>
        `${joinPt(days.map(d => WEEKDAY_SHORT[d % 7]))} · ${slotRange(
          item,
        )} · ${timeRange(item)}`,
    );
}

/** Datas da semana exibida (segunda a sábado). No domingo, a semana que começa. */
export function weekDates(now: Date): Map<number, Date> {
  const today = now.getDay();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  monday.setDate(monday.getDate() + (today === 0 ? 1 : 1 - today));
  const dates = new Map<number, Date>();
  CLASS_DAYS.forEach(day => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + day - 1);
    dates.set(day, d);
  });
  return dates;
}

export type NextClass = {
  item: AttendedClassesSchedule;
  /** 0 = hoje, 1 = amanhã… até 7 (o mesmo dia na semana seguinte). */
  dayOffset: number;
  /** Minutos até o início (só hoje). */
  inMinutes: number | null;
  /** Está acontecendo agora. */
  ongoing: boolean;
};

/** Próxima aula (ou a aula em andamento) a partir de `now`, ignorando canceladas. */
export function findNextClass(
  schedule: AttendedClassesSchedule[],
  now: Date,
): NextClass | null {
  const active = schedule.filter(
    item => !isCanceled(item) && hasClassTime(item),
  );
  if (!active.length) return null;
  const today = now.getDay();
  const nowMin = minutesOfDay(now);
  for (let offset = 0; offset <= 7; offset++) {
    const day = (today + offset) % 7;
    const candidates = active
      .filter(
        item =>
          weekdayOf(item) === day &&
          (offset !== 0 || item.end_time_in_minutes > nowMin),
      )
      .sort((a, b) => a.start_time_in_minutes - b.start_time_in_minutes);
    if (candidates.length) {
      const item = candidates[0];
      const inMinutes =
        offset === 0 ? item.start_time_in_minutes - nowMin : null;
      return {
        item,
        dayOffset: offset,
        inMinutes,
        ongoing: inMinutes !== null && inMinutes <= 0,
      };
    }
  }
  return null;
}

/** A próxima aula que ainda começa hoje (a de depois da atual), ou `null`. */
export function findNextClassToday(
  schedule: AttendedClassesSchedule[],
  now: Date,
): NextClass | null {
  const nowMin = minutesOfDay(now);
  return findNextClass(
    schedule.filter(
      item =>
        weekdayOf(item) === now.getDay() && item.start_time_in_minutes > nowMin,
    ),
    now,
  );
}

/** Da aula em andamento: quanto já passou (0 a 1) e os minutos até o fim. */
export function classProgress(
  item: AttendedClassesSchedule,
  now: Date,
): { elapsed: number; minutesLeft: number } {
  const { start_time_in_minutes: start, end_time_in_minutes: end } = item;
  const nowMin = minutesOfDay(now);
  return {
    elapsed: (nowMin - start) / (end - start),
    minutesLeft: end - nowMin,
  };
}

/** O verbo de quanto falta: "Falta" (1 min, 1h05) ou "Faltam" (35 min, 2h). */
export function leftVerb(min: number): string {
  return (Math.floor(min / 60) || min) === 1 ? 'Falta' : 'Faltam';
}
