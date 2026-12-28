import React from 'react';
import { AppState } from 'react-native';
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import type { QueryClient } from '@tanstack/react-query';

import { snackbar } from '@components/ui';
import type { SubjectInfo } from '@root/modules/academics/domain/models';
import { academicKeys } from '@root/modules/academics/presentation/queryKeys';
import type { PermissionState } from '@root/modules/notifications/application/ports';
import { createStore } from '@root/modules/notifications/application/__tests__/fakes';
import {
  createSeatServer,
  MINUTE,
  NOW,
  openSeat,
  seatAlert,
} from '@root/modules/seat-alerts/application/__tests__/fakes';
import { SavedSeatAlerts } from '@root/modules/seat-alerts/application/SavedSeatAlerts';
import { SeatAlerts } from '@root/modules/seat-alerts/application/SeatAlerts';
import {
  classSeats,
  SeatAlertLimitError,
  type SeatAlert,
} from '@root/modules/seat-alerts/domain/seatAlerts';
import { AppError } from '@root/shared/errors/AppError';
import {
  createTestQueryClient,
  renderWithProviders,
} from '@root/test-utils/render';
import { SubjectDetailPage } from '../SubjectDetails';

const mockGetSubjectDetails = jest.fn();
const mockNothing = async () => [];
const mockNavigation = { navigate: jest.fn(), setParams: jest.fn() };
const mockNow = new Date(2026, 9, 16, 14, 0);
let mockParams: { subjectId?: string } | undefined;
let mockSeatAlerts: SeatAlerts | null;
let mockDisabled: string[];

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
jest.mock('@features/AttendedClassesSchedule/useNow', () => ({
  useNow: () => mockNow,
}));
jest.mock('@root/modules/delivery/presentation/DeliveryProvider', () => ({
  ...jest.requireActual('@root/modules/delivery/presentation/DeliveryProvider'),
  useRemoteStatus: () => ({ status: { disabledFeatures: mockDisabled } }),
}));
const mockIdentityState = {
  status: 'signedIn',
  account: { scope: 's', name: 'Marina', matricula: '1', period: '2026.2' },
};
jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useIdentity: () => mockIdentityState,
  useAppServices: () => ({
    academicRecords: {
      getSubjectDetails: mockGetSubjectDetails,
      // a busca lê as listas do curso; aqui só importam os avisos
      getCurriculum: mockNothing,
      getHistory: mockNothing,
      getSchedule: mockNothing,
    },
    identity: {
      settled: () => Promise.resolve(),
      getSnapshot: () => mockIdentityState,
    },
    notifications: { seatAlerts: mockSeatAlerts },
  }),
}));

/** Cálculo III: a turma 1 com vaga e a 2 com `taken` de 40. */
const subject = (taken = 40): SubjectInfo => ({
  id: 'IME01-01388',
  name: 'Cálculo III',
  classes: [
    {
      classNumber: 1,
      vacancies: { uerj: { taken: 36, available: 40 }, freshman: {} },
    },
    {
      classNumber: 2,
      vacancies: { uerj: { taken, available: 40 }, freshman: {} },
    },
  ],
});
const PAGE_KEY = academicKeys.details('s', '2026.2', '1388');
const LABEL = 'Avisar se abrir vaga na turma 2';
const NOTE = 'Até 30/10. O aviso pode demorar uns 30 minutos.';

let client: QueryClient;

/** A tela, com os avisos que o servidor já tem e a resposta do sistema. */
async function open({
  alerts = [],
  permission = 'granted',
  page = subject(),
}: {
  alerts?: SeatAlert[];
  permission?: PermissionState;
  page?: SubjectInfo;
} = {}) {
  const server = createSeatServer(alerts);
  const saved = new SavedSeatAlerts({
    store: createStore({ 's/seat-alerts': { alerts } }),
    currentScope: async () => 's',
    now: () => NOW,
  });
  mockSeatAlerts = new SeatAlerts({
    server,
    saved,
    requestPermission: async () => permission,
    token: null,
    setWatch: async () => undefined,
    account: () => mockIdentityState.account,
    disabled: () => false,
    onScreen: () => true,
  });
  mockGetSubjectDetails.mockResolvedValue(page);
  await renderWithProviders(<SubjectDetailPage />, { queryClient: client });
  return { server, user: userEvent.setup() };
}

