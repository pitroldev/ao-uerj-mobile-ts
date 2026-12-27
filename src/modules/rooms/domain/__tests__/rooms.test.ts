import {
  answers,
  lesson,
  memory,
  note,
  option,
  room,
  T3,
  T5,
  THURSDAY,
  THURSDAY_KEY,
  TUESDAY,
} from '@root/test-utils/rooms';
import {
  classDayKey,
  classDayOf,
  needsClassRooms,
  NO_ROOMS,
  parseClassDay,
  roomKey,
  roomsOf,
  segmentsKey,
  sharedSegments,
  withRooms,
} from '../rooms';

const official = (location: string) => ({
  ...THURSDAY,
  class: { ...THURSDAY.class, uerjLocation: location },
});

const SINGLE = 'Sala 6.029/F (Pav. João Lira Filho)';
const TWO =
  'Sala 5.098/F (Pav. João Lira Filho) / LEE 09 (Pav. João Lira Filho)';

describe('the class day', () => {
  it('has the same key for the whole class', () => {
    const day = classDayOf(THURSDAY);
    expect(day).toEqual({ subject: '1388', classNumber: 1, day: 4, start: T3 });
    expect(classDayKey(day!)).toBe(THURSDAY_KEY);
    expect(parseClassDay(THURSDAY_KEY)).toEqual(day);
  });

  it.each([
    ['without a time', lesson({ start: -1, end: -1 })],
    ['cancelled', lesson({ status: 'CANCELED' })],
    ['without a class number', lesson({ group: '' })],
  ])('does not exist for a class %s', (_, item) => {
    expect(classDayOf(item)).toBeNull();
    expect(roomsOf(item, NO_ROOMS)).toBeNull();
  });

  it('rejects a key it did not write', () => {
    expect(parseClassDay('1388:1:9:860')).toBeNull();
    expect(parseClassDay('rooms')).toBeNull();
  });
});

describe('the same room written in different ways', () => {
  it.each([
    ['5098 F', 'sala 5098-f'],
    ['LEE 09', 'Lee 9'],
    ['502 B', '502b'],
  ])('%s is %s', (left, right) => {
    expect(roomKey(left)).toBe(roomKey(right));
  });

  it('keeps the hour and the order that matter', () => {
    const both = { from: T3, rooms: ['5098 F', 'LEE 09'] };
    expect(segmentsKey([both])).toBe(
      segmentsKey([{ from: T3, rooms: ['lee 9', '5098 f'] }]),
    );
    expect(segmentsKey([room('5098 F'), room('LEE 09', T5)])).not.toBe(
      segmentsKey([both]),
    );
  });

  it('only sends the class rooms with a number', () => {
    expect(
      sharedSegments([
        { from: T3, rooms: ['Auditório'] },
        { from: T5, rooms: ['LEE 09', 'Sala do DA'] },
      ]),
    ).toEqual([room('LEE 09', T5)]);
  });
});

describe('the room that counts', () => {
  it('is nobody’s while no one said it', () => {
    expect(roomsOf(THURSDAY, NO_ROOMS)).toMatchObject({
      from: 'nobody',
      segments: [],
      news: null,
    });
  });

  it('is the one from Aluno Online when it sends just one', () => {
    const days = [answers([option([room('5098 F')], 9)])];
    expect(roomsOf(official(SINGLE), memory({ days }))).toMatchObject({
      from: 'official',
      officialRooms: ['Sala 6029 F'],
      news: null,
    });
  });

  it('is the student’s over the class’s', () => {
    const found = roomsOf(
      THURSDAY,
      memory({
        notes: { [THURSDAY_KEY]: note({ segments: [room('LEE 09')] }) },
        days: [answers([option([room('5098 F')], 1)])],
      }),
    );
    expect(found).toMatchObject({
      from: 'mine',
      segments: [room('LEE 09')],
      others: 0,
      news: null,
    });
  });

  it('is the class’s most given answer without one of the student', () => {
    const days = [
      answers([option([room('5098 F')], 5), option([room('5089 F')], 1)]),
    ];
    expect(roomsOf(THURSDAY, memory({ days }))).toMatchObject({
      from: 'class',
      segments: [room('5098 F')],
      others: 5,
      split: [],
    });
  });

  it('splits the class when the answers weigh about the same', () => {
    const days = [
      answers([
        option([room('5098 F'), room('LEE 09', T5)], 4),
        option([room('5098 F')], 1),
      ]),
    ];
    expect(roomsOf(THURSDAY, memory({ days }))?.split).toHaveLength(2);
  });

  it('is the class’s when Aluno Online sends two without the day', () => {
    const item = official(TWO);
    expect(roomsOf(item, NO_ROOMS)).toMatchObject({
      from: 'official',
      officialRooms: ['Sala 5098 F', 'LEE 09'],
      news: { kind: 'undated' },
    });
    const days = [answers([option([room('LEE 09')], 1)])];
    expect(roomsOf(item, memory({ days }))).toMatchObject({
      from: 'class',
      segments: [room('LEE 09')],
      news: null,
    });
  });
});

