import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { lesson, room, T3, T5 } from '@root/test-utils/rooms';
import {
  bareRoom,
  classAddress,
  classProgress,
  classRooms,
  dateLabel,
  duration,
  findNextClass,
  findNextClassToday,
  leftVerb,
  locationLabel,
  locationText,
  mapLocation,
  meetingSummary,
  roomAt,
  roomLine,
  slotRange,
  slotsBetween,
  splitLocation,
  weekDates,
} from '../scheduleFormat';

const item = (
  id: string,
  dayNumber: number,
  periodAlias: string,
  start: [string, number],
  end: [string, number],
  status = 'ACTIVE',
): AttendedClassesSchedule => ({
  class: {
    id,
    name: id,
    class: '1',
    avaLocation: '',
    uerjLocation: '',
    status,
  },
  dayAlias: '',
  dayNumber,
  subject_id: id,
  periodAlias,
  startTimeAlias: start[0],
  endTimeAlias: end[0],
  start_time_in_minutes: start[1],
  end_time_in_minutes: end[1],
});

const schedule = [
  item('COMP', 2, 'M3', ['8:50', 530], ['10:30', 630]),
  item('OTIM', 2, 'T1', ['12:20', 740], ['14:10', 850]),
  item('OTIM', 4, 'T1', ['12:20', 740], ['14:10', 850]),
  item('CG', 3, 'M1', ['7:00', 420], ['8:40', 520], 'CANCELED'),
];

/** Terça, 13/10/2026. */
const at = (h: number, m: number, day = 13) => new Date(2026, 9, day, h, m);

it('finds the class later today with the minutes left', () => {
  const next = findNextClass(schedule, at(11, 58));
  expect(next?.item.subject_id).toBe('OTIM');
  expect(next).toMatchObject({ dayOffset: 0, inMinutes: 22, ongoing: false });
});

it('treats a class in progress as happening now', () => {
  expect(findNextClass(schedule, at(13, 0))).toMatchObject({
    dayOffset: 0,
    ongoing: true,
  });
});

it('skips canceled classes and wraps to the next class day', () => {
  // quarta: só a cancelada; a próxima é a de quinta
  const next = findNextClass(schedule, at(7, 0, 14));
  expect(next?.item.dayNumber).toBe(4);
  expect(next).toMatchObject({ dayOffset: 1, inMinutes: null });
  // terça à noite, depois da última aula da semana: a próxima é quinta
  expect(findNextClass(schedule, at(20, 0))?.item.dayNumber).toBe(4);
  // sexta à noite: volta para a terça seguinte
  expect(findNextClass(schedule, at(20, 0, 16))).toMatchObject({
    dayOffset: 4,
  });
});

it('ignores a class whose time the portal did not give, like the widget', () => {
  // quarta à noite: a linha "??" (−1) de quinta não pode vir antes das 12:20
  const unknown = item('LAB', 4, '??', ['??', -1], ['??', -1]);
  const next = findNextClass([...schedule, unknown], at(20, 0, 14));
  expect(next?.item.subject_id).toBe('OTIM');
  expect(findNextClass([unknown], at(20, 0, 14))).toBeNull();
});

it('finds the same weekday next week when it is the only class day', () => {
  const only = [item('OTIM', 2, 'T1', ['12:20', 740], ['14:10', 850])];
  expect(findNextClass(only, at(15, 0))).toMatchObject({
    dayOffset: 7,
    ongoing: false,
    inMinutes: null,
  });
  expect(findNextClass([], at(15, 0))).toBeNull();
});

it('finds what comes after the class in progress, only while it is today', () => {
  // terça às 9:55, durante a de 8:50: a das 12:20
  const next = findNextClassToday(schedule, at(9, 55));
  expect(next?.item.subject_id).toBe('OTIM');
  expect(next).toMatchObject({ dayOffset: 0, inMinutes: 145, ongoing: false });
  // durante a última do dia: nem ela mesma, nem a de quinta
  expect(findNextClassToday(schedule, at(13, 0))).toBeNull();
  // na hora em que começa ela já é a atual
  expect(findNextClassToday(schedule, at(12, 20))).toBeNull();
  // quarta de madrugada: a única do dia foi cancelada
  expect(findNextClassToday(schedule, at(6, 0, 14))).toBeNull();
});