const alertSwitch = (name: string = LABEL) =>
  screen.findByRole('switch', { name });

beforeEach(() => {
  client = createTestQueryClient();
  mockParams = { subjectId: '1388' };
  mockSeatAlerts = null;
  mockDisabled = [];
});

afterEach(() => {
  jest.restoreAllMocks();
  client.clear();
});

describe('the switch under a class', () => {
  it('turns the alert of a full class on and off', async () => {
    const { server, user } = await open();
    // só na turma lotada
    expect(await alertSwitch()).not.toBeChecked();
    expect(screen.getAllByRole('switch')).toHaveLength(1);
    expect(screen.queryByText(NOTE)).not.toBeOnTheScreen();

    await user.press(await alertSwitch());
    expect(server.ask).toHaveBeenCalledWith({
      subjectId: '1388',
      subjectName: 'Cálculo III',
      classNumber: 2,
      token: null,
    });
    expect(await alertSwitch(`${LABEL}. ${NOTE}`)).toBeChecked();
    // as vagas que o aluno está vendo já vão para o servidor
    await waitFor(() =>
      expect(server.report).toHaveBeenCalledWith({
        subjectId: '1388',
        classes: [
          { classNumber: 1, available: 40, taken: 36 },
          { classNumber: 2, available: 40, taken: 40 },
        ],
        seen: true,
      }),
    );

    await user.press(await alertSwitch(`${LABEL}. ${NOTE}`));
    expect(server.cancel).toHaveBeenCalledWith(
      expect.objectContaining({ subjectId: '1388', classNumber: 2 }),
    );
    expect(await alertSwitch()).not.toBeChecked();
  });

  it('reads an old page again for who waits for a seat in it', async () => {
    client.setQueryData(PAGE_KEY, subject(), {
      updatedAt: Date.now() - 6 * MINUTE,
    });
    await open({ alerts: [seatAlert()], page: subject(39) });
    // a vaga abriu depois da última leitura desta página
    expect(
      await screen.findByText('Tem vaga agora: peça no Aluno Online.'),
    ).toBeOnTheScreen();
    expect(mockGetSubjectDetails).toHaveBeenCalledTimes(1);
  });

  it('keeps an old page for who waits for another subject', async () => {
    client.setQueryData(PAGE_KEY, subject(), {
      updatedAt: Date.now() - 6 * MINUTE,
    });
    await open({ alerts: [seatAlert({ subjectId: '10892' })] });
    expect(await alertSwitch()).toBeOnTheScreen();
    expect(mockGetSubjectDetails).not.toHaveBeenCalled();
  });

  it('reads the page again when the student comes back to the app', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    const readAt = Date.now();
    client.setQueryData(PAGE_KEY, subject(), { updatedAt: readAt });
    await open({ alerts: [seatAlert()], page: subject(39) });
    const comeBack = (minutes: number) => {
      jest.spyOn(Date, 'now').mockReturnValue(readAt + minutes * MINUTE);
      return act(async () => listen.mock.lastCall?.[1]('active'));
    };
    await comeBack(4);
    expect(await alertSwitch(`${LABEL}. ${NOTE}`)).toBeChecked();
    expect(mockGetSubjectDetails).not.toHaveBeenCalled();
    await comeBack(6);
    expect(
      await screen.findByText('Tem vaga agora: peça no Aluno Online.'),
    ).toBeOnTheScreen();
    expect(mockGetSubjectDetails).toHaveBeenCalledTimes(1);
  });

  it('reads an old page again before trusting its seats', async () => {
    client.setQueryDefaults(PAGE_KEY, { staleTime: Infinity });
    client.setQueryData(PAGE_KEY, subject(), {
      updatedAt: Date.now() - 6 * MINUTE,
    });
    const { server, user } = await open({ page: subject(39) });
    expect(mockGetSubjectDetails).not.toHaveBeenCalled();

    await user.press(await alertSwitch());
    // a vaga que abriu enquanto a tela estava parada
    expect(
      await screen.findByText('Tem vaga agora: peça no Aluno Online.'),
    ).toBeOnTheScreen();
    expect(mockGetSubjectDetails).toHaveBeenCalledTimes(1);
    // os números de antes não vão para quem espera
    expect(server.report).not.toHaveBeenCalledWith(
      expect.objectContaining({ classes: classSeats(subject()) }),
    );
  });

  it.each([
    [
      'the system does not allow notifications',
      { permission: 'blocked' as const },
      null,
      'Permita os avisos do AO UERJ nos Ajustes do iPhone.',
    ],
    [
      'there are too many alerts',
      {},
      new SeatAlertLimitError(),
      'Você já tem 10 avisos de vaga ligados. Desligue um para ligar outro.',
    ],
    [
      'there is no network',
      {},
      new AppError('NETWORK'),
      'Verifique sua conexão e tente novamente.',
    ],
  ])('stays off and says why when %s', async (_, options, error, reason) => {
    const showError = jest.spyOn(snackbar, 'error');
    const { server, user } = await open(options);
    if (error) server.ask.mockRejectedValue(error);
    await user.press(await alertSwitch());
    await waitFor(() =>
      expect(showError).toHaveBeenCalledWith(
        'Não foi possível ligar o aviso.',
        reason,
      ),
    );
    expect(await alertSwitch()).not.toBeChecked();
  });

  it('stays on when it could not be turned off', async () => {
    const showError = jest.spyOn(snackbar, 'error');
    const { server, user } = await open({ alerts: [seatAlert()] });
    server.cancel.mockRejectedValue(new AppError('SERVICE_UNAVAILABLE'));
    await user.press(await alertSwitch(`${LABEL}. ${NOTE}`));
    await waitFor(() =>
      expect(showError).toHaveBeenCalledWith(
        'Não foi possível desligar o aviso.',
        'O serviço está indisponível. Tente novamente mais tarde.',
      ),
    );
    expect(await alertSwitch(`${LABEL}. ${NOTE}`)).toBeChecked();
  });

  it('keeps the alert at hand when the class it waits for has a seat', async () => {
    const { user } = await open({
      alerts: [seatAlert({ seats: openSeat(NOW) })],
      page: subject(39),
    });
    const on = await alertSwitch(
      `${LABEL}. Tem vaga agora: peça no Aluno Online.`,
    );
    expect(on).toBeChecked();
    await user.press(on);
    // sem o aviso, a turma com vaga não tem o que esperar
    await waitFor(() =>
      expect(screen.queryByRole('switch')).not.toBeOnTheScreen(),
    );
  });

  it.each(['seat-alerts', 'notifications'])(
    'disappears when "%s" is turned off remotely',
    async feature => {
      mockDisabled = [feature];
      await open({ alerts: [seatAlert()] });
      expect(await screen.findByText('2 turmas')).toBeOnTheScreen();
      expect(screen.queryByRole('switch')).not.toBeOnTheScreen();
    },
  );
});

