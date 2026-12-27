import React from 'react';
import { Linking } from 'react-native';
import { act, screen, userEvent } from '@testing-library/react-native';

import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import type { CampusId } from '@root/modules/campus/domain/campus';
import { CampusNow } from '@root/modules/campus-now/application/CampusNow';
import type { CampusNowServerPort } from '@root/modules/campus-now/application/ports';
import type {
  CampusNotice,
  NoticeCampus,
} from '@root/modules/campus-now/domain/campusNow';
import type { AppStatus } from '@root/modules/delivery/domain/appStatus';
import {
  createTestQueryClient,
  renderWithProviders,
} from '@root/test-utils/render';
import { CampusSection } from '../CampusSection';

const MINUTE = 60_000;
/** Segunda, 23 de novembro de 2026, às 17:12: a aula é das 18:00 às 19:40. */
const NOW = new Date(2026, 10, 23, 17, 12);

const lesson = (id: string, uerjLocation: string): AttendedClassesSchedule => ({
  class: {
    id,
    name: id,
    class: '1',
    avaLocation: '',
    uerjLocation,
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
const AT_FFP = lesson('FFP04-09757', 'Sala 12');
const AT_MARACANA = lesson('IME01-00508', 'Sala 6019 B (Pav. João Lyra Filho)');

const RESTAURANTS: AppStatus['restaurants'] = [
  {
    campus: 'zona-oeste',
    days: [1, 2, 3, 4, 5],
    meals: [
      { name: 'Almoço', from: '11:00', until: '14:00' },
      { name: 'Jantar', from: '17:00', until: '19:30' },
    ],
    note: 'Segunda a sexta',
  },
  {
    campus: 'nova-friburgo',
    days: [1, 2, 3, 4, 5],
    meals: [{ name: 'Jantar', from: '17:30', until: '18:30' }],
    note: 'Com reserva e PIX no site',
    url: 'https://ru.iprj.uerj.br/',
  },
];

function notice(partial: Partial<CampusNotice> = {}): CampusNotice {
  return {
    id: 'ru',
    campus: 'sao-goncalo',
    kind: 'ru',
    status: 'closed',
    place: { type: 'ru' },
    createdAt: NOW.getTime() - 10 * MINUTE,
    expiresAt: NOW.getTime() + 60 * MINUTE,
    state: 'active',
    confirmations: 5,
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

let mockStatus: AppStatus;
let mockServices: Record<string, unknown>;
const mockList = jest.fn();
const mockNavigate = jest.fn();
jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useAppServices: () => mockServices,
  useIdentity: () => ({
    status: 'signedIn',
    account: { scope: 'account-1', name: 'MARINA', period: '2026.2' },
  }),
}));
jest.mock('@root/modules/delivery/presentation/DeliveryProvider', () => ({
  useRemoteStatus: () => ({ status: mockStatus }),
  usePositiveMoment: () => jest.fn(),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
  useIsFocused: () => true,
}));

let notices: CampusNotice[];
beforeEach(() => {
  mockNavigate.mockReset();
  notices = [];
  mockStatus = {
    disabledFeatures: [],
    notices: [],
    restaurants: RESTAURANTS,
  } as unknown as AppStatus;
  mockList.mockReset().mockImplementation(async (campus: NoticeCampus) => ({
    notices: notices.filter(item => item.campus === campus),
    helpersToday: 3,
    you: { points: 10, level: 1, levelAt: 0, nextLevelAt: 100 },
  }));
  mockServices = {
    campusNow: new CampusNow({
      server: { list: mockList } as unknown as CampusNowServerPort,
      store: { read: async () => null, write: async () => undefined },
      account: () => ({ scope: 'account-1' }),
      now: () => NOW.getTime(),
    }),
  };
});

/** Espera a lista responder, para o "não aparece" valer de verdade. */
async function setup(
  campus: CampusId,
  { schedule = [AT_FFP], now = NOW, asks = true } = {},
) {
  const view = await renderWithProviders(
    <CampusSection schedule={schedule} now={now} campus={campus} />,
    { queryClient: createTestQueryClient() },
  );
  // o React Query avisa a tela no próximo `setTimeout`
  await act(async () => {
    await Promise.all(mockList.mock.results.map(result => result.value));
    await new Promise<void>(resolve => setTimeout(resolve, 0));
  });
  expect(mockList).toHaveBeenCalledTimes(asks ? 1 : 0);
  return view;
}

describe('the bandejão of the other campuses', () => {
  it('says the meal of now, under the name of the campus', async () => {
    await setup('zona-oeste', { asks: false });
    expect(
      screen.getByRole('header', { name: 'Zona Oeste' }),
    ).toBeOnTheScreen();
    expect(screen.getByText('Jantar das 17:00 às 19:30')).toBeOnTheScreen();
    expect(screen.getByText('Segunda a sexta')).toBeOnTheScreen();
    // sem página para abrir, a faixa não é um botão
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('opens the page where the meal is booked', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await setup('nova-friburgo', { asks: false });
    await userEvent.setup().press(
      screen.getByRole('link', {
        name: 'Bandejão: Jantar das 17:30 às 18:30. Com reserva e PIX no site. Abrir ru.iprj.uerj.br',
      }),
    );
    expect(open).toHaveBeenCalledWith('https://ru.iprj.uerj.br/');
  });

  it.each([
    ['after the last meal', new Date(2026, 10, 23, 19, 30)],
    ['on a Saturday', new Date(2026, 10, 28, 12, 0)],
  ])('goes away %s', async (_when, now) => {
    const { toJSON } = await setup('zona-oeste', { now, asks: false });
    expect(toJSON()).toBeNull();
  });

  it('goes away in the break and on a holiday of the city', async () => {
    mockStatus.terms = [
      {
        period: '2026.2',
        from: '2026-11-18',
        until: '2027-04-17',
        breaks: [
          { from: '2026-12-23', until: '2027-01-18' },
          {
            from: '2026-11-23',
            until: '2026-11-23',
            city: 'Nova Friburgo',
          },
        ],
      },
    ];
    const recess = await setup('zona-oeste', {
      now: new Date(2026, 11, 28, 12, 0),
      asks: false,
    });
    expect(recess.toJSON()).toBeNull();
    await recess.unmount();
    const holiday = await setup('nova-friburgo', { asks: false });
    expect(holiday.toJSON()).toBeNull();
    await holiday.unmount();
    // o feriado de uma cidade não vale nas outras
    await setup('zona-oeste', { asks: false });
    expect(screen.getByText('Jantar das 17:00 às 19:30')).toBeOnTheScreen();
  });

  it.each(['resende', 'caxias', 'cabo-frio', 'petropolis', 'lapa'] as const)(
    'shows nothing in %s, where no hours are published',
    async campus => {
      const { toJSON } = await setup(campus, { asks: false });
      expect(toJSON()).toBeNull();
    },
  );
});

describe('São Gonçalo', () => {
  it('shows what changed, with the bandejão first, and opens its notices', async () => {
    notices = [
      notice({
        id: 'wifi',
        kind: 'internet',
        status: 'wifi_down',
        place: { type: 'block', block: 'A' },
        confirmations: 9,
      }),
      notice(),
      notice({
        id: 'water',
        kind: 'restroom',
        status: 'no_water',
        place: { type: 'campus' },
        confirmations: 1,
      }),
    ];
    await setup('sao-goncalo');
    expect(
      screen.getByRole('header', { name: 'Agora no campus' }),
    ).toBeOnTheScreen();
    const [first, second] = screen.getAllByRole('button');
    expect(first).toHaveTextContent(/Bandejão fechado/);
    expect(first).toHaveTextContent(/São Gonçalo · 6 pessoas avisaram/);
    expect(second).toHaveTextContent(/Wi-Fi fora/);
    expect(second).toHaveTextContent(/Bloco A · 10 pessoas avisaram/);
    expect(screen.queryByText('Banheiro sem água')).toBeNull();
    const user = userEvent.setup();
    await user.press(first);
    await user.press(screen.getByRole('button', { name: 'Ver todos' }));
    expect(mockNavigate.mock.calls).toEqual([
      ['Agora no campus', { campus: 'sao-goncalo' }],
      ['Agora no campus', { campus: 'sao-goncalo' }],
    ]);
  });

  it('keeps a new notice out until someone confirms it, except the own one', async () => {
    const fresh = { confirmed: false, confirmations: 0 };
    notices = [notice(fresh)];
    const others = await setup('sao-goncalo');
    expect(others.toJSON()).toBeNull();
    await others.unmount();
    mockList.mockClear();
    notices = [notice({ ...fresh, mine: true })];
    await setup('sao-goncalo');
    expect(
      screen.getByText('Seu aviso · falta uma confirmação'),
    ).toBeOnTheScreen();
  });

  it('takes no room without notices, and asks nothing on a day without class there', async () => {
    const quiet = await setup('sao-goncalo');
    expect(quiet.toJSON()).toBeNull();
    await quiet.unmount();
    mockList.mockClear();
    notices = [notice()];
    const tuesday = await setup('sao-goncalo', {
      now: new Date(2026, 10, 24, 17, 12),
      asks: false,
    });
    expect(tuesday.toJSON()).toBeNull();
  });

  it('stays out when the notices are turned off remotely', async () => {
    mockStatus.disabledFeatures = ['campus'];
    notices = [notice()];
    const { toJSON } = await setup('sao-goncalo', { asks: false });
    expect(toJSON()).toBeNull();
  });
});

it('gives way to the notices of Maracanã on a day with a class there', async () => {
  notices = [notice({ id: 'here', campus: 'maracana' }), notice()];
  await setup('zona-oeste', { schedule: [AT_MARACANA] });
  expect(mockList).toHaveBeenCalledWith('maracana', expect.anything());
  expect(
    screen.getByRole('header', { name: 'Agora no Maracanã' }),
  ).toBeOnTheScreen();
  expect(screen.queryByText('Jantar das 17:00 às 19:30')).toBeNull();
});
