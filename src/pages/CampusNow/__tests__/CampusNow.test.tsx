import React from 'react';
import { Share } from 'react-native';
import {
  act,
  fireEvent,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';

import { snackbar } from '@components/ui';
import { bundledCampusMap } from '@root/adapters/outbound/campus-map';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { CampusMap } from '@root/modules/campus-map/application/CampusMap';
import { CampusNow } from '@root/modules/campus-now/application/CampusNow';
import type { CampusNowServerPort } from '@root/modules/campus-now/application/ports';
import type { CampusId } from '@root/modules/campus/domain/campus';
import {
  CampusNowError,
  type CampusNotice,
  type CampusLive,
  type WaitSummary,
  type NoticeCampus,
  type NoticeRequest,
} from '@root/modules/campus-now/domain/campusNow';
import type { CampusDelivery } from '@root/modules/notifications/application/NotificationSettings';
import { AppError } from '@root/shared/errors/AppError';
import {
  createTestQueryClient,
  renderWithProviders,
} from '@root/test-utils/render';
import { roomsFixture } from '@root/test-utils/rooms';
import { headerStore } from '@templates/Header';
import { CampusNowPage } from '../CampusNow';

const MINUTE = 60_000;
// segunda, 23 de novembro de 2026, 14:10: a caminho de Cálculo II, às 14:20
let mockNow = new Date(2026, 10, 23, 14, 10);
const NOW = () => mockNow.getTime();

const lesson = (
  name: string,
  start: number,
  end: number,
  room: string,
): AttendedClassesSchedule => ({
  class: {
    id: name,
    name,
    class: '1',
    avaLocation: '',
    uerjLocation: `Pav. João Lyra Filho · ${room}`,
    status: 'ACTIVE',
  },
  dayAlias: 'Seg',
  dayNumber: 1,
  subject_id: name,
  periodAlias: 'T3',
  startTimeAlias: '',
  endTimeAlias: '',
  start_time_in_minutes: start,
  end_time_in_minutes: end,
});
const AT_MARACANA = [lesson('Cálculo II', 860, 960, 'Sala 6019 B')];
/** A FFP: o código da disciplina diz o campus, e a sala não diz o bloco. */
const AT_SAO_GONCALO: AttendedClassesSchedule[] = AT_MARACANA.map(item => ({
  ...item,
  subject_id: 'FFP04-09757',
  class: {
    ...item.class,
    id: 'FFP04-09757',
    name: 'Educação, Artes e Ludicidade I',
    uerjLocation: 'Sala 12',
  },
}));
let mockSchedule = { data: AT_MARACANA };
let mockHome: CampusId;
let mockParams: Record<string, unknown> | undefined;

function notice(partial: Partial<CampusNotice> = {}): CampusNotice {
  return {
    id: 'lift',
    campus: 'maracana',
    kind: 'elevators',
    status: 'long_queue',
    place: { type: 'elevators' },
    createdAt: NOW() - 29 * MINUTE,
    expiresAt: NOW() + 31 * MINUTE,
    state: 'active',
    confirmations: 7,
    ends: 0,
    confirmed: true,
    level: 4,
    mine: false,
    answer: null,
    thanked: false,
    flagged: false,
    views: null,
    thanks: null,
    ...partial,
  };
}

const YOU = { points: 290, level: 2, levelAt: 100, nextLevelAt: 300 };

let mockNotices: CampusNotice[];
let mockServer: jest.Mocked<CampusNowServerPort>;
let mockServices: Record<string, unknown>;
const NOTIFICATIONS = {
  supported: true,
  backgroundChecks: true,
  campusInBackground: true,
  ready: true,
  permission: 'granted',
  remoteDisabled: false,
  preferences: { campusAlerts: true },
};
let mockNotifications: typeof NOTIFICATIONS;
const mockAllow = jest.fn<Promise<CampusDelivery>, [number]>();

function services() {
  mockNotices = [
    notice(),
    notice({
      id: 'ru',
      kind: 'ru',
      status: 'short_queue',
      place: { type: 'ru' },
      mine: true,
      level: null,
      confirmations: 3,
      views: 37,
      thanks: 12,
    }),
    notice({
      id: 'wc',
      kind: 'restroom',
      status: 'no_water',
      place: { type: 'floor', block: 'F', floor: '3' },
      confirmed: false,
      confirmations: 0,
      level: null,
      createdAt: NOW() - 4 * MINUTE,
    }),
  ];
  const update = (id: string, change: Partial<CampusNotice>) => {
    mockNotices = mockNotices.map(item =>
      item.id === id ? { ...item, ...change } : item,
    );
    return mockNotices.find(item => item.id === id)!;
  };
  mockServer = {
    watch: jest.fn(),
    wait: jest.fn(),
    list: jest.fn(async (campus: NoticeCampus) => ({
      notices: mockNotices.filter(item => item.campus === campus),
      helpersToday: 214,
      you: YOU,
    })),
    report: jest.fn(async (request: NoticeRequest) => {
      const created = notice({
        id: mockNotices.some(item => item.id === 'novo') ? 'outro' : 'novo',
        ...request,
        createdAt: NOW(),
        mine: true,
        confirmed: false,
        confirmations: 0,
        level: null,
        views: 0,
        thanks: 0,
      });
      mockNotices = [created, ...mockNotices];
      return {
        notice: created,
        merged: false,
        replaced: null,
        you: {
          ...YOU,
          points: 300,
          level: 3,
          levelAt: 300,
          nextLevelAt: 800,
          earned: 10,
        },
      };
    }),
    answer: jest.fn(async (id: string, answer) => {
      const current = mockNotices.find(item => item.id === id)!;
      const next =
        answer === 'confirm'
          ? update(id, { answer, confirmations: current.confirmations + 1 })
          : current.mine
            ? update(id, { state: 'ended' })
            : update(id, { answer, ends: current.ends + 1 });
      return { notice: next, you: { ...YOU, points: 293, earned: 3 } };
    }),
    thank: jest.fn(async (id: string) => ({
      notice: update(id, { thanked: true }),
      you: { ...YOU, earned: 0 },
    })),
    flag: jest.fn(async (_id: string) => undefined),
    seen: jest.fn(async (_ids: readonly string[]) => undefined),
    you: jest.fn(async (_campus: NoticeCampus) => ({
      you: YOU,
      counts: {
        notices: 6,
        answers: 12,
        confirmedNotices: 4,
        thanksReceived: 41,
        viewsReceived: 312,
      },
      week: { notices: 6, views: 312, thanks: 41 },
      today: [mockNotices[1]],
    })),
    community: jest.fn(async (_campus: NoticeCampus, month: string) => ({
      week: {
        from: '2026-11-23',
        notices: 1240,
        answers: 4860,
        views: 9300,
        minutesToEnd: 38,
      },
      month: {
        month,
        weekdays: 17,
        notices: 240,
        problems: [
          {
            kind: 'elevators' as const,
            status: 'long_queue' as const,
            block: null,
            gate: null,
            days: 11,
            notices: 60,
            minutesToEnd: 170,
            peakHours: [7, 13],
          },
        ],
      },
    })),
  };
  const saved = new Map<string, unknown>();
  mockServices = {
    campusNow: new CampusNow({
      server: mockServer,
      store: {
        read: async <T,>(scope: string, key: string) =>
          (saved.get(`${scope}/${key}`) as T) ?? null,
        write: async <T,>(scope: string, key: string, value: T) => {
          saved.set(`${scope}/${key}`, value);
        },
      },
      account: () => ({ scope: 'account-1' }),
      now: NOW,
    }),
    campusMap: new CampusMap(bundledCampusMap),
    rooms: roomsFixture(),
    preferences: {
      read: async (_scope: string, key: string) =>
        key === 'campus' ? { campus: mockHome, declined: [] } : null,
      write: async () => undefined,
    },
    notifications: {
      settings: {
        subscribe: () => () => undefined,
        getSnapshot: () => mockNotifications,
        requestPermission: jest.fn(),
        allowCampusAlerts: mockAllow,
        openSettings: jest.fn(),
      },
    },
  };
}

jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useAppServices: () => mockServices,
  useIdentity: () => ({
    status: 'signedIn',
    account: { scope: 'account-1', name: 'MARINA', period: '2026.2' },
  }),
}));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => {
  const ReactModule = jest.requireActual<typeof import('react')>('react');
  const setParams = jest.fn();
  return {
    useNavigation: () => ({ navigate: mockNavigate, setParams }),
    useRoute: () => ({ params: mockParams }),
    useIsFocused: () => true,
    useFocusEffect: (effect: () => void | (() => void)) =>
      ReactModule.useEffect(effect, [effect]),
  };
});
jest.mock('@features/AttendedClassesSchedule/useNow', () => ({
  useNow: () => mockNow,
}));
jest.mock('@root/modules/academics/presentation/queries', () => ({
  useSchedule: () => mockSchedule,
}));
jest.mock('@root/modules/academics/presentation/QueryNotice', () => ({
  QueryNotice: () => null,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
// o convite só existe onde o app está numa loja
let mockCanInvite = false;
const mockMoment = jest.fn();
jest.mock('@root/modules/delivery/presentation/DeliveryProvider', () => ({
  ...jest.requireActual('@root/modules/delivery/presentation/DeliveryProvider'),
  useCanInvite: () => mockCanInvite,
  usePositiveMoment: () => mockMoment,
}));
beforeEach(() => {
  mockCanInvite = false;
});

const renderPage = () =>
  renderWithProviders(<CampusNowPage />, {
    queryClient: createTestQueryClient(),
  });

beforeEach(() => {
  mockNow = new Date(2026, 10, 23, 14, 10);
  mockSchedule = { data: AT_MARACANA };
  mockHome = 'maracana';
  mockParams = undefined;
  mockNotifications = NOTIFICATIONS;
  mockAllow.mockReset().mockResolvedValue('notification');
  services();
});

it('shows the notices on the map and in the list, the one on the way first, and asks "still there?"', async () => {
  await renderPage();
  expect(
    await screen.findByText('Os elevadores ainda estão com fila grande?'),
  ).toBeOnTheScreen();
  expect(
    screen.getAllByText('Você tem aula no 6º andar do bloco B às 14:20.')
      .length,
  ).toBeGreaterThan(0);
  expect(screen.getByText('214')).toBeOnTheScreen();
  // o desenho do mapa espera a largura medida
  await fireEvent(
    screen.getByLabelText('Mapa do campus com 3 avisos'),
    'layout',
    {
      nativeEvent: { layout: { width: 320, height: 232, x: 0, y: 0 } },
    },
  );
  // um pino por aviso, com nome para o leitor de tela
  expect(
    screen.getByRole('button', {
      name: 'Banheiro sem água, F, 3º andar, novo',
    }),
  ).toBeOnTheScreen();
  // o do aluno mostra quantos viram; o novo espera confirmação
  expect(
    screen.getByText('seu aviso · 37 viram · 12 valeus'),
  ).toBeOnTheScreen();
  expect(
    screen.getByText('novo · esperando confirmação · há 4 min'),
  ).toBeOnTheScreen();
  expect(screen.getByText('Quem avisou: nível 4')).toBeOnTheScreen();
  // o que apareceu conta em "quantos viram", menos o do aluno
  await waitFor(() =>
    expect(mockServer.seen).toHaveBeenCalledWith(['lift', 'wc']),
  );
});

it('answers "still there?" right on the card and moves to the next notice', async () => {
  const success = jest.spyOn(snackbar, 'success');
  const user = userEvent.setup();
  await renderPage();
  await user.press(
    await screen.findByRole('button', {
      name: 'Continua: Os elevadores ainda estão com fila grande?',
    }),
  );
  await waitFor(() =>
    expect(mockServer.answer).toHaveBeenCalledWith('lift', 'confirm'),
  );
  await waitFor(() =>
    expect(success).toHaveBeenCalledWith(
      'Confirmado · +3 pontos',
      '8 colegas confirmaram até agora.',
    ),
  );
  expect(
    screen.queryByText('Os elevadores ainda estão com fila grande?'),
  ).toBeNull();
  // a resposta fica marcada na linha
  expect(
    screen.getByRole('togglebutton', {
      name: 'Continua: Elevadores: fila de 10 min ou mais',
    }),
  ).toHaveProp(
    'accessibilityState',
    expect.objectContaining({ checked: true }),
  );
});

it('does not ask again after "Não vou passar por lá"', async () => {
  const user = userEvent.setup();
  await renderPage();
  await user.press(
    await screen.findByRole('button', { name: 'Não vou passar por lá' }),
  );
  await waitFor(() =>
    expect(
      screen.queryByText('Os elevadores ainda estão com fila grande?'),
    ).toBeNull(),
  );
  expect(mockServer.answer).not.toHaveBeenCalled();
});

it('reports in two taps with the place from the schedule', async () => {
  const user = userEvent.setup();
  await renderPage();
  await user.press(await screen.findByRole('button', { name: 'Avisar' }));
  expect(await screen.findByText('O que está acontecendo?')).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Energia' }));
  expect(await screen.findByText('Bloco B, 6º andar')).toBeOnTheScreen();
  expect(
    screen.getByText('Pela sua grade: sua aula das 14:20, na Sala 6019 B.'),
  ).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Sem luz' }));
  await waitFor(() =>
    expect(mockServer.report).toHaveBeenCalledWith({
      campus: 'maracana',
      kind: 'power',
      status: 'no_power',
      place: { type: 'floor', block: 'B', floor: '6' },
    }),
  );
  expect(await screen.findByText('Valeu por avisar!')).toBeOnTheScreen();
  expect(
    screen.getByText('+10 pontos · Nível 3 · Olho no campus'),
  ).toBeOnTheScreen();
  expect(
    screen.getByText('Você subiu para o nível 3: Olho no campus!'),
  ).toBeOnTheScreen();
});

it('picks the gate when the notice is about a gate, and another floor on request', async () => {
  const user = userEvent.setup();
  await renderPage();
  await user.press(await screen.findByRole('button', { name: 'Avisar' }));
  await user.press(await screen.findByRole('button', { name: 'Portões' }));
  expect(await screen.findByText('Qual portão?')).toBeOnTheScreen();
  await user.press(screen.getByRole('radio', { name: /Portão 5/ }));
  await user.press(screen.getByRole('button', { name: 'Avisar aqui' }));
  await waitFor(() =>
    expect(mockServer.report).toHaveBeenCalledWith({
      campus: 'maracana',
      kind: 'access',
      status: 'gate_closed',
      place: { type: 'gate', gate: 'portao-sfx' },
    }),
  );
  expect(await screen.findByText('Valeu por avisar!')).toBeOnTheScreen();

  await user.press(screen.getByRole('button', { name: 'Outro aviso' }));
  await user.press(await screen.findByRole('button', { name: 'Internet' }));
  await user.press(await screen.findByRole('button', { name: 'Outro lugar' }));
  await user.press(screen.getByRole('togglebutton', { name: 'Bloco A' }));
  await user.press(screen.getByRole('togglebutton', { name: '3º andar' }));
  await user.press(screen.getByRole('button', { name: 'Usar este lugar' }));
  expect(await screen.findByText('Bloco A, 3º andar')).toBeOnTheScreen();
  expect(screen.getByText('Escolhido por você.')).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Wi-Fi fora' }));
  await waitFor(() =>
    expect(mockServer.report).toHaveBeenLastCalledWith({
      campus: 'maracana',
      kind: 'internet',
      status: 'wifi_down',
      place: { type: 'floor', block: 'A', floor: '3' },
    }),
  );
});

it('marks a situation someone already reported, and the tap confirms it', async () => {
  const user = userEvent.setup();
  mockServer.report.mockImplementationOnce(async () => ({
    notice: { ...mockNotices[0], answer: 'confirm', confirmations: 8 },
    merged: true,
    replaced: null,
    you: { ...YOU, points: 293, earned: 3 },
  }));
  await renderPage();
  await user.press(await screen.findByRole('button', { name: 'Avisar' }));
  await user.press(await screen.findByRole('button', { name: 'Elevadores' }));
  await user.press(
    await screen.findByRole('button', {
      name: 'Fila de 10 min ou mais: já avisado, confirmar',
    }),
  );
  expect(await screen.findByText('Valeu por confirmar!')).toBeOnTheScreen();
  expect(
    screen.getByText(
      'Já tinham avisado isso: você confirmou o aviso, que ganha força para todo mundo.',
    ),
  ).toBeOnTheScreen();
});

it('ends the own notice, thanks and flags the others', async () => {
  const success = jest.spyOn(snackbar, 'success');
  const user = userEvent.setup();
  await renderPage();
  await user.press(await screen.findByRole('button', { name: 'Já resolveu' }));
  await waitFor(() =>
    expect(mockServer.answer).toHaveBeenCalledWith('ru', 'end'),
  );
  await waitFor(() =>
    expect(screen.queryByText('Fila pequena no bandejão')).toBeNull(),
  );
  expect(success).toHaveBeenCalledWith(
    'Aviso encerrado',
    'Saiu do mapa para todo mundo. Valeu por avisar!',
  );

  await user.press(
    screen.getByRole('togglebutton', {
      name: 'Valeu para quem avisou: Banheiro sem água',
    }),
  );
  await waitFor(() => expect(mockServer.thank).toHaveBeenCalledWith('wc'));

  await user.press(
    screen.getByRole('button', {
      name: 'Mais sobre o aviso: Banheiro sem água',
    }),
  );
  await user.press(
    await screen.findByRole('button', { name: /Não é verdade/ }),
  );
  await waitFor(() => expect(mockServer.flag).toHaveBeenCalledWith('wc'));
});

it('opens the map on the place of the notice', async () => {
  const user = userEvent.setup();
  await renderPage();
  await user.press(
    await screen.findByRole('button', {
      name: 'Mais sobre o aviso: Elevadores: fila de 10 min ou mais',
    }),
  );
  await user.press(await screen.findByRole('button', { name: 'Ver no Mapa' }));
  expect(mockNavigate).toHaveBeenCalledWith('Mapa', { place: 'bloco-c' });
});

it('says all is calm when nothing is going on, with the way to report', async () => {
  mockNotices = [];
  await renderPage();
  expect(await screen.findByText('Sem avisos recentes')).toBeOnTheScreen();
  // um "Avisar" só (o do rodapé), e sem o mapa vazio
  expect(screen.getAllByRole('button', { name: 'Avisar' })).toHaveLength(1);
  expect(screen.queryByLabelText(/Mapa do campus/)).toBeNull();
  // fora de uma loja, sem convite
  expect(screen.queryByRole('button', { name: 'Convidar a turma' })).toBeNull();
});

it('says nobody sees who reported, and the rest only under "Como funciona"', async () => {
  mockNotices = [];
  await renderPage();
  const note = await screen.findByRole('button', {
    name: 'Ninguém vê quem avisou. Como funciona',
  });
  expect(screen.queryByText(/a moderação vê quem avisou/)).toBeNull();
  const user = userEvent.setup();
  await user.press(note);
  expect(
    await screen.findByRole('header', { name: 'Como funciona' }),
  ).toBeOnTheScreen();
  expect(
    screen.getByText(
      'Só alunos da UERJ avisam, confirmados pela matrícula do login.',
    ),
  ).toBeOnTheScreen();
  expect(
    screen.getByText('Se alguém denunciar, a moderação vê quem avisou.'),
  ).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Entendi' }));
  await waitFor(() =>
    expect(screen.queryByText(/a moderação vê quem avisou/)).toBeNull(),
  );
});

it('invites the class when nothing is going on, without opening anything by itself', async () => {
  mockNotices = [];
  mockCanInvite = true;
  await renderPage();
  expect(
    await screen.findByText('Quanto mais gente, mais avisos no caminho.'),
  ).toBeOnTheScreen();
  expect(screen.queryByText('Indicar o AO UERJ')).toBeNull();
  await userEvent
    .setup()
    .press(screen.getByRole('button', { name: 'Convidar a turma' }));
  expect(await screen.findByText('Indicar o AO UERJ')).toBeOnTheScreen();
  expect(
    screen.getByText(/quem está no campus avisa fila do bandejão/),
  ).toBeOnTheScreen();
});

it('counts a "Valeu" on the own notice as a good moment, a moment later', async () => {
  const campus = mockServices.campusNow as CampusNow;
  await campus.report({
    campus: 'maracana',
    kind: 'power',
    status: 'no_ac',
    place: { type: 'floor', block: 'B', floor: '6' },
  });
  // alguém agradeceu o aviso do aluno
  mockNotices = mockNotices.map(item =>
    item.id === 'novo' ? { ...item, thanks: 1 } : item,
  );
  await renderPage();
  await screen.findByText('Avisos agora');
  expect(mockMoment).not.toHaveBeenCalled();
  await waitFor(() => expect(mockMoment).toHaveBeenCalledTimes(1), {
    timeout: 4_000,
  });
});

it('leaves the invite out while there are notices', async () => {
  mockCanInvite = true;
  await renderPage();
  await screen.findByText('Avisos agora');
  expect(screen.queryByRole('button', { name: 'Convidar a turma' })).toBeNull();
});

it('explains when the student cannot be confirmed yet', async () => {
  mockServer.list.mockRejectedValue(new AppError('STUDENT_PROOF_UNAVAILABLE'));
  await renderPage();
  expect(
    await screen.findByText('Confirmando que você é aluno'),
  ).toBeOnTheScreen();
});

it('shows what the student helped with', async () => {
  const user = userEvent.setup();
  await renderPage();
  await user.press(await screen.findByRole('button', { name: /Você ajudou/ }));
  expect(await screen.findByText('Nível 2 · Na área')).toBeOnTheScreen();
  expect(
    screen.getByText('290 pontos · faltam 10 para Olho no campus'),
  ).toBeOnTheScreen();
  expect(
    screen.getByLabelText(
      '312 vezes que alguém viu um aviso seu antes de sair',
    ),
  ).toBeOnTheScreen();
  expect(
    screen.getByLabelText(/Primeiro aviso: .* Conquistada/),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText(/Conferente: .* 12 de 25/)).toBeOnTheScreen();
});

it('shows the community summary and shares it as text', async () => {
  const share = jest
    .spyOn(Share, 'share')
    .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  const user = userEvent.setup();
  await renderPage();
  await user.press(await screen.findByRole('button', { name: /Comunidade/ }));
  expect(await screen.findByText('Esta semana no campus')).toBeOnTheScreen();
  expect(screen.getByLabelText('1.240 avisos')).toBeOnTheScreen();
  expect(screen.getByText('Novembro, até hoje')).toBeOnTheScreen();
  expect(
    screen.getByLabelText(
      /Elevadores: fila de 10 min ou mais: em 11 de 17 dias úteis/,
    ),
  ).toBeOnTheScreen();
  await user.press(
    screen.getByRole('button', { name: 'Compartilhar o resumo' }),
  );
  expect(share).toHaveBeenCalledWith({
    message: expect.stringContaining('Agora no campus · Novembro, até hoje'),
  });
  // o mês anterior, para comparar
  await user.press(screen.getByRole('tab', { name: /Outubro/ }));
  await waitFor(() =>
    expect(mockServer.community).toHaveBeenLastCalledWith(
      'maracana',
      '2026-10',
      expect.anything(),
    ),
  );
  await waitFor(() =>
    expect(screen.queryByText('Novembro, até hoje')).toBeNull(),
  );
});

function withActivity() {
  let live: CampusLive = { requesters: 0, watches: [] };
  mockServer.list.mockImplementation(async () => ({
    notices: mockNotices,
    helpersToday: 214,
    you: YOU,
    live,
  }));
  mockServer.watch.mockImplementation(async (source, enabled) => {
    const request = source === 'ru';
    live = enabled
      ? {
          requesters: request ? 1 : 0,
          watches: [
            {
              id: 'item',
              source,
              reason: request ? 'request' : 'queue',
              label: 'Bandejão',
              startedAt: NOW(),
              expiresAt: NOW() + (request ? 15 : 30) * MINUTE,
              answeredAt: null,
              message: null,
              noticeId: null,
            },
          ],
        }
      : { requesters: 0, watches: [] };
    return live;
  });
}

it('reports no queue in a single tap, preserves the previous confirmation and can undo', async () => {
  withActivity();
  mockNotices = [
    notice({
      id: 'recent',
      kind: 'ru',
      status: 'long_queue',
      place: { type: 'ru' },
      lastConfirmedAt: NOW() - 2 * MINUTE,
    }),
  ];
  await renderPage();
  const user = userEvent.setup();
  await user.press(
    await screen.findByRole('button', { name: 'Bandejão, Sem fila' }),
  );
  expect(mockServer.report).toHaveBeenCalledTimes(1);
  expect(mockServer.report).toHaveBeenCalledWith({
    campus: 'maracana',
    kind: 'ru',
    status: 'no_queue',
    place: { type: 'ru' },
  });
  expect(await screen.findByText('Fila grande · há 2 min')).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Desfazer' }));
  await waitFor(() =>
    expect(mockServer.answer).toHaveBeenCalledWith('novo', 'end'),
  );
  expect(await screen.findByText('Fila grande')).toBeOnTheScreen();
});

it('offers a 15 minute request only without a recent confirmation and accepts cancellation', async () => {
  withActivity();
  mockNotices = [];
  await renderPage();
  const user = userEvent.setup();
  expect(await screen.findAllByText('Sem relato recente')).toHaveLength(2);
  await user.press(screen.getByRole('button', { name: 'Pedir atualização' }));
  expect(await screen.findByText('1 pessoa aguardando')).toBeOnTheScreen();
  expect(screen.getByText('15 min restantes')).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Cancelar pedido' }));
  expect(await screen.findByText('Pedir atualização')).toBeOnTheScreen();
  expect(mockServer.watch.mock.calls).toEqual([
    ['ru', true],
    ['ru', false],
  ]);
});

it.each([
  ['notification', 'Você recebe um aviso se alguém confirmar até 14:25.'],
  [
    'denied',
    'Notificações desligadas: se alguém confirmar até 14:25, o resultado aparece só no app.',
  ],
  [
    'off',
    'Avisos do campus desligados: se alguém confirmar até 14:25, o resultado aparece só no app.',
  ],
  ['app', 'Se alguém confirmar até 14:25, o resultado aparece no app.'],
] as const)(
  'says where the answer to the request arrives (%s)',
  async (delivery, detail) => {
    withActivity();
    mockNotices = [];
    mockAllow.mockResolvedValue(delivery);
    const success = jest.spyOn(snackbar, 'success');
    await renderPage();
    const user = userEvent.setup();
    await user.press(
      await screen.findByRole('button', { name: 'Pedir atualização' }),
    );
    await waitFor(() =>
      expect(success).toHaveBeenCalledWith('Pedido enviado', detail),
    );
    expect(mockAllow).toHaveBeenCalledWith(NOW());
  },
);

it('asks for the permission only for a request the server took, never to cancel', async () => {
  withActivity();
  mockNotices = [];
  const error = jest.spyOn(snackbar, 'error');
  mockServer.watch.mockRejectedValueOnce(new CampusNowError('recent'));
  await renderPage();
  const user = userEvent.setup();
  await user.press(
    await screen.findByRole('button', { name: 'Pedir atualização' }),
  );
  await waitFor(() => expect(error).toHaveBeenCalled());
  expect(mockAllow).not.toHaveBeenCalled();
  await user.press(screen.getByRole('button', { name: 'Pedir atualização' }));
  await user.press(
    await screen.findByRole('button', { name: 'Cancelar pedido' }),
  );
  await waitFor(() =>
    expect(mockServer.watch).toHaveBeenLastCalledWith('ru', false),
  );
  expect(mockAllow).toHaveBeenCalledTimes(1);
});

it.each([
  ['granted', 'Você recebe um aviso se alguém confirmar a tempo.'],
  ['denied', 'A resposta aparece aqui se alguém confirmar a tempo.'],
])(
  'while waiting, promises a notification only with the permission (%s)',
  async (permission, text) => {
    withActivity();
    mockNotices = [];
    mockNotifications = { ...NOTIFICATIONS, permission };
    await renderPage();
    const user = userEvent.setup();
    await user.press(
      await screen.findByRole('button', { name: 'Pedir atualização' }),
    );
    expect(await screen.findByText(text)).toBeOnTheScreen();
  },
);

it('follows a confirmed change and lists it among temporary alerts', async () => {
  withActivity();
  mockNotices = [
    notice({
      id: 'meal',
      kind: 'ru',
      status: 'long_queue',
      place: { type: 'ru' },
      lastConfirmedAt: NOW() - MINUTE,
    }),
  ];
  const user = userEvent.setup();
  await renderPage();
  await user.press(
    await screen.findByRole('button', { name: /Me avise se diminuir/ }),
  );
  expect(mockServer.watch).toHaveBeenCalledWith('meal', true);
  expect(screen.queryByText('Pedir atualização')).toBeNull();
  await user.press(await screen.findByRole('button', { name: 'Alertas (1)' }));
  expect(await screen.findByText('30 min restantes')).toBeOnTheScreen();
  await user.press(screen.getByText('Cancelar alerta'));
  await waitFor(() =>
    expect(mockServer.watch).toHaveBeenLastCalledWith('meal', false),
  );
});

it('shows sparse history, starts the timer, finishes and withdraws without inventing a live estimate', async () => {
  withActivity();
  mockNotices = [];
  const summary: WaitSummary = {
    startedAt: null,
    finishedAt: null,
    estimate: null,
    history: [
      { weekday: 1, minute: 720, minutes: 11, samples: 4 },
      { weekday: 1, minute: 735, minutes: 8, samples: 3 },
    ],
  };
  mockServer.wait.mockImplementation(async command => {
    if (command === 'start') summary.startedAt = NOW() - 3 * MINUTE;
    if (command === 'finish') summary.finishedAt = NOW();
    if (command === 'withdraw') summary.startedAt = summary.finishedAt = null;
    return { ...summary };
  });
  const user = userEvent.setup();
  await renderPage();
  await user.press(await screen.findByRole('button', { name: 'Ver espera' }));
  expect(await screen.findByText('Sem estimativa recente')).toBeOnTheScreen();
  expect(screen.getByText('Menor às 12:15')).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: /12:00, 11 minutos/ }));
  expect(screen.getByText('12:00 · 11 min')).toBeOnTheScreen();
  await user.press(screen.getByText('Ter'));
  expect(screen.getByText(/Ainda faltam medições/)).toBeOnTheScreen();
  await user.press(screen.getByText('Entrei na fila'));
  await user.press(await screen.findByText('Fui atendido'));
  expect(await screen.findByText('3 min na fila')).toBeOnTheScreen();
  await user.press(screen.getByText('Remover minha medição'));
  expect(await screen.findByText('Entrei na fila')).toBeOnTheScreen();
});

