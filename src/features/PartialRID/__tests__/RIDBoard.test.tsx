import React from 'react';
import { useWindowDimensions } from 'react-native';
import { fireEvent, screen, userEvent } from '@testing-library/react-native';

import type {
  Horario,
  PartialRID,
  SubjectInfo,
} from '@root/modules/academics/domain/models';
import { AppError } from '@root/shared/errors/AppError';
import { renderWithProviders } from '@root/test-utils/render';
import { themes } from '@root/themes';

import { RIDBoard } from '../RIDBoard';

type Details = {
  data?: SubjectInfo;
  error: Error | null;
  isLoading: boolean;
  isPaused: boolean;
  refetch: jest.Mock;
};
const details = (data?: SubjectInfo, rest: Partial<Details> = {}): Details => ({
  data,
  error: null,
  isLoading: false,
  isPaused: false,
  refetch: jest.fn(),
  ...rest,
});
let mockDetails: Record<string, Details>;
const mockUseDetails = jest.fn((id: string) => mockDetails[id]);
jest.mock('@root/modules/academics/presentation/queries', () => {
  const { AppError: MockAppError } = jest.requireActual<
    typeof import('@root/shared/errors/AppError')
  >('@root/shared/errors/AppError');
  return {
    useSubjectDetails: (id: string) => mockUseDetails(id),
    useSubjectDetailsList: (ids: string[]) => ids.map(id => mockDetails[id]),
    isPortalBlocked: (error: unknown) =>
      error instanceof MockAppError && error.code === 'POSSIBLY_BLOCKED',
  };
});
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions');
const mockWindow = jest.mocked(useWindowDimensions);
const windowOf = (width: number, fontScale = 1) =>
  mockWindow.mockReturnValue({ width, height: 800, scale: 2, fontScale });

const request = (
  id: string,
  name: string,
  [requested, available, position]: [number, number, number],
  status: string,
  classNumber = '1',
): PartialRID => ({
  id,
  name,
  classNumber,
  requested,
  available,
  position,
  status,
});

const TEXTS = request(
  'ILE01-10322',
  'Leitura e Produção de Textos Acadêmicos',
  [52, 35, 41],
  'Excedente',
);
const COMP = request(
  'IME02-10871',
  'Compiladores',
  [29, 30, 15],
  'Classificado',
);
const MOBILE = request(
  'IME02-11040',
  'Desenvolvimento para Dispositivos Móveis',
  [46, 40, 38],
  'Classificado',
);
const SUBJECTS = [COMP, TEXTS, MOBILE];

const classOf = (
  classNumber: number,
  schedule: Horario[],
  [requestedTaken, requestedAvailable]: [number, number] = [0, 40],
) => ({
  classNumber,
  schedule,
  vacancies: { uerj: { requestedTaken, requestedAvailable }, freshman: {} },
});
const TUESDAY: Horario[] = [
  { Terça: [['M1', 'M2']] },
  { Quinta: [['M1', 'M2']] },
];

const show = (subjects: PartialRID[], updatedAt = ' 26/12/2026 14:32 ') =>
  renderWithProviders(<RIDBoard data={{ subjects, updatedAt }} />);
const names = () =>
  screen
    .getAllByRole('button', { name: /Dentro das vagas/ })
    .map(row => String(row.props.accessibilityLabel).split(',')[0]);

beforeEach(() => {
  windowOf(390);
  mockDetails = {
    [TEXTS.id]: details({
      classes: [
        classOf(1, [{ Quinta: [['M5', 'M6']] }]),
        classOf(2, TUESDAY, [17, 40]),
      ],
    }),
    [COMP.id]: details({ classes: [classOf(1, [{ Terça: [['M3', 'M4']] }])] }),
    [MOBILE.id]: details({ classes: [classOf(1, [{ Terça: [['N1']] }])] }),
  };
});

