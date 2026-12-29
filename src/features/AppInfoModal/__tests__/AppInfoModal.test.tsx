import React from 'react';
import { screen, userEvent, waitFor } from '@testing-library/react-native';

import { version } from '@/package.json';
import type { CampusId } from '@root/modules/campus/domain/campus';
import { CAMPUS_KEY } from '@root/modules/campus/domain/campusChoice';
import type { FeatureId } from '@root/modules/delivery/domain/appStatus';
import {
  createTestQueryClient,
  renderWithProviders,
} from '@root/test-utils/render';
import { AppInfoModal } from '../AppInfoModal';
import { APP_INFO, APP_INFO_VERSION_KEY } from '../info';

/** A versão cuja folha a pessoa viu; `null` na primeira vez. */
let mockSeen: string | null;
let mockCampus: CampusId;
/** O que o aparelho tem. */
let mockDevice: {
  /** O app entra como aluno (Play ou App Attest). */
  student: boolean;
  notifications: boolean;
  backgroundChecks: boolean;
  calendar: boolean;
};
/** O que o aviso remoto desligou. */
let mockOff: FeatureId[];
const mockWrite = jest.fn(
  async (_scope: string, _key: string, _value: unknown) => undefined,
);
jest.mock('@root/app/providers/AppServicesProvider', () => {
  const account = { scope: 's', name: 'MARINA', period: '2026.2' };
  const student = {
    get supported() {
      return mockDevice.student;
    },
  };
  const calendars = [true, false].map(available => ({ available }));
  const settings = [true, false].flatMap(supported =>
    [true, false].map(backgroundChecks => ({ supported, backgroundChecks })),
  );
  const services = {
    preferences: {
      read: async (_scope: string, key: string) =>
        key === 'campus' ? { campus: mockCampus, declined: [] } : mockSeen,
      write: (scope: string, key: string, value: unknown) =>
        mockWrite(scope, key, value),
    },
    campusNow: student,
    companion: student,
    studentSession: student,
    classCalendar: {
      subscribe: () => () => undefined,
      getSnapshot: () =>
        calendars.find(item => item.available === mockDevice.calendar),
    },
    notifications: {
      get seatAlerts() {
        return mockDevice.student && mockDevice.notifications ? {} : null;
      },
      settings: {
        subscribe: () => () => undefined,
        getSnapshot: () =>
          settings.find(
            item =>
              item.supported === mockDevice.notifications &&
              item.backgroundChecks === mockDevice.backgroundChecks,
          ),
      },
    },
  };
  return { useAppServices: () => services, useIdentity: () => ({ account }) };
});
jest.mock('@root/modules/delivery/presentation/DeliveryProvider', () => ({
  useRemoteStatus: () => ({ status: { disabledFeatures: mockOff } }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const TITLE = 'Funcionalidades exclusivas';
const NEWS = APP_INFO.filter(({ since }) => since).map(({ title }) => title);

/** Os títulos dos grupos e das linhas, na ordem da folha. */
const outline = () =>
  screen
    .getAllByText(/./)
    .map(({ props }) => props.children as unknown)
    .filter(
      text =>
        text === 'Novidades' ||
        text === 'E também' ||
        APP_INFO.some(({ title }) => title === text),
    );
const open = async () => {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData([CAMPUS_KEY, 's'], {
    campus: mockCampus,
    declined: [],
  });
  const view = await renderWithProviders(<AppInfoModal />, { queryClient });
  await screen.findByRole('header', { name: TITLE });
  return view;
};
const row = (title: string) => screen.queryByLabelText(new RegExp(`^${title}`));

beforeEach(() => {
  mockSeen = '2.20.0';
  mockCampus = 'maracana';
  mockDevice = {
    student: true,
    notifications: true,
    backgroundChecks: true,
    calendar: true,
  };
  mockOff = [];
  mockWrite.mockClear();
});

it('puts first what entered after the version the student last saw', async () => {
  await open();
  expect(outline()).toEqual([
    'Novidades',
    'Aula atual',
    'Sala da aula',
    'Uma tela por disciplina',
    'Aviso de vaga',
    'RID Parcial',
    'Aulas no calendário do celular',
    'Mapa',
    'E também',
    'Agora no campus',
    'Companhia agora',
    'Notificações',
    'Controle de faltas',
    'Quanto preciso na PF',
    'Plano até a formatura',
    'Gerador de Grade',
    'Meu Progresso',
    'Mural da turma',
  ]);
});

it.each([
  ['on the first time', null],
  ['once the student has seen them all', '99.0.0'],
])('calls nothing new %s', async (_, seen) => {
  mockSeen = seen;
  await open();
  const titles = outline();
  expect(titles).not.toContain('Novidades');
  // a ordem é a mesma: as que têm miniatura abrem a lista
  expect(titles.slice(0, NEWS.length + 1)).toEqual([...NEWS, 'E também']);
});

it('opens once per version', async () => {
  await open();
  await userEvent
    .setup()
    .press(screen.getByRole('button', { name: 'Entendi' }));
  expect(mockWrite).toHaveBeenCalledWith('s', APP_INFO_VERSION_KEY, version);
  mockSeen = version;
  await renderWithProviders(<AppInfoModal />, {
    queryClient: createTestQueryClient(),
  });
  await waitFor(() =>
    expect(screen.queryByRole('header', { name: TITLE })).toBeNull(),
  );
});

it('lists only what the device has', async () => {
  mockDevice = {
    student: false,
    notifications: false,
    backgroundChecks: false,
    calendar: false,
  };
  await open();
  for (const title of [
    'Aviso de vaga',
    'Aulas no calendário',
    'Agora no campus',
    'Companhia agora',
    'Notificações',
    'Mural da turma',
  ])
    expect(row(title)).toBeNull();
  // anotar a sala funciona em qualquer aparelho; a turma é que não confirma
  expect(
    screen.getByLabelText(
      'Sala da aula. Sem sala no Aluno Online? Anote, e ela aparece no Início.',
    ),
  ).toBeOnTheScreen();
});

it('leaves out what the remote status turned off', async () => {
  mockOff = ['notifications', 'class-rooms', 'graduation-plan'];
  await open();
  expect(row('Notificações')).toBeNull();
  // sem as notificações, o aviso de vaga também para
  expect(row('Aviso de vaga')).toBeNull();
  expect(row('Plano até a formatura')).toBeNull();
  expect(row('Sala da aula')).toHaveProp(
    'accessibilityLabel',
    expect.stringContaining('Anote, e ela aparece no Início.'),
  );
});

it('promises only the class reminders where the app does not check the portal', async () => {
  mockDevice.backgroundChecks = false;
  await open();
  expect(
    screen.getByLabelText(
      'Notificações. Antes de cada aula, com o horário e a sala.',
    ),
  ).toBeOnTheScreen();
});

it.each([
  [
    'maracana',
    [
      'Mapa. Do portão até a sala, passo a passo.',
      'Agora no campus. Fila do bandejão e elevadores, por quem está lá.',
      'Companhia agora. A volta em grupo até a estação ou o ponto.',
    ],
  ],
  [
    'sao-goncalo',
    [
      'Mapa. Os blocos, os portões e os pontos de ônibus.',
      'Agora no campus. Bandejão, luz e Wi-Fi, por quem está lá.',
    ],
  ],
  ['resende', []],
] as const)(
  'presents only what exists at the campus (%s)',
  async (campus, labels) => {
    mockCampus = campus;
    await open();
    const found = screen
      .queryAllByLabelText(/^(Mapa|Agora no campus|Companhia agora)\./)
      .map(({ props }) => props.accessibilityLabel as unknown);
    expect(found).toEqual(labels);
  },
);
