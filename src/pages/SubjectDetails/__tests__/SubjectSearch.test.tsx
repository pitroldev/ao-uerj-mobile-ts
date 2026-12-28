import React from 'react';
import {
  fireEvent,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';
import type { QueryClient } from '@tanstack/react-query';

import { AppError } from '@root/shared/errors/AppError';
import type {
  AttendedClassesSchedule,
  CurriculumSubject,
  SubjectInfo,
  SubjectsTaken,
  UniversalSubject,
} from '@root/modules/academics/domain/models';
import { academicKeys } from '@root/modules/academics/presentation/queryKeys';
import {
  createTestQueryClient,
  renderWithProviders,
} from '@root/test-utils/render';
import { headerStore } from '@templates/Header';
import { SubjectDetailPage } from '../SubjectDetails';

const mockRecords = {
  getSubjectDetails: jest.fn(),
  getCurriculum: jest.fn(),
  getHistory: jest.fn(),
  getSchedule: jest.fn(),
  getUniversalSubjects: jest.fn(),
};
const mockNavigation = { navigate: jest.fn(), setParams: jest.fn() };
let mockParams: { subjectId?: string } | undefined;

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@services/rootNavigation', () => ({
  isNavigationReady: () => false,
  getCurrentRouteName: () => undefined,
  toggleDrawer: jest.fn(),
  navigate: jest.fn(),
}));
jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
    useNavigation: () => mockNavigation,
    useRoute: () => ({ params: mockParams }),
  };
});
const mockIdentityState = {
  status: 'signedIn',
  account: { scope: 's', name: 'Marina', matricula: '1', period: '2026.2' },
};
jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useIdentity: () => mockIdentityState,
  useAppServices: () => ({
    academicRecords: mockRecords,
    identity: {
      settled: () => Promise.resolve(),
      getSnapshot: () => mockIdentityState,
    },
    notifications: { seatAlerts: null },
  }),
}));

const course = (
  id: string,
  name: string,
  extra: Partial<CurriculumSubject> = {},
): CurriculumSubject => ({
  id,
  name,
  type: 'MANDATORY',
  period: 6,
  credits: 4,
  workload: 60,
  minimum_credits: null,
  alreadyTaken: false,
  ...extra,
});
const CURRICULUM = [
  course('IME02-10880', 'Computação Gráfica'),
  course('IME02-10905', 'Ética e Computação', { period: 7 }),
  course('IME02-10802', 'Fundamentos da Computação', { period: 1 }),
  course('IME02-11032', 'Computação em Nuvem', {
    period: null,
    type: 'RESTRICTED',
  }),
];
const HISTORY = [
  {
    id: 'IME02-10802',
    name: 'Fundamentos da Computação',
    period: '2024.1',
    grade: 9.1,
    status: 'APPROVED',
  },
] as SubjectsTaken[];
const SCHEDULE = [
  { subject_id: '10905', class: { id: 'IME02-10905', status: '' } },
] as AttendedClassesSchedule[];
const UNIVERSAL: UniversalSubject[] = [
  {
    id: 'EDU01-04410',
    name: 'Computação na Educação',
    type: 'UNIVERSAL',
    credits: 2,
    workload: 30,
  },
];
const RECENT: SubjectInfo = {
  id: 'IME02-10871',
  name: 'Compiladores',
  credits: 4,
  workload: 60,
};
const NOT_FOUND =
  'Nada com esse nome no seu curso nem nas universais. De outro curso, use o código.';

let client: QueryClient;

const renderPage = async () => {
  await renderWithProviders(<SubjectDetailPage />, { queryClient: client });
  return userEvent.setup();
};
const field = () => screen.getByLabelText('Nome ou código da disciplina');
const rows = () =>
  screen
    .getAllByRole('button')
    .map(({ props }) => props.accessibilityLabel)
    .filter(label => label !== 'Limpar');

beforeEach(() => {
  client = createTestQueryClient();
  mockParams = undefined;
  mockRecords.getCurriculum.mockResolvedValue(CURRICULUM);
  mockRecords.getHistory.mockResolvedValue(HISTORY);
  mockRecords.getSchedule.mockResolvedValue(SCHEDULE);
  mockRecords.getUniversalSubjects.mockResolvedValue(UNIVERSAL);
});

afterEach(() => {
  client.clear();
  headerStore.setBack(null);
});

it('finds by the name, and says what the student did of each one', async () => {
  const user = await renderPage();
  // a lista das universais é grande: só com a busca
  expect(mockRecords.getUniversalSubjects).not.toHaveBeenCalled();
  await user.type(field(), 'computacao');

  expect(
    await screen.findByRole('header', { name: 'Universais' }),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole('header', { name: 'Do seu curso' }),
  ).toBeOnTheScreen();
  expect(rows()).toEqual([
    'Ética e Computação, IME02-10905, 7º período, Cursando',
    'Computação Gráfica, IME02-10880, 6º período, Falta',
    'Computação em Nuvem, IME02-11032, 4 créditos, Eletiva',
    'Fundamentos da Computação, IME02-10802, 1º período, Feita · 9,1',
    'Computação na Educação, EDU01-04410, 2 créditos',
  ]);

  await user.press(screen.getByRole('button', { name: /^Computação Gráfica/ }));
  expect(mockNavigation.navigate).toHaveBeenCalledWith(
    'Pesquisa de Disciplinas',
    { subjectId: '10880', sourceRoute: undefined },
  );
});

