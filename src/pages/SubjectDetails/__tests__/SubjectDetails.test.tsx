import React from 'react';
import { Linking } from 'react-native';
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import type { QueryClient } from '@tanstack/react-query';

import { AppError } from '@root/shared/errors/AppError';
import { academicKeys } from '@root/modules/academics/presentation/queryKeys';
import type {
  SubjectInfo,
  SubjectsTaken,
} from '@root/modules/academics/domain/models';
import {
  createTestQueryClient,
  renderWithProviders,
} from '@root/test-utils/render';
import { headerStore } from '@templates/Header';
import { SubjectDetailPage } from '../SubjectDetails';

const mockGetSubjectDetails = jest.fn();
const mockNavigation = { navigate: jest.fn(), setParams: jest.fn() };
let mockParams: { subjectId?: string; sourceRoute?: string } | undefined;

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
    academicRecords: { getSubjectDetails: mockGetSubjectDetails },
    identity: {
      settled: () => Promise.resolve(),
      getSnapshot: () => mockIdentityState,
    },
    // o aviso de vaga tem o próprio teste (SeatAlerts.test.tsx)
    notifications: { seatAlerts: null },
  }),
}));

const SUBJECT: SubjectInfo = {
  id: 'IME02-10892',
  name: 'Sistemas Distribuídos',
  credits: 4,
  workload: 60,
  duration: 'Semestral',
  prerequisite: [
    [{ id: 'IME02-10860', name: 'Sistemas Operacionais I' }],
    [{ id: 'Trava de Créditos', name: '140 Créditos' }],
  ],
  classes: [
    {
      classNumber: 1,
      hasPreference: true,
      teachers: ['Ricardo Moura Lemos'],
      vacancies: {
        uerj: {
          requestedTaken: 38,
          requestedAvailable: 40,
          taken: 36,
          available: 40,
        },
        freshman: {},
      },
      schedule: [{ Segunda: [['M3', 'M4']] }, { Quarta: [['M3', 'M4']] }],
    },
    {
      classNumber: 3,
      hasPreference: false,
      teachers: ['Paulo César Antunes', 'Lívia Moraes Prado'],
      vacancies: {
        uerj: {
          requestedTaken: 40,
          requestedAvailable: 40,
          taken: 40,
          available: 40,
        },
        freshman: {},
      },
      schedule: [{ Terça: [['N1', 'N2']] }, { Quinta: [['N1', 'N2']] }],
    },
  ],
};

const HISTORY = [
  {
    id: 'IME02-10860',
    name: 'Sistemas Operacionais I',
    period: '2025.2',
    status: 'APPROVED',
  },
] as SubjectsTaken[];

let client: QueryClient;

const renderPage = () =>
  renderWithProviders(<SubjectDetailPage />, { queryClient: client });

/** A disciplina chega depois da consulta: espera o título dela. */
const findSubjectTitle = () =>
  screen.findByRole('header', { name: 'Sistemas Distribuídos' });

beforeEach(() => {
  client = createTestQueryClient();
  mockParams = undefined;
});

afterEach(() => {
  client.clear();
  headerStore.setBack(null);
});

