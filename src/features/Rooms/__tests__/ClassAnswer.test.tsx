import React from 'react';
import { screen, userEvent } from '@testing-library/react-native';

import {
  roomsOf,
  type ClassRooms,
  type RoomOption,
} from '@root/modules/rooms/domain/rooms';
import type { RoomControls } from '@root/modules/rooms/presentation/useRooms';
import { renderWithProviders } from '@root/test-utils/render';
import {
  answers,
  lesson,
  memory,
  note,
  option,
  room,
  T5,
  THURSDAY,
  THURSDAY_KEY,
} from '@root/test-utils/rooms';

import { ClassAnswer } from '../ClassAnswer';
import { RoomNews } from '../RoomNews';

const ID = 'IME04-01388';
const controls = {
  roomsFor: jest.fn(),
  edit: jest.fn(),
  agree: jest.fn(),
  keep: jest.fn(),
  accept: jest.fn(),
} satisfies RoomControls;
beforeEach(() => jest.clearAllMocks());

const roomsWith = (
  options: RoomOption[],
  fields: Parameters<typeof memory>[0] = {},
  item = THURSDAY,
) =>
  roomsOf(
    item,
    memory({ days: options.length ? [answers(options)] : [], ...fields }),
  ) as ClassRooms;
const press = (name: string) =>
  userEvent.press(screen.getByRole('button', { name }));

describe('what the class says of the room', () => {
  const show = (rooms: ClassRooms) =>
    renderWithProviders(
      <ClassAnswer rooms={rooms} subjectId={ID} controls={controls} />,
    );

  it('asks when only one colleague wrote it', async () => {
    const rooms = roomsWith([option([room('5098 F')], 1)]);
    await show(rooms);
    expect(
      screen.getByText('Um colega da turma anotou. É isso?'),
    ).toBeOnTheScreen();
    await press('É isso: confirmar a sala');
    expect(controls.agree).toHaveBeenCalledWith(rooms, rooms);
    await press('Corrigir a sala');
    expect(controls.edit).toHaveBeenCalledWith({
      task: 'correct',
      subjectId: ID,
    });
  });

  it('counts who confirmed, and stops asking', async () => {
    await show(roomsWith([option([room('5098 F')], 5)]));
    expect(screen.getByText('5 colegas confirmaram')).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('says when the student confirmed', async () => {
    await show(
      roomsWith([], {
        notes: { [THURSDAY_KEY]: note({ origin: 'confirmed' }) },
      }),
    );
    expect(screen.getByText('Você confirmou')).toBeOnTheScreen();
  });

  it('shows the answers when the class is split', async () => {
    const both = option([room('5098 F'), room('LEE 09', T5)], 2);
    const rooms = roomsWith([both, option([room('5098 F')], 2)]);
    await show(rooms);
    expect(
      screen.getByText('A turma se dividiu. Qual é a certa?'),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Só 5098 F, 2 colegas' }),
    ).toBeOnTheScreen();
    await press('5098 F, depois LEE 09, 2 colegas');
    expect(controls.agree).toHaveBeenCalledWith(
      rooms,
      expect.objectContaining({ segments: both.segments }),
    );
  });

  it('says nothing of a room the student wrote', async () => {
    await show(roomsWith([], { notes: { [THURSDAY_KEY]: note() } }));
    expect(screen.queryByText(/turma|confirm/i)).toBeNull();
  });
});

describe('when another room arrives', () => {
  const show = (rooms: ClassRooms) =>
    renderWithProviders(
      <RoomNews rooms={rooms} subjectId={ID} controls={controls} />,
    );

  it('uses the room of the portal, and lets the student keep theirs', async () => {
    const rooms = roomsWith(
      [],
      { notes: { [THURSDAY_KEY]: note() } },
      lesson({
        day: 4,
        end: 1070,
        location: 'Sala 6029 F (Pav. João Lira Filho)',
      }),
    );
    await show(rooms);
    expect(
      screen.getByText(
        'O Aluno Online informou 6029 F. Você tinha anotado 5098 F.',
      ),
    ).toBeOnTheScreen();
    await press('Certo');
    expect(controls.accept).toHaveBeenCalledWith(rooms);
    await press('Manter a sala que eu anotei');
    expect(controls.keep).toHaveBeenCalledWith(rooms);
  });

  it('asks before using the room of the class', async () => {
    const rooms = roomsWith([option([room('6029 F')], 3)], {
      notes: { [THURSDAY_KEY]: note() },
    });
    await show(rooms);
    expect(
      screen.getByText('3 colegas anotaram 6029 F. A sala mudou?'),
    ).toBeOnTheScreen();
    await press('Usar 6029 F');
    expect(controls.agree).toHaveBeenCalledWith(
      rooms,
      expect.objectContaining({ segments: [room('6029 F')] }),
      'switched',
    );
  });

  it('asks for the day when the portal sent two rooms', async () => {
    await show(
      roomsWith([], {}, lesson({ day: 4, location: 'Sala 5.098/F / LEE 09' })),
    );
    expect(
      screen.getByText('O Aluno Online mandou 2 salas sem dizer o dia.'),
    ).toBeOnTheScreen();
    await press('Dizer a sala de cada dia');
    expect(controls.edit).toHaveBeenCalledWith({ task: 'days', subjectId: ID });
  });

  it('says nothing when the room is the one the student wrote', async () => {
    await show(roomsWith([], { notes: { [THURSDAY_KEY]: note() } }));
    expect(screen.queryByRole('button')).toBeNull();
  });
});
