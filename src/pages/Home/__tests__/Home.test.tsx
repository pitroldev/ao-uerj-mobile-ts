import React from 'react';
import {
  fireEvent,
  screen,
  userEvent,
  waitFor,
  within,
} from '@testing-library/react-native';

import { LIGHT } from '@root/themes';
import { AppError } from '@root/shared/errors/AppError';
import type {
  AttendedClassesSchedule,
  ClassGrade,
  PartialRidResult,
} from '@root/modules/academics/domain/models';
import { snackbar, type IconName } from '@components/ui';
import { OUTLINED_GLYPHS } from '@components/ui/Icon/glyphs';
import {
  createTestQueryClient,
  renderWithProviders,
} from '@root/test-utils/render';
import {
  CAMPUS_KEY,
  type CampusChoice,
} from '@root/modules/campus/domain/campusChoice';
import type { Restaurant } from '@root/modules/campus/domain/restaurants';
import type { ClassCalendarSnapshot } from '@root/modules/calendar/application/ClassCalendar';
import { buildClassCalendar } from '@root/modules/calendar/domain/classCalendar';
import { calendarText } from '@root/modules/calendar/presentation/calendarText';
import type { Evaluation } from '@root/modules/evaluations/domain/evaluations';
import { DEFAULT_NOTIFICATION_PREFERENCES } from '@root/modules/notifications/domain/preferences';
import { answers, option, room, roomsFixture } from '@root/test-utils/rooms';
import { HomePage } from '../Home';

type QueryOverrides = Partial<{
  error: Error | null;
  isLoading: boolean;
  isFetching: boolean;
  isPaused: boolean;
  isSuccess: boolean;
  refetch: jest.Mock;
}>;

const makeQuery = <T,>(
  data: T | undefined,
  overrides: QueryOverrides = {},
) => ({
  data,
  error: null as Error | null,
  isLoading: false,
  isPaused: false,
  isFetching: false,
  // como no TanStack: sucesso só com dado e sem erro
  isSuccess: data !== undefined && !overrides.error,
  dataUpdatedAt: data === undefined ? 0 : 1700000000000,
  refetch: jest.fn(() => Promise.resolve()),
  ...overrides,
});

let mockSchedule: ReturnType<typeof makeQuery<AttendedClassesSchedule[]>>;
let mockGrades: ReturnType<typeof makeQuery<ClassGrade[]>>;
let mockRid: ReturnType<typeof makeQuery<PartialRidResult>>;
let mockOnline = true;
const mockNavigate = jest.fn();
const mockSetParams = jest.fn();
let mockRouteParams: { focus?: 'grades' } | undefined;
const mockShare = jest.fn();
/** Terça, 13/10/2026, 11:58 (o "agora" do protótipo). */
const mockNow = new Date(2026, 9, 13, 11, 58);

