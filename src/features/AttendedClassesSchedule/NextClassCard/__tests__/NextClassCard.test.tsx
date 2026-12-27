import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@root/test-utils/render';
import {
  answers,
  memory,
  note,
  option,
  room,
  T5,
  THURSDAY,
  THURSDAY_KEY,
} from '@root/test-utils/rooms';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import type { Evaluation } from '@root/modules/evaluations/domain/evaluations';
import {
  roomsOf,
  withRooms,
  type RoomsMemory,
} from '@root/modules/rooms/domain/rooms';
import type { RoomControls } from '@root/modules/rooms/presentation/useRooms';
import { NextClassCard } from '../NextClassCard';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
// o aviso dos elevadores tem teste próprio
jest.mock('@features/CampusNow/CampusContext', () => ({
  ClassNotice: () => null,
}));

const meeting = (
  id: string,
  name: string,
  uerjLocation: string,
  dayNumber: number,
  periodAlias: string,
  start: [string, number],
  end: [string, number],
): AttendedClassesSchedule => ({
  class: {
    id,
    name,
    class: '1',
    avaLocation: '',
    uerjLocation,
    status: 'ACTIVE',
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

const PLACE = 'Pav. João Lyra Filho · 6º andar';
const COMP = meeting(
  'IME02-10871',
  'Compiladores',
  `${PLACE} · Sala 6113 D`,
  2,
  'M3',
  ['8:50', 530],
  ['10:30', 630],
);
const OTIM = meeting(
  'IME04-10933',
  'Otimização Combinatória',
  `${PLACE} · Sala 6019 B`,
  2,
  'T1',
  ['12:20', 740],
  ['14:10', 850],
);
const schedule = [COMP, OTIM];

const COMP_LABEL =
  'Compiladores, 8:50 às 10:30, Sala 6113 D. Ver disciplinas em curso';
const AFTER_LABEL =
  'Depois: Otimização Combinatória, 12:20 às 14:10, em 2h25, Sala 6019 B. Ver disciplinas em curso';

/** Terça, 13/10/2026. */
const at = (h: number, m: number, day = 13) => new Date(2026, 9, day, h, m);
const onPress = jest.fn();
const show = (now: Date, evaluations?: Evaluation[]) =>
  renderWithProviders(
    <NextClassCard
      data={schedule}
      now={now}
      onPress={onPress}
      evaluations={evaluations}
    />,
  );
const button = (name: string) => screen.getByRole('button', { name });
const elapsedBar = () =>
  screen.queryByRole('progressbar', { includeHiddenElements: true });

beforeEach(() => {
  onPress.mockClear();
  mockNavigate.mockClear();
});

it('shows how long the current class still takes, with a bar', async () => {
  await show(at(9, 55));
  expect(screen.getByRole('header', { name: 'Aula atual' })).toBeOnTheScreen();
  expect(screen.getByText('Faltam 35 min')).toBeOnTheScreen();
  expect(button(COMP_LABEL)).toHaveTextContent(/8:50.*até 10:30/);
  expect(elapsedBar()).toHaveAccessibilityValue({ now: 65 });
  // o texto já diz quanto falta: a barra não é lida
  expect(screen.queryByRole('progressbar')).toBeNull();
});

it('counts down to the last minute and then moves on to the next class', async () => {
  const { rerender } = await show(at(10, 29));
  expect(screen.getByText('Falta 1 min')).toBeOnTheScreen();
  await rerender(
    <NextClassCard data={schedule} now={at(10, 30)} onPress={onPress} />,
  );
  expect(
    screen.getByRole('header', { name: 'Próxima aula' }),
  ).toBeOnTheScreen();
  expect(screen.getByText('Hoje · em 1h50')).toBeOnTheScreen();
  expect(elapsedBar()).toBeNull();
  expect(screen.queryByText(/Depois/)).toBeNull();
});

it('says what comes after the current class, and each one opens itself', async () => {
  await show(at(9, 55));
  expect(button(AFTER_LABEL)).toHaveTextContent(
    /12:20.*em 2h25.*Depois: Otimização Combinatória.*Sala 6019 B/,
  );
  await fireEvent.press(button(AFTER_LABEL));
  expect(onPress).toHaveBeenLastCalledWith(OTIM);
  await fireEvent.press(button(COMP_LABEL));
  expect(onPress).toHaveBeenLastCalledWith(COMP);
  // com duas salas no card, o botão do mapa diz que abre a da aula atual
  await fireEvent.press(button('Ver sala atual no mapa'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Mapa', {
    location: COMP.class.uerjLocation,
    subjectId: COMP.class.id,
  });
});

it('leaves the rest out during the last class of the day', async () => {
  await show(at(13, 5));
  expect(screen.getByRole('header', { name: 'Aula atual' })).toBeOnTheScreen();
  expect(screen.getByText('Falta 1h05')).toBeOnTheScreen();
  expect(screen.queryByText(/Depois/)).toBeNull();
  expect(button('Ver no mapa')).toBeOnTheScreen();
});

it('warns of the exam in the class that comes after the current one', async () => {
  await show(at(9, 55), [
    {
      id: 'e1',
      subjectId: '10933',
      subjectName: 'Otimização Combinatória',
      type: 'P2',
      date: '2026-10-13',
      time: 740,
      note: '',
      reminders: [],
      earlyTime: 1200,
      dayTime: 420,
      done: false,
    },
  ]);
  expect(
    screen.getByRole('button', { name: /^Depois: .*, P2 nesta aula\./ }),
  ).toBeOnTheScreen();
  expect(screen.getAllByText('P2 nesta aula')).toHaveLength(1);
});

describe('the room of the class', () => {
  const controls = {
    edit: jest.fn(),
    agree: jest.fn(),
    keep: jest.fn(),
    accept: jest.fn(),
  };
  beforeEach(() => jest.clearAllMocks());

  /** O card da quinta (T3–T6, sem sala no portal) com o que o app sabe. */
  const showRooms = (
    saved: RoomsMemory,
    now: Date,
    item: AttendedClassesSchedule = THURSDAY,
  ) => {
    const rooms: RoomControls = {
      ...controls,
      roomsFor: () => roomsOf(item, saved),
    };
    return renderWithProviders(
      <NextClassCard
        data={withRooms([item], saved)}
        now={now}
        onPress={onPress}
        rooms={rooms}
      />,
    );
  };
  const both = [room('5098 F'), room('LEE 09', T5)];
  const mine = memory({ notes: { [THURSDAY_KEY]: note({ segments: both }) } });

  it('offers to note the room nobody knows', async () => {
    await showRooms(memory(), at(13, 0, 15));
    expect(
      button(
        'Eletrônica I, 14:20 às 17:50, Sala não informada. Ver disciplinas em curso',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Ver no mapa' })).toBeNull();
    await fireEvent.press(button('Anotar sala de Eletrônica I'));
    expect(controls.edit).toHaveBeenCalledWith({
      task: 'note',
      subjectId: 'IME04-01388',
    });
  });

  it('says when the room changes, before and during the class', async () => {
    const { unmount } = await showRooms(mine, at(14, 0, 15));
    expect(
      button(
        'Eletrônica I, 14:20 às 17:50, Sala 5098 F, você anotou. Ver disciplinas em curso',
      ),
    ).toBeOnTheScreen();
    // o prédio é o mesmo: só o que muda aparece de novo
    expect(
      button(
        'Depois, às 16:10, em 2h10: LEE 09, 5º andar · Bloco F. Ver disciplinas em curso',
      ),
    ).toHaveTextContent(/16:10.*em 2h10.*Depois: LEE 09.*T5–T6 · 5º andar/);
    await fireEvent.press(button('Ver no mapa'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Mapa', {
      location:
        'Sala 5098 F (Pav. João Lyra Filho) / LEE 09 (Pav. João Lyra Filho)',
      subjectId: 'IME04-01388',
    });
    await unmount();

    // já na segunda sala: ela vira a do card, e a primeira some
    await showRooms(mine, at(16, 30, 15));
    expect(
      button(
        'Eletrônica I, 14:20 às 17:50, LEE 09, você anotou. Ver disciplinas em curso',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/Depois/)).toBeNull();
    await fireEvent.press(button('Ver no mapa'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Mapa', {
      location:
        'LEE 09 (Pav. João Lyra Filho) / Sala 5098 F (Pav. João Lyra Filho)',
      subjectId: 'IME04-01388',
    });
  });

  it('changes a room the student wrote', async () => {
    await showRooms(mine, at(14, 0, 15));
    expect(screen.getByText('Você anotou')).toBeOnTheScreen();
    await fireEvent.press(button('Trocar sala de Eletrônica I'));
    expect(controls.edit).toHaveBeenCalledWith({
      task: 'change',
      subjectId: 'IME04-01388',
    });
  });

  it('puts the question of the class before the button', async () => {
    await showRooms(
      memory({ days: [answers([option(both, 1)])] }),
      at(14, 0, 15),
    );
    expect(
      screen.getByText('Um colega da turma anotou. É isso?'),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Você anotou')).toBeNull();
    expect(
      screen.queryByRole('button', { name: /^(Anotar|Trocar) sala/ }),
    ).toBeNull();
  });

  it('marks the room that came from the class', async () => {
    await showRooms(
      memory({
        notes: {
          [THURSDAY_KEY]: note({ segments: both, origin: 'switched' }),
        },
      }),
      at(14, 0, 15),
    );
    expect(screen.getByText('Da turma')).toBeOnTheScreen();
  });

  it('shows the room that varies in one line', async () => {
    await showRooms(
      memory({
        notes: {
          [THURSDAY_KEY]: note({
            segments: [{ from: 860, rooms: ['5098 F', 'LEE 09'] }],
          }),
        },
      }),
      at(14, 0, 15),
    );
    expect(
      button(
        'Eletrônica I, 14:20 às 17:50, Sala 5098 F ou LEE 09, você anotou. Ver disciplinas em curso',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/Depois/)).toBeNull();
  });

  it('warns of the room the portal sent, with the answer first', async () => {
    await showRooms(mine, at(14, 0, 15), {
      ...THURSDAY,
      class: {
        ...THURSDAY.class,
        uerjLocation: 'Sala 6.029/F (Pav. João Lira Filho)',
      },
    });
    expect(
      button(
        'Eletrônica I, 14:20 às 17:50, Sala 6029 F. Ver disciplinas em curso',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'O Aluno Online informou 6029 F. Você tinha anotado 5098 F e LEE 09.',
      ),
    ).toBeOnTheScreen();
    expect(button('Certo')).toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: /^(Anotar|Trocar) sala/ }),
    ).toBeNull();
  });
});