it('answers first for the class where the student did not get in', async () => {
  await show(SUBJECTS);
  expect(screen.getByRole('header', { name: 'RID Parcial' })).toBeOnTheScreen();
  expect(screen.getByText('Atualizado em 26/12, 14:32')).toBeOnTheScreen();
  expect(screen.getByText('Faltam 6 lugares')).toBeOnTheScreen();
  expect(
    screen.getByLabelText(
      'Leitura e Produção de Textos Acadêmicos, turma 1. Faltam 6 lugares. Você está em 41º, com 52 pedidos para 35 vagas.',
    ),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole('header', { name: 'Dentro das vagas' }),
  ).toBeOnTheScreen();
  expect(screen.getByText('2 matérias')).toBeOnTheScreen();
  // a mais apertada em cima
  expect(names()).toEqual([
    'Desenvolvimento para Dispositivos Móveis',
    'Compiladores',
  ]);
  expect(screen.getByText('38º de 40')).toBeOnTheScreen();
  expect(screen.queryByText(/Crítico/)).not.toBeOnTheScreen();
});

it('explains a place inside when it is touched, and opens the subject', async () => {
  const user = userEvent.setup();
  await show(SUBJECTS);
  const row = screen.getByRole('button', {
    name: 'Desenvolvimento para Dispositivos Móveis, turma 1. Dentro das vagas, em 38º de 40. 46 pedidos para 40 vagas. Só 2 lugares de folga.',
  });
  expect(row).toBeCollapsed();
  await user.press(row);
  expect(row).toBeExpanded();
  expect(
    screen.getByText(
      'Turma 1. 46 pedidos para 40 vagas. Só 2 lugares de folga.',
    ),
  ).toBeOnTheScreen();
  await user.press(
    screen.getByRole('button', {
      name: 'Ver a disciplina Desenvolvimento para Dispositivos Móveis',
    }),
  );
  expect(mockNavigate).toHaveBeenCalledWith('Pesquisa de Disciplinas', {
    subjectId: MOBILE.id,
    sourceRoute: 'Início',
  });
});

it('says it at once when every request got in', async () => {
  await show([COMP, MOBILE]);
  expect(screen.getByText('Dentro das vagas nas 2 matérias')).toBeOnTheScreen();
  expect(
    screen.queryByRole('header', { name: 'Dentro das vagas' }),
  ).not.toBeOnTheScreen();
  expect(names()).toHaveLength(2);
});

it('keeps apart who has no position yet, with the words of the portal', async () => {
  await show([
    { ...COMP, position: 0, status: 'Aguardando' },
    { ...MOBILE, position: 0, status: 'Indeferida: choque de horário' },
  ]);
  expect(screen.getByText('Aguardando')).toBeOnTheScreen();
  expect(
    screen.getByLabelText(
      'Desenvolvimento para Dispositivos Móveis, turma 1. Indeferida: choque de horário. Sem posição na fila. 46 pedidos para 40 vagas.',
    ),
  ).toBeOnTheScreen();
  expect(
    screen.queryByRole('header', { name: 'Dentro das vagas' }),
  ).not.toBeOnTheScreen();
  expect(screen.queryAllByTestId('rid-queue')).toHaveLength(0);
});

it('tells two classes of the same subject apart', async () => {
  await show([COMP, { ...COMP, classNumber: '2', position: 3 }, MOBILE]);
  expect(screen.getByText('Turma 1')).toBeOnTheScreen();
  expect(screen.getByText('Turma 2')).toBeOnTheScreen();
});

it('moves the update time under the title when it does not fit beside it', async () => {
  const text = 'Atualizado em 26/12, 14:32';
  const { rerender } = await show(SUBJECTS);
  // a nota ao lado do título é "medium"; a linha de baixo, texto corrido
  expect(screen.getByText(text)).toHaveStyle({
    fontFamily: themes.light.fonts.medium,
  });
  windowOf(320, 1.3);
  await rerender(
    <RIDBoard
      data={{ subjects: [...SUBJECTS], updatedAt: '26/12/2026 14:32' }}
    />,
  );
  expect(screen.getByText(text)).toHaveStyle({
    fontFamily: themes.light.fonts.regular,
  });
});