jest.mock('@root/modules/academics/presentation/queries', () => {
  const { AppError: MockAppError } = jest.requireActual<
    typeof import('@root/shared/errors/AppError')
  >('@root/shared/errors/AppError');
  return {
    useSchedule: () => mockSchedule,
    useGrades: () => mockGrades,
    usePartialRid: () => mockRid,
    isPortalBlocked: (error: unknown) =>
      error instanceof MockAppError && error.code === 'POSSIBLY_BLOCKED',
  };
});
jest.mock('@root/modules/academics/presentation/useOnlineStatus', () => ({
  useOnlineStatus: () => mockOnline,
}));
jest.mock('@root/modules/academics/presentation/useScheduleSharing', () => ({
  useScheduleSharing: () => ({
    share: mockShare,
    exporting: false,
    SvgRenderer: () => null,
  }),
}));
// numa loja, a imagem diz onde baixar e a legenda leva o link
let mockCanInvite = false;
/** O bandejão dos outros campi, do aviso remoto. */
let mockRestaurants: Restaurant[];
jest.mock('@root/modules/delivery/presentation/DeliveryProvider', () => ({
  ...jest.requireActual('@root/modules/delivery/presentation/DeliveryProvider'),
  useCanInvite: () => mockCanInvite,
  useRemoteStatus: () => ({
    status: { disabledFeatures: [], restaurants: mockRestaurants },
  }),
}));
// professores da Pesquisa de Disciplinas, por disciplina, na imagem da grade
const mockLoadTeachers = jest.fn();
jest.mock('@root/modules/academics/presentation/useSubjectTeachers', () => ({
  useSubjectTeachers: () => mockLoadTeachers,
}));
jest.mock('@features/AttendedClassesSchedule/useNow', () => ({
  useNow: () => mockNow,
}));
// objetos estáveis: os efeitos dependem da identidade de `account` e `preferences`
const mockIdentity = {
  status: 'signedIn',
  account: {
    scope: 's',
    name: 'MARINA ALBUQUERQUE TEIXEIRA',
    matricula: '209912345678',
    period: '2026.2',
  },
};
/** O campus que a pessoa confirmou (a pergunta tem teste próprio). */
let mockCampus: CampusChoice | null;
const mockServices = {
  preferences: {
    read: (_scope: string, key: string): Promise<unknown> =>
      Promise.resolve(key === CAMPUS_KEY ? mockCampus : '0.0.0'),
    write: () => Promise.resolve(),
  },
  // sem suporte a avisos: o convite de lembretes tem teste próprio
  notifications: {
    settings: {
      subscribe: () => () => undefined,
      getSnapshot: () => mockNotifications,
    },
    // "Já fiz" dos avisos, lido a cada minuto do relógio do Início
    consumeDone: jest.fn(async () => undefined),
    // a boa notícia da verificação (vaga, aprovação) tem teste próprio
    goodNews: { take: jest.fn(async () => false) },
  },
  // sem aberturas nativas (widget e atalhos)
  launches: null as object | null,
  // sem o calendário do celular, salvo no teste dele
  classCalendar: {
    subscribe: () => () => undefined,
    getSnapshot: () => mockCalendar,
  },
  // sem tokens anônimos: o Início não mostra a Companhia agora
  companion: { supported: false },
  campusNow: { supported: false } as {
    supported: boolean;
    rememberClasses?: jest.Mock;
  },
  // as salas anotadas, guardadas na memória do teste
  rooms: roomsFixture({ scope: 's' }),
};
const NO_CALENDAR: ClassCalendarSnapshot = {
  available: false,
  plan: null,
  enabled: false,
  blocked: false,
  google: 'none',
  busy: false,
};
let mockCalendar = NO_CALENDAR;
const mockNotifications = {
  supported: false,
  backgroundChecks: false,
  ready: true,
  permission: null,
  preferences: DEFAULT_NOTIFICATION_PREFERENCES,
};
jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useIdentity: () => mockIdentity,
  useAppServices: () => mockServices,
}));
jest.mock('@react-navigation/native', () => {
  const ReactModule = jest.requireActual<typeof import('react')>('react');
  return {
    useNavigation: () => ({ navigate: mockNavigate, setParams: mockSetParams }),
    useRoute: () => ({ params: mockRouteParams }),
    useIsFocused: () => true,
    useFocusEffect: (effect: () => void | (() => void)) =>
      ReactModule.useEffect(effect, [effect]),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
// faltas marcadas no aparelho e a carga horária do histórico
let mockAbsenceKeys = new Set<string>();
const mockMark = jest.fn(async () => true);
jest.mock('@root/modules/attendance/presentation/useAttendance', () => ({
  useAttendance: () => ({
    absences: [],
    keys: mockAbsenceKeys,
    mark: mockMark,
  }),
}));
// provas e trabalhos anotados no aparelho
let mockEvaluations: Evaluation[] = [];
const mockSaveEvaluation = jest.fn(async (_evaluation: Evaluation) => true);
jest.mock('@root/modules/evaluations/presentation/useEvaluations', () => ({
  useEvaluations: () => ({
    evaluations: mockEvaluations,
    save: mockSaveEvaluation,
    remove: jest.fn(async () => true),
    setDone: jest.fn(async () => true),
  }),
}));
const mockLoads = new Map([
  ['10892', { credits: 4, workload: 60 }],
  ['10933', { credits: 4, workload: 60 }],
]);
jest.mock('@root/modules/academics/presentation/useSubjectLoads', () => ({
  useSubjectLoads: () => ({
    loads: mockLoads,
    history: { data: [], isLoading: false, error: null, refetch: jest.fn() },
    loading: false,
    failed: false,
    retry: jest.fn(),
  }),
}));

const LOC_B = 'Pav. João Lyra Filho · 6º andar · Sala 6019 B';
const LOC_D = 'Pav. João Lyra Filho · 6º andar · Sala 6113 D';

const subject = (
  id: string,
  name: string,
  uerjLocation?: string,
  status = 'ACTIVE',
) => ({
  id,
  name,
  class: '1',
  avaLocation: '',
  uerjLocation: uerjLocation as string,
  status,
});

const meeting = (
  info: ReturnType<typeof subject>,
  dayNumber: number,
  periodAlias: string,
  start: [string, number],
  end: [string, number],
): AttendedClassesSchedule => ({
  class: info,
  dayAlias: '',
  dayNumber,
  subject_id: info.id,
  periodAlias,
  startTimeAlias: start[0],
  endTimeAlias: end[0],
  start_time_in_minutes: start[1],
  end_time_in_minutes: end[1],
});

const OTIM = subject('IME04-10933', 'Otimização Combinatória', LOC_B);
const COMP = subject('IME02-10871', 'Compiladores', LOC_D);
const SIST = subject('IME02-10892', 'Sistemas Distribuídos', LOC_B);
const CG = subject('IME02-10880', 'Computação Gráfica', undefined, 'CANCELED');

const schedule: AttendedClassesSchedule[] = [
  meeting(SIST, 1, 'T3', ['14:20', 860], ['16:00', 960]),
  meeting(COMP, 2, 'M3', ['8:50', 530], ['10:30', 630]),
  meeting(OTIM, 2, 'T1', ['12:20', 740], ['14:10', 850]),
  meeting(COMP, 4, 'M3', ['8:50', 530], ['10:30', 630]),
  meeting(OTIM, 4, 'T1', ['12:20', 740], ['14:10', 850]),
  meeting(CG, 6, 'M3', ['8:50', 530], ['10:30', 630]),
];

const grades: ClassGrade[] = [
  {
    id: 'IME02-10892',
    name: 'Sistemas Distribuídos',
    class: '2',
    grades: { p1: 8.5, p2: null, pf: null, result: null },
  },
  {
    id: 'IME02-10871',
    name: 'Compiladores',
    class: '1',
    grades: { p1: 6, p2: null, pf: null, result: null },
  },
  {
    id: 'IME02-10905',
    name: 'Ética e Computação',
    class: '3',
    grades: { p1: null, p2: null, pf: null, result: 9 },
  },
];

const rid: PartialRidResult = {
  updatedAt: ' 12/10/2026 14:32 ',
  subjects: [
    {
      id: 'IME02-10892',
      name: 'Sistemas Distribuídos',
      classNumber: '2',
      available: 40,
      requested: 38,
      position: 12,
      status: 'Deferida',
    },
    {
      id: 'IME02-10880',
      name: 'Computação Gráfica',
      classNumber: '1',
      available: 30,
      requested: 44,
      position: 0,
      status: 'Indeferida: choque de horário',
    },
  ],
};

const renderHome = () => {
  const queryClient = createTestQueryClient();
  // o campus já lido do aparelho, para nada mudar de lugar durante o teste
  if (mockCampus) queryClient.setQueryData(['campus', 's'], mockCampus);
  return renderWithProviders(<HomePage />, { queryClient });
};
/**
 * Folha aberta com este título. A folha é um `Modal`, que só fica na árvore
 * enquanto está aberto (o mock do preset devolve `null` com `visible` falso,
 * e a folha desmonta o `Modal` depois da animação de saída).
 */
const sheet = (title: string) =>
  screen.container
    .queryAll(node => node.type === 'Modal')
    .find(modal => within(modal).queryByRole('header', { name: title })) ??
  null;
/**
 * Ícones sem rótulo são decorativos (fora da acessibilidade): confere o
 * glifo desenhado.
 */
const drawsIcon = (name: IconName) =>
  screen.container.queryAll(node => node.props.d === OUTLINED_GLYPHS[name])
    .length > 0;
/** Rolagem do painel (a que contém a saudação), dona do puxar para atualizar. */
const panelScroll = () => {
  let node = screen.getByRole('header', { name: 'Olá, Marina' }).parent;
  while (node && node.type !== 'RCTScrollView') node = node.parent;
  return node!;
};
declare const TextDecoder: new () => { decode(bytes: Uint8Array): string };
declare function atob(data: string): string;

const RETRY = { name: 'Tentar novamente' };
const NOT_STARTED = 'Parece que o período não se iniciou ainda.';

beforeEach(() => {
  mockServices.rooms = roomsFixture({ scope: 's' });
  mockCampus = { campus: 'maracana', declined: [] };
  mockRestaurants = [];
  mockOnline = true;
  mockRouteParams = undefined;
  mockAbsenceKeys = new Set();
  mockCalendar = NO_CALENDAR;
  mockSchedule = makeQuery(schedule);
  mockGrades = makeQuery(grades);
  mockRid = makeQuery<PartialRidResult>({ subjects: [], updatedAt: '' });
  mockLoadTeachers
    .mockReset()
    .mockResolvedValue(new Map([['10933', ['Ana Souza', 'João Lima']]]));
});

afterEach(() => {
  mockNavigate.mockClear();
  mockShare.mockReset();
});

it('greets the student and answers the next class first', async () => {
  await renderHome();
  expect(screen.getByRole('header', { name: 'Olá, Marina' })).toBeOnTheScreen();
  // a data de hoje aparece na saudação e no dia aberto da semana
  expect(screen.getAllByText('Terça, 13 de outubro')).toHaveLength(2);
  expect(screen.getByText('Hoje · em 22 min')).toBeOnTheScreen();
  const next = screen.getByRole('button', {
    name: 'Otimização Combinatória, 12:20 às 14:10, Sala 6019 B. Ver disciplinas em curso',
  });
  expect(within(next).getByText('T1–T2 · Sala 6019 B')).toBeOnTheScreen();
  expect(
    within(next).getByText('Pav. João Lyra Filho · 6º andar'),
  ).toBeOnTheScreen();
});

it('says when the account is the demonstration one', async () => {
  const demoText = 'Conta de demonstração. Os dados são fictícios.';
  await renderHome();
  expect(screen.queryByText(demoText)).toBeNull();
  await screen.unmount();

  const real = mockIdentity.account;
  mockIdentity.account = { ...real, demo: true } as typeof real;
  try {
    await renderHome();
    expect(screen.getByText(demoText)).toBeOnTheScreen();
  } finally {
    mockIdentity.account = real;
  }
});

it('lists the grades with health spelled out, never by color alone', async () => {
  await renderHome();
  // com as células tocáveis (anotar a data da prova), cada uma é lida
  // sozinha; só com a P1, o rótulo diz quanto a P2 precisa para dispensar a PF
  [
    'Sistemas Distribuídos. 5,5 na P2 dispensa a PF',
    'Compiladores. 8,0 na P2 dispensa a PF',
    'Ética e Computação. Média final 9,0',
    'P1: nota 8,5, Bom',
    'P1: nota 6,0, Atenção',
    'Média: nota 9,0, Bom',
  ].forEach(label => expect(screen.getByLabelText(label)).toBeOnTheScreen());
  expect(
    screen.getByRole('button', {
      name: 'P2 sem nota. Anotar a data da P2 de Sistemas Distribuídos',
    }),
  ).toBeOnTheScreen();
  expect(screen.getByText('Atenção: 5 a 6,9')).toBeOnTheScreen();
});

it('shows today as a timeline with the free gap, the now line and finished classes', async () => {
  await renderHome();
  expect(screen.getByText('2 aulas')).toBeOnTheScreen();
  expect(screen.getByText('Hoje')).toBeOnTheScreen();
  expect(screen.getByText('Livre · 1h50')).toBeOnTheScreen();
  expect(screen.getByLabelText('Agora, 11:58')).toBeOnTheScreen();
  const finished = screen.getByRole('button', {
    name: 'Compiladores, 8:50 às 10:30, M3–M4, Sala 6113 D, encerrada',
  });
  expect(within(finished).getByText('Encerrada')).toBeOnTheScreen();
});

it('switches days and marks canceled classes with a label', async () => {
  const user = userEvent.setup();
  await renderHome();
  await user.press(screen.getByRole('tab', { name: 'Sábado, 17 de outubro' }));
  expect(screen.getByText('Sábado, 17 de outubro')).toBeOnTheScreen();
  const canceled = screen.getByRole('button', {
    name: 'Computação Gráfica, 8:50 às 10:30, M3–M4, cancelada',
  });
  expect(within(canceled).getByText('Cancelada')).toBeOnTheScreen();
  await user.press(
    screen.getByRole('tab', { name: 'Sexta, 16 de outubro, sem aulas' }),
  );
  expect(screen.getByText('Sem aulas neste dia.')).toBeOnTheScreen();
});

it('opens the classes sheet focused on the tapped class and navigates from it', async () => {
  const user = userEvent.setup();
  await renderHome();
  const classes = () => sheet('Disciplinas em Curso');
  expect(classes()).not.toBeOnTheScreen();
  await user.press(
    screen.getByRole('button', {
      name: 'Otimização Combinatória, 12:20 às 14:10, T1–T2, Sala 6019 B, Tarde',
    }),
  );
  const open = classes();
  expect(open).toBeOnTheScreen();
  expect(within(open!).getByText('3 ativas')).toBeOnTheScreen();
  const rows = within(open!).getAllByHintText('Abre a Pesquisa de Disciplinas');
  const titles = [
    'Sistemas Distribuídos',
    'Compiladores',
    'Otimização Combinatória',
    'Computação Gráfica',
  ];
  expect(rows).toHaveLength(titles.length);
  rows.forEach((row, i) => {
    expect(within(row).getByText(titles[i])).toBeOnTheScreen();
    // só a aula tocada fica destacada, com o fundo de acento suave
    expect(row).toHaveStyle({
      backgroundColor: i === 2 ? LIGHT.colors.accentSoft : 'transparent',
    });
  });
  expect(
    within(rows[2]).getByText('Ter e Qui · T1–T2 · 12:20–14:10'),
  ).toBeOnTheScreen();
  expect(within(rows[2]).getByText(LOC_B)).toBeOnTheScreen();
  await user.press(rows[2]);
  await waitFor(() => expect(classes()).not.toBeOnTheScreen());
  expect(mockNavigate).toHaveBeenCalledWith('Pesquisa de Disciplinas', {
    subjectId: 'IME04-10933',
    sourceRoute: 'Início',
  });
});

describe('controle de faltas', () => {
  // segunda, 12/10: Sistemas Distribuídos, 14:20–16:00 (T3–T4), já terminou
  const MONDAY = 'Segunda, 12 de outubro';
  const pastClass = () =>
    screen.getByRole('button', {
      name: /^Sistemas Distribuídos, 14:20 às 16:00, T3–T4/,
    });

  it('marks an absence from a finished class on the agenda', async () => {
    const user = userEvent.setup();
    await renderHome();
    await user.press(screen.getByRole('tab', { name: MONDAY }));
    expect(within(pastClass()).getByText('Encerrada')).toBeOnTheScreen();
    await user.press(pastClass());
    const open = sheet('Sistemas Distribuídos');
    expect(open).toBeOnTheScreen();
    // a folha de faltas, não a de disciplinas em curso
    expect(sheet('Disciplinas em Curso')).toBeNull();
    expect(
      within(open!).getByRole('header', { name: 'Você foi a esta aula?' }),
    ).toBeOnTheScreen();
    expect(
      within(open!).getByText(
        'Segunda, 12 de outubro · 14:20–16:00 · 2 tempos',
      ),
    ).toBeOnTheScreen();
    expect(within(open!).getByText('0 de 15 tempos')).toBeOnTheScreen();
    await user.press(within(open!).getByRole('tab', { name: 'Faltei' }));
    expect(mockMark).toHaveBeenCalledWith(
      {
        subjectId: '10892',
        date: '2026-10-12',
        start: 860,
        end: 960,
        slots: 2,
      },
      true,
    );
  });

  it('labels the absence on the agenda', async () => {
    mockAbsenceKeys = new Set(['10892@2026-10-12@860']);
    const user = userEvent.setup();
    await renderHome();
    await user.press(screen.getByRole('tab', { name: MONDAY }));
    expect(pastClass()).toHaveAccessibleName(
      'Sistemas Distribuídos, 14:20 às 16:00, T3–T4, Sala 6019 B, falta marcada',
    );
    expect(within(pastClass()).getByText('Falta')).toBeOnTheScreen();
  });

  it('keeps upcoming classes on the classes sheet', async () => {
    const user = userEvent.setup();
    await renderHome();
    await user.press(
      screen.getByRole('tab', { name: 'Quinta, 15 de outubro' }),
    );
    await user.press(
      screen.getByRole('button', {
        name: 'Compiladores, 8:50 às 10:30, M3–M4, Sala 6113 D, Manhã',
      }),
    );
    expect(sheet('Disciplinas em Curso')).toBeOnTheScreen();
  });

  it('opens the absences of a subject from the classes sheet', async () => {
    const user = userEvent.setup();
    await renderHome();
    await user.press(
      screen.getByRole('button', {
        name: 'Otimização Combinatória, 12:20 às 14:10, T1–T2, Sala 6019 B, Tarde',
      }),
    );
    const classes = sheet('Disciplinas em Curso')!;
    expect(
      within(classes).getAllByText('Nenhuma falta marcada').length,
    ).toBeGreaterThan(0);
    await user.press(
      within(classes).getByRole('button', {
        name: 'Marcar faltas em Otimização Combinatória',
      }),
    );
    await waitFor(() => expect(sheet('Disciplinas em Curso')).toBeNull());
    const open = sheet('Otimização Combinatória')!;
    expect(
      within(open).getByRole('header', { name: 'Aulas recentes' }),
    ).toBeOnTheScreen();
    // a de hoje (12:20) ainda não terminou; a de quinta, 8/10, sim
    expect(
      within(open).getByRole('checkbox', { name: /Quinta, 8 de outubro/ }),
    ).toBeOnTheScreen();
    expect(
      within(open).queryByText(/Terça, 13 de outubro/),
    ).not.toBeOnTheScreen();
  });
});

it('takes the week to the calendar of the phone, where the device has one', async () => {
  const take = { name: 'Levar para o calendário' };
  await renderHome();
  expect(screen.queryByRole('button', take)).toBeNull();
  mockCalendar = {
    ...NO_CALENDAR,
    available: true,
    plan: buildClassCalendar(schedule, {
      today: '2026-10-13',
      term: null,
      text: calendarText,
    }),
  };
  await renderHome();
  await userEvent.setup().press(screen.getByRole('button', take));
  expect(
    // a Computação Gráfica está cancelada e não vai
    within(sheet(take.name)!).getByText('3 disciplinas, com sala'),
  ).toBeOnTheScreen();
});

it('shares the week with the teachers of each subject', async () => {
  mockShare.mockResolvedValueOnce(undefined);
  await renderHome();
  await userEvent
    .setup()
    .press(
      screen.getByRole('button', { name: 'Compartilhar grade da semana' }),
    );
  await waitFor(() => expect(mockShare).toHaveBeenCalled());
  expect(mockLoadTeachers).toHaveBeenCalledWith(schedule);
  const [uri] = mockShare.mock.calls[0] as [string];
  const bytes = Uint8Array.from(atob(uri.split(',')[1]), char =>
    char.charCodeAt(0),
  );
  const svg = new TextDecoder().decode(bytes);
  expect(svg).toContain('Turma 1 · Ana Souza, João Lima');
  // fora de uma loja: sem onde baixar e sem legenda
  expect(svg).not.toContain('grátis');
  expect(mockShare.mock.calls[0][1]).toBeUndefined();
});

it('says where to get the app on the shared week, with the link in the caption', async () => {
  mockCanInvite = true;
  try {
    mockShare.mockResolvedValueOnce(undefined);
    await renderHome();
    await userEvent
      .setup()
      .press(
        screen.getByRole('button', { name: 'Compartilhar grade da semana' }),
      );
    await waitFor(() => expect(mockShare).toHaveBeenCalled());
    const [uri, caption] = mockShare.mock.calls[0] as [string, string];
    const bytes = Uint8Array.from(atob(uri.split(',')[1]), char =>
      char.charCodeAt(0),
    );
    expect(new TextDecoder().decode(bytes)).toContain(
      'Feito com o app AO UERJ · grátis para Android e iPhone',
    );
    expect(caption).toMatch(
      /^Minha grade de 2026\.2, feita no app AO UERJ:\nAndroid: https:\/\/play\.google\.com\/.*utm_source%3Dgrade\niPhone: https:\/\/apps\.apple\.com\/br\/app\/id6835308883$/,
    );
  } finally {
    mockCanInvite = false;
  }
});

it('shares the week without teachers when they cannot be read', async () => {
  mockLoadTeachers.mockRejectedValueOnce(new Error('offline'));
  mockShare.mockResolvedValueOnce(undefined);
  await renderHome();
  await userEvent
    .setup()
    .press(
      screen.getByRole('button', { name: 'Compartilhar grade da semana' }),
    );
  await waitFor(() => expect(mockShare).toHaveBeenCalled());
});

it('reports a failed share with a snackbar', async () => {
  const showError = jest.spyOn(snackbar, 'error');
  mockShare.mockRejectedValueOnce(new Error('boom'));
  await renderHome();
  await userEvent
    .setup()
    .press(
      screen.getByRole('button', { name: 'Compartilhar grade da semana' }),
    );
  await waitFor(() => expect(mockShare).toHaveBeenCalled());
  expect(showError).toHaveBeenCalledWith(
    'Não foi possível compartilhar a grade.',
    'Tente novamente.',
  );
});

it('shows a skeleton instead of a spinner while nothing has loaded', async () => {
  mockSchedule = makeQuery<AttendedClassesSchedule[]>(undefined, {
    isLoading: true,
    isFetching: true,
  });
  mockGrades = makeQuery<ClassGrade[]>(undefined, {
    isLoading: true,
    isFetching: true,
  });
  mockRid = makeQuery<PartialRidResult>(undefined, {
    isLoading: true,
    isFetching: true,
  });
  await renderHome();
  expect(screen.getByLabelText('Carregando dados…')).toBeBusy();
  expect(screen.queryByRole('progressbar')).not.toBeOnTheScreen();
  // nenhum estado vazio: nem "não começou" nem bloqueado/erro
  expect(screen.queryByText(NOT_STARTED)).not.toBeOnTheScreen();
  expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
});

it('says the period has not started when there is nothing yet', async () => {
  mockSchedule = makeQuery<AttendedClassesSchedule[]>([]);
  mockGrades = makeQuery<ClassGrade[]>([]);
  await renderHome();
  expect(screen.getByText(NOT_STARTED)).toBeOnTheScreen();
  expect(drawsIcon('event_upcoming')).toBe(true);
});

it('explains a blocked portal without saved data and retries', async () => {
  const blocked = new AppError('POSSIBLY_BLOCKED');
  mockSchedule = makeQuery<AttendedClassesSchedule[]>(undefined, {
    error: blocked,
  });
  mockGrades = makeQuery<ClassGrade[]>(undefined, { error: blocked });
  mockRid = makeQuery<PartialRidResult>(undefined, { error: blocked });
  await renderHome();
  // não é erro: título, o motivo anunciado como alerta e o cadeado
  expect(
    screen.getByRole('header', { name: 'Aluno Online bloqueado' }),
  ).toBeOnTheScreen();
  expect(screen.getByRole('alert')).toHaveTextContent(/costuma bloquear/);
  expect(drawsIcon('lock')).toBe(true);
  await userEvent.setup().press(screen.getByRole('button', RETRY));
  expect(mockSchedule.refetch).toHaveBeenCalled();
  expect(mockGrades.refetch).toHaveBeenCalled();
  expect(mockRid.refetch).toHaveBeenCalled();
});

it('offers what keeps working while the portal is blocked', async () => {
  const blocked = new AppError('POSSIBLY_BLOCKED');
  mockSchedule = makeQuery<AttendedClassesSchedule[]>(undefined, {
    error: blocked,
  });
  mockGrades = makeQuery<ClassGrade[]>(undefined, { error: blocked });
  mockRid = makeQuery<PartialRidResult>(undefined, { error: blocked });
  await renderHome();
  expect(
    screen.getByRole('header', { name: 'Continua funcionando' }),
  ).toBeOnTheScreen();
  // sem a sessão de aluno, o Agora no campus não existe neste aparelho
  expect(
    screen.queryByRole('button', { name: 'Agora no campus' }),
  ).not.toBeOnTheScreen();
  const user = userEvent.setup();
  await user.press(screen.getByRole('button', { name: 'Documentos' }));
  expect(mockNavigate).toHaveBeenLastCalledWith('Emissão de Documentos');
  await user.press(screen.getByRole('button', { name: 'Mapa do campus' }));
  expect(mockNavigate).toHaveBeenLastCalledWith('Mapa');
});

it('lists the campus notices among what keeps working when the device has them', async () => {
  const blocked = new AppError('POSSIBLY_BLOCKED');
  mockSchedule = makeQuery<AttendedClassesSchedule[]>(undefined, {
    error: blocked,
  });
  mockGrades = makeQuery<ClassGrade[]>(undefined, { error: blocked });
  mockServices.campusNow = { supported: true };
  try {
    await renderHome();
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Agora no campus' }));
    expect(mockNavigate).toHaveBeenLastCalledWith('Agora no campus');
  } finally {
    mockServices.campusNow = { supported: false };
  }
});

it.each([
  ['sao-goncalo', ['Documentos', 'Mapa do campus', 'Agora no campus']],
  // sem mapa nem avisos de lá
  ['resende', ['Documentos']],
] as const)(
  'offers only what works in %s while the portal is blocked',
  async (campus, titles) => {
    mockCampus = { campus, declined: [] };
    const blocked = new AppError('POSSIBLY_BLOCKED');
    mockSchedule = makeQuery<AttendedClassesSchedule[]>(undefined, {
      error: blocked,
    });
    mockGrades = makeQuery<ClassGrade[]>(undefined, { error: blocked });
    mockServices.campusNow = { supported: true };
    try {
      await renderHome();
      const offered = ['Documentos', 'Mapa do campus', 'Agora no campus'];
      expect(
        offered.filter(name => screen.queryByRole('button', { name })),
      ).toEqual(titles);
    } finally {
      mockServices.campusNow = { supported: false };
    }
  },
);

it('keeps saved data visible under a single blocked notice', async () => {
  const blocked = new AppError('POSSIBLY_BLOCKED');
  mockSchedule = makeQuery(schedule, { error: blocked });
  mockGrades = makeQuery(grades, { error: blocked });
  await renderHome();
  // um só aviso (um só "Tentar novamente"), do tipo `blocked`: alerta com o
  // cadeado, dizendo que os dados na tela são os salvos e de quando
  expect(screen.getAllByRole('button', RETRY)).toHaveLength(1);
  expect(screen.getByRole('alert')).toHaveTextContent(
    /^Aluno Online bloqueado pela UERJ\. Exibindo os últimos dados salvos\. Última atualização: /,
  );
  expect(
    screen.queryByRole('header', { name: 'Continua funcionando' }),
  ).not.toBeOnTheScreen();
  expect(drawsIcon('lock')).toBe(true);
  await userEvent.setup().press(screen.getByRole('button', RETRY));
  expect(mockSchedule.refetch).toHaveBeenCalled();
  expect(mockGrades.refetch).toHaveBeenCalled();
  expect(screen.getByRole('header', { name: 'Olá, Marina' })).toBeOnTheScreen();
  expect(screen.getAllByLabelText(/^P1/)).toHaveLength(3);
});

it('does not call a blocked page an error beside the saved data', async () => {
  const blocked = new AppError('POSSIBLY_BLOCKED');
  // a grade está salva; as notas e o RID nunca foram lidos e estão bloqueados
  mockSchedule = makeQuery(schedule, { error: blocked });
  mockGrades = makeQuery<ClassGrade[]>(undefined, { error: blocked });
  mockRid = makeQuery<PartialRidResult>(undefined, { error: blocked });
  await renderHome();
  expect(screen.getByRole('alert')).toHaveTextContent(
    /^Aluno Online bloqueado pela UERJ\./,
  );
  expect(screen.queryByText(/^Ops, parece que houve um erro/)).toBeNull();
  expect(screen.getAllByRole('button', RETRY)).toHaveLength(1);
});

it('shows one offline notice for all the saved data', async () => {
  mockOnline = false;
  await renderHome();
  // um só aviso, do tipo `offline`: neutro (sem alerta) e com a nuvem riscada
  expect(screen.getAllByRole('button', RETRY)).toHaveLength(1);
  expect(
    screen.getByText(/^Sem conexão\. Exibindo os últimos dados salvos\./),
  ).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
  expect(drawsIcon('cloud_off')).toBe(true);
});

it('does not keep the pull-to-refresh spinner going while offline', async () => {
  mockOnline = false;
  const never = () => new Promise<void>(() => undefined);
  mockSchedule = makeQuery(schedule, { refetch: jest.fn(never) });
  mockGrades = makeQuery(grades, { refetch: jest.fn(never) });
  mockRid = makeQuery<PartialRidResult>(
    { subjects: [], updatedAt: '' },
    { refetch: jest.fn(never) },
  );
  await renderHome();
  await userEvent.setup().pullToRefresh(panelScroll());
  expect(mockSchedule.refetch).toHaveBeenCalled();
  // o RefreshControl simulado não repassa props: o estado fica no elemento
  // que o painel entrega ao ScrollView
  expect(panelScroll().props.refreshControl.props.refreshing).toBe(false);
});

it('keeps the day timeline visible when the schedule arrives after mount', async () => {
  mockSchedule = makeQuery<AttendedClassesSchedule[]>(undefined, {
    isLoading: true,
    isFetching: true,
  });
  await renderHome();
  mockSchedule = makeQuery(schedule);
  await screen.rerender(<HomePage />);
  expect(screen.getByText('Livre · 1h50')).toBeVisible();
  expect(
    screen.getByRole('button', {
      name: 'Compiladores, 8:50 às 10:30, M3–M4, Sala 6113 D, encerrada',
    }),
  ).toBeVisible();
  expect(
    screen.getByRole('button', {
      name: 'Otimização Combinatória, 12:20 às 14:10, T1–T2, Sala 6019 B, Tarde',
    }),
  ).toBeVisible();
});

it('shows the error card and the help when several parts fail', async () => {
  mockSchedule = makeQuery<AttendedClassesSchedule[]>(undefined, {
    error: new AppError('NETWORK'),
  });
  mockGrades = makeQuery<ClassGrade[]>(undefined, {
    error: new AppError('NETWORK'),
  });
  await renderHome();
  const message = screen.getByRole('alert', {
    name: 'Ops, parece que houve um erro nos seguintes componentes: Grade de Horários, Quadro de notas. Toque aqui para tentar novamente.',
  });
  // variante `card`: caixa com fio e o ícone ao lado da mensagem (o estado
  // centralizado não tem borda e centraliza o texto)
  expect(message.parent?.parent).toHaveStyle({
    flexDirection: 'row',
    borderWidth: LIGHT.borders.hairline,
  });
  expect(message).not.toHaveStyle({ textAlign: 'center' });
  expect(
    screen.getByRole('header', { name: 'Caso o erro persista' }),
  ).toBeOnTheScreen();
  await userEvent.setup().press(screen.getByRole('button', RETRY));
  expect(mockSchedule.refetch).toHaveBeenCalled();
  expect(mockGrades.refetch).toHaveBeenCalled();
});

it('does not show the RID of a past enrollment as the current state', async () => {
  // fim do período: a grade veio vazia e o portal ainda tem o RID de março
  mockSchedule = makeQuery<AttendedClassesSchedule[]>([]);
  mockGrades = makeQuery<ClassGrade[]>([]);
  mockRid = makeQuery<PartialRidResult>({ ...rid, updatedAt: ' 03/03/2026 ' });
  await renderHome();
  expect(
    screen.queryByRole('header', { name: 'RID Parcial' }),
  ).not.toBeOnTheScreen();
  expect(
    screen.getByText(
      'O Aluno Online não lista disciplinas em curso para você.',
    ),
  ).toBeOnTheScreen();
  expect(screen.queryByText(NOT_STARTED)).not.toBeOnTheScreen();
});

it('lists the subjects without a time in the grid instead of an empty week', async () => {
  const internship = subject(
    'IME02-10999',
    'Estágio Supervisionado III',
    'Não informado',
  );
  mockSchedule = makeQuery<AttendedClassesSchedule[]>([
    {
      class: internship,
      dayAlias: '',
      dayNumber: 0,
      subject_id: internship.id,
      periodAlias: '',
      startTimeAlias: '',
      endTimeAlias: '',
      start_time_in_minutes: -1,
      end_time_in_minutes: -1,
    },
  ]);
  mockGrades = makeQuery<ClassGrade[]>([]);
  mockRid = makeQuery<PartialRidResult>({ ...rid, updatedAt: ' 03/03/2026 ' });
  await renderHome();
  expect(
    screen.getByRole('header', { name: 'Sem horário fixo' }),
  ).toBeOnTheScreen();
  expect(screen.getByText('Estágio Supervisionado III')).toBeOnTheScreen();
  // nem semana vazia, nem próxima aula, nem RID antigo, nem "não se iniciou"
  expect(
    screen.queryByRole('header', { name: 'Semana' }),
  ).not.toBeOnTheScreen();
  expect(
    screen.queryByRole('header', { name: 'RID Parcial' }),
  ).not.toBeOnTheScreen();
  expect(screen.queryByText(NOT_STARTED)).not.toBeOnTheScreen();
});

it('shows the partial RID during enrollment, with the queue status spelled out', async () => {
  mockSchedule = makeQuery<AttendedClassesSchedule[]>([]);
  mockGrades = makeQuery<ClassGrade[]>([]);
  mockRid = makeQuery(rid);
  await renderHome();
  expect(screen.getByRole('header', { name: 'RID Parcial' })).toBeOnTheScreen();
  expect(
    screen.getByText('Última atualização em 12/10/2026 14:32'),
  ).toBeOnTheScreen();
  expect(screen.getByText('Sem posição')).toBeOnTheScreen();
  expect(screen.getByText('Indeferida: choque de horário')).toBeOnTheScreen();
  expect(screen.getByText('Situação: Deferida')).toBeOnTheScreen();
  await userEvent.setup().press(
    screen.getByRole('button', {
      name: 'Sistemas Distribuídos, IME02-10892, Turma 2. Solicitadas/Oferecidas: 38 de 40, Crítico. Sua posição: 12, Bom. Situação: Deferida',
    }),
  );
  expect(mockNavigate).toHaveBeenCalledWith('Pesquisa de Disciplinas', {
    subjectId: 'IME02-10892',
    sourceRoute: 'Início',
  });
});

it('keeps the sheet of what is new open when the portal turns out blocked', async () => {
  // a folha abre no carregamento, antes de o bloqueio aparecer
  mockSchedule = makeQuery<AttendedClassesSchedule[]>(undefined, {
    isLoading: true,
  });
  const view = await renderHome();
  expect(
    await screen.findByRole('header', { name: 'Funcionalidades exclusivas' }),
  ).toBeOnTheScreen();
  const blocked = new AppError('POSSIBLY_BLOCKED');
  mockSchedule = makeQuery<AttendedClassesSchedule[]>(undefined, {
    error: blocked,
  });
  mockGrades = makeQuery<ClassGrade[]>(undefined, { error: blocked });
  await view.rerender(<HomePage />);
  expect(
    screen.getByRole('header', { name: 'Aluno Online bloqueado' }),
  ).toBeOnTheScreen();
  expect(sheet('Funcionalidades exclusivas')).not.toBeNull();
});

it('presents what is new in a sheet once per version', async () => {
  await renderHome();
  expect(
    await screen.findByRole('header', { name: 'Funcionalidades exclusivas' }),
  ).toBeOnTheScreen();
  expect(
    screen.getByText('O que o AO UERJ faz além do Aluno Online:'),
  ).toBeOnTheScreen();
  // sem o módulo dos avisos no aparelho, a novidade da versão não aparece
  expect(screen.queryByText('Notificações')).toBeNull();
  expect(
    screen.getByLabelText(/^Quanto preciso na PF, novo\. No quadro de notas/),
  ).toBeOnTheScreen();
  expect(
    screen.getByLabelText(/^Controle de faltas, novo\. Marque as faltas/),
  ).toBeOnTheScreen();
  // personalizar o Início e o widget não são "além do Aluno Online"
  expect(screen.queryByText('Início do seu jeito')).toBeNull();
  expect(screen.queryByText('Widget e atalhos')).toBeNull();
});

it('lists the notifications as new where the device has them', async () => {
  mockNotifications.supported = true;
  mockNotifications.backgroundChecks = true;
  try {
    await renderHome();
    expect(
      await screen.findByLabelText(
        /^Notificações, novo\. Lembrete antes de cada aula e avisos de nota nova/,
      ),
    ).toBeOnTheScreen();
  } finally {
    mockNotifications.supported = false;
    mockNotifications.backgroundChecks = false;
  }
});

it('lists only the class reminders where there is no portal check (iPhone)', async () => {
  mockNotifications.supported = true;
  try {
    await renderHome();
    expect(
      await screen.findByLabelText(
        'Notificações, novo. Lembrete antes de cada aula, com o horário e a sala.',
      ),
    ).toBeOnTheScreen();
  } finally {
    mockNotifications.supported = false;
  }
});

it('opens on the grades when the app shortcut asks for them', async () => {
  mockRouteParams = { focus: 'grades' };
  await renderHome();
  expect(mockSetParams).not.toHaveBeenCalled();
  // a rolagem espera o quadro de notas ter posição na tela
  await fireEvent(screen.getByTestId('home-grades'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 420, width: 320, height: 200 } },
  });
  expect(mockSetParams).toHaveBeenCalledWith({ focus: undefined });
});

it('stays at the top and says why when the period has no grades for the shortcut', async () => {
  const info = jest.spyOn(snackbar, 'info').mockImplementation(() => undefined);
  mockRouteParams = { focus: 'grades' };
  mockGrades = makeQuery<ClassGrade[]>([]);
  await renderHome();
  expect(screen.queryByTestId('home-grades')).toBeNull();
  expect(info).toHaveBeenCalledWith('Sem notas no período', expect.any(String));
  expect(mockSetParams).toHaveBeenCalledWith({ focus: undefined });
});

it('keeps the grades shortcut waiting when the grades failed to load', async () => {
  const info = jest.spyOn(snackbar, 'info').mockImplementation(() => undefined);
  mockRouteParams = { focus: 'grades' };
  mockGrades = makeQuery<ClassGrade[]>(undefined, {
    error: new Error('offline'),
  });
  await renderHome();
  // "Sem notas no período" seria falso: o pedido espera as notas chegarem
  expect(info).not.toHaveBeenCalled();
  expect(mockSetParams).not.toHaveBeenCalled();
});

describe('provas e trabalhos', () => {
  const evaluation = (patch: Partial<Evaluation>): Evaluation => ({
    id: 'e1',
    subjectId: '10892',
    subjectName: 'Sistemas Distribuídos',
    type: 'P2',
    date: '2026-10-19',
    time: 860,
    note: '',
    reminders: ['eve', 'day'],
    earlyTime: 1200,
    dayTime: 420,
    done: false,
    ...patch,
  });

  afterEach(() => {
    mockEvaluations = [];
    mockSaveEvaluation.mockClear();
  });

  it('lists the coming ones under the next class, with the count and the note', async () => {
    mockEvaluations = [
      evaluation({ note: 'Capítulos 3 a 5 do Tanenbaum.' }),
      evaluation({
        id: 'e2',
        subjectId: '10871',
        subjectName: 'Compiladores',
        type: 'work',
        date: '2026-10-15',
        time: 1439,
      }),
    ];
    await renderHome();
    expect(
      screen.getByRole('header', { name: 'Próximas avaliações' }),
    ).toBeOnTheScreen();
    const rows = screen.getAllByRole('button', { name: /\. Em \d dias\./ });
    expect(rows.map(row => row.props.accessibilityLabel)).toEqual([
      'Entrega do trabalho de Compiladores, Quinta, 15 de outubro, até 23:59. Em 2 dias.',
      'P2 de Sistemas Distribuídos, Segunda, 19 de outubro, 14:20 · Sala 6019 B. Em 6 dias. Capítulos 3 a 5 do Tanenbaum.',
    ]);
    // o quadro de notas mostra a data da P2 até a nota sair
    expect(
      screen.getByRole('button', {
        name: 'P2 de Sistemas Distribuídos anotada para Segunda, 19 de outubro',
      }),
    ).toBeOnTheScreen();
    expect(screen.getByText('19/10')).toBeOnTheScreen();
    // a semana marca o dia do trabalho
    expect(
      screen.getByRole('tab', { name: 'Quinta, 15 de outubro, 1 avaliação' }),
    ).toBeOnTheScreen();
  });

  it('flags the exam in the next class', async () => {
    mockEvaluations = [
      evaluation({
        subjectId: '10933',
        subjectName: 'Otimização Combinatória',
        type: 'P1',
        date: '2026-10-13',
        time: 740,
      }),
    ];
    await renderHome();
    expect(
      screen.getByRole('button', {
        name: 'Otimização Combinatória, 12:20 às 14:10, Sala 6019 B, P1 nesta aula. Ver disciplinas em curso',
      }),
    ).toBeOnTheScreen();
    expect(screen.getByText('P1 nesta aula')).toBeOnTheScreen();
  });

  it('writes one down from the grades: the empty cell opens the sheet with the exam', async () => {
    await renderHome();
    expect(screen.getByText('Nenhuma avaliação anotada')).toBeOnTheScreen();
    const user = userEvent.setup();
    await user.press(
      screen.getByRole('button', {
        name: 'P2 sem nota. Anotar a data da P2 de Sistemas Distribuídos',
      }),
    );
    expect(sheet('Nova avaliação')).not.toBeNull();
    await user.press(screen.getByRole('button', { name: 'Salvar' }));
    expect(mockSaveEvaluation).toHaveBeenCalledWith(
      expect.objectContaining({
        subjectId: '10892',
        type: 'P2',
        date: '2026-10-19',
        time: 860,
      }),
    );
  });
});

describe('salas anotadas', () => {
  // as aulas de Otimização, terça e quinta, sem sala no Aluno Online
  const NO_ROOM = subject('IME04-10933', 'Otimização Combinatória', '');
  const unknown = schedule.map(item =>
    item.class === OTIM ? { ...item, class: NO_ROOM } : item,
  );
  const next = (place: string) =>
    screen.getByRole('button', {
      name: `Otimização Combinatória, 12:20 às 14:10, ${place}. Ver disciplinas em curso`,
    });
  /** O servidor da turma, com as respostas de terça (12:20). */
  const classServer = (...options: ReturnType<typeof option>[]) => ({
    list: jest.fn(async () => [
      { ...answers(options, 2), subject: '10933', start: 740 },
    ]),
    answer: jest.fn(async () => undefined),
  });

  beforeEach(async () => {
    mockSchedule = makeQuery(unknown);
    await mockServices.rooms.load();
  });

  it('notes the room of the next class, and shows it everywhere', async () => {
    const user = userEvent.setup();
    await renderHome();
    expect(next('Sala não informada')).toBeOnTheScreen();
    await user.press(
      screen.getByRole('button', {
        name: 'Anotar sala de Otimização Combinatória',
      }),
    );
    const open = sheet('Anotar salas')!;
    await fireEvent.changeText(
      within(open).getByLabelText('Sala de terça, 12:20'),
      '5098 F',
    );
    await user.press(within(open).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(sheet('Anotar salas')).toBeNull());

    expect(next('Sala 5098 F, você anotou')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', {
        name: 'Otimização Combinatória, 12:20 às 14:10, T1–T2, Sala 5098 F, Tarde',
      }),
    ).toBeOnTheScreen();
    // a de terça vale também na quinta
    await user.press(
      screen.getByRole('tab', { name: 'Quinta, 15 de outubro' }),
    );
    expect(
      screen.getByRole('button', {
        name: 'Otimização Combinatória, 12:20 às 14:10, T1–T2, Sala 5098 F, Tarde',
      }),
    ).toBeOnTheScreen();
  });

  it('notes the room of any subject from the classes sheet', async () => {
    const user = userEvent.setup();
    await renderHome();
    await user.press(next('Sala não informada'));
    const classes = sheet('Disciplinas em Curso')!;
    // só a disciplina sem sala no Aluno Online tem o botão
    expect(
      within(classes).getAllByRole('button', { name: /^Anotar sala/ }),
    ).toHaveLength(1);
    await user.press(
      within(classes).getByRole('button', {
        name: 'Anotar sala de Otimização Combinatória',
      }),
    );
    await waitFor(() => expect(sheet('Disciplinas em Curso')).toBeNull());
    expect(
      within(sheet('Anotar salas')!).getByLabelText('Sala de terça, 12:20'),
    ).toBeOnTheScreen();
  });

  it('asks whether the room a colleague wrote is right', async () => {
    const user = userEvent.setup();
    const server = classServer(option([room('5098 F', 740)], 1));
    mockServices.rooms = roomsFixture({ scope: 's', server });
    await mockServices.rooms.load();
    await renderHome();
    expect(
      await screen.findByText('Um colega da turma anotou. É isso?'),
    ).toBeOnTheScreen();
    expect(next('Sala 5098 F')).toBeOnTheScreen();
    await user.press(
      screen.getByRole('button', { name: 'É isso: confirmar a sala' }),
    );
    expect(await screen.findByText('Você confirmou')).toBeOnTheScreen();
    expect(server.answer).toHaveBeenCalledWith(
      expect.objectContaining({ period: '2026.2' }),
      [
        {
          subject: '10933',
          classNumber: 1,
          day: 2,
          start: 740,
          segments: [room('5098 F', 740)],
        },
      ],
    );
  });

  it('shows the change of room on the week, at its hour', async () => {
    const server = classServer(
      option([room('5098 F', 740), room('LEE 09', 800)], 3),
    );
    mockServices.rooms = roomsFixture({ scope: 's', server });
    await mockServices.rooms.load();
    await renderHome();
    expect(await screen.findByText('13:20 · LEE 09')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', {
        name: 'Otimização Combinatória, 12:20 às 14:10, T1–T2, Sala 5098 F, depois LEE 09 às 13:20, Tarde',
      }),
    ).toBeOnTheScreen();
  });

  it('reads the rooms of the class again when the student pulls the screen', async () => {
    const server = classServer(option([room('5098 F', 740)], 2));
    mockServices.rooms = roomsFixture({ scope: 's', server });
    await mockServices.rooms.load();
    await renderHome();
    await screen.findByText('2 colegas confirmaram');
    server.list.mockClear();
    await userEvent.setup().pullToRefresh(panelScroll());
    await waitFor(() => expect(server.list).toHaveBeenCalledTimes(1));
  });
});