it('keeps the search when the student comes back from a subject', async () => {
  const user = await renderPage();
  await user.type(field(), 'grafica');
  expect(await screen.findByText('Falta')).toBeOnTheScreen();

  mockRecords.getSubjectDetails.mockResolvedValue(RECENT);
  mockParams = { subjectId: '10880' };
  await screen.rerender(<SubjectDetailPage />);
  expect(
    await screen.findByRole('header', { name: 'Compiladores' }),
  ).toBeOnTheScreen();

  mockParams = undefined;
  await screen.rerender(<SubjectDetailPage />);
  expect(field()).toHaveDisplayValue('grafica');
  expect(await screen.findByText('Falta')).toBeOnTheScreen();
});

it('looks for a code of another course at the Aluno Online', async () => {
  const user = await renderPage();
  await user.type(field(), 'fen03-05120');
  await user.press(
    await screen.findByRole('button', {
      name: /^Buscar o código FEN03-05120/,
    }),
  );
  expect(mockNavigation.navigate).toHaveBeenCalledWith(
    'Pesquisa de Disciplinas',
    { subjectId: '5120', sourceRoute: undefined },
  );

  // o código que a lista já tem não aparece duas vezes
  await user.clear(field());
  await user.type(field(), '10880');
  expect(await screen.findByText('Falta')).toBeOnTheScreen();
  expect(screen.queryByText(/^Buscar o código/)).not.toBeOnTheScreen();
});

it('opens a whole code or the only match from the keyboard', async () => {
  const user = await renderPage();
  await user.type(field(), 'computacao');
  await screen.findByRole('header', { name: 'Universais' });
  await fireEvent(field(), 'submitEditing');
  expect(mockNavigation.navigate).not.toHaveBeenCalled();

  await user.clear(field());
  await user.type(field(), 'ética');
  await fireEvent(field(), 'submitEditing');
  expect(mockNavigation.navigate).toHaveBeenLastCalledWith(
    'Pesquisa de Disciplinas',
    { subjectId: '10905', sourceRoute: undefined },
  );

  await user.clear(field());
  await user.type(field(), '01388');
  await fireEvent(field(), 'submitEditing');
  expect(mockNavigation.navigate).toHaveBeenLastCalledWith(
    'Pesquisa de Disciplinas',
    { subjectId: '1388', sourceRoute: undefined },
  );
});

it('says there is nothing only after reading every list', async () => {
  let answer: (list: UniversalSubject[]) => void = () => undefined;
  mockRecords.getUniversalSubjects.mockReturnValue(
    new Promise<UniversalSubject[]>(resolve => {
      answer = resolve;
    }),
  );
  const user = await renderPage();
  await user.type(field(), 'astrofísica');
  expect(
    await screen.findByLabelText('Carregando disciplinas…'),
  ).toBeOnTheScreen();
  expect(screen.queryByText(NOT_FOUND)).not.toBeOnTheScreen();

  answer(UNIVERSAL);
  expect(await screen.findByText(NOT_FOUND)).toBeOnTheScreen();
});

it('says which list did not load, and reads it again', async () => {
  mockRecords.getUniversalSubjects.mockRejectedValue(
    new AppError('PORTAL_LAYOUT_CHANGED'),
  );
  const user = await renderPage();
  await user.type(field(), 'astrofísica');
  expect(
    await screen.findByText('As universais não carregaram.'),
  ).toBeOnTheScreen();
  expect(screen.queryByText(NOT_FOUND)).not.toBeOnTheScreen();

  mockRecords.getUniversalSubjects.mockResolvedValue(UNIVERSAL);
  await user.press(screen.getByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByText(NOT_FOUND)).toBeOnTheScreen();
  expect(mockRecords.getCurriculum).toHaveBeenCalledTimes(1);
});

it('explains a blocked portal and still takes a code', async () => {
  const blocked = new AppError('POSSIBLY_BLOCKED');
  for (const read of [
    mockRecords.getCurriculum,
    mockRecords.getHistory,
    mockRecords.getSchedule,
    mockRecords.getUniversalSubjects,
  ])
    read.mockRejectedValue(blocked);
  const user = await renderPage();
  await user.type(field(), '01388');
  expect(
    await screen.findByText('Aluno Online bloqueado pela UERJ.'),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: /^Buscar o código 01388/ }),
  ).toBeOnTheScreen();
});

it('lists the recent searches while the field is empty', async () => {
  client.setQueryData(academicKeys.details('s', '2026.2', '10871'), RECENT);
  const user = await renderPage();
  expect(
    screen.getByRole('header', { name: 'Pesquisas recentes' }),
  ).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: /^Compiladores/ }));
  expect(mockNavigation.navigate).toHaveBeenCalledWith(
    'Pesquisa de Disciplinas',
    { subjectId: '10871', sourceRoute: undefined },
  );
});

it('keeps the subjects of the schedule out of the recent searches', async () => {
  // a tela da disciplina em curso também salva a página dela
  client.setQueryData(academicKeys.details('s', '2026.2', '10871'), RECENT);
  client.setQueryData(academicKeys.details('s', '2026.2', '10905'), {
    ...RECENT,
    id: 'IME02-10905',
    name: 'Ética e Computação',
  });
  await renderPage();
  await waitFor(() =>
    expect(
      screen.queryByRole('button', { name: /^Ética e Computação/ }),
    ).toBeNull(),
  );
  expect(
    screen.getByRole('button', { name: /^Compiladores/ }),
  ).toBeOnTheScreen();
});

it('tells what to write when nothing was opened yet', async () => {
  await renderPage();
  expect(
    screen.getByText('Escreva o nome ou o código da disciplina.'),
  ).toBeOnTheScreen();
});