it('draws the queue with the student and the last seat', async () => {
  await show(SUBJECTS);
  const [first] = screen.getAllByTestId('rid-queue', {
    includeHiddenElements: true,
  });
  expect(
    screen.queryByText('você', { includeHiddenElements: true }),
  ).toBeNull();
  await fireEvent(first, 'layout', {
    nativeEvent: { layout: { width: 318, height: 34, x: 0, y: 0 } },
  });
  expect(
    screen.getByText('você', { includeHiddenElements: true }),
  ).toBeOnTheScreen();
  expect(
    screen.getByText('35 vagas', { includeHiddenElements: true }),
  ).toBeOnTheScreen();
});

describe('the other classes', () => {
  const open = async (subjects = SUBJECTS) => {
    const user = userEvent.setup();
    await show(subjects);
    // nada é lido no portal antes do toque
    expect(mockUseDetails).not.toHaveBeenCalled();
    await user.press(
      screen.getByRole('button', {
        name: 'Ver outra turma de Leitura e Produção de Textos Acadêmicos',
      }),
    );
    return user;
  };

  it('shows the schedule, the seats left and that it fits', async () => {
    const user = await open();
    expect(
      screen.getByLabelText(
        'Turma 2. Terça e Quinta, 7:00 às 8:40. Cabe na sua grade. 23 vagas',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Turma 3')).not.toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Ver a disciplina' }));
    expect(mockNavigate).toHaveBeenCalledWith('Pesquisa de Disciplinas', {
      subjectId: TEXTS.id,
      sourceRoute: 'Início',
    });
  });

  it('names the request it clashes with, and explains a full class', async () => {
    mockDetails[COMP.id] = details({ classes: [classOf(1, TUESDAY)] });
    mockDetails[TEXTS.id] = details({
      classes: [classOf(2, TUESDAY, [52, 40])],
    });
    await open();
    expect(
      screen.getByLabelText(
        'Turma 2. Terça e Quinta, 7:00 às 8:40. Bate com Compiladores. Sem vaga. 52 pedidos para 40 vagas',
      ),
    ).toBeOnTheScreen();
  });

  it('does not count a refused request as part of the schedule', async () => {
    mockDetails[COMP.id] = details({ classes: [classOf(1, TUESDAY)] });
    await open([{ ...COMP, status: 'Excedente', position: 45 }, TEXTS, MOBILE]);
    expect(screen.getByText('Cabe na sua grade')).toBeOnTheScreen();
  });

  it('waits for the other schedules before saying that it fits', async () => {
    mockDetails[COMP.id] = details(undefined, { isLoading: true });
    await open();
    expect(screen.getByText('Vendo se cabe na sua grade…')).toBeOnTheScreen();
    expect(screen.queryByText('Cabe na sua grade')).not.toBeOnTheScreen();
  });

  it('says nothing about the schedule when it could not be read', async () => {
    mockDetails[COMP.id] = details(undefined, {
      error: new AppError('NETWORK'),
    });
    await open();
    expect(screen.getByText('Turma 2')).toBeOnTheScreen();
    expect(screen.queryByText(/sua grade/)).not.toBeOnTheScreen();
  });

  it('says when there is no other class', async () => {
    mockDetails[TEXTS.id] = details({ classes: [classOf(1, TUESDAY)] });
    await open();
    expect(
      screen.getByText('Não há outra turma desta disciplina no período.'),
    ).toBeOnTheScreen();
  });

  it.each([
    ['loading', { isLoading: true }, 'Buscando as outras turmas…'],
    [
      'offline',
      { isPaused: true },
      'Sem conexão. As turmas aparecem quando você se conectar.',
    ],
    [
      'broken',
      { error: new AppError('SERVICE_UNAVAILABLE') },
      'O serviço está indisponível. Tente novamente mais tarde.',
    ],
  ])('covers %s', async (_state, rest, text) => {
    mockDetails[TEXTS.id] = details(undefined, rest);
    await open();
    expect(
      screen.queryByText(text) ?? screen.queryByLabelText(text),
    ).toBeOnTheScreen();
  });

  it('retries when the portal blocks the page', async () => {
    const blocked = details(undefined, {
      error: new AppError('POSSIBLY_BLOCKED'),
    });
    mockDetails[TEXTS.id] = blocked;
    const user = await open();
    expect(
      screen.getByRole('header', { name: 'Aluno Online bloqueado' }),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(blocked.refetch).toHaveBeenCalled();
  });
});