it('measures how much of the class has passed and how long is left', () => {
  const [compilers] = schedule; // 8:50 às 10:30
  expect(classProgress(compilers, at(8, 50))).toEqual({
    elapsed: 0,
    minutesLeft: 100,
  });
  expect(classProgress(compilers, at(9, 55))).toEqual({
    elapsed: 0.65,
    minutesLeft: 35,
  });
  // no último minuto ainda falta 1, nunca 0
  expect(classProgress(compilers, at(10, 29)).minutesLeft).toBe(1);
});

it('agrees the verb with the time left', () => {
  const text = (min: number) => `${leftVerb(min)} ${duration(min)}`;
  expect([1, 2, 35, 60, 65, 120, 145].map(text)).toEqual([
    'Falta 1 min',
    'Faltam 2 min',
    'Faltam 35 min',
    'Falta 1h',
    'Falta 1h05',
    'Faltam 2h',
    'Faltam 2h25',
  ]);
});

it('formats slots, durations, dates and the week', () => {
  expect(slotRange(schedule[1])).toBe('T1–T2');
  expect(duration(22)).toBe('22 min');
  expect(duration(110)).toBe('1h50');
  expect(duration(60)).toBe('1h');
  expect(dateLabel(at(11, 58))).toBe('Terça, 13 de outubro');
  const week = weekDates(at(11, 58));
  expect(week.get(1)?.getDate()).toBe(12);
  expect(week.get(6)?.getDate()).toBe(17);
  // domingo mostra a semana que começa no dia seguinte
  expect(
    weekDates(at(10, 0, 18))
      .get(1)
      ?.getDate(),
  ).toBe(19);
});

it('splits the room from the rest of the place', () => {
  expect(
    splitLocation('Pav. João Lyra Filho · 6º andar · Sala 6019 B'),
  ).toEqual({ room: 'Sala 6019 B', place: 'Pav. João Lyra Filho · 6º andar' });
  expect(splitLocation('PHLC - 6º andar - Sala 6037')).toEqual({
    room: 'Sala 6037',
    place: 'PHLC · 6º andar',
  });
  expect(splitLocation('Sala 6037 F')).toEqual({
    room: 'Sala 6037 F',
    place: '',
  });
  expect(locationLabel('Não Informado')).toBe('Sala não informada');
  expect(splitLocation(undefined).room).toBe('Sala não informada');
});

it('lists every place the portal gives for a class, with what they share', () => {
  const circuits =
    'Sala 5.098/F         (Pav. João Lira Filho) / LEE 09               (Pav. João Lira Filho)';
  expect(splitLocation(circuits)).toEqual({
    room: 'Sala 5098 F · LEE 09',
    place: 'Pav. João Lyra Filho · 5º andar · Bloco F',
  });
  expect(locationText(circuits)).toBe(
    'Sala 5098 F · LEE 09 · Pav. João Lyra Filho · 5º andar · Bloco F',
  );
  // andares diferentes: o lugar fica só com o prédio
  expect(
    splitLocation(
      'Sala 6019 B (Pav. João Lira Filho) / Sala 9023 D (Pav. João Lira Filho)',
    ),
  ).toEqual({
    room: 'Sala 6019 B · Sala 9023 D',
    place: 'Pav. João Lyra Filho',
  });
  // em outro campus: as salas e o prédio, sem mapa
  expect(
    splitLocation(
      'Sala 213 (Prédio da FEBF - Caxias)Sala 201 (Prédio da FEBF - Caxias)',
    ),
  ).toEqual({
    room: 'Sala 213 · Sala 201',
    place: 'FEBF · Caxias',
  });
  // o portal nem sempre escreve o campus: o código da disciplina diz
  expect(splitLocation('Sala 12', 'FFP04-09760')).toEqual({
    room: 'Sala 12',
    place: 'FFP · São Gonçalo',
  });
  expect(locationText('Sala 12', 'FFP04-09760')).toBe(
    'Sala 12 · FFP · São Gonçalo',
  );
  // sem sala informada, o app não inventa onde é
  expect(locationText('', 'FFP04-09760')).toBe('Sala não informada');
  expect(splitLocation(undefined, 'FFP04-09760')).toEqual({
    room: 'Sala não informada',
    place: '',
  });
  // o Centro Cultural fica no Maracanã
  expect(locationText('Sala 12 (CCOT)')).toBe('Sala 12 (CCOT)');
  // fora do formato do portal, o texto segue como veio
  expect(locationText('Pav. João Lyra Filho · 6º andar · Sala 6019 B')).toBe(
    'Pav. João Lyra Filho · 6º andar · Sala 6019 B',
  );
});

