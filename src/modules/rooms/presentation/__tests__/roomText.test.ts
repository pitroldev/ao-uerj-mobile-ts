import {
  lesson,
  memory,
  note,
  option,
  room,
  T5,
  THURSDAY,
  THURSDAY_KEY,
  TUESDAY,
} from '@root/test-utils/rooms';
import {
  addRoom,
  moveRoom,
  subjectDrafts,
  writeRoom,
  type DayDraft,
} from '../../domain/roomDraft';
import { readRoom } from '../../domain/roomReading';
import { NO_ROOMS, roomsOf, type ClassRooms } from '../../domain/rooms';
import {
  classTimes,
  fieldLabel,
  listText,
  optionText,
  orderText,
  roomButton,
  roomHint,
  roomsTag,
  savedText,
} from '../roomText';

const ID = 'IME04-01388';
const TUE = { day: 0, field: 0 };
const THU = { day: 1, field: 0 };
const days = () => subjectDrafts([TUESDAY, THURSDAY], NO_ROOMS)[0].days;

const hint = (
  list: readonly DayDraft[],
  at: { day: number; field: number },
  options: Partial<Parameters<typeof roomHint>[3]> = {},
) => {
  const id = options.subjectId ?? ID;
  return roomHint(readRoom(list[at.day].fields[at.field].text, id), list, at, {
    subjectId: id,
    example: false,
    canShare: true,
    ...options,
  });
};

describe('the line under a field', () => {
  it('says where to copy the room from, with an example of that campus', () => {
    expect(hint(days(), TUE)).toBeNull();
    expect(hint(days(), TUE, { example: true })?.text).toBe(
      'Copie do mural. Ex.: 5098 F',
    );
    expect(
      hint(days(), TUE, { example: true, subjectId: 'FFP04-09760' })?.text,
    ).toBe('Copie do mural. Ex.: 502 B');
    expect(
      hint(days(), TUE, { example: true, subjectId: 'FAT02-07411' })?.text,
    ).toBe('Copie do mural.');
  });

  it.each([
    ['5098 F', '5º andar · Bloco F', true],
    ['LEE 09', '5º andar · Bloco F', true],
    ['312 Haroldinho', '3º andar · Haroldinho', true],
    ['5098', '5º andar. Qual é o bloco?', false],
    ['Sala 12 do anexo', 'Fica como você escreveu.', false],
    ['Sala do DA', 'Sem número, fica só para você.', false],
  ])('reads %s as "%s"', (text, expected, good) => {
    expect(hint(writeRoom(days(), TUE, text), TUE)).toEqual({
      text: expected,
      good,
    });
  });

  it('leaves the mistakes to the field, and says nothing of sharing when alone', () => {
    const wrong = writeRoom(days(), TUE, '5098 G');
    expect(hint(wrong, TUE)).toBeNull();
    expect(hint(wrong, THU)?.text).toBe('Igual à terça');
    expect(
      hint(writeRoom(days(), TUE, 'Sala do DA'), TUE, { canShare: false }),
    ).toBeNull();
  });

  it('says which day a room was copied from', () => {
    expect(hint(writeRoom(days(), TUE, '5098 F'), THU)?.text).toBe(
      'Igual à terça',
    );
    expect(hint(writeRoom(days(), THU, '5098 F'), TUE)?.text).toBe(
      'Igual à quinta',
    );
  });

  it('says that the rooms that vary appear together', () => {
    const or = (list: readonly DayDraft[], field: number) =>
      moveRoom(
        writeRoom(addRoom(list, 1), { day: 1, field }, `LEE 0${field}`),
        { day: 1, field },
        'or',
      );
    const two = or(writeRoom(days(), THU, '5098 F'), 1);
    expect(hint(two, { day: 1, field: 1 })?.text).toBe('Aparecem as duas.');
    expect(hint(or(two, 2), { day: 1, field: 2 })?.text).toBe(
      'Aparecem as três.',
    );
  });
});

