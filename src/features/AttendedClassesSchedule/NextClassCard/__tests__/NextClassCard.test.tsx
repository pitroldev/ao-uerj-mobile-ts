import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@root/test-utils/render';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import type { Evaluation } from '@root/modules/evaluations/domain/evaluations';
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