describe('the list in the subject search', () => {
  beforeEach(() => {
    mockParams = undefined;
  });

  it('shows the classes the student waits for and opens the subject', async () => {
    const { user } = await open({
      alerts: [
        seatAlert({ seats: openSeat(NOW) }),
        seatAlert({
          subjectId: '10892',
          subjectName: 'Sistemas Distribuídos',
          classNumber: 1,
        }),
        seatAlert({
          subjectId: '11031',
          subjectName: 'Segurança da Informação',
          classNumber: 3,
          // há mais de uma hora: ninguém garante a vaga
          seats: { ...openSeat(NOW)!, readAt: NOW - 61 * MINUTE },
        }),
      ],
    });
    expect(
      await screen.findByRole('header', { name: 'Avisos de vaga' }),
    ).toBeOnTheScreen();
    const rows = screen.getAllByRole('button', { name: /Turma \d/ });
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveAccessibleName(
      /Cálculo III.*Turma 2 · até 30\/10.*Tem vaga agora/,
    );
    expect(rows[1]).toHaveAccessibleName(
      /Sistemas Distribuídos.*Turma 1 · até 30\/10.*Lotada/,
    );
    expect(rows[2]).not.toHaveAccessibleName(/Tem vaga|Lotada/);

    await user.press(rows[1]);
    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      'Pesquisa de Disciplinas',
      { subjectId: '10892', sourceRoute: undefined },
    );
  });

  it('does not appear without alerts', async () => {
    await open();
    expect(
      await screen.findByLabelText('Nome ou código da disciplina'),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Avisos de vaga')).not.toBeOnTheScreen();
  });
});