describe('the names', () => {
  it('reads the fields with the day and the time', () => {
    const [{ rooms }] = days();
    expect(fieldLabel(rooms.day, 0)).toBe('Sala de terça, 14:20');
    expect(fieldLabel(rooms.day, 1)).toBe('Sala de terça, 14:20, segunda sala');
  });

  it('sums up the classes of the week', () => {
    const times = (...items: ReturnType<typeof lesson>[]) =>
      classTimes(
        subjectDrafts(items, NO_ROOMS)[0].days.map(({ rooms }) => rooms.day),
      );
    expect(times(TUESDAY, THURSDAY)).toBe('Ter e qui, 14:20');
    expect(times(THURSDAY)).toBe('Qui, 14:20');
    expect(times(TUESDAY, lesson({ day: 4, start: T5, end: 1070 }))).toBe(
      'Ter 14:20 e qui 16:10',
    );
  });

  it('puts the rooms of a class in order', () => {
    const both = [room('5098 F'), room('LEE 09', T5)];
    expect(orderText(both, ID)).toBe('5098 F, depois LEE 09');
    expect(listText(both, ID)).toBe('5098 F e LEE 09');
    expect(orderText([{ from: T5, rooms: ['5098 F', 'LEE 09'] }], ID)).toBe(
      '5098 F ou LEE 09',
    );
    const options = [option(both, 4), option([room('5098 F')], 1)];
    expect(options.map(item => optionText(item, options, ID))).toEqual([
      '5098 F, depois LEE 09',
      'Só 5098 F',
    ]);
    expect(optionText(options[1], [options[1]], ID)).toBe('5098 F');
  });

  it('shows the rooms of a closed subject, or how many they are', () => {
    expect(roomsTag([[], []], ID)).toBe('');
    expect(roomsTag([[room('5098 F')], [room('5098 F')]], ID)).toBe('5098 F');
    expect(
      roomsTag([[room('5098 F')], [room('5098 F'), room('LEE 09', T5)]], ID),
    ).toBe('5098 F · LEE 09');
    expect(
      roomsTag([[room('5098 F')], [room('LEE 09'), room('LEE 11', T5)]], ID),
    ).toBe('3 salas');
  });
});

describe('the button', () => {
  const known = (item: ReturnType<typeof lesson>, rooms = NO_ROOMS) =>
    roomsOf(item, rooms) as ClassRooms;
  const informed = lesson({ location: 'Sala 6029 F (Pav. João Lira Filho)' });
  const undated = lesson({ location: 'Sala 5.098/F / LEE 09' });
  const mine = memory({ notes: { [THURSDAY_KEY]: note() } });

  it('notes what is missing and changes what is there', () => {
    expect(roomButton([])).toBeNull();
    expect(roomButton([known(informed)])).toBeNull();
    expect(roomButton([known(TUESDAY)])).toEqual({
      label: 'Anotar sala',
      task: 'note',
    });
    expect(roomButton([known(THURSDAY, mine)])).toEqual({
      label: 'Trocar sala',
      task: 'change',
    });
    expect(roomButton([known(TUESDAY), known(THURSDAY, mine)])?.task).toBe(
      'note',
    );
    expect(roomButton([known(undated)])).toEqual({
      label: 'Anotar sala',
      task: 'days',
    });
  });
});

describe('what the app says after saving', () => {
  const saved = (fields: Partial<Parameters<typeof savedText>[0]>) => {
    const { title, detail } = savedText({
      task: 'note',
      delivery: 'sent',
      shared: true,
      erased: false,
      many: false,
      ...fields,
    });
    return [title, detail].filter(Boolean).join(' ');
  };

  it('says who sees the room', () => {
    expect(saved({})).toBe('Sala anotada. A turma já vê.');
    expect(saved({ many: true })).toBe('Salas anotadas. A turma já vê.');
    expect(saved({ task: 'change', delivery: 'private' })).toBe(
      'Sala trocada, só para você.',
    );
    expect(saved({ task: 'correct' })).toBe('Corrigido. A turma já vê.');
    expect(saved({ task: 'days', delivery: 'private' })).toBe(
      'Pronto, só para você.',
    );
  });

  it('says what waits for the connection', () => {
    expect(saved({ delivery: 'waiting' })).toBe(
      'Sala anotada. A turma vê quando a conexão voltar.',
    );
    expect(saved({ task: 'change', delivery: 'waiting', shared: false })).toBe(
      'Sala trocada, só para você. A anterior sai da turma quando a conexão voltar.',
    );
    expect(saved({ erased: true })).toBe('Sala apagada.');
    expect(saved({ erased: true, delivery: 'waiting' })).toBe(
      'Sala apagada. Ela sai da turma quando a conexão voltar.',
    );
  });
});
