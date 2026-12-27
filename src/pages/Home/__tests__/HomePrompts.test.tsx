import React from 'react';
import {
  fireEvent,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';

import { version } from '@/package.json';
import { snackbar } from '@components/ui';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import {
  CAMPUS_KEY,
  type CampusChoice,
} from '@root/modules/campus/domain/campusChoice';
import {
  createTestQueryClient,
  renderWithProviders,
} from '@root/test-utils/render';
import { HomePrompts } from '../components/HomePrompts';

const lesson = (id: string): AttendedClassesSchedule => ({
  class: {
    id,
    name: id,
    class: '1',
    avaLocation: '',
    uerjLocation: 'Sala 12',
    status: 'ACTIVE',
  },
  dayAlias: 'Seg',
  dayNumber: 1,
  subject_id: id,
  periodAlias: 'N1',
  startTimeAlias: '',
  endTimeAlias: '',
  start_time_in_minutes: 1080,
  end_time_in_minutes: 1180,
});
const FFP = ['FFP04-09757', 'FFP04-09758', 'FFP01-09755'].map(lesson);
const CAXIAS = ['FEBF07-15370', 'FEBF06-15368'].map(lesson);

const INTRO = 'Funcionalidades exclusivas';
const LIST = 'Qual é o seu campus?';
const ASK_FFP = 'Você estuda em São Gonçalo?';

let mockSaved: CampusChoice | null;
/** A versão cuja apresentação o aluno já viu. */
let mockSeen: string;
const mockWrite = jest.fn(
  async (_scope: string, _key: string, _value: unknown) => undefined,
);
jest.mock('@root/app/providers/AppServicesProvider', () => {
  const account = { scope: 's', name: 'MARINA', period: '2026.2' };
  const services = {
    preferences: {
      read: async (_scope: string, key: string) =>
        key === 'campus' ? mockSaved : mockSeen,
      write: (scope: string, key: string, value: unknown) =>
        mockWrite(scope, key, value),
    },
    get companion() {
      return mockCompanion;
    },
    notifications: {
      settings: {
        subscribe: () => () => undefined,
        getSnapshot: () => mockNotifications,
      },
    },
  };
  return { useAppServices: () => services, useIdentity: () => ({ account }) };
});
const mockCompanion = { supported: false };
const mockNotifications = { supported: false, backgroundChecks: false };
let mockFocused: boolean;
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockFocused,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const saved = () =>
  mockWrite.mock.calls.find(([, key]) => key === CAMPUS_KEY)?.[2];

const setup = (
  data: AttendedClassesSchedule[] | undefined,
  isLoading = false,
) =>
  renderWithProviders(<HomePrompts schedule={{ data, isLoading }} />, {
    queryClient: createTestQueryClient(),
  });

beforeEach(() => {
  mockSaved = null;
  mockSeen = '0.0.0';
  mockCompanion.supported = false;
  mockFocused = true;
  mockWrite.mockClear();
});

it('confirms the campus of the classes, and only then presents what is new', async () => {
  const success = jest.spyOn(snackbar, 'success').mockClear();
  await setup(FFP);
  const user = userEvent.setup();
  expect(
    await screen.findByRole('header', { name: ASK_FFP }),
  ).toBeOnTheScreen();
  expect(
    screen.getByText(
      'Vimos pelas suas aulas. O app usa isso para mostrar só o que é do seu campus.',
    ),
  ).toBeOnTheScreen();
  // uma folha por vez
  expect(screen.queryByRole('header', { name: INTRO })).toBeNull();
  await user.press(screen.getByRole('button', { name: 'Sim' }));
  expect(await screen.findByRole('header', { name: INTRO })).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: ASK_FFP })).toBeNull();
  expect(saved()).toEqual({ campus: 'sao-goncalo', declined: [] });
  // por cima da apresentação, o aviso cobriria o "Entendi"
  expect(success).not.toHaveBeenCalled();
  await user.press(screen.getByRole('button', { name: 'Entendi' }));
  await waitFor(() =>
    expect(success).toHaveBeenCalledWith(
      'Campus: São Gonçalo',
      'Para trocar, abra o menu.',
    ),
  );
  expect(success).toHaveBeenCalledTimes(1);
});

it('says where to change the campus at once when there is nothing new', async () => {
  mockSeen = version;
  const success = jest.spyOn(snackbar, 'success').mockClear();
  await setup(FFP);
  await userEvent
    .setup()
    .press(await screen.findByRole('button', { name: 'Sim' }));
  await waitFor(() =>
    expect(success).toHaveBeenCalledWith(
      'Campus: São Gonçalo',
      'Para trocar, abra o menu.',
    ),
  );
  expect(screen.queryAllByRole('header')).toHaveLength(0);
});

