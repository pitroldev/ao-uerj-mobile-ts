import React from 'react';
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';

import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { CampusNow } from '@root/modules/campus-now/application/CampusNow';
import type { CampusNowServerPort } from '@root/modules/campus-now/application/ports';
import type {
  CampusNotice,
  NoticeAnswer,
  NoticeCampus,
} from '@root/modules/campus-now/domain/campusNow';
import {
  createTestQueryClient,
  renderWithProviders,
} from '@root/test-utils/render';
import { CampusNowHome } from '../CampusNowHome';
import { Text } from '@components/ui';
import { CampusContext, GateNotice } from '../CampusContext';

const MINUTE = 60_000;

const lesson = (start: number, end: number): AttendedClassesSchedule => ({
  class: {
    id: 'calc',
    name: 'Cálculo II',
    class: '1',
    avaLocation: '',
    uerjLocation: 'Pav. João Lyra Filho · Sala 6019 B',
    status: 'ACTIVE',
  },
  dayAlias: 'Seg',
  dayNumber: 1,
  subject_id: 'calc',
  periodAlias: 'T3',
  startTimeAlias: '',
  endTimeAlias: '',
  start_time_in_minutes: start,
  end_time_in_minutes: end,
});
const SCHEDULE = [lesson(860, 960)];

let mockNotices: CampusNotice[];
let mockServer: jest.Mocked<CampusNowServerPort>;
let mockServices: Record<string, unknown>;
let mockDisabled: string[] = [];

function notice(now: Date, partial: Partial<CampusNotice> = {}): CampusNotice {
  return {
    id: 'lift',
    campus: 'maracana',
    kind: 'elevators',
    status: 'stopped',
    place: { type: 'elevators' },
    createdAt: now.getTime() - 10 * MINUTE,
    expiresAt: now.getTime() + 60 * MINUTE,
    state: 'active',
    confirmations: 2,
    ends: 0,
    confirmed: true,
    level: null,
    mine: false,
    answer: null,
    thanked: false,
    flagged: false,
    views: null,
    thanks: null,
    ...partial,
  };
}

/** O que o aparelho guarda do Agora no campus (`visited`: já abriu a tela). */
let mockSaved: Record<string, unknown> | null;

function setup(
  now: Date,
  notices: CampusNotice[],
  {
    saved = { visited: true },
    offline = false,
    content,
  }: {
    saved?: Record<string, unknown> | null;
    offline?: boolean;
    content?: React.ReactElement;
  } = {},
) {
  mockNotices = notices;
  mockSaved = saved;
  mockServer = {
    watch: jest.fn(),
    wait: jest.fn(),
    list: jest.fn(async (_campus: NoticeCampus) => {
      if (offline) throw new Error('offline');
      return {
        notices: mockNotices,
        helpersToday: 40,
        live: content ? { requesters: 0, watches: [] } : undefined,
        you: { points: 10, level: 1, levelAt: 0, nextLevelAt: 100 },
      };
    }),
    report: jest.fn(),
    answer: jest.fn(async (id: string, _answer: NoticeAnswer) => ({
      notice: {
        ...mockNotices.find(item => item.id === id)!,
        answer: 'confirm' as const,
      },
      you: { points: 13, level: 1, levelAt: 0, nextLevelAt: 100, earned: 3 },
    })),
    thank: jest.fn(),
    flag: jest.fn(),
    seen: jest.fn(),
    you: jest.fn(),
    community: jest.fn(),
  };
  mockServices = {
    campusNow: new CampusNow({
      server: mockServer,
      store: {
        read: async <T,>() => mockSaved as T | null,
        write: jest.fn(async (_scope: string, _key: string, value: unknown) => {
          mockSaved = value as Record<string, unknown>;
        }),
      },
      account: () => ({ scope: 'account-1' }),
      now: () => now.getTime(),
    }),
    notifications: {
      settings: { allowCampusAlerts: jest.fn(async () => 'notification') },
    },
  };
  return renderWithProviders(
    content ?? <CampusNowHome schedule={SCHEDULE} now={now} />,
    {
      queryClient: createTestQueryClient(),
    },
  );
}

jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useAppServices: () => mockServices,
  useIdentity: () => ({
    status: 'signedIn',
    account: { scope: 'account-1', name: 'MARINA', period: '2026.2' },
  }),
}));
jest.mock('@root/modules/delivery/presentation/DeliveryProvider', () => ({
  useRemoteStatus: () => ({
    status: { disabledFeatures: mockDisabled, notices: [] },
  }),
  // o "Valeu" recebido vira momento bom (teste no CampusNow)
  usePositiveMoment: () => mockPositiveMoment,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
const mockPositiveMoment = jest.fn();
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
  useIsFocused: () => true,
}));

beforeEach(() => {
  mockDisabled = [];
});

