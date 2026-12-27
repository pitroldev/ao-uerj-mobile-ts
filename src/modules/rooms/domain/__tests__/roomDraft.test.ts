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
  TUESDAY_KEY,
} from '@root/test-utils/rooms';
import {
  addRoom,
  canAddRoom,
  changeHours,
  draftAnswers,
  draftSegments,
  draftState,
  moveRoom,
  removeRoom,
  subjectDrafts,
  writeRoom,
  type DayDraft,
} from '../roomDraft';
import { NO_ROOMS, type RoomsMemory } from '../rooms';

const ID = 'IME04-01388';
const PHYSICS = lesson({
  id: 'FIS01-00902',
  name: 'Física II',
  day: 4,
  start: 1080,
  end: 1180,
});

const days = (known: RoomsMemory = NO_ROOMS): DayDraft[] =>
  subjectDrafts([TUESDAY, THURSDAY], known)[0].days;
const texts = (list: readonly DayDraft[]) =>
  list.map(({ fields }) => fields.map(({ text }) => text));

const TUE = { day: 0, field: 0 };
const THU = { day: 1, field: 0 };

describe('the subjects in the sheet', () => {
  it('has one row for each class of the week, in order', () => {
    const [subject] = subjectDrafts([THURSDAY, TUESDAY], NO_ROOMS);
    expect(subject).toMatchObject({ id: ID, name: 'Eletrônica I' });
    expect(subject.days.map(({ rooms }) => rooms.day.day)).toEqual([2, 4]);
    expect(texts(subject.days)).toEqual([[''], ['']]);
  });

  it('puts the subject of the next class first', () => {
    const schedule = [TUESDAY, THURSDAY, PHYSICS];
    expect(
      subjectDrafts(schedule, NO_ROOMS, { first: PHYSICS.class.id }).map(
        ({ name }) => name,
      ),
    ).toEqual(['Física II', 'Eletrônica I']);
    expect(
      subjectDrafts(schedule, NO_ROOMS, { only: PHYSICS.class.id }),
    ).toHaveLength(1);
  });

  it('leaves out what Aluno Online already informs', () => {
    const informed = lesson({ location: 'Sala 6029 F (Pav. João Lira Filho)' });
    expect(subjectDrafts([informed], NO_ROOMS)).toEqual([]);
    const [subject] = subjectDrafts([informed, THURSDAY], NO_ROOMS);
    expect(subject.days).toHaveLength(1);
  });

  it('starts from the rooms that already count', () => {
    const known = memory({
      notes: {
        [TUESDAY_KEY]: note(),
        [THURSDAY_KEY]: note({
          segments: [room('5098 F'), { from: T5, rooms: ['LEE 09', 'LEE 11'] }],
        }),
      },
    });
    expect(texts(days(known))).toEqual([
      ['5098 F'],
      ['5098 F', 'LEE 09', 'LEE 11'],
    ]);
    // a mesma sala nos dois dias continua ligada
    expect(days(known)[1].fields).toEqual([
      { text: '5098 F', from: T3, own: false, copyOf: 0 },
      { text: 'LEE 09', from: T5, own: true, copyOf: null },
      { text: 'LEE 11', from: 'or', own: true, copyOf: null },
    ]);
  });

  it('starts from what the class said', () => {
    const known = memory({ days: [answers([option([room('5098 F')], 1)])] });
    expect(texts(days(known))).toEqual([[''], ['5098 F']]);
  });

  it('keeps the empty beginning of a class', () => {
    const known = memory({
      notes: { [THURSDAY_KEY]: note({ segments: [room('LEE 09', T5)] }) },
    });
    expect(texts(days(known))[1]).toEqual(['', 'LEE 09']);
  });
});