it('summarises meetings grouped by time', () => {
  expect(meetingSummary(schedule.filter(c => c.subject_id === 'OTIM'))).toEqual(
    ['Ter e Qui · T1–T2 · 12:20–14:10'],
  );
});

it('says when a subject has no time in the grid', () => {
  // estágio ou TCC: o portal não o põe na grade
  expect(meetingSummary([item('EST', 0, '', ['', -1], ['', -1])])).toEqual([
    'Sem horário fixo na grade',
  ]);
  expect(meetingSummary([])).toEqual([]);
});

describe('the rooms of a class', () => {
  const LYRA = 'Pav. João Lyra Filho · 5º andar · Bloco F';
  const portal = lesson({ location: 'Sala 5.098/F (Pav. João Lira Filho)' });
  /** Quinta, 14:20–17:50, com a sala que o aluno ou a turma anotou. */
  const noted = (...rooms: ReturnType<typeof room>[]) => ({
    ...lesson({ day: 4, end: 1070 }),
    rooms,
  });
  const both = noted(room('5098 F'), room('LEE 09', T5));

  it('is the one of the portal when nobody wrote another', () => {
    expect(classRooms(portal)).toEqual([
      { from: T3, until: 960, room: 'Sala 5098 F', place: LYRA },
    ]);
    expect(roomLine(portal)).toBe('Sala 5098 F');
    expect(classAddress(portal)).toBe(`Sala 5098 F · ${LYRA}`);
    expect(classAddress(lesson())).toBeNull();
    expect(roomAt(lesson(), T3)).toBeNull();
  });

  it('changes in the middle of the class', () => {
    expect(classRooms(both)).toEqual([
      { from: T3, until: T5, room: 'Sala 5098 F', place: LYRA },
      { from: T5, until: 1070, room: 'LEE 09', place: LYRA },
    ]);
    expect(roomLine(both)).toBe('Sala 5098 F, depois LEE 09');
    expect(classAddress(both)).toBe(
      `Sala 5098 F, depois LEE 09 às 16:10 · ${LYRA}`,
    );
    expect(roomAt(both, T5 - 1)).toBe('Sala 5098 F');
    expect(roomAt(both, T5)).toBe('LEE 09');
    // antes da aula, a primeira
    expect(roomAt(both, 0)).toBe('Sala 5098 F');
  });

  it('says only what the places have in common', () => {
    expect(classAddress(noted(room('5098 F'), room('6019 B', T5)))).toBe(
      'Sala 5098 F, depois 6019 B às 16:10 · Pav. João Lyra Filho',
    );
    expect(
      classRooms(noted({ from: T3, rooms: ['5098 F', '5030 D'] })),
    ).toMatchObject([
      {
        room: 'Sala 5098 F ou 5030 D',
        place: 'Pav. João Lyra Filho · 5º andar',
      },
    ]);
  });

  it('keeps the place of the known room when another part has none', () => {
    // o colega só sabe a sala da segunda parte
    const late = noted({ from: T3, rooms: [] }, room('LEE 09', T5));
    expect(roomLine(late)).toBe('Sala não informada, depois LEE 09');
    expect(classAddress(late)).toBe(
      `Sala não informada, depois LEE 09 às 16:10 · ${LYRA}`,
    );
    expect(roomAt(late, T3)).toBeNull();
  });

  it('opens the map on the room of that hour', () => {
    const moving = {
      ...both,
      class: { ...both.class, uerjLocation: 'as duas, em ordem' },
    };
    expect(mapLocation(moving, T3)).toBe('as duas, em ordem');
    expect(mapLocation(moving, T5)).toBe(
      'LEE 09 (Pav. João Lyra Filho) / Sala 5098 F (Pav. João Lyra Filho)',
    );
  });

  it('names the slots and the room in the middle of a sentence', () => {
    expect(slotsBetween(T5, 1070)).toBe('T5–T6');
    expect(slotsBetween(T3, 910)).toBe('T3');
    expect(slotsBetween(1, 2)).toBe('');
    expect(bareRoom('Sala 5098 F')).toBe('5098 F');
    expect(bareRoom('Sala do DA')).toBe('Sala do DA');
  });
});