it('asks "still there?" on the Home page when a notice is on the way to class', async () => {
  const user = userEvent.setup();
  const now = new Date(2026, 10, 23, 14, 5);
  await setup(now, [notice(now)]);
  expect(
    await screen.findByText('Os elevadores ainda estão parados?'),
  ).toBeOnTheScreen();
  await user.press(
    screen.getByRole('button', {
      name: 'Continua: Os elevadores ainda estão parados?',
    }),
  );
  await waitFor(() =>
    expect(mockServer.answer).toHaveBeenCalledWith('lift', 'confirm'),
  );
});

it('lists the confirmed notices of now, and opens the screen', async () => {
  const user = userEvent.setup();
  // em aula no 6º andar, a fila do bandejão não é do caminho
  const now = new Date(2026, 10, 23, 15, 0);
  await setup(now, [
    notice(now, {
      id: 'ru',
      kind: 'ru',
      status: 'long_queue',
      place: { type: 'ru' },
    }),
    notice(now, {
      id: 'novo',
      kind: 'internet',
      status: 'wifi_down',
      place: { type: 'floor', block: 'A', floor: '3' },
      confirmed: false,
      confirmations: 0,
    }),
  ]);
  expect(await screen.findByText('Fila grande no bandejão')).toBeOnTheScreen();
  expect(
    screen.getByText('1 aviso agora · 40 colegas ajudaram hoje'),
  ).toBeOnTheScreen();
  // o novo, sem confirmação e fora do caminho, fica só na tela do Agora no campus
  expect(screen.queryByText('Wi-Fi fora')).toBeNull();
  await user.press(screen.getByRole('button', { name: /Ver todos/ }));
  expect(mockNavigate).toHaveBeenCalledWith('Agora no campus', {
    campus: 'maracana',
  });
});

it('says what it is for away from the campus, without asking the server', async () => {
  const user = userEvent.setup();
  const sunday = new Date(2026, 10, 22, 14, 5);
  await setup(sunday, [notice(sunday)]);
  expect(await screen.findByText('Avisos sobre o campus')).toBeOnTheScreen();
  expect(mockServer.list).not.toHaveBeenCalled();
  await user.press(
    screen.getByRole('button', {
      name: 'Agora no campus: avisos sobre o campus. Ver',
    }),
  );
  expect(mockNavigate).toHaveBeenCalledWith('Agora no campus', {
    campus: 'maracana',
  });
});

it.each([
  ['FFP', 'FFP · Sala 12', ''],
  ['AVA', '', 'SALA12IMECOMP'],
])(
  'leaves the bandejão out at lunch when the only class of the day is at %s',
  async (_place, uerjLocation, avaLocation) => {
    const now = new Date(2026, 10, 23, 12, 30);
    const item = lesson(860, 960);
    const away = [
      { ...item, class: { ...item.class, uerjLocation, avaLocation } },
    ];
    await setup(now, [notice(now)], {
      content: <CampusNowHome schedule={away} now={now} />,
    });
    expect(await screen.findByText('Avisos sobre o campus')).toBeOnTheScreen();
    expect(screen.queryByText('Bandejão')).toBeNull();
    expect(mockServer.list).not.toHaveBeenCalled();
  },
);

it('shows the bandejão at lunch before a class at the Maracanã', async () => {
  const now = new Date(2026, 10, 23, 13, 30);
  await setup(now, [], {
    content: <CampusNowHome schedule={SCHEDULE} now={now} />,
  });
  expect(await screen.findByText('Bandejão')).toBeOnTheScreen();
});

it('distinguishes missing information from a quiet campus, and reports in one tap', async () => {
  const user = userEvent.setup();
  const monday = new Date(2026, 10, 23, 15, 0);
  await setup(monday, []);
  expect(await screen.findByText('Sem avisos recentes')).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Avisar' }));
  expect(mockNavigate).toHaveBeenCalledWith('Agora no campus', {
    report: true,
    campus: 'maracana',
  });
});

it('does not promise calm without an answer from the server', async () => {
  const monday = new Date(2026, 10, 23, 15, 0);
  await setup(monday, [], { offline: true });
  expect(await screen.findByText('Avisos sobre o campus')).toBeOnTheScreen();
  expect(screen.queryByText('Sem avisos recentes')).toBeNull();
});

it('introduces itself once, until the student opens the screen or says "Agora não"', async () => {
  const user = userEvent.setup();
  const monday = new Date(2026, 10, 23, 15, 0);
  await setup(monday, [], { saved: null });
  expect(await screen.findByText('Novo')).toBeOnTheScreen();
  expect(
    screen.getByText(/Confira a fila do bandejão, os elevadores e os portões/),
  ).toBeOnTheScreen();
  expect(screen.queryByText('Sem avisos recentes')).toBeNull();
  await user.press(screen.getByRole('button', { name: 'Conhecer' }));
  expect(mockNavigate).toHaveBeenCalledWith('Agora no campus', {
    campus: 'maracana',
  });
  await user.press(screen.getByRole('button', { name: 'Agora não' }));
  expect(await screen.findByText('Sem avisos recentes')).toBeOnTheScreen();
  expect(mockSaved).toMatchObject({ introduced: true, visited: false });
  expect(screen.queryByText('Novo')).toBeNull();
});