describe('writing a room', () => {
  it('copies it to the days still empty', () => {
    const written = writeRoom(days(), TUE, '5098 F');
    expect(texts(written)).toEqual([['5098 F'], ['5098 F']]);
    expect(written[1].fields[0].copyOf).toBe(0);
    expect(texts(writeRoom(written, TUE, ''))).toEqual([[''], ['']]);
  });

  it('stops copying to a day the student wrote in', () => {
    const own = writeRoom(writeRoom(days(), TUE, '5098 F'), THU, 'LEE 09');
    expect(texts(own)).toEqual([['5098 F'], ['LEE 09']]);
    expect(texts(writeRoom(own, TUE, '6029 F'))).toEqual([
      ['6029 F'],
      ['LEE 09'],
    ]);
  });

  it('does not change a day that copies another one', () => {
    const three = subjectDrafts(
      [lesson({ day: 1 }), lesson({ day: 3 }), lesson({ day: 5 })],
      NO_ROOMS,
    )[0].days;
    const monday = writeRoom(three, { day: 0, field: 0 }, '5098 F');
    expect(texts(writeRoom(monday, { day: 1, field: 0 }, 'LEE 09'))).toEqual([
      ['5098 F'],
      ['LEE 09'],
      ['5098 F'],
    ]);
  });

  it('writes only there when the rooms are of different days', () => {
    expect(texts(writeRoom(days(), TUE, '5098 F', { alone: true }))).toEqual([
      ['5098 F'],
      [''],
    ]);
  });
});

describe('more than one room in a class', () => {
  const first = () => writeRoom(days(), THU, '5098 F');

  it('changes in the middle of what is left of the class', () => {
    const more = addRoom(first(), 1);
    expect(more[1].fields[1]).toMatchObject({ text: '', from: T5 });
    expect(changeHours(more[1], 1)).toEqual([910, 970, 1020]);
    // uma aula de dois tempos só tem uma hora para mudar
    expect(changeHours(days()[0], 1)).toEqual([910]);
  });

  it('keeps the hours between the rooms around it', () => {
    const three = addRoom(addRoom(first(), 1), 1);
    expect(three[1].fields[2].from).toBe(1020);
    expect(changeHours(three[1], 1)).toEqual([910, 970]);
    expect(changeHours(three[1], 2)).toEqual([1020]);
    expect(canAddRoom(three[1])).toBe(false);
    expect(addRoom(three, 1)[1].fields).toHaveLength(3);
  });

  it('varies when there is no hour left to change', () => {
    const single = subjectDrafts([lesson({ end: 910 })], NO_ROOMS)[0].days;
    expect(addRoom(writeRoom(single, TUE, '5098 F'), 0)[0].fields[1].from).toBe(
      'or',
    );
  });

  it('becomes segments in order', () => {
    const second = { day: 1, field: 1 };
    const changed = writeRoom(addRoom(first(), 1), second, 'lee 09');
    expect(draftSegments(changed[1], ID)).toEqual([
      room('5098 F'),
      room('LEE 09', T5),
    ]);
    const varies = moveRoom(changed, second, 'or');
    expect(draftSegments(varies[1], ID)).toEqual([
      { from: T3, rooms: ['5098 F', 'LEE 09'] },
    ]);
    expect(draftSegments(removeRoom(changed, second)[1], ID)).toEqual([
      room('5098 F'),
    ]);
  });

  it('counts the same room in a row once', () => {
    const second = { day: 1, field: 1 };
    const same = writeRoom(addRoom(first(), 1), second, 'sala 5098-f');
    expect(draftSegments(same[1], ID)).toEqual([room('5098 F')]);
  });
});

describe('what the sheet can do', () => {
  const state = (list: DayDraft[]) =>
    draftState([{ id: ID, name: 'Eletrônica I', days: list }]);

  it('waits for a room', () => {
    expect(state(days())).toEqual({
      invalid: false,
      filled: false,
      shareable: false,
      erased: false,
    });
  });

  it('stops at a room that does not exist', () => {
    expect(state(writeRoom(days(), TUE, '5098 G')).invalid).toBe(true);
  });

  it('keeps a room without a number to the student', () => {
    expect(state(writeRoom(days(), TUE, 'Sala do DA'))).toMatchObject({
      filled: true,
      shareable: false,
    });
  });

  it('sees a note the student cleared', () => {
    const noted = days(
      memory({ notes: { [TUESDAY_KEY]: note({ over: 'antes' }) } }),
    );
    const cleared = writeRoom(noted, TUE, '');
    expect(state(cleared)).toMatchObject({ filled: false, erased: true });
    expect(draftAnswers([{ id: ID, name: '', days: cleared }])).toEqual([
      { key: TUESDAY_KEY, segments: [], official: '' },
    ]);
  });

  it('answers the days with a room', () => {
    const written = writeRoom(days(), THU, '5098 F', { alone: true });
    expect(draftAnswers([{ id: ID, name: '', days: written }])).toEqual([
      { key: THURSDAY_KEY, segments: [room('5098 F')], official: '' },
    ]);
  });
});