describe('the Home of each campus', () => {
  const sections = async () => {
    await renderHome();
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Personalizar o Início' }));
    await screen.findByText(/^Seções/);
    return screen
      .getAllByRole('switch', { name: /, posição/ })
      .map(item => String(item.props.accessibilityLabel).split(', posição')[0]);
  };
  const usual = ['Próxima aula', 'Próximas avaliações', 'Notas', 'Semana'];

  it('shows the bandejão under the name of the campus that publishes its hours', async () => {
    mockCampus = { campus: 'zona-oeste', declined: [] };
    mockRestaurants = [
      {
        campus: 'zona-oeste',
        days: [2],
        meals: [{ name: 'Almoço', from: '11:00', until: '14:00' }],
        note: 'Segunda a sexta',
      },
    ];
    expect(await sections()).toEqual([
      'Próxima aula',
      'Zona Oeste',
      ...usual.slice(1),
    ]);
    expect(screen.getByText('O horário do bandejão')).toBeOnTheScreen();
    expect(screen.getByText('Almoço das 11:00 às 14:00')).toBeOnTheScreen();
  });

  it('has no campus section, nor Companhia, where there is neither bandejão nor notices', async () => {
    mockCampus = { campus: 'caxias', declined: [] };
    mockSchedule = makeQuery([
      meeting(
        subject('FEBF07-15370', 'Educação e Baixada', 'Sala 107'),
        2,
        'N1',
        ['18:00', 1080],
        ['19:40', 1180],
      ),
    ]);
    const rememberClasses = jest.fn(async () => undefined);
    mockServices.campusNow = { supported: true, rememberClasses };
    mockServices.companion = { supported: true };
    try {
      expect(await sections()).toEqual(usual);
      // e a aula diz onde é
      expect(screen.getAllByText(/FEBF · Caxias/).length).toBeGreaterThan(0);
      // nada do Pavilhão para o celular perguntar "ainda está lá?"
      expect(rememberClasses).toHaveBeenLastCalledWith([]);
    } finally {
      mockServices.campusNow = { supported: false };
      mockServices.companion = { supported: false };
    }
  });
});