describe('subject details', () => {
  it('shows the requirements and the seats left in each class', async () => {
    mockParams = { subjectId: '10892' };
    mockGetSubjectDetails.mockResolvedValue(SUBJECT);
    client.setQueryData(
      academicKeys.resource('s', '2026.2', 'history'),
      HISTORY,
    );
    await renderPage();

    expect(await findSubjectTitle()).toBeOnTheScreen();
    for (const text of [
      'IME02-10892 · 4 créditos · 60 horas',
      'Aprovado em 2025.2',
      '2 turmas',
      '4 vagas',
      'de 40',
      'Preferencial',
      'Segunda e Quarta · 8:50–10:30',
      'Ricardo Moura Lemos · 38 pediram na inscrição',
      'Lotada',
      '40 de 40',
      'Terça e Quinta · 18:00–19:40',
      'Paulo César Antunes, Lívia Moraes Prado · 40 pediram na inscrição',
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    for (const title of [
      'Requisitos exigidos',
      'Grupo 1',
      'Grupo 2',
      'Turmas',
    ]) {
      expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
    }
    expect(screen.queryByText('Sem requisito')).not.toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Acessar ementa' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText(
        'Turma 1. Preferencial. 4 vagas de 40. ' +
          'Segunda e Quarta, 8:50 às 10:30. ' +
          'Ricardo Moura Lemos. 38 pediram na inscrição',
      ),
    ).toBeOnTheScreen();
  });

  it('says when there is no requirement, no seat number or an unusual length', async () => {
    mockParams = { subjectId: '10892' };
    mockGetSubjectDetails.mockResolvedValue({
      ...SUBJECT,
      duration: 'Anual',
      prerequisite: [],
      classes: [{ classNumber: 5, vacancies: { uerj: {}, freshman: {} } }],
    });
    await renderPage();

    expect(await findSubjectTitle()).toBeOnTheScreen();
    expect(
      screen.getByText('IME02-10892 · 4 créditos · 60 horas · Anual'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Sem requisito')).toBeOnTheScreen();
    expect(
      screen.queryByRole('header', { name: 'Requisitos exigidos' }),
    ).not.toBeOnTheScreen();
    expect(
      screen.getByLabelText('Turma 5. Vagas não informadas'),
    ).toBeOnTheScreen();
  });

  it('opens a requirement, ignores credit locks and links the syllabus', async () => {
    mockParams = {
      subjectId: '10892',
      sourceRoute: 'Disciplinas do Currículo',
    };
    mockGetSubjectDetails.mockResolvedValue(SUBJECT);
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await renderPage();
    const user = userEvent.setup();

    await user.press(
      await screen.findByRole('button', {
        name: 'Sistemas Operacionais I, IME02-10860',
      }),
    );
    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      'Pesquisa de Disciplinas',
      { subjectId: '10860', sourceRoute: 'Disciplinas do Currículo' },
    );
    // a trava de créditos aparece, mas não é uma disciplina que se possa abrir
    expect(
      screen.getByLabelText('140 Créditos, Trava de Créditos'),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: '140 Créditos, Trava de Créditos' }),
    ).not.toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Acessar ementa' }));
    expect(openURL).toHaveBeenCalledWith(
      'https://www.ementario.uerj.br/ementa.php?cdg_disciplina=10892',
    );
  });

  it('goes back through the header arrow, as the Android back does', async () => {
    mockParams = {
      subjectId: '10892',
      sourceRoute: 'Disciplinas do Currículo',
    };
    mockGetSubjectDetails.mockResolvedValue(SUBJECT);
    await renderPage();
    await findSubjectTitle();

    // a seta fica no cabeçalho do app (fora desta tela), que lê o headerStore
    const onBack = headerStore.getSnapshot().onBack;
    expect(onBack).toEqual(expect.any(Function));
    await act(() => onBack?.());
    expect(mockNavigation.setParams).toHaveBeenCalledWith({
      subjectId: undefined,
      sourceRoute: undefined,
    });
    // `merge`: a tela da disciplina em curso volta na mesma disciplina
    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      'Disciplinas do Currículo',
      undefined,
      { merge: true },
    );
  });

  it('shows a skeleton while the first load is running', async () => {
    mockParams = { subjectId: '10892' };
    mockGetSubjectDetails.mockReturnValue(new Promise(() => undefined));
    await renderPage();

    expect(screen.getByText('Buscando disciplina 10892')).toBeOnTheScreen();
    expect(screen.getByLabelText('Carregando…')).toBeBusy();
  });

  it('shows the error with a retry that queries again', async () => {
    mockParams = { subjectId: '10892' };
    // erro não transitório: sem a nova tentativa automática da consulta
    mockGetSubjectDetails.mockRejectedValue(
      new AppError('PORTAL_LAYOUT_CHANGED'),
    );
    await renderPage();

    expect(
      await screen.findByText(
        'Ops, ocorreu um erro ao buscar as informações da disciplina. Toque aqui para tentar novamente.',
      ),
    ).toBeOnTheScreen();
    const calls = mockGetSubjectDetails.mock.calls.length;
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Tentar novamente' }));
    await waitFor(() =>
      expect(mockGetSubjectDetails).toHaveBeenCalledTimes(calls + 1),
    );
  });

  it('explains a blocked portal when there is nothing saved', async () => {
    mockParams = { subjectId: '10892' };
    mockGetSubjectDetails.mockRejectedValue(new AppError('POSSIBLY_BLOCKED'));
    await renderPage();

    expect(
      await screen.findByRole('header', { name: 'Aluno Online bloqueado' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'A UERJ costuma bloquear notas, grade e histórico na época de inscrição. Volta sozinho quando ela liberar.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Tentar novamente' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Acessar ementa' }),
    ).toBeOnTheScreen();
  });
});
