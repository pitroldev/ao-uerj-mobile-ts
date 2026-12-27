import React from 'react';
import { fireEvent, screen, userEvent } from '@testing-library/react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';

import { snackbar } from '@components/ui';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import type { RoomRequest } from '@root/modules/rooms/presentation/useRooms';
import { renderWithProviders } from '@root/test-utils/render';
import {
  answers,
  lesson,
  option,
  room,
  roomsFixture,
  T5,
  THURSDAY,
  THURSDAY_KEY,
  TUESDAY,
  TUESDAY_KEY,
} from '@root/test-utils/rooms';

import { RoomSheet } from '../RoomSheet';

let mockRooms: ReturnType<typeof roomsFixture>;
jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useAppServices: () => ({ rooms: mockRooms }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const ELECTRONICS = 'IME04-01388';
const PORTAL = [TUESDAY, THURSDAY];
const PHYSICS = lesson({ id: 'IME02-00778', name: 'Física', day: 5 });

let list: jest.Mock;
let answer: jest.Mock;
const onClose = jest.fn();
const success = jest.spyOn(snackbar, 'success');
const failure = jest.spyOn(snackbar, 'error');

beforeEach(() => {
  jest.clearAllMocks();
  list = jest.fn(async () => []);
  answer = jest.fn(async () => undefined);
  mockRooms = roomsFixture({ server: { list, answer } });
});
afterEach(() => snackbar.hide());

async function open(
  request: Partial<RoomRequest> = {},
  portal: AttendedClassesSchedule[] = PORTAL,
) {
  await mockRooms.load();
  await mockRooms.refresh(portal);
  const { memory, canShare } = mockRooms.getSnapshot();
  return renderWithProviders(
    <RoomSheet
      visible
      request={{ task: 'note', subjectId: ELECTRONICS, ...request }}
      portal={portal}
      memory={memory}
      canShare={canShare}
      onClose={onClose}
    />,
  );
}

const field = (day: string, extra = '') =>
  screen.getByLabelText(`Sala de ${day}, 14:20${extra}`);
const type = (day: string, text: string, extra?: string) =>
  fireEvent.changeText(field(day, extra), text);
const press = (name: string | RegExp) =>
  userEvent.press(screen.getByRole('button', { name }));
const chip = (name: string) => screen.queryByRole('togglebutton', { name });
const pick = (name: string) => userEvent.press(chip(name)!);
const button = (name: string) => screen.getByRole('button', { name });
const notes = () => mockRooms.getSnapshot().memory.notes;

it('uses the room of one day for the others, and gives it to the class', async () => {
  await open();
  expect(
    screen.getByRole('header', { name: 'Anotar salas' }),
  ).toBeOnTheScreen();
  expect(screen.getByText('Copie do mural. Ex.: 5098 F')).toBeOnTheScreen();
  expect(button('Salvar para a turma')).toBeDisabled();

  await type('terça', '5098 F');
  expect(screen.getByText('5º andar · Bloco F')).toBeOnTheScreen();
  expect(field('quinta')).toHaveDisplayValue('5098 F');
  expect(screen.getByText('Igual à terça')).toBeOnTheScreen();
  expect(
    screen.getByText('A turma vê a sala, não quem anotou.'),
  ).toBeOnTheScreen();

  await press('Salvar para a turma');
  expect(notes()).toMatchObject({
    [TUESDAY_KEY]: { segments: [room('5098 F')], shared: true },
    [THURSDAY_KEY]: { segments: [room('5098 F')], shared: true },
  });
  expect(answer).toHaveBeenCalledTimes(1);
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(success).toHaveBeenLastCalledWith(
    'Sala anotada. A turma já vê.',
    undefined,
  );
});

it('keeps a room only for the student', async () => {
  await open();
  await type('terça', 'Sala do DA');
  // sem número, a sala não vai para a turma
  expect(screen.getByText('Sem número, fica só para você.')).toBeOnTheScreen();
  expect(button('Salvar para a turma')).toBeDisabled();
  await press('Só para mim');
  expect(answer).not.toHaveBeenCalled();
  expect(notes()[TUESDAY_KEY]).toMatchObject({ shared: false });
  expect(success).toHaveBeenLastCalledWith(
    'Sala anotada, só para você.',
    undefined,
  );
});

it('stays on the phone when the class cannot see it', async () => {
  mockRooms = roomsFixture();
  await open();
  expect(screen.getByText('Fica só neste celular.')).toBeOnTheScreen();
  expect(
    screen.queryByRole('button', { name: 'Salvar para a turma' }),
  ).toBeNull();
  await type('terça', '5098 F');
  await press('Salvar');
  expect(notes()[THURSDAY_KEY]).toMatchObject({ shared: false });
});

it('asks for the block that is missing', async () => {
  await open();
  await fireEvent(field('terça'), 'focus');
  await type('terça', '5098');
  expect(screen.getByText('5º andar. Qual é o bloco?')).toBeOnTheScreen();
  // é uma pergunta, não um erro: quem não sabe o bloco também anota
  expect(button('Salvar para a turma')).toBeEnabled();
  await pick('Bloco F');
  expect(field('terça')).toHaveDisplayValue('5098 F');
  expect(chip('Bloco F')).toBeNull();
});

it('leaves the question in view when a short screen has the keyboard open', async () => {
  const keyboard = (height: number) =>
    jest.mocked(useKeyboardState).mockImplementation(((
      selector: (state: object) => unknown,
    ) =>
      selector({
        isVisible: height > 0,
        height,
      })) as typeof useKeyboardState);
  const save = () =>
    screen.queryByRole('button', { name: 'Salvar para a turma' });
  // a janela dos testes: 1334 de altura, com a letra em dobro
  keyboard(300);
  await open();
  await type('terça', '5098');
  expect(save()).toBeEnabled();

  keyboard(500);
  await type('terça', '5099');
  expect(save()).toBeNull();
  expect(screen.getByText('5º andar. Qual é o bloco?')).toBeOnTheScreen();

  keyboard(0);
  await type('terça', '5098');
  expect(save()).toBeEnabled();
});

it('does not save a room that does not exist', async () => {
  await open();
  await type('terça', '5098 G');
  expect(
    screen.getByText('Os blocos do pavilhão vão de A a F.'),
  ).toBeOnTheScreen();
  expect(button('Salvar para a turma')).toBeDisabled();
  expect(button('Só para mim')).toBeDisabled();
});

describe('more than one room in a class', () => {
  it('adds the second room at the next slot, and moves it', async () => {
    await open();
    await type('terça', '5098 F');
    await press('Outra sala: quinta, 14:20');
    await type('quinta', 'LEE 09', ', segunda sala');
    expect(button('A partir das 16:10. Trocar')).toBeExpanded();
    await pick('Muda às 17:00');
    await press('Salvar para a turma');
    expect(notes()[THURSDAY_KEY].segments).toEqual([
      room('5098 F'),
      room('LEE 09', 1020),
    ]);
    // a terça tem dois tempos, e continua com a sala dela
    expect(notes()[TUESDAY_KEY].segments).toEqual([room('5098 F')]);
  });

  it('shows both when the room varies', async () => {
    await open();
    await type('terça', '5098 F');
    await press('Outra sala: terça, 14:20');
    await type('terça', 'LEE 09', ', segunda sala');
    await pick('Varia, sem hora certa');
    expect(screen.getByText('Aparecem as duas.')).toBeOnTheScreen();
    expect(button('Uma sala ou outra. Trocar')).toBeOnTheScreen();
    await press('Salvar para a turma');
    expect(notes()[TUESDAY_KEY].segments).toEqual([
      { from: 860, rooms: ['5098 F', 'LEE 09'] },
    ]);
  });

  it('takes the second room out', async () => {
    await open();
    await type('quinta', '5098 F');
    await press('Outra sala: quinta, 14:20');
    await press('Tirar esta sala');
    expect(
      screen.queryByLabelText('Sala de quinta, 14:20, segunda sala'),
    ).toBeNull();
    expect(button('Outra sala: quinta, 14:20')).toBeOnTheScreen();
  });
});

it('leaves the other subjects closed, and saves only what was seen', async () => {
  list.mockResolvedValue([
    {
      subject: '778',
      classNumber: 1,
      day: 5,
      start: 860,
      options: [option([room('3021 F')], 2)],
    },
  ]);
  await open({}, [...PORTAL, PHYSICS]);
  expect(button('Física, Sex, 14:20. 3021 F')).toBeOnTheScreen();
  await type('terça', '5098 F');
  await press('Salvar para a turma');
  // a sala de um colega numa disciplina fechada não vira resposta dele
  expect(Object.keys(notes())).toEqual([TUESDAY_KEY, THURSDAY_KEY]);
});

it('notes the rooms of several subjects at once', async () => {
  await open({}, [...PORTAL, PHYSICS]);
  await type('terça', '5098 F');
  await press('Física, Sex, 14:20. Anotar');
  expect(button('Eletrônica I, Ter e qui, 14:20. 5098 F')).toBeOnTheScreen();
  await type('sexta', '3021 F');
  await press('Salvar para a turma');
  expect(Object.keys(notes())).toHaveLength(3);
  expect(success).toHaveBeenLastCalledWith(
    'Salas anotadas. A turma já vê.',
    undefined,
  );
});

it('erases what the student had written', async () => {
  await mockRooms.load();
  await mockRooms.save(
    [
      {
        key: TUESDAY_KEY,
        segments: [room('5098 F')],
        official: '',
      },
    ],
    true,
  );
  await open({ task: 'change' });
  expect(screen.getByRole('header', { name: 'Trocar sala' })).toBeOnTheScreen();
  await type('terça', '');
  await press('Salvar para a turma');
  expect(notes()[TUESDAY_KEY]).toBeUndefined();
  expect(success).toHaveBeenLastCalledWith('Sala apagada.', undefined);
});

it('corrects from the room a colleague wrote', async () => {
  list.mockResolvedValue([
    answers([option([room('5098 F'), room('LEE 09', T5)], 1)]),
  ]);
  await open({ task: 'correct' });
  expect(
    screen.getByRole('header', { name: 'Corrigir a sala' }),
  ).toBeOnTheScreen();
  expect(field('quinta')).toHaveDisplayValue('5098 F');
  await type('quinta', 'LEE 11', ', segunda sala');
  await press('Salvar para a turma');
  expect(success).toHaveBeenLastCalledWith(
    'Corrigido. A turma já vê.',
    undefined,
  );
  expect(notes()[THURSDAY_KEY]).toMatchObject({
    segments: [room('5098 F'), room('LEE 11', T5)],
  });
});

it('offers the rooms the portal sent without the day', async () => {
  const location =
    'Sala 5.098/F (Pav. João Lira Filho) / LEE 09 (Pav. João Lira Filho)';
  await open({ task: 'days' }, [
    lesson({ location }),
    lesson({ day: 4, location }),
  ]);
  expect(
    screen.getByRole('header', { name: 'Sala de cada dia' }),
  ).toBeOnTheScreen();
  await pick('Sala de terça, 14:20: 5098 F');
  // cada sala é de um dia: não copia
  expect(field('quinta')).toHaveDisplayValue('');
  await pick('Sala de quinta, 14:20: LEE 09');
  await press('Salvar para a turma');
  expect(notes()).toMatchObject({
    [TUESDAY_KEY]: { segments: [room('5098 F')] },
    [THURSDAY_KEY]: { segments: [room('LEE 09')] },
  });
});

it('stays open when the phone could not keep the room', async () => {
  await open();
  await type('terça', '5098 F');
  jest.spyOn(mockRooms, 'save').mockRejectedValueOnce(new Error('disco'));
  await press('Salvar para a turma');
  expect(failure).toHaveBeenCalledWith(
    'Não foi possível guardar a sala.',
    'Tente de novo.',
  );
  expect(onClose).not.toHaveBeenCalled();
  expect(field('terça')).toHaveDisplayValue('5098 F');
  expect(button('Salvar para a turma')).toBeEnabled();
});