describe('when another room arrives', () => {
  const mine = (fields = {}) =>
    memory({ notes: { [THURSDAY_KEY]: note(fields) } });

  it('puts the one from Aluno Online first and tells the student', () => {
    expect(roomsOf(official(SINGLE), mine())).toMatchObject({
      from: 'official',
      note: { segments: [room('5098 F')] },
      news: { kind: 'official' },
    });
  });

  it('keeps the student’s when they chose it over that same room', () => {
    expect(roomsOf(official(SINGLE), mine({ over: SINGLE }))).toMatchObject({
      from: 'mine',
      news: null,
    });
  });

  it('says nothing when Aluno Online confirms what the student wrote', () => {
    const same = roomsOf(
      official('Sala 5.098/F (Pav. João Lira Filho)'),
      mine(),
    );
    expect(same).toMatchObject({ from: 'official', note: null, news: null });
  });

  it('asks if the room changed when two colleagues say another', () => {
    const withDays = (others: number, fields = {}) => ({
      ...mine(fields),
      days: [answers([option([room('6029 F')], others)])],
    });
    expect(roomsOf(THURSDAY, withDays(1))?.news).toBeNull();
    expect(roomsOf(THURSDAY, withDays(3))?.news).toEqual({
      kind: 'class',
      option: option([room('6029 F')], 3),
    });
    const kept = segmentsKey([room('6029 F')]);
    expect(roomsOf(THURSDAY, withDays(3, { kept }))?.news).toBeNull();
  });

  it('does not ask while more colleagues agree with the student', () => {
    const days = [
      answers([option([room('5098 F')], 4, true), option([room('6029 F')], 3)]),
    ];
    expect(roomsOf(THURSDAY, { ...mine(), days })).toMatchObject({
      from: 'mine',
      others: 4,
      news: null,
    });
  });
});

describe('an answer the phone no longer has', () => {
  const days = [
    answers([option([room('5098 F')], 2, true), option([room('9001 A')], 3)]),
  ];

  it('comes back from the server as the student’s', () => {
    expect(roomsOf(THURSDAY, memory({ days }))).toMatchObject({
      from: 'mine',
      note: { origin: 'confirmed', shared: true },
    });
  });

  it('does not come back while the withdrawal is on its way', () => {
    expect(
      roomsOf(THURSDAY, memory({ days, outbox: [THURSDAY_KEY] })),
    ).toMatchObject({ from: 'class', segments: [room('5098 F')] });
  });
});

describe('the schedule with the rooms', () => {
  it('is the same array when nothing was noted', () => {
    const schedule = [TUESDAY, THURSDAY];
    expect(withRooms(schedule, NO_ROOMS)).toBe(schedule);
  });

  it('gives each class its rooms, in order, and the portal text', () => {
    const [tuesday, thursday] = withRooms(
      [TUESDAY, THURSDAY],
      memory({
        notes: {
          [THURSDAY_KEY]: note({
            segments: [room('5098 F'), room('LEE 09', T5)],
          }),
        },
      }),
    );
    expect(tuesday).toBe(TUESDAY);
    expect(thursday.rooms).toEqual([room('5098 F'), room('LEE 09', T5)]);
    expect(thursday.class.uerjLocation).toBe(
      'Sala 5098 F (Pav. João Lyra Filho) / LEE 09 (Pav. João Lyra Filho)',
    );
    expect(THURSDAY.class.uerjLocation).toBe('');
  });

  it('says the room of the beginning is missing', () => {
    const [item] = withRooms(
      [THURSDAY],
      memory({
        notes: { [THURSDAY_KEY]: note({ segments: [room('LEE 09', T5)] }) },
      }),
    );
    expect(item.rooms).toEqual([{ from: T3, rooms: [] }, room('LEE 09', T5)]);
  });

  it('leaves the room from Aluno Online alone', () => {
    const schedule = [official(SINGLE)];
    const notes = { [THURSDAY_KEY]: note() };
    expect(withRooms(schedule, memory({ notes }))).toBe(schedule);
  });
});

describe('asking the server for the class’s rooms', () => {
  it('is only worth it when a class has no sure room', () => {
    expect(needsClassRooms([official(SINGLE)], NO_ROOMS)).toBe(false);
    expect(needsClassRooms([official(SINGLE), TUESDAY], NO_ROOMS)).toBe(true);
    expect(needsClassRooms([official(TWO)], NO_ROOMS)).toBe(true);
    expect(
      needsClassRooms(
        [official(SINGLE)],
        memory({ notes: { [THURSDAY_KEY]: note() } }),
      ),
    ).toBe(true);
    expect(needsClassRooms([], NO_ROOMS)).toBe(false);
  });
});