it('asks about a notice on the way before introducing itself', async () => {
  const now = new Date(2026, 10, 23, 14, 5);
  await setup(now, [notice(now)], { saved: null });
  expect(
    await screen.findByText('Os elevadores ainda estão parados?'),
  ).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Conhecer' })).toBeNull();
});

it('for a student of another campus, says Maracanã and only what is really there', async () => {
  const user = userEvent.setup();
  const monday = new Date(2026, 10, 23, 15, 0);
  const visitor = (
    <CampusNowHome schedule={SCHEDULE} now={monday} campus="sao-goncalo" />
  );
  const { unmount } = await setup(monday, [notice(monday)], {
    saved: null,
    content: visitor,
  });
  expect(
    await screen.findByRole('header', { name: 'Agora no Maracanã' }),
  ).toBeOnTheScreen();
  expect(mockServer.list).toHaveBeenCalledWith('maracana', expect.anything());
  mockNavigate.mockClear();
  await user.press(screen.getByRole('button', { name: /Ver todos/ }));
  // a tela abriria nos avisos de São Gonçalo, o campus da pessoa
  expect(mockNavigate).toHaveBeenCalledWith('Agora no campus', {
    campus: 'maracana',
  });
  await unmount();

  // sem aviso, nem a apresentação nem a linha
  await setup(monday, [], { saved: null, content: visitor });
  await act(async () => {
    await mockServer.list.mock.results[0].value;
    await new Promise<void>(resolve => setTimeout(resolve, 0));
  });
  expect(screen.toJSON()).toBeNull();
});

it('stays out when turned off remotely', async () => {
  mockDisabled = ['campus'];
  const monday = new Date(2026, 10, 23, 15, 0);
  await setup(monday, [notice(monday)]);
  expect(screen.toJSON()).toBeNull();
});

it('preserves the meeting on the map and offers reopening only for a confirmed closure on this route', async () => {
  const now = new Date();
  const gate = notice(now, {
    id: 'station-closed',
    kind: 'access',
    place: { type: 'gate', gate: 'portao-metro' },
    status: 'gate_closed',
  });
  const other = notice(now, {
    id: 'bus-pending',
    kind: 'access',
    place: { type: 'gate', gate: 'portao-sfx' },
    status: 'gate_closed',
    confirmed: false,
    confirmations: 0,
  });
  await setup(now, [gate, other], {
    content: (
      <CampusContext>
        <GateNotice gate="portao-metro">
          <Text>Encontro no Portão 1 às 19:50</Text>
        </GateNotice>
        <GateNotice gate="portao-sfx">
          <Text>Encontro no Portão 5 às 19:50</Text>
        </GateNotice>
      </CampusContext>
    ),
  });
  const user = userEvent.setup();
  expect(await screen.findByText('Portão 1 fechado')).toBeOnTheScreen();
  expect(screen.queryByText('Portão 5 fechado')).toBeNull();
  expect(screen.getByText('Encontro no Portão 1 às 19:50')).toBeOnTheScreen();
  expect(screen.getByText('Encontro no Portão 5 às 19:50')).toBeOnTheScreen();
  mockNavigate.mockClear();
  await user.press(screen.getByText('Portão 1 fechado'));
  expect(
    await screen.findByText('Primeiro relato de fechamento'),
  ).toBeOnTheScreen();
  expect(mockNavigate).not.toHaveBeenCalled();
  mockServer.watch.mockResolvedValue({ requesters: 0, watches: [] });
  await user.press(screen.getByText('Me avise se reabrir'));
  await waitFor(() =>
    expect(mockServer.watch).toHaveBeenCalledWith(gate.id, true),
  );
  await user.press(screen.getByRole('button', { name: 'Segue fechado' }));
  await waitFor(() =>
    expect(mockServer.answer).toHaveBeenCalledWith(gate.id, 'confirm'),
  );
  await waitFor(() =>
    expect(screen.queryByText('Primeiro relato de fechamento')).toBeNull(),
  );
  expect(screen.getByText('Encontro no Portão 1 às 19:50')).toBeOnTheScreen();
  expect(mockNavigate).not.toHaveBeenCalled();
});

it('keeps the meeting visible without fetching campus data when the feature is off', async () => {
  mockDisabled = ['campus'];
  await setup(new Date(), [], {
    content: (
      <CampusContext>
        <GateNotice gate="portao-metro">
          <Text>Ponto de encontro</Text>
        </GateNotice>
      </CampusContext>
    ),
  });
  expect(screen.getByText('Ponto de encontro')).toBeOnTheScreen();
  expect(mockServer.list).not.toHaveBeenCalled();
});