it('keeps the six retired situations out of every submission path', async () => {
  withActivity();
  mockNotices = [];
  const user = userEvent.setup();
  await renderPage();
  await user.press(await screen.findByRole('button', { name: 'Avisar' }));
  for (const label of [
    'Wi-Fi lento',
    'Tomadas sem energia',
    'Sem ar-condicionado',
    'Sem papel',
    'Rampa interditada',
    'Sala trancada',
  ]) {
    expect(screen.queryByText(label)).toBeNull();
  }
  expect(screen.getByText('Wi-Fi fora')).toBeOnTheScreen();
  expect(screen.getByText('Sem água · Interditado')).toBeOnTheScreen();
});

it('names the gate and separates the expiration of a report from reopening', async () => {
  withActivity();
  mockNotices = [
    notice({
      id: 'gate',
      kind: 'access',
      status: 'gate_closed',
      place: { type: 'gate', gate: 'portao-metro' },
      lastConfirmedAt: NOW() - 3 * MINUTE,
    }),
  ];
  const user = userEvent.setup();
  await renderPage();
  await user.press(
    await screen.findByRole('button', {
      name: 'Mais sobre o aviso: Portão 1 fechado',
    }),
  );
  expect(
    await screen.findByText('Primeiro relato de fechamento'),
  ).toBeOnTheScreen();
  expect(screen.getAllByText('Radial Oeste, do metrô').length).toBeGreaterThan(
    0,
  );
  expect(
    screen.getByText(/Esse prazo não indica a hora da reabertura/),
  ).toBeOnTheScreen();
  expect(screen.getAllByText(/Confirmado há 3 min/).length).toBeGreaterThan(0);
  await user.press(screen.getByRole('button', { name: /Me avise se reabrir/ }));
  await waitFor(() =>
    expect(mockServer.watch).toHaveBeenCalledWith('gate', true),
  );
  await user.press(screen.getByRole('button', { name: 'Já abriu' }));
  await waitFor(() =>
    expect(mockServer.answer).toHaveBeenCalledWith('gate', 'end'),
  );
});