it('lists the nine campuses under "Outro campus", with nothing marked', async () => {
  await setup(FFP);
  const user = userEvent.setup();
  await user.press(await screen.findByRole('button', { name: 'Outro campus' }));
  expect(await screen.findByRole('header', { name: LIST })).toBeOnTheScreen();
  const options = screen.getAllByRole('radio');
  expect(options).toHaveLength(9);
  for (const option of options) expect(option).not.toBeChecked();
  await user.press(screen.getByRole('radio', { name: /^Maracanã/ }));
  await waitFor(() =>
    expect(saved()).toEqual({
      campus: 'maracana',
      declined: ['sao-goncalo'],
    }),
  );
});

it('opens the list at once when the classes do not say the campus', async () => {
  await setup([]);
  expect(await screen.findByRole('header', { name: LIST })).toBeOnTheScreen();
  expect(
    screen.getByText('O app usa isso para mostrar só o que é do seu campus.'),
  ).toBeOnTheScreen();
  expect(screen.queryByText(/Vimos pelas suas aulas/)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Sim' })).toBeNull();
});

it('keeps the guess, without a message, when the student closes the question', async () => {
  const success = jest.spyOn(snackbar, 'success').mockClear();
  await setup(FFP);
  await screen.findByRole('header', { name: ASK_FFP });
  await fireEvent.press(screen.getByRole('button', { name: 'Fechar' }));
  await waitFor(() =>
    expect(saved()).toEqual({ campus: 'sao-goncalo', declined: [] }),
  );
  expect(await screen.findByRole('header', { name: INTRO })).toBeOnTheScreen();
  expect(success).not.toHaveBeenCalled();
});

it('does not ask who already answered, nor changes the campus alone', async () => {
  mockSaved = { campus: 'sao-goncalo', declined: [] };
  const answered = await setup([...FFP, ...CAXIAS]);
  expect(await screen.findByRole('header', { name: INTRO })).toBeOnTheScreen();
  expect(saved()).toBeUndefined();
  await answered.unmount();
  // o período inteiro em outro campus: pergunta de novo, uma vez
  const moved = await setup(CAXIAS);
  expect(
    await screen.findByRole('header', {
      name: 'Você estuda em Duque de Caxias?',
    }),
  ).toBeOnTheScreen();
  await moved.unmount();
  mockSaved = { campus: 'sao-goncalo', declined: ['caxias'] };
  await setup(CAXIAS);
  expect(await screen.findByRole('header', { name: INTRO })).toBeOnTheScreen();
});

it.each([
  ['maracana', [/^Agora no campus, novo\. Elevador parado/, /^Companhia/]],
  ['sao-goncalo', [/^Agora no campus, novo\. Fila do bandejão/]],
  ['resende', []],
] as const)(
  'presents only what exists at the campus (%s)',
  async (campus, labels) => {
    mockCompanion.supported = true;
    mockSaved = { campus, declined: [] };
    await setup([]);
    expect(
      await screen.findByLabelText(/^Plano até a formatura, novo/),
    ).toBeOnTheScreen();
    expect(
      screen.queryAllByLabelText(/^(Agora no campus|Companhia agora), novo/),
    ).toHaveLength(labels.length);
    for (const label of labels)
      expect(screen.getByLabelText(label)).toBeOnTheScreen();
  },
);

it('waits for the schedule, but presents what is new when it fails', async () => {
  const view = await setup(undefined, true);
  // dá tempo de as duas preferências serem lidas
  await waitFor(() => expect(mockWrite).not.toHaveBeenCalled());
  expect(screen.queryAllByRole('header')).toHaveLength(0);
  await view.rerender(
    <HomePrompts schedule={{ data: undefined, isLoading: false }} />,
  );
  expect(await screen.findByRole('header', { name: INTRO })).toBeOnTheScreen();
  // a grade chega com a apresentação aberta: a pergunta espera ela fechar
  await view.rerender(
    <HomePrompts schedule={{ data: FFP, isLoading: false }} />,
  );
  expect(screen.queryByRole('header', { name: ASK_FFP })).toBeNull();
  await userEvent
    .setup()
    .press(screen.getByRole('button', { name: 'Entendi' }));
  expect(
    await screen.findByRole('header', { name: ASK_FFP }),
  ).toBeOnTheScreen();
});

it('asks nothing while another screen is in front', async () => {
  mockFocused = false;
  const view = await setup(FFP);
  expect(screen.queryAllByRole('header')).toHaveLength(0);
  mockFocused = true;
  await view.rerender(
    <HomePrompts schedule={{ data: FFP, isLoading: false }} />,
  );
  expect(
    await screen.findByRole('header', { name: ASK_FFP }),
  ).toBeOnTheScreen();
});