describe('Personalizar o Início', () => {
  const headers = () =>
    screen
      .getAllByRole('header')
      .map(node => String(node.props.children))
      .filter(text =>
        ['Próxima aula', 'Próximas avaliações', 'Notas', 'Semana'].includes(
          text,
        ),
      );

  it('hides, reorders and restyles the sections, live and saved on the device', async () => {
    const write = jest.spyOn(mockServices.preferences, 'write');
    const user = userEvent.setup();
    await renderHome();
    expect(headers()).toEqual([
      'Próxima aula',
      'Próximas avaliações',
      'Notas',
      'Semana',
    ]);

    await user.press(
      screen.getByRole('button', { name: 'Personalizar o Início' }),
    );
    expect(
      await screen.findByText('Seções · 4 de 4 no Início'),
    ).toBeOnTheScreen();

    // esconde as notas e sobe a semana para logo depois da próxima aula
    await user.press(
      screen.getByRole('switch', { name: 'Notas, posição 3 de 4' }),
    );
    await user.press(screen.getByRole('button', { name: 'Subir Semana' }));
    await user.press(screen.getByRole('button', { name: 'Subir Semana' }));
    expect(screen.getByText('Seções · 3 de 4 no Início')).toBeOnTheScreen();
    await user.press(screen.getByRole('tab', { name: 'Só a data' }));
    await user.press(screen.getByRole('button', { name: 'Pronto' }));
    await waitFor(() =>
      expect(screen.queryByText('Seções · 3 de 4 no Início')).toBeNull(),
    );

    expect(headers()).toEqual([
      'Próxima aula',
      'Semana',
      'Próximas avaliações',
    ]);
    expect(screen.queryByText('Olá, Marina')).toBeNull();
    expect(write).toHaveBeenLastCalledWith(
      's',
      'home-layout',
      expect.objectContaining({
        order: [
          'next-class',
          'companion',
          'campus',
          'week',
          'evaluations',
          'grades',
        ],
        hidden: ['grades'],
        greeting: 'date',
      }),
    );
  });

  it('restores the usual Home and asks again when every section is hidden', async () => {
    const user = userEvent.setup();
    await renderHome();
    await user.press(
      screen.getByRole('button', { name: 'Personalizar o Início' }),
    );
    for (const name of [
      'Próxima aula, posição 1 de 4',
      'Próximas avaliações, posição 2 de 4',
      'Notas, posição 3 de 4',
      'Semana, posição 4 de 4',
    ])
      await user.press(await screen.findByRole('switch', { name }));
    await user.press(screen.getByRole('button', { name: 'Pronto' }));
    expect(await screen.findByText('Seu Início está vazio')).toBeOnTheScreen();

    await user.press(
      screen.getByRole('button', { name: 'Personalizar o Início' }),
    );
    await user.press(
      await screen.findByRole('button', {
        name: 'Restaurar o Início de sempre',
      }),
    );
    await user.press(screen.getByRole('button', { name: 'Pronto' }));
    await waitFor(() => expect(headers()).toHaveLength(4));
  });
});