describe('São Gonçalo', () => {
  const at = 'sao-goncalo';
  const FILTER = 'Avisos do campus: São Gonçalo. Mudar';
  beforeEach(() => {
    mockHome = at;
    mockSchedule = { data: AT_SAO_GONCALO };
    mockNotices = [
      notice(),
      notice({
        id: 'ru-sg',
        campus: at,
        kind: 'ru',
        status: 'short_queue',
        place: { type: 'ru' },
        confirmations: 4,
        level: null,
        lastConfirmedAt: NOW() - 9 * MINUTE,
      }),
      notice({
        id: 'wifi-sg',
        campus: at,
        kind: 'internet',
        status: 'wifi_down',
        place: { type: 'block', block: 'A' },
        confirmations: 2,
        level: null,
      }),
    ];
  });

  it('opens on the campus of the student, with the bandejão and the list, and no map', async () => {
    await renderPage();
    expect(
      await screen.findByRole('button', { name: FILTER }),
    ).toBeOnTheScreen();
    expect(await screen.findByText('Fila pequena')).toBeOnTheScreen();
    expect(mockServer.list).toHaveBeenLastCalledWith(at, expect.anything());
    expect(screen.getByText('4 pessoas confirmaram')).toBeOnTheScreen();
    expect(
      screen.getByText('Está lá agora? Avise em um toque.'),
    ).toBeOnTheScreen();
    // o cartão já diz o do bandejão: na lista, só os outros
    expect(screen.getByText('Wi-Fi fora')).toBeOnTheScreen();
    expect(screen.getByText('Bloco A')).toBeOnTheScreen();
    expect(screen.queryByText('Fila pequena no bandejão')).toBeNull();
    for (const label of [
      /Mapa do campus/,
      /Elevadores/,
      /Alertas/,
      /Ver espera/,
      /Pedir atualização/,
    ])
      expect(screen.queryByLabelText(label)).toBeNull();
  });

  it('reports the bandejão in one tap, waits for a confirmation and undoes', async () => {
    mockNotices = [];
    await renderPage();
    const user = userEvent.setup();
    expect(await screen.findByText('Sem avisos recentes')).toBeOnTheScreen();
    expect(screen.getByText('Está por lá? Conte o que viu.')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Bandejão, Fechado' }));
    expect(mockServer.report).toHaveBeenCalledWith({
      campus: at,
      kind: 'ru',
      status: 'closed',
      place: { type: 'ru' },
    });
    expect(
      await screen.findByText('Seu relato foi enviado.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Falta uma confirmação')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Desfazer' }));
    await waitFor(() =>
      expect(mockServer.answer).toHaveBeenCalledWith('novo', 'end'),
    );
  });

  it('asks for the block, without elevators, gates or a floor', async () => {
    await renderPage();
    const user = userEvent.setup();
    await user.press(await screen.findByRole('button', { name: 'Avisar' }));
    await screen.findByText('O que está acontecendo?');
    expect(screen.getByRole('button', { name: 'Bandejão' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Elevadores' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Portões' })).toBeNull();
    await user.press(screen.getByRole('button', { name: 'Banheiros' }));
    expect(
      await screen.findByText('Escolha o bloco ou o campus todo.'),
    ).toBeOnTheScreen();
    // sem lugar ainda, a situação leva à escolha
    await user.press(screen.getByRole('button', { name: 'Sem água' }));
    expect(await screen.findByText('Onde é?')).toBeOnTheScreen();
    expect(screen.queryByText('Bloco D')).toBeNull();
    await user.press(screen.getByRole('togglebutton', { name: 'Bloco B' }));
    await user.press(screen.getByRole('button', { name: 'Avisar aqui' }));
    await waitFor(() =>
      expect(mockServer.report).toHaveBeenCalledWith({
        campus: at,
        kind: 'restroom',
        status: 'no_water',
        place: { type: 'block', block: 'B' },
      }),
    );
    expect(await screen.findByText('Valeu por avisar!')).toBeOnTheScreen();
    expect(
      screen.getByText(/Seu aviso já está na lista como novo/),
    ).toBeOnTheScreen();
  });

  it('has nothing to show on the map', async () => {
    await renderPage();
    const user = userEvent.setup();
    await user.press(
      await screen.findByRole('button', {
        name: 'Mais sobre o aviso: Wi-Fi fora',
      }),
    );
    expect(await screen.findByText('Bloco A, São Gonçalo')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Ver no Mapa' })).toBeNull();
    await user.press(screen.getByRole('button', { name: 'Fechar' }));
    // o mapa tem o bandejão do Maracanã, não o de São Gonçalo
    await user.press(
      screen.getByRole('button', { name: /^Bandejão, Fila.*Ver detalhes/ }),
    );
    expect(await screen.findByText('Bandejão, São Gonçalo')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Ver no Mapa' })).toBeNull();
  });

  it('opens "Comunidade" on the same campus', async () => {
    await renderPage();
    const user = userEvent.setup();
    await user.press(await screen.findByRole('button', { name: /Comunidade/ }));
    expect(
      await screen.findByText('Esta semana em São Gonçalo'),
    ).toBeOnTheScreen();
    expect(mockServer.community).toHaveBeenLastCalledWith(
      at,
      '2026-11',
      expect.anything(),
    );
  });

  it('changes the campus of the notices with the filter', async () => {
    await renderPage();
    const user = userEvent.setup();
    await user.press(await screen.findByRole('button', { name: FILTER }));
    expect(await screen.findByText('Avisos de qual campus?')).toBeOnTheScreen();
    await user.press(screen.getByRole('radio', { name: 'Maracanã' }));
    expect(
      await screen.findByLabelText('Mapa do campus com 1 aviso'),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', {
        name: 'Avisos do campus: Maracanã. Mudar',
      }),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Wi-Fi fora')).toBeNull();
  });

  it('offers the filter to whoever has a class there, and to nobody else', async () => {
    mockHome = 'maracana';
    mockSchedule = { data: [...AT_MARACANA, ...AT_SAO_GONCALO] };
    const { unmount } = await renderPage();
    expect(
      await screen.findByRole('button', {
        name: 'Avisos do campus: Maracanã. Mudar',
      }),
    ).toBeOnTheScreen();
    await unmount();

    mockSchedule = { data: AT_MARACANA };
    await renderPage();
    await screen.findByText('Avisos agora');
    expect(screen.queryByLabelText(/Avisos do campus/)).toBeNull();
  });

  it('obeys the campus the Home page asked for', async () => {
    mockParams = { campus: 'maracana' };
    await renderPage();
    expect(
      await screen.findByLabelText('Mapa do campus com 1 aviso'),
    ).toBeOnTheScreen();
    expect(mockServer.list).not.toHaveBeenCalledWith(at, expect.anything());
  });
});

it('does not open "Avisar" again on the way back from "Você ajudou"', async () => {
  mockParams = { report: true };
  await renderPage();
  const user = userEvent.setup();
  expect(await screen.findByText('O que está acontecendo?')).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Cancelar' }));
  await waitFor(() =>
    expect(screen.queryByText('O que está acontecendo?')).toBeNull(),
  );
  await user.press(screen.getByRole('button', { name: /Você ajudou/ }));
  expect(await screen.findByText('Nível 2 · Na área')).toBeOnTheScreen();
  await act(() => headerStore.getSnapshot().onBack?.());
  expect(await screen.findByText('Avisos agora')).toBeOnTheScreen();
  expect(screen.queryByText('O que está acontecendo?')).toBeNull();
});
